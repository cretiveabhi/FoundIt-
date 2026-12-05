import type { Timestamp } from 'firebase/firestore';

export type UserRoleView = 'recruiter' | 'candidate';
export type CandidateTab = 'jobs' | 'applications';

export type JobStatus = 'open' | 'closed';

export const APPLICATION_STATUSES = [
  'Applied',
  'Shortlisted',
  'Interview',
  'Rejected',
  'Hired',
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface Job {
  id: string;
  title: string;
  company: string;
  minExperience: number;
  requiredSkills: string[];
  description: string;
  interviewLink: string;
  status: JobStatus;
  recruiterId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Application {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  interviewLink: string;
  recruiterId: string;
  applicantId: string;
  candidateName: string;
  candidateEmail: string;
  candidateEmailLower: string;
  resumeSource: 'pdf' | 'text';
  resumeFileName: string;
  resumeExcerpt: string;
  matchScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  summary: string;
  suggestedQuestions: string[];
  status: ApplicationStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ApplicationMessage {
  id: string;
  applicationId: string;
  jobId: string;
  recruiterId: string;
  applicantId: string;
  senderId: string;
  senderRole: 'recruiter' | 'candidate';
  senderName: string;
  body: string;
  createdAt: Timestamp | null;
}

export interface ScoreResumeResponse {
  matchScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  summary: string;
  suggestedQuestions: string[];
  extractedResumeExcerpt: string;
}

/**
 * Validation constants synced verbatim with firebase-blueprint.json
 */
export const BLUEPRINT_LIMITS = {
  JOB_TITLE_MIN: 2,
  JOB_TITLE_MAX: 120,
  COMPANY_MIN: 2,
  COMPANY_MAX: 100,
  MIN_EXPERIENCE_MIN: 0,
  MIN_EXPERIENCE_MAX: 40,
  REQUIRED_SKILLS_MIN: 1,
  REQUIRED_SKILLS_MAX: 20,
  SKILL_ITEM_MAX: 60,
  DESCRIPTION_MIN: 10,
  DESCRIPTION_MAX: 8000,
  INTERVIEW_LINK_MAX: 500,
  INTERVIEW_LINK_PATTERN: /^(|https:\/\/[^\s]+)$/,
  CANDIDATE_NAME_MIN: 2,
  CANDIDATE_NAME_MAX: 120,
  EMAIL_MIN: 5,
  EMAIL_MAX: 254,
  EMAIL_PATTERN: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  RESUME_FILE_NAME_MAX: 200,
  RESUME_EXCERPT_MAX: 4000,
  SUMMARY_MIN: 5,
  SUMMARY_MAX: 1200,
  MESSAGE_BODY_MIN: 1,
  MESSAGE_BODY_MAX: 2000,
  SENDER_NAME_MIN: 1,
  SENDER_NAME_MAX: 120,
} as const;

export function formatTimestamp(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Just now';
  try {
    const date = ts.toDate();
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return 'Just now';
  }
}

export function getStatusBadgeClasses(status: ApplicationStatus): string {
  switch (status) {
    case 'Applied':
      return 'bg-[#F4F4F0] text-[#0B0B0B] border-[#0B0B0B]';
    case 'Shortlisted':
      return 'bg-[#DBEAFE] text-[#0B0B0B] border-[#0B0B0B]';
    case 'Interview':
      return 'bg-[#F5DF19] text-[#0B0B0B] border-[#0B0B0B]';
    case 'Hired':
      return 'bg-[#BBF7D0] text-[#052E16] border-[#0B0B0B]';
    case 'Rejected':
      return 'bg-[#FECDD3] text-[#4C0519] border-[#0B0B0B]';
  }
}

export function isSafeHttpsUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.length <= BLUEPRINT_LIMITS.INTERVIEW_LINK_MAX && /^https:\/\/[^\s]+$/.test(trimmed);
}
