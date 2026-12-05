import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { motion } from 'framer-motion';
import { X, Link2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { createSafeId, db, handleFirestoreError, OperationType } from '../firebase';
import { BLUEPRINT_LIMITS } from '../types';

interface PostJobModalProps {
  currentUser: User;
  onClose: () => void;
  onCreated: (jobId: string) => void;
}

export function PostJobModal({ currentUser, onClose, onCreated }: PostJobModalProps) {
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [minExperience, setMinExperience] = useState('3');
  const [skillsInput, setSkillsInput] = useState('');
  const [interviewLink, setInterviewLink] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedSkills = skillsInput
    .split(',')
    .map((s) => s.trim().slice(0, BLUEPRINT_LIMITS.SKILL_ITEM_MAX))
    .filter(Boolean)
    .filter((s, idx, arr) => arr.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === idx)
    .slice(0, BLUEPRINT_LIMITS.REQUIRED_SKILLS_MAX);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedCompany = company.trim();
    const trimmedDesc = description.trim();
    const trimmedLink = interviewLink.trim();
    const expNum = Number(minExperience);

    if (
      trimmedTitle.length < BLUEPRINT_LIMITS.JOB_TITLE_MIN ||
      trimmedTitle.length > BLUEPRINT_LIMITS.JOB_TITLE_MAX
    ) {
      setError(
        `Job Title must be between ${BLUEPRINT_LIMITS.JOB_TITLE_MIN} and ${BLUEPRINT_LIMITS.JOB_TITLE_MAX} characters.`
      );
      return;
    }
    if (
      trimmedCompany.length < BLUEPRINT_LIMITS.COMPANY_MIN ||
      trimmedCompany.length > BLUEPRINT_LIMITS.COMPANY_MAX
    ) {
      setError(
        `Company Name must be between ${BLUEPRINT_LIMITS.COMPANY_MIN} and ${BLUEPRINT_LIMITS.COMPANY_MAX} characters.`
      );
      return;
    }
    if (
      !Number.isFinite(expNum) ||
      expNum < BLUEPRINT_LIMITS.MIN_EXPERIENCE_MIN ||
      expNum > BLUEPRINT_LIMITS.MIN_EXPERIENCE_MAX
    ) {
      setError(
        `Minimum Experience must be between ${BLUEPRINT_LIMITS.MIN_EXPERIENCE_MIN} and ${BLUEPRINT_LIMITS.MIN_EXPERIENCE_MAX} years.`
      );
      return;
    }
    if (parsedSkills.length < BLUEPRINT_LIMITS.REQUIRED_SKILLS_MIN) {
      setError('Enter at least one required skill (comma-separated).');
      return;
    }
    if (trimmedLink && !BLUEPRINT_LIMITS.INTERVIEW_LINK_PATTERN.test(trimmedLink)) {
      setError(
        'Interview Scheduling Link must start with https:// (for example, https://meet.google.com/... or https://cal.com/...).'
      );
      return;
    }
    if (trimmedLink.length > BLUEPRINT_LIMITS.INTERVIEW_LINK_MAX) {
      setError(
        `Interview Scheduling Link must be under ${BLUEPRINT_LIMITS.INTERVIEW_LINK_MAX} characters.`
      );
      return;
    }
    if (
      trimmedDesc.length < BLUEPRINT_LIMITS.DESCRIPTION_MIN ||
      trimmedDesc.length > BLUEPRINT_LIMITS.DESCRIPTION_MAX
    ) {
      setError(
        `Job Description must be between ${BLUEPRINT_LIMITS.DESCRIPTION_MIN} and ${BLUEPRINT_LIMITS.DESCRIPTION_MAX} characters.`
      );
      return;
    }

    setSubmitting(true);
    const jobId = createSafeId('job');
    const path = `jobs/${jobId}`;

    try {
      await setDoc(doc(db, 'jobs', jobId), {
        title: trimmedTitle,
        company: trimmedCompany,
        minExperience: expNum,
        requiredSkills: parsedSkills,
        description: trimmedDesc,
        interviewLink: trimmedLink,
        status: 'open',
        recruiterId: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onCreated(jobId);
      onClose();
    } catch (err) {
      setError('Could not publish job posting. Please verify your inputs and try again.');
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        // logged by handleFirestoreError
      }
    } finally {
      setSubmitting(false);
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
      aria-labelledby="post-job-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="bg-white border border-[#0B0B0B] shadow-[8px_8px_0px_#0B0B0B] rounded-2xl w-full max-w-2xl my-8 overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#F5DF19] border-b border-[#0B0B0B]">
          <div>
            <h2 id="post-job-title" className="text-lg font-extrabold text-[#0B0B0B]">
              Post New Job
            </h2>
            <p className="text-xs font-semibold text-[#0B0B0B]/80 mt-0.5">
              Published roles go live immediately on FoundIt! for intelligent skill matching.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full border border-[#0B0B0B] bg-white hover:bg-[#0B0B0B] text-[#0B0B0B] hover:text-[#F5DF19] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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
              <label htmlFor="job-title" className="block text-xs font-bold text-[#0B0B0B] mb-1.5">
                Job Title
              </label>
              <input
                id="job-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.JOB_TITLE_MAX}
                placeholder="e.g. Senior Frontend Engineer"
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#0B0B0B] rounded-xl text-[#0B0B0B] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20"
              />
            </div>

            <div>
              <label htmlFor="job-company" className="block text-xs font-bold text-[#0B0B0B] mb-1.5">
                Company Name
              </label>
              <input
                id="job-company"
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.COMPANY_MAX}
                placeholder="e.g. Northstar Systems"
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#0B0B0B] rounded-xl text-[#0B0B0B] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="job-experience" className="block text-xs font-bold text-[#0B0B0B] mb-1.5">
                Minimum Experience (years)
              </label>
              <input
                id="job-experience"
                type="number"
                required
                min={BLUEPRINT_LIMITS.MIN_EXPERIENCE_MIN}
                max={BLUEPRINT_LIMITS.MIN_EXPERIENCE_MAX}
                step="1"
                value={minExperience}
                onChange={(e) => setMinExperience(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#0B0B0B] rounded-xl text-[#0B0B0B] focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="job-skills" className="block text-xs font-bold text-[#0B0B0B] mb-1.5">
                Required Skills (comma-separated tags)
              </label>
              <input
                id="job-skills"
                type="text"
                required
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                placeholder="React, TypeScript, Node.js, PostgreSQL, AWS"
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#0B0B0B] rounded-xl text-[#0B0B0B] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20"
              />
            </div>
          </div>

          {parsedSkills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {parsedSkills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center px-2.5 py-0.5 text-xs font-bold bg-[#F5DF19] text-[#0B0B0B] border border-[#0B0B0B] rounded-full"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}

          <div>
            <label htmlFor="job-interview-link" className="block text-xs font-bold text-[#0B0B0B] mb-1.5">
              Interview Scheduling Link (optional — e.g., Google Meet or Calendly)
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="job-interview-link"
                type="url"
                value={interviewLink}
                onChange={(e) => setInterviewLink(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.INTERVIEW_LINK_MAX}
                placeholder="https://cal.com/your-team/technical-interview or https://meet.google.com/..."
                className="w-full pl-10 pr-3.5 py-2 text-sm bg-white border border-[#0B0B0B] rounded-xl text-[#0B0B0B] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20"
              />
            </div>
            <p className="mt-1 text-xs text-neutral-600">
              Automatically unlocked inside a candidate&apos;s My Applications card once you move their stage to Interview.
            </p>
          </div>

          <div>
            <label htmlFor="job-description" className="block text-xs font-bold text-[#0B0B0B] mb-1.5">
              Job Description
            </label>
            <textarea
              id="job-description"
              required
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
              placeholder="Describe the role scope, architecture responsibilities, tech stack, and engineering bar..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#0B0B0B] rounded-xl text-[#0B0B0B] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20 leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#0B0B0B]">
            <button
              type="button"
              onClick={onClose}
              className="btn-brutal-outline px-4 py-2 text-xs font-bold rounded-full whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-brutal-primary px-5 py-2 text-xs font-bold rounded-full disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? 'Publishing...' : 'Publish Job'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
