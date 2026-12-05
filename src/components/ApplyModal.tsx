import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { motion } from 'framer-motion';
import { Check, FileText, Loader2, Minus, Upload, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { createSafeId, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  type Job,
  type ScoreResumeResponse,
} from '../types';
import { readPdfAsBase64, scoreResumeViaServer } from '../services/resumeScorer';
import { MatchScoreGauge } from './MatchScoreGauge';

interface ApplyModalProps {
  job: Job;
  currentUser: User;
  onClose: () => void;
  onSubmitted: (submittedEmail: string) => void;
}

const SAMPLE_RESUME_TEXT = `Alex Rivera
Senior Software Engineer | San Francisco, CA

SUMMARY
Software engineer with 5 years of experience designing full-stack web applications and cloud APIs. Strong focus on TypeScript, React, Node.js, PostgreSQL, and automated testing.

EXPERIENCE
Senior Software Engineer — FinLedger Inc. (2023–Present)
- Architected multi-tenant workflow dashboards in React and TypeScript serving 120k monthly users, cutting p95 page interaction latency by 38%.
- Built REST APIs in Node.js and Express backed by PostgreSQL with zero-downtime schema migrations.
- Containerized core microservices with Docker and introduced Playwright and Vitest test suites into GitHub Actions CI.

Software Engineer — ClearPath Labs (2021–2023)
- Developed internal analytics portals with React, Tailwind CSS, and Node.js.
- Implemented Redis caching for reporting endpoints, reducing database read load by 45%.

SKILLS
TypeScript, JavaScript, React, Node.js, PostgreSQL, Redis, REST APIs, Docker, GitHub Actions, Automated Testing, SQL`;

export function ApplyModal({ job, currentUser, onClose, onSubmitted }: ApplyModalProps) {
  const [fullName, setFullName] = useState(currentUser.displayName ?? '');
  const [email, setEmail] = useState(currentUser.email ?? '');
  const [resumeMode, setResumeMode] = useState<'pdf' | 'text'>('pdf');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [stageMessage, setStageMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScoreResumeResponse | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setError(null);
    if (!file) {
      setPdfFile(null);
      return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a valid PDF file (.pdf).');
      setPdfFile(null);
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('PDF resume must be 8 MB or smaller.');
      setPdfFile(null);
      return;
    }
    setPdfFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const lowerEmail = trimmedEmail.toLowerCase();

    if (
      trimmedName.length < BLUEPRINT_LIMITS.CANDIDATE_NAME_MIN ||
      trimmedName.length > BLUEPRINT_LIMITS.CANDIDATE_NAME_MAX
    ) {
      setError('Please enter your full name (2–120 characters).');
      return;
    }
    if (
      trimmedEmail.length < BLUEPRINT_LIMITS.EMAIL_MIN ||
      trimmedEmail.length > BLUEPRINT_LIMITS.EMAIL_MAX ||
      !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(trimmedEmail)
    ) {
      setError('Please enter a valid email address.');
      return;
    }
    if (resumeMode === 'pdf' && !pdfFile) {
      setError('Please upload a PDF resume or switch to Paste Resume Text.');
      return;
    }
    if (resumeMode === 'text' && resumeText.trim().length < 20) {
      setError('Please paste at least 20 characters of your resume.');
      return;
    }

    setSubmitting(true);
    const SUBMISSION_TIMEOUT_MS = 20_000;
    const abortController = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutId = setTimeout(() => {
        abortController.abort();
        reject(
          new Error(
            'Submission timed out after 20 seconds. Please check your connection and try again.'
          )
        );
      }, SUBMISSION_TIMEOUT_MS);
    });

    const runSubmission = async (): Promise<ScoreResumeResponse> => {
      // Step 1: Reading file / preparing resume payload
      console.log('1. Reading file');
      setStageMessage(
        resumeMode === 'pdf' ? 'Reading PDF resume...' : 'Preparing resume text...'
      );

      let resumePdfBase64: string | undefined;
      let preparedResumeText: string | undefined;

      if (resumeMode === 'pdf' && pdfFile) {
        resumePdfBase64 = await readPdfAsBase64(pdfFile);
      } else {
        preparedResumeText = resumeText.trim();
      }

      if (abortController.signal.aborted) {
        throw new Error('Submission timed out after 20 seconds. Please try again.');
      }

      // Step 2: Running AI analysis on server
      console.log('2. Running AI analysis');
      setStageMessage('Scanning resume with AI & generating interview questions...');

      const idToken = await currentUser.getIdToken();
      const payload = await scoreResumeViaServer({
        idToken,
        jobTitle: job.title,
        company: job.company,
        minExperience: job.minExperience,
        requiredSkills: job.requiredSkills,
        jobDescription: job.description,
        resumePdfBase64,
        resumeText: preparedResumeText,
        signal: abortController.signal,
      });

      if (abortController.signal.aborted) {
        throw new Error('Submission timed out after 20 seconds. Please try again.');
      }

      // Step 3: Saving to Firebase Firestore
      console.log('3. Saving to database');
      setStageMessage('Saving scored application...');

      const appId = createSafeId('app');
      const path = `applications/${appId}`;
      const resumeFileName =
        resumeMode === 'pdf' && pdfFile
          ? pdfFile.name.slice(0, BLUEPRINT_LIMITS.RESUME_FILE_NAME_MAX)
          : '';
      const resumeExcerpt = (payload.extractedResumeExcerpt || '').slice(
        0,
        BLUEPRINT_LIMITS.RESUME_EXCERPT_MAX
      );

      try {
        await setDoc(doc(db, 'applications', appId), {
          jobId: job.id,
          jobTitle: job.title.slice(0, BLUEPRINT_LIMITS.JOB_TITLE_MAX),
          company: job.company.slice(0, BLUEPRINT_LIMITS.COMPANY_MAX),
          interviewLink: (job.interviewLink || '').slice(0, BLUEPRINT_LIMITS.INTERVIEW_LINK_MAX),
          recruiterId: job.recruiterId,
          applicantId: currentUser.uid,
          candidateName: trimmedName,
          candidateEmail: trimmedEmail,
          candidateEmailLower: lowerEmail,
          resumeSource: resumeMode,
          resumeFileName,
          resumeExcerpt,
          matchScore: Math.max(0, Math.min(100, Math.round(payload.matchScore))),
          matchedSkills: payload.matchedSkills.slice(0, 25),
          missingSkills: payload.missingSkills.slice(0, 25),
          summary: payload.summary.slice(0, BLUEPRINT_LIMITS.SUMMARY_MAX),
          suggestedQuestions:
            payload.suggestedQuestions.length > 0
              ? payload.suggestedQuestions.slice(0, 5)
              : [`Walk us through your experience relevant to ${job.title}.`],
          status: 'Applied',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (dbErr) {
        handleFirestoreError(dbErr, OperationType.CREATE, path);
      }

      return payload;
    };

    try {
      const payload = await Promise.race([runSubmission(), timeoutPromise]);
      setResult(payload);
    } catch (err) {
      console.error('Application submission error:', err);
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      setError(
        isAbort
          ? 'Submission timed out after 20 seconds. Please check your connection and try again.'
          : err instanceof Error
            ? err.message
            : 'Unable to submit application. Please try again.'
      );
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      abortController.abort();
      setSubmitting(false);
      setStageMessage('');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 bg-[#0B0B0B]/65 backdrop-blur-[3px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apply-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="bg-white border border-[#0B0B0B] shadow-[8px_8px_0px_#0B0B0B] rounded-2xl w-full max-w-2xl my-8 overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#F5DF19] border-b border-[#0B0B0B]">
          <div className="min-w-0 pr-4">
            <h2 id="apply-modal-title" className="text-lg font-extrabold text-[#0B0B0B] truncate">
              Apply for {job.title}
            </h2>
            <p className="text-xs font-semibold text-[#0B0B0B]/80 mt-0.5">
              {job.company} · {job.minExperience}+ years experience
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close application modal"
            className="w-8 h-8 rounded-full border border-[#0B0B0B] bg-white hover:bg-[#0B0B0B] text-[#0B0B0B] hover:text-[#F5DF19] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {result ? (
          <div className="p-6 space-y-5">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 p-5 bg-[#F4F4F0] border border-[#0B0B0B] rounded-2xl">
              <MatchScoreGauge score={result.matchScore} size="lg" animateOnMount />
              <div className="flex-1 min-w-0 text-center sm:text-left">
                <h3 className="text-lg font-extrabold text-[#0B0B0B]">
                  Application Submitted &amp; Scored
                </h3>
                <p className="text-sm text-neutral-800 mt-1.5 leading-relaxed">
                  {result.summary}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-bold text-[#0B0B0B] mb-2">
                  Matched Skills ({result.matchedSkills.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.matchedSkills.length > 0 ? (
                    result.matchedSkills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1 px-3 py-0.5 text-xs font-bold bg-[#BBF7D0] text-[#052E16] border border-[#0B0B0B] rounded-full"
                      >
                        <Check className="w-3 h-3 shrink-0" />
                        {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-neutral-500">None identified</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#0B0B0B] mb-2">
                  Skill Gaps ({result.missingSkills.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.missingSkills.length > 0 ? (
                    result.missingSkills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1 px-3 py-0.5 text-xs font-bold bg-[#FECDD3] text-[#4C0519] border border-[#0B0B0B] rounded-full"
                      >
                        <Minus className="w-3 h-3 shrink-0" />
                        {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-emerald-800 font-bold">No skill gaps found</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#0B0B0B]">
              <button
                type="button"
                onClick={onClose}
                className="btn-brutal-outline px-4 py-2 text-xs font-bold rounded-full whitespace-nowrap"
              >
                Back to Jobs
              </button>
              <button
                type="button"
                onClick={() => {
                  onSubmitted(email.trim());
                  onClose();
                }}
                className="btn-brutal-primary px-5 py-2 text-xs font-bold rounded-full whitespace-nowrap"
              >
                Track in My Applications
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
            {error && (
              <div
                className="p-3 text-sm font-semibold text-[#4C0519] bg-[#FECDD3] border border-[#0B0B0B] rounded-xl"
                role="alert"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cand-name" className="block text-xs font-bold text-[#0B0B0B] mb-1.5">
                  Full Name
                </label>
                <input
                  id="cand-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.CANDIDATE_NAME_MAX}
                  placeholder="Alex Rivera"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#0B0B0B] rounded-xl text-[#0B0B0B] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20"
                />
              </div>

              <div>
                <label htmlFor="cand-email" className="block text-xs font-bold text-[#0B0B0B] mb-1.5">
                  Email Address
                </label>
                <input
                  id="cand-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.EMAIL_MAX}
                  placeholder="alex@example.com"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#0B0B0B] rounded-xl text-[#0B0B0B] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20"
                />
              </div>
            </div>

            {/* Resume Method Toggle */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#0B0B0B]">Resume Submission</span>
                <div className="inline-flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setResumeMode('pdf');
                      setError(null);
                    }}
                    className={`nav-pill px-3 py-1 text-xs font-bold rounded-full whitespace-nowrap ${
                      resumeMode === 'pdf' ? 'nav-pill-active' : ''
                    }`}
                  >
                    Upload PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResumeMode('text');
                      setError(null);
                    }}
                    className={`nav-pill px-3 py-1 text-xs font-bold rounded-full whitespace-nowrap ${
                      resumeMode === 'text' ? 'nav-pill-active' : ''
                    }`}
                  >
                    Paste Resume Text
                  </button>
                </div>
              </div>

              {resumeMode === 'pdf' ? (
                <label
                  htmlFor="resume-pdf-upload"
                  className="flex flex-col items-center justify-center w-full p-6 border border-dashed border-[#0B0B0B] hover:bg-[#F5DF19]/30 rounded-2xl bg-[#F4F4F0] transition-colors cursor-pointer text-center"
                >
                  <Upload className="w-6 h-6 text-[#0B0B0B] mb-2" />
                  {pdfFile ? (
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#0B0B0B] flex items-center justify-center gap-1.5">
                        <FileText className="w-4 h-4" />
                        {pdfFile.name}
                      </p>
                      <p className="text-xs text-neutral-600 font-mono tabular-nums">
                        {(pdfFile.size / 1024).toFixed(1)} KB · Click to replace
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#0B0B0B]">
                        Click to upload your PDF resume
                      </p>
                      <p className="text-xs text-neutral-600">
                        PDF up to 8 MB · Text extracted automatically for AI Resume Analysis
                      </p>
                    </div>
                  )}
                  <input
                    id="resume-pdf-upload"
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="resume-text" className="text-xs text-neutral-600">
                      Paste your experience, projects, and technical skills
                    </label>
                    <button
                      type="button"
                      onClick={() => setResumeText(SAMPLE_RESUME_TEXT)}
                      className="text-xs font-bold text-[#0B0B0B] underline hover:bg-[#F5DF19] px-1.5 py-0.5 rounded whitespace-nowrap"
                    >
                      Fill sample resume
                    </button>
                  </div>
                  <textarea
                    id="resume-text"
                    rows={8}
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                    placeholder="Paste your resume text here..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#0B0B0B] rounded-xl text-[#0B0B0B] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20 leading-relaxed"
                  />
                </div>
              )}
            </div>

            {submitting && stageMessage && (
              <div className="flex items-center gap-2.5 px-4 py-3 bg-[#F5DF19] border border-[#0B0B0B] rounded-xl text-xs font-bold text-[#0B0B0B]">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{stageMessage}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#0B0B0B]">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="btn-brutal-outline px-4 py-2 text-xs font-bold rounded-full whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-brutal-primary inline-flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-full disabled:opacity-50 whitespace-nowrap"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Analyzing & Submitting...' : 'Submit Application'}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
