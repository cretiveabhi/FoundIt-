import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB max PDF
const AI_CALL_TIMEOUT_MS = 17_000;

// Load Firebase projectId from local config for ID token verification
let firebaseProjectId = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw) as { projectId?: string };
  firebaseProjectId = (cfg.projectId ?? '').trim();
} catch (err) {
  console.warn('Could not read firebase-applet-config.json:', err);
}

// Shared server-side Gemini client with required telemetry header
let cachedAiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error(
      'AI scoring service is not configured on the server. Please check Settings > Secrets.'
    );
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

// Cached Google X.509 certificates for verifying Firebase Auth ID tokens
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL, {
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase Auth signing certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + Math.max(60, maxAgeSec) * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

async function verifyFirebaseIdToken(token: string): Promise<{ uid: string; email?: string }> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
  }>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported authentication token algorithm.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Authentication session expired. Please sign in again.');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Invalid authentication token issue time.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing user subject in authentication token.');
  }
  if (firebaseProjectId) {
    if (payload.aud !== firebaseProjectId) {
      throw new Error('Authentication token audience mismatch.');
    }
    if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
      throw new Error('Authentication token issuer mismatch.');
    }
  }

  let certs = await getFirebasePublicCerts();
  let cert = certs[header.kid];
  if (!cert) {
    certsExpiresAt = 0;
    certs = await getFirebasePublicCerts();
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Unknown authentication signing key.');
  }

  const sigNormalized = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigPadded = sigNormalized + '='.repeat((4 - (sigNormalized.length % 4)) % 4);
  const signatureBuffer = Buffer.from(sigPadded, 'base64');

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  if (!verifier.verify(cert, signatureBuffer)) {
    throw new Error('Invalid authentication token signature.');
  }

  return { uid: payload.sub, email: payload.email };
}

async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to submit an application.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Please sign in to submit an application.' });
    return;
  }
  try {
    await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unauthorized request.';
    res.status(401).json({ error: message });
  }
}

interface ScoreResult {
  matchScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  summary: string;
  suggestedQuestions: string[];
  extractedResumeExcerpt: string;
}

function sanitizeStringArray(arr: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of arr) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, maxLen);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
    if (cleaned.length >= maxItems) break;
  }
  return cleaned;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, errorMessage: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(errorMessage)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function evaluateResumeOnServer(params: {
  jobTitle: string;
  company: string;
  minExperience: number;
  requiredSkills: string[];
  jobDescription: string;
  resumeText: string;
  pdfBase64?: string;
}): Promise<ScoreResult> {
  const ai = getAiClient();

  const promptHeader = [
    'Evaluate the candidate resume against the following job posting and return strictly valid JSON matching the schema.',
    '',
    `Job Title: ${params.jobTitle}`,
    `Company: ${params.company}`,
    `Minimum Experience Required: ${params.minExperience} years`,
    `Required Skills: ${params.requiredSkills.join(', ')}`,
    'Job Description:',
    params.jobDescription,
  ].join('\n');

  const systemInstruction = [
    'You are a Principal Engineering Recruiter and Technical Hiring Bar Evaluator.',
    'Assess candidate resumes objectively against the job description, required skills, and minimum experience.',
    'Scoring rubric for matchScore (integer 0-100):',
    '- 85-100: Strong match meeting experience bar and nearly all required skills with clear project evidence.',
    '- 65-84: Solid match with most required skills and transferable experience, minor skill gaps.',
    '- 40-64: Partial match with notable missing core skills or experience shortfall.',
    '- 0-39: Weak match with major gaps in core technical stack or domain.',
    'For matchedSkills: list specific skills from the job requirements/description clearly evidenced in the resume (concise skill names, 1-3 words each).',
    'For missingSkills: list required or key skills from the job posting absent or unproven in the resume (concise skill names, 1-3 words each).',
    'For summary: write exactly 2 crisp, factual sentences summarizing candidate fit, strengths, and primary gap for a hiring manager.',
    'For suggestedQuestions: write exactly 3 targeted, practical technical interview questions directly probing the candidate skill gaps or verifying depth on critical job requirements.',
  ].join('\n');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      matchScore: {
        type: Type.INTEGER,
        description: 'Integer match score from 0 to 100.',
      },
      matchedSkills: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Skills required by the job that are evidenced in the resume.',
      },
      missingSkills: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Skills required by the job that are missing or unproven in the resume.',
      },
      summary: {
        type: Type.STRING,
        description: 'Exactly 2 sentences summarizing candidate fit for the recruiter.',
      },
      suggestedQuestions: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Exactly 3 tailored technical interview questions targeting skill gaps.',
      },
    },
    required: ['matchScore', 'matchedSkills', 'missingSkills', 'summary', 'suggestedQuestions'],
  };

  // Pass uploaded PDF directly as inlineData (no PDF.js or unpdf workers)
  const contents = params.pdfBase64
    ? {
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: params.pdfBase64,
            },
          },
          {
            text: `${promptHeader}\n\nThe candidate resume is attached as a PDF document. Read it thoroughly and produce the structured JSON evaluation.`,
          },
        ],
      }
    : `${promptHeader}\n\nCandidate Resume:\n${params.resumeText.slice(0, 24000)}`;

  const deadline = Date.now() + AI_CALL_TIMEOUT_MS;
  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 1000) {
      throw new Error('AI resume analysis timed out. Please try again.');
    }

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        remainingMs,
        'AI resume analysis timed out. Please try again.'
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('AI resume analysis returned an empty response. Please try again.');
      }

      const parsed = JSON.parse(rawText) as {
        matchScore?: number;
        matchedSkills?: unknown;
        missingSkills?: unknown;
        summary?: unknown;
        suggestedQuestions?: unknown;
      };

      const scoreNum =
        typeof parsed.matchScore === 'number' && Number.isFinite(parsed.matchScore)
          ? Math.max(0, Math.min(100, Math.round(parsed.matchScore)))
          : 0;

      const matchedSkills = sanitizeStringArray(parsed.matchedSkills, 25, 80);
      const missingSkills = sanitizeStringArray(parsed.missingSkills, 25, 80);
      const summary =
        typeof parsed.summary === 'string' && parsed.summary.trim().length >= 5
          ? parsed.summary.trim().slice(0, 1200)
          : 'Candidate profile was evaluated against the role requirements. Review matched and missing skills below before advancing.';
      const suggestedQuestions = sanitizeStringArray(parsed.suggestedQuestions, 5, 400).slice(0, 3);
      if (suggestedQuestions.length === 0) {
        suggestedQuestions.push(
          `Walk through a production system you built relevant to ${params.jobTitle} and the tradeoffs you made.`
        );
      }

      const excerptBase = params.resumeText
        ? params.resumeText.replace(/\s+/g, ' ').trim().slice(0, 3800)
        : 'Resume submitted as PDF document and evaluated via AI Resume Analysis.';

      return {
        matchScore: scoreNum,
        matchedSkills,
        missingSkills,
        summary,
        suggestedQuestions,
        extractedResumeExcerpt: excerptBase,
      };
    } catch (error) {
      lastError = error;
      const errMsg = error instanceof Error ? error.message : String(error);
      const isRetryable =
        (errMsg.includes('429') ||
          errMsg.includes('503') ||
          errMsg.includes('RESOURCE_EXHAUSTED') ||
          errMsg.includes('UNAVAILABLE') ||
          errMsg.includes('fetch failed')) &&
        deadline - Date.now() > 3000;
      if (!isRetryable || attempt === 1) {
        throw error;
      }
      await sleep(600);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to complete AI resume analysis.');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/score-resume', requireFirebaseAuth, async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        jobTitle?: unknown;
        company?: unknown;
        minExperience?: unknown;
        requiredSkills?: unknown;
        jobDescription?: unknown;
        resumeText?: unknown;
        resumePdfBase64?: unknown;
      };

      const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim().slice(0, 120) : '';
      const company = typeof body.company === 'string' ? body.company.trim().slice(0, 100) : '';
      const jobDescription =
        typeof body.jobDescription === 'string' ? body.jobDescription.trim().slice(0, 8000) : '';
      const minExperienceRaw = Number(body.minExperience ?? 0);
      const minExperience = Number.isFinite(minExperienceRaw)
        ? Math.max(0, Math.min(40, minExperienceRaw))
        : 0;

      const requiredSkills = Array.isArray(body.requiredSkills)
        ? sanitizeStringArray(body.requiredSkills, 20, 60)
        : typeof body.requiredSkills === 'string'
          ? sanitizeStringArray(body.requiredSkills.split(','), 20, 60)
          : [];

      if (jobTitle.length < 2 || company.length < 2 || jobDescription.length < 10) {
        res.status(400).json({
          error: 'Valid job details (title, company, and description) are required for scoring.',
        });
        return;
      }

      let resumeText = typeof body.resumeText === 'string' ? body.resumeText.trim() : '';
      let pdfBase64: string | undefined;

      if (typeof body.resumePdfBase64 === 'string' && body.resumePdfBase64.trim().length > 0) {
        const cleanedB64 = body.resumePdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim();
        const decoded = Buffer.from(cleanedB64, 'base64');
        if (decoded.length === 0) {
          res.status(400).json({ error: 'The uploaded PDF file appears to be empty.' });
          return;
        }
        if (decoded.length > MAX_PDF_BYTES) {
          res.status(400).json({ error: 'PDF resume must be 8 MB or smaller.' });
          return;
        }
        const header = decoded.subarray(0, 5).toString('utf8');
        if (!header.startsWith('%PDF')) {
          res.status(400).json({
            error: 'The uploaded file does not appear to be a valid PDF document.',
          });
          return;
        }
        pdfBase64 = cleanedB64;
        resumeText = '';
      }

      if (!pdfBase64 && resumeText.length < 20) {
        res.status(400).json({
          error: 'Please upload a PDF resume or paste at least 20 characters of resume text.',
        });
        return;
      }

      const result = await evaluateResumeOnServer({
        jobTitle,
        company,
        minExperience,
        requiredSkills,
        jobDescription,
        resumeText,
        pdfBase64,
      });

      res.json(result);
    } catch (err) {
      console.error('Error scoring resume:', err);
      const rawMessage =
        err instanceof Error ? err.message : 'Unexpected error while analyzing resume.';
      const statusCode = rawMessage.includes('timed out')
        ? 504
        : rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')
          ? 429
          : rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')
            ? 403
            : 502;
      const clientMessage =
        statusCode === 403
          ? 'AI scoring service authorization failed. Please check your API key in Settings > Secrets.'
          : statusCode === 429
            ? 'AI scoring service is temporarily busy. Please try again in a moment.'
            : rawMessage;
      res.status(statusCode).json({ error: clientMessage });
    }
  });

  // Ensure unmatched /api routes always return JSON (never fall through to SPA index.html)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Express error middleware for /api (e.g., payload too large or malformed JSON)
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Request error';
    res.status(400).json({ error: message });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/^\/(?!api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FoundIt! server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
