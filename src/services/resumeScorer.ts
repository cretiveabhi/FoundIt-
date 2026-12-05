import type { ScoreResumeResponse } from '../types';

export interface ServerScoreInput {
  idToken: string;
  jobTitle: string;
  company: string;
  minExperience: number;
  requiredSkills: string[];
  jobDescription: string;
  resumePdfBase64?: string;
  resumeText?: string;
  signal?: AbortSignal;
}

/**
 * Converts an uploaded PDF File directly to a Base64 string via standard FileReader
 * without any external PDF.js or web worker dependencies.
 */
export function readPdfAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = dataUrl.indexOf(',');
      if (commaIndex === -1) {
        reject(new Error('Could not read the uploaded PDF file.'));
        return;
      }
      const base64 = dataUrl.slice(commaIndex + 1).trim();
      if (!base64) {
        reject(new Error('The uploaded PDF file appears to be empty.'));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => {
      reject(new Error('Failed to read the uploaded PDF file.'));
    };
    reader.onabort = () => {
      reject(new Error('Reading the uploaded PDF file was cancelled.'));
    };
    reader.readAsDataURL(file);
  });
}

export async function scoreResumeViaServer(
  input: ServerScoreInput
): Promise<ScoreResumeResponse> {
  const response = await fetch('/api/score-resume', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${input.idToken}`,
    },
    body: JSON.stringify({
      jobTitle: input.jobTitle,
      company: input.company,
      minExperience: input.minExperience,
      requiredSkills: input.requiredSkills,
      jobDescription: input.jobDescription,
      resumePdfBase64: input.resumePdfBase64,
      resumeText: input.resumeText,
    }),
    signal: input.signal,
  });

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Resume scoring service returned an unexpected response. Please refresh and try again.'
    );
  }

  const payload = (await response.json()) as ScoreResumeResponse & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error || 'AI resume analysis failed. Please try again.');
  }

  return payload;
}
