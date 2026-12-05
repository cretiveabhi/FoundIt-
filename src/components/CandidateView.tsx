import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  ExternalLink,
  MessageSquare,
  Minus,
  Search,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  formatTimestamp,
  getStatusBadgeClasses,
  isSafeHttpsUrl,
  type Application,
  type CandidateTab,
  type Job,
} from '../types';
import { ApplyModal } from './ApplyModal';
import { HeroSection } from './HeroSection';
import { HowItWorksSection } from './HowItWorksSection';
import { MatchScoreGauge } from './MatchScoreGauge';
import { MessageThread } from './MessageThread';
import { TiltJobCard } from './TiltJobCard';

interface CandidateViewProps {
  currentUser: User;
  openJobs: Job[];
  myApplications: Application[];
  loading: boolean;
  activeTab: CandidateTab;
  onTabChange: (tab: CandidateTab) => void;
}

export function CandidateView({
  currentUser,
  openJobs,
  myApplications,
  loading,
  activeTab,
  onTabChange,
}: CandidateViewProps) {
  const [jobQuery, setJobQuery] = useState('');
  const [applyingJob, setApplyingJob] = useState<Job | null>(null);
  const [emailInput, setEmailInput] = useState(currentUser.email ?? '');
  const [lookupEmail, setLookupEmail] = useState(currentUser.email ?? '');
  const [expandedMessages, setExpandedMessages] = useState<Record<string, boolean>>({});

  const jobsById = useMemo(() => {
    const map: Record<string, Job> = {};
    for (const j of openJobs) {
      map[j.id] = j;
    }
    return map;
  }, [openJobs]);

  const filteredJobs = useMemo(() => {
    const q = jobQuery.trim().toLowerCase();
    if (!q) return openJobs;
    return openJobs.filter(
      (job) =>
        job.title.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        job.description.toLowerCase().includes(q) ||
        job.requiredSkills.some((s) => s.toLowerCase().includes(q))
    );
  }, [openJobs, jobQuery]);

  const knownEmails = useMemo(() => {
    const set = new Set<string>();
    if (currentUser.email) set.add(currentUser.email.toLowerCase());
    for (const app of myApplications) {
      if (app.candidateEmailLower) set.add(app.candidateEmailLower);
    }
    return Array.from(set);
  }, [currentUser.email, myApplications]);

  const matchedApplications = useMemo(() => {
    const normalized = lookupEmail.trim().toLowerCase();
    if (!normalized) return [];
    return myApplications
      .filter((app) => app.candidateEmailLower === normalized)
      .sort((a, b) => {
        const aMs = a.createdAt ? a.createdAt.toMillis() : Date.now();
        const bMs = b.createdAt ? b.createdAt.toMillis() : Date.now();
        return bMs - aMs;
      });
  }, [myApplications, lookupEmail]);

  const appliedJobIds = useMemo(
    () => new Set(myApplications.map((a) => a.jobId)),
    [myApplications]
  );

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupEmail(emailInput.trim());
  };

  const scrollToWorkspace = () => {
    onTabChange('jobs');
    setTimeout(() => {
      document.getElementById('candidate-workspace')?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  return (
    <div className="bg-[#F4F4F0]">
      {/* Layered Kinetic Yellow Hero + Editorial 3-Step Strip on Open Jobs */}
      {activeTab === 'jobs' && (
        <>
          <HeroSection
            isSignedIn
            openJobCount={openJobs.length}
            onPrimaryAction={scrollToWorkspace}
            onScrollDown={scrollToWorkspace}
          />
          <HowItWorksSection />
        </>
      )}

      {/* Editorial Job Board & My Applications */}
      <section
        id="candidate-workspace"
        className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8"
      >
        {/* Editorial Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#0B0B0B]">
          <div>
            <span className="font-mono text-xs font-bold uppercase tracking-tight text-[#0B0B0B] block mb-1.5">
              {activeTab === 'jobs' ? 'Editorial Job Board' : 'Candidate Tracker'}
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B0B0B] tracking-tight">
              {activeTab === 'jobs' ? 'Open Engineering Roles' : 'My Applications'}
            </h2>
            <p className="text-sm text-neutral-700 mt-1.5 max-w-2xl">
              {activeTab === 'jobs'
                ? 'Apply with a PDF or pasted resume for an instant AI match score, intelligent skill gap breakdown, and direct recruiter connection.'
                : 'Enter your email address to track your current pipeline stage, AI Match Score, unlocked interview links, and recruiter messages.'}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => onTabChange('jobs')}
              className={`nav-pill px-4 py-1.5 text-xs font-bold rounded-full whitespace-nowrap ${
                activeTab === 'jobs' ? 'nav-pill-active' : 'bg-white'
              }`}
            >
              Open Jobs ({openJobs.length})
            </button>
            <button
              type="button"
              onClick={() => onTabChange('applications')}
              className={`nav-pill px-4 py-1.5 text-xs font-bold rounded-full whitespace-nowrap ${
                activeTab === 'applications' ? 'nav-pill-active' : 'bg-white'
              }`}
            >
              My Applications ({myApplications.length})
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'jobs' ? (
            <motion.div
              key="jobs-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
              className="space-y-6"
            >
              {/* Search Bar */}
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[#0B0B0B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={jobQuery}
                  onChange={(e) => setJobQuery(e.target.value)}
                  placeholder="Search roles, companies, or skills..."
                  className="w-full pl-11 pr-4 py-2.5 text-sm bg-white border border-[#0B0B0B] rounded-full text-[#0B0B0B] placeholder:text-neutral-500 shadow-[3px_3px_0px_#0B0B0B] focus:outline-none focus:ring-2 focus:ring-[#0B0B0B]/20"
                />
              </div>

              {loading ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {[1, 2].map((i) => (
                    <div key={i} className="brutal-card rounded-2xl p-6 space-y-3">
                      <div className="h-5 bg-neutral-200 rounded animate-pulse w-2/3" />
                      <div className="h-3 bg-neutral-100 rounded animate-pulse w-1/3" />
                      <div className="h-16 bg-neutral-100 rounded animate-pulse w-full" />
                    </div>
                  ))}
                </div>
              ) : filteredJobs.length === 0 ? (
                <div className="brutal-card rounded-2xl p-12 text-center">
                  <h3 className="text-lg font-extrabold text-[#0B0B0B]">No open roles found</h3>
                  <p className="text-sm text-neutral-700 mt-1.5">
                    {openJobs.length === 0
                      ? 'No jobs are currently posted. Switch to Recruiter View to publish a role.'
                      : 'Try adjusting your search query to browse other open positions.'}
                  </p>
                </div>
              ) : (
                <motion.div layout className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <AnimatePresence mode="popLayout">
                    {filteredJobs.map((job, idx) => {
                      const alreadyApplied = appliedJobIds.has(job.id);
                      return (
                        <TiltJobCard
                          key={job.id}
                          index={idx}
                          className="p-6 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0 font-bold text-[#0B0B0B]">
                                <span className="truncate">{job.company}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums whitespace-nowrap">
                                  {job.minExperience}+ yrs exp
                                </span>
                              </div>
                              {alreadyApplied && (
                                <span className="px-2.5 py-0.5 rounded-full border border-[#0B0B0B] bg-[#BBF7D0] text-[#052E16] text-[11px] font-bold whitespace-nowrap shrink-0">
                                  Applied
                                </span>
                              )}
                            </div>

                            <h3 className="text-2xl font-extrabold text-[#0B0B0B] tracking-tight mt-2">
                              {job.title}
                            </h3>

                            <p className="text-sm text-neutral-700 mt-3 leading-relaxed line-clamp-4">
                              {job.description}
                            </p>

                            {/* Pill-Shaped Skill Tags */}
                            <div className="mt-4 pt-4 border-t border-[#0B0B0B]/15 flex flex-wrap gap-1.5">
                              {job.requiredSkills.map((skill) => (
                                <span
                                  key={skill}
                                  className="inline-flex items-center px-3 py-0.5 text-xs font-bold rounded-full border border-[#0B0B0B] bg-[#F4F4F0] text-[#0B0B0B]"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="mt-6 pt-4 border-t border-[#0B0B0B] flex items-center justify-between gap-3">
                            <span className="text-xs text-neutral-600 font-mono tabular-nums">
                              Posted {formatTimestamp(job.createdAt)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setApplyingJob(job)}
                              className="btn-brutal-yellow inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold rounded-full whitespace-nowrap shrink-0"
                            >
                              Apply Now
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </TiltJobCard>
                      );
                    })}
                  </AnimatePresence>
                </motion.div>
              )}
            </motion.div>
          ) : (
            /* My Applications Tab */
            <motion.div
              key="applications-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
              className="space-y-6"
            >
              <div className="brutal-card rounded-2xl p-5">
                <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="lookup-email"
                      className="block text-xs font-bold text-[#0B0B0B] mb-1.5"
                    >
                      Look up your applications by email address
                    </label>
                    <input
                      id="lookup-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="Enter the email address used on your application..."
                      className="w-full px-4 py-2.5 text-sm bg-[#F4F4F0] border border-[#0B0B0B] rounded-full text-[#0B0B0B] placeholder:text-neutral-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B0B0B]/20"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="btn-brutal-primary w-full sm:w-auto px-6 py-2.5 text-xs font-extrabold rounded-full whitespace-nowrap"
                    >
                      View Applications
                    </button>
                  </div>
                </form>

                {knownEmails.length > 1 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-neutral-700">
                    <span className="font-semibold">Quick switch:</span>
                    {knownEmails.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          setEmailInput(em);
                          setLookupEmail(em);
                        }}
                        className={`px-2.5 py-0.5 rounded-full border border-[#0B0B0B] transition-colors ${
                          lookupEmail.trim().toLowerCase() === em
                            ? 'bg-[#F5DF19] font-bold text-[#0B0B0B]'
                            : 'bg-white text-neutral-700 hover:bg-[#0B0B0B] hover:text-[#F5DF19]'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {matchedApplications.length === 0 ? (
                <div className="brutal-card rounded-2xl p-12 text-center">
                  <h3 className="text-lg font-extrabold text-[#0B0B0B]">
                    No applications found for {lookupEmail || 'this email'}
                  </h3>
                  <p className="text-sm text-neutral-700 mt-1.5 max-w-md mx-auto">
                    Apply to an open engineering job using this email address to track your stage, AI Match Score, unlocked interview link, and messages here.
                  </p>
                  <button
                    type="button"
                    onClick={() => onTabChange('jobs')}
                    className="btn-brutal-yellow mt-5 px-5 py-2.5 text-xs font-extrabold rounded-full whitespace-nowrap"
                  >
                    Browse Open Jobs
                  </button>
                </div>
              ) : (
                <motion.div layout className="space-y-5">
                  <AnimatePresence mode="popLayout">
                    {matchedApplications.map((app) => {
                      const liveJob = jobsById[app.jobId];
                      const resolvedInterviewLink = liveJob?.interviewLink || app.interviewLink;
                      const interviewUnlocked =
                        app.status === 'Interview' && isSafeHttpsUrl(resolvedInterviewLink);
                      const messagesOpen = Boolean(expandedMessages[app.id]);

                      return (
                        <motion.article
                          key={app.id}
                          layout
                          initial={{ opacity: 0, y: 16 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -12 }}
                          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                          className="brutal-card brutal-card-hover rounded-2xl p-6"
                        >
                          <div className="flex flex-col sm:flex-row gap-6">
                            <MatchScoreGauge score={app.matchScore} />

                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <h3 className="text-xl font-extrabold text-[#0B0B0B] tracking-tight">
                                  {app.jobTitle}
                                </h3>
                                <span
                                  className={`inline-flex items-center px-3 py-0.5 text-xs font-extrabold border rounded-full whitespace-nowrap ${getStatusBadgeClasses(
                                    app.status
                                  )}`}
                                >
                                  {app.status}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600 mt-1">
                                <span className="font-bold text-[#0B0B0B]">{app.company}</span>
                                <span aria-hidden="true">·</span>
                                <span>{app.candidateEmail}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  Submitted {formatTimestamp(app.createdAt)}
                                </span>
                              </div>

                              {/* Automatic Interview Link Unlock */}
                              {interviewUnlocked && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.98 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  className="mt-4 p-4 bg-[#F5DF19] border border-[#0B0B0B] shadow-[3px_3px_0px_#0B0B0B] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                                >
                                  <div className="flex items-start gap-3">
                                    <CalendarCheck className="w-5 h-5 text-[#0B0B0B] shrink-0 mt-0.5" />
                                    <div>
                                      <h4 className="text-sm font-extrabold text-[#0B0B0B]">
                                        Interview Stage Unlocked
                                      </h4>
                                      <p className="text-xs text-[#0B0B0B]/85 mt-0.5">
                                        {app.company} moved you to Interview. Use the link below to join or book your session.
                                      </p>
                                    </div>
                                  </div>
                                  <a
                                    href={resolvedInterviewLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn-brutal-primary inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-extrabold rounded-full whitespace-nowrap shrink-0"
                                  >
                                    Join / Book Your Interview
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </motion.div>
                              )}

                              <p className="mt-3 text-sm text-neutral-800 leading-relaxed">
                                {app.summary}
                              </p>

                              {/* Pill-Shaped Matched (Green) & Missing (Red) Skills */}
                              <div className="mt-4 flex flex-wrap gap-1.5">
                                {app.matchedSkills.map((skill) => (
                                  <span
                                    key={`m-${skill}`}
                                    className="inline-flex items-center gap-1 px-3 py-0.5 text-xs font-bold bg-[#BBF7D0] text-[#052E16] border border-[#0B0B0B] rounded-full"
                                  >
                                    <Check className="w-3 h-3 shrink-0" />
                                    {skill}
                                  </span>
                                ))}
                                {app.missingSkills.map((skill) => (
                                  <span
                                    key={`g-${skill}`}
                                    className="inline-flex items-center gap-1 px-3 py-0.5 text-xs font-bold bg-[#FECDD3] text-[#4C0519] border border-[#0B0B0B] rounded-full"
                                  >
                                    <Minus className="w-3 h-3 shrink-0" />
                                    {skill}
                                  </span>
                                ))}
                              </div>

                              {/* Direct Message Thread Toggle */}
                              <div className="mt-4 pt-3 border-t border-[#0B0B0B]/15">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedMessages((prev) => ({
                                      ...prev,
                                      [app.id]: !prev[app.id],
                                    }))
                                  }
                                  className="nav-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full whitespace-nowrap"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  {messagesOpen ? 'Hide Messages' : 'Messages with Recruiter'}
                                </button>
                              </div>

                              {messagesOpen && (
                                <MessageThread
                                  application={app}
                                  viewerRole="candidate"
                                  currentUser={currentUser}
                                />
                              )}
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </AnimatePresence>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <AnimatePresence>
        {applyingJob && (
          <ApplyModal
            job={applyingJob}
            currentUser={currentUser}
            onClose={() => setApplyingJob(null)}
            onSubmitted={(submittedEmail) => {
              setEmailInput(submittedEmail);
              setLookupEmail(submittedEmail);
              onTabChange('applications');
              setTimeout(() => {
                document.getElementById('candidate-workspace')?.scrollIntoView({ behavior: 'smooth' });
              }, 80);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
