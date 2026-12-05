import { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Mail,
  MessageSquare,
  Minus,
  Plus,
  Search,
  Video,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  APPLICATION_STATUSES,
  BLUEPRINT_LIMITS,
  formatTimestamp,
  getStatusBadgeClasses,
  isSafeHttpsUrl,
  type Application,
  type ApplicationStatus,
  type Job,
} from '../types';
import { AnimatedCounter } from './AnimatedCounter';
import { MatchScoreGauge } from './MatchScoreGauge';
import { MessageThread } from './MessageThread';
import { PostJobModal } from './PostJobModal';

interface RecruiterViewProps {
  currentUser: User;
  jobs: Job[];
  applications: Application[];
  loading: boolean;
  onSwitchToCandidate: () => void;
}

export function RecruiterView({
  currentUser,
  jobs,
  applications,
  loading,
  onSwitchToCandidate,
}: RecruiterViewProps) {
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [showPostModal, setShowPostModal] = useState(false);
  const [jobSearch, setJobSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<ApplicationStatus | 'All'>('All');
  const [candidateSearch, setCandidateSearch] = useState('');
  const [expandedQuestions, setExpandedQuestions] = useState<Record<string, boolean>>({});
  const [expandedMessages, setExpandedMessages] = useState<Record<string, boolean>>({});
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [editingLinkJobId, setEditingLinkJobId] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState('');
  const [savingLink, setSavingLink] = useState(false);
  const [copiedAppId, setCopiedAppId] = useState<string | null>(null);

  const globalKpis = useMemo(() => {
    const totalJobs = jobs.length;
    const totalApplicants = applications.length;
    const avgMatchScore =
      totalApplicants > 0
        ? Math.round(
            applications.reduce((sum, a) => sum + a.matchScore, 0) / totalApplicants
          )
        : 0;
    const shortlisted = applications.filter(
      (a) => a.status === 'Shortlisted' || a.status === 'Interview' || a.status === 'Hired'
    ).length;
    return { totalJobs, totalApplicants, avgMatchScore, shortlisted };
  }, [jobs, applications]);

  const filteredJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter(
      (job) =>
        job.title.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        job.requiredSkills.some((s) => s.toLowerCase().includes(q))
    );
  }, [jobs, jobSearch]);

  const activeJobId = useMemo(() => {
    if (selectedJobId && jobs.some((j) => j.id === selectedJobId)) {
      return selectedJobId;
    }
    return jobs[0]?.id ?? null;
  }, [selectedJobId, jobs]);

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === activeJobId) ?? null,
    [jobs, activeJobId]
  );

  const applicantCountByJob = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const app of applications) {
      counts[app.jobId] = (counts[app.jobId] ?? 0) + 1;
    }
    return counts;
  }, [applications]);

  const jobApplications = useMemo(() => {
    if (!activeJobId) return [];
    return applications
      .filter((a) => a.jobId === activeJobId)
      .sort((a, b) => b.matchScore - a.matchScore);
  }, [applications, activeJobId]);

  const filteredApplications = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    return jobApplications.filter((app) => {
      if (stageFilter !== 'All' && app.status !== stageFilter) return false;
      if (!q) return true;
      return (
        app.candidateName.toLowerCase().includes(q) ||
        app.candidateEmail.toLowerCase().includes(q) ||
        app.matchedSkills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [jobApplications, stageFilter, candidateSearch]);

  const handleStageChange = async (app: Application, nextStatus: ApplicationStatus) => {
    if (app.status === nextStatus) return;
    setUpdatingStatusId(app.id);
    setStatusError(null);
    const path = `applications/${app.id}`;
    try {
      await updateDoc(doc(db, 'applications', app.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setStatusError(
        'Could not update candidate stage. Note that Hired/Rejected stages are locked for non-admin accounts.'
      );
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch {
        // logged by handleFirestoreError
      }
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleSaveInterviewLink = async (job: Job) => {
    const trimmed = linkDraft.trim();
    if (trimmed && !BLUEPRINT_LIMITS.INTERVIEW_LINK_PATTERN.test(trimmed)) {
      setStatusError('Interview link must start with https://');
      return;
    }
    setSavingLink(true);
    setStatusError(null);
    try {
      await updateDoc(doc(db, 'jobs', job.id), {
        interviewLink: trimmed,
        updatedAt: serverTimestamp(),
      });
      setEditingLinkJobId(null);
    } catch (err) {
      setStatusError('Could not save interview scheduling link.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `jobs/${job.id}`);
      } catch {
        // logged by handleFirestoreError
      }
    } finally {
      setSavingLink(false);
    }
  };

  const buildCandidateEmailDraft = (app: Application, job: Job) => {
    const to = app.candidateEmail;
    const subject = `Regarding your application for ${job.title} at ${job.company}`;
    const interviewLine =
      app.status === 'Interview' && isSafeHttpsUrl(job.interviewLink)
        ? `\n\nYou can schedule or join your interview here: ${job.interviewLink}`
        : '';
    const body = `Hi ${app.candidateName},\n\nThank you for applying to the ${job.title} position at ${job.company}. We reviewed your profile and would love to follow up on next steps.${interviewLine}\n\nBest regards,\n${currentUser.displayName || `${job.company} Recruiting Team`}`;
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      to
    )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const clipboardText = `To: ${to}\nSubject: ${subject}\n\n${body}`;
    return { to, subject, body, gmailUrl, clipboardText };
  };

  const handleCopyEmail = async (app: Application, job: Job) => {
    const { clipboardText } = buildCandidateEmailDraft(app, job);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(clipboardText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = clipboardText;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedAppId(app.id);
      window.setTimeout(() => {
        setCopiedAppId((current) => (current === app.id ? null : current));
      }, 2000);
    } catch {
      setStatusError('Could not copy email draft to clipboard.');
    }
  };

  const kpiCards = [
    {
      label: 'Total Jobs',
      value: globalKpis.totalJobs,
      suffix: '',
      hint: 'Active open roles',
      highlight: false,
    },
    {
      label: 'Total Applicants',
      value: globalKpis.totalApplicants,
      suffix: '',
      hint: 'Intelligent skill matching',
      highlight: false,
    },
    {
      label: 'Average Match Score',
      value: globalKpis.avgMatchScore,
      suffix: '%',
      hint: 'Across all submissions',
      highlight: true,
    },
    {
      label: 'Shortlisted',
      value: globalKpis.shortlisted,
      suffix: '',
      hint: 'Shortlisted, Interview & Hired',
      highlight: false,
    },
  ];

  return (
    <div className="bg-[#F4F4F0] min-h-[calc(100vh-4rem)]">
      {/* Electric Yellow Recruiter Banner Header */}
      <div className="bg-[#F5DF19] border-b border-[#0B0B0B]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="font-mono text-xs font-bold uppercase tracking-tight text-[#0B0B0B] block mb-1">
              Recruiter Command Center
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#0B0B0B] tracking-tight">
              Hiring Pipelines &amp; Match Intelligence
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setShowPostModal(true)}
            className="btn-brutal-primary inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-extrabold rounded-full whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Post New Job
          </button>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
        {/* Animated Editorial KPI Counter Bento Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {kpiCards.map((card, idx) => (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{
                duration: 0.4,
                delay: idx * 0.06,
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`${
                card.highlight ? 'brutal-card-yellow' : 'brutal-card'
              } brutal-card-hover rounded-2xl p-5`}
            >
              <div className="text-xs font-bold text-[#0B0B0B] uppercase tracking-tight">
                {card.label}
              </div>
              <div className="text-4xl font-extrabold text-[#0B0B0B] mt-2 leading-none">
                <AnimatedCounter value={card.value} suffix={card.suffix} />
              </div>
              <div className="text-xs text-neutral-700 mt-2">{card.hint}</div>
            </motion.div>
          ))}
        </div>

        {/* Master-Detail Pipeline Workspace */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Left Sidebar: Posted Jobs */}
          <aside className="w-full lg:w-[340px] shrink-0 brutal-card rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#0B0B0B] bg-[#F4F4F0] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0B0B0B]">Posted Jobs</h2>
                <p className="text-xs text-neutral-600 font-mono tabular-nums mt-0.5">
                  {jobs.length} active {jobs.length === 1 ? 'role' : 'roles'}
                </p>
              </div>
            </div>

            <div className="p-3 border-b border-[#0B0B0B] bg-white">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#0B0B0B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={jobSearch}
                  onChange={(e) => setJobSearch(e.target.value)}
                  placeholder="Filter roles or skills..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F4F4F0] border border-[#0B0B0B] rounded-full text-[#0B0B0B] placeholder:text-neutral-500 focus:outline-none focus:bg-white"
                />
              </div>
            </div>

            <div className="divide-y divide-[#0B0B0B] max-h-[calc(100vh-280px)] overflow-y-auto">
              {loading ? (
                <div className="p-4 space-y-3">
                  {[1, 2].map((i) => (
                    <div key={i} className="space-y-2 py-2">
                      <div className="h-4 bg-neutral-200 rounded animate-pulse w-3/4" />
                      <div className="h-3 bg-neutral-100 rounded animate-pulse w-1/2" />
                    </div>
                  ))}
                </div>
              ) : filteredJobs.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-sm text-neutral-700 mb-3">
                    {jobs.length === 0 ? 'No jobs posted yet.' : 'No matching jobs found.'}
                  </p>
                  {jobs.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setShowPostModal(true)}
                      className="btn-brutal-yellow px-4 py-2 text-xs font-extrabold rounded-full whitespace-nowrap"
                    >
                      Post First Job
                    </button>
                  )}
                </div>
              ) : (
                filteredJobs.map((job) => {
                  const isSelected = job.id === activeJobId;
                  const count = applicantCountByJob[job.id] ?? 0;
                  return (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => {
                        setSelectedJobId(job.id);
                        setStageFilter('All');
                        setCandidateSearch('');
                      }}
                      className={`w-full text-left p-4 transition-colors block ${
                        isSelected ? 'bg-[#F5DF19]' : 'bg-white hover:bg-[#F4F4F0]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-extrabold leading-snug text-[#0B0B0B]">
                          {job.title}
                        </h3>
                        <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-full border border-[#0B0B0B] bg-white font-mono tabular-nums text-xs font-bold text-[#0B0B0B] shrink-0">
                          {count}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-neutral-700 mt-1 font-medium">
                        <span className="truncate">{job.company}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums whitespace-nowrap">
                          {job.minExperience}+ yrs
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 mt-2 truncate">
                        {job.requiredSkills.slice(0, 4).join(' · ')}
                        {job.requiredSkills.length > 4
                          ? ` · +${job.requiredSkills.length - 4}`
                          : ''}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Panel: Candidate Pipeline */}
          <section className="flex-1 min-w-0 w-full space-y-5">
            {!activeJob ? (
              <div className="brutal-card rounded-2xl p-12 text-center">
                <h2 className="text-xl font-extrabold text-[#0B0B0B]">Select or Post a Job</h2>
                <p className="text-sm text-neutral-700 mt-2 max-w-md mx-auto">
                  Choose a job posting from the left panel to review ranked candidates, or post a new opening.
                </p>
                <button
                  type="button"
                  onClick={() => setShowPostModal(true)}
                  className="btn-brutal-yellow mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold rounded-full whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Post New Job
                </button>
              </div>
            ) : (
              <>
                {/* Selected Job Editorial Summary */}
                <motion.div
                  key={`job-header-${activeJob.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="brutal-card rounded-2xl p-6"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600 mb-1">
                        <span className="font-extrabold text-[#0B0B0B]">{activeJob.company}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-semibold">
                          {activeJob.minExperience}+ yrs experience
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Posted {formatTimestamp(activeJob.createdAt)}</span>
                      </div>
                      <h2 className="text-2xl font-extrabold text-[#0B0B0B] tracking-tight">
                        {activeJob.title}
                      </h2>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {activeJob.requiredSkills.map((skill) => (
                          <span
                            key={skill}
                            className="inline-flex items-center px-2.5 py-0.5 text-xs font-bold rounded-full border border-[#0B0B0B] bg-[#F4F4F0] text-[#0B0B0B]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Interview Link Display / Quick Edit */}
                    <div className="shrink-0">
                      {editingLinkJobId === activeJob.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="url"
                            value={linkDraft}
                            onChange={(e) => setLinkDraft(e.target.value)}
                            placeholder="https://cal.com/..."
                            className="w-52 px-3 py-1.5 text-xs bg-white border border-[#0B0B0B] rounded-full text-[#0B0B0B] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingLink}
                            onClick={() => handleSaveInterviewLink(activeJob)}
                            className="btn-brutal-primary px-3.5 py-1.5 text-xs font-bold rounded-full whitespace-nowrap"
                          >
                            {savingLink ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLinkJobId(null)}
                            className="px-2.5 py-1.5 text-xs font-bold text-neutral-600 hover:text-[#0B0B0B]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs">
                          <Video className="w-3.5 h-3.5 text-[#0B0B0B] shrink-0" />
                          {isSafeHttpsUrl(activeJob.interviewLink) ? (
                            <a
                              href={activeJob.interviewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#0B0B0B] underline truncate max-w-[200px]"
                              title={activeJob.interviewLink}
                            >
                              Interview link active
                            </a>
                          ) : (
                            <span className="text-neutral-600">No interview link</span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLinkJobId(activeJob.id);
                              setLinkDraft(activeJob.interviewLink || '');
                            }}
                            className="nav-pill px-2.5 py-0.5 text-[11px] font-bold rounded-full whitespace-nowrap"
                          >
                            {activeJob.interviewLink ? 'Edit' : 'Add link'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>

                {/* Filter Pills & Candidate Search */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    {(['All', ...APPLICATION_STATUSES] as const).map((stage) => {
                      const active = stageFilter === stage;
                      return (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => setStageFilter(stage)}
                          className={`nav-pill px-3.5 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 ${
                            active ? 'nav-pill-active' : 'bg-white'
                          }`}
                        >
                          {stage}
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative sm:w-64">
                    <Search className="w-3.5 h-3.5 text-[#0B0B0B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={candidateSearch}
                      onChange={(e) => setCandidateSearch(e.target.value)}
                      placeholder="Search candidates or skills..."
                      className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#0B0B0B] rounded-full text-[#0B0B0B] placeholder:text-neutral-500 focus:outline-none"
                    />
                  </div>
                </div>

                {statusError && (
                  <div
                    className="p-3 text-sm font-semibold text-[#4C0519] bg-[#FECDD3] border border-[#0B0B0B] rounded-xl"
                    role="alert"
                  >
                    {statusError}
                  </div>
                )}

                {/* Candidate Pipeline Cards (Sorted Highest -> Lowest Match Score) */}
                {filteredApplications.length === 0 ? (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="brutal-card rounded-2xl p-10 text-center"
                  >
                    <h3 className="text-lg font-extrabold text-[#0B0B0B]">
                      {jobApplications.length === 0
                        ? 'No applicants in this pipeline yet'
                        : 'No candidates match the current filter'}
                    </h3>
                    <p className="text-sm text-neutral-700 mt-1.5 max-w-md mx-auto">
                      {jobApplications.length === 0
                        ? 'Switch to Candidate View to apply with a PDF or pasted resume and watch AI Resume Analysis rank candidates here.'
                        : 'Try clearing the stage filter or search query to view all applicants for this role.'}
                    </p>
                    {jobApplications.length === 0 && (
                      <button
                        type="button"
                        onClick={onSwitchToCandidate}
                        className="btn-brutal-yellow mt-5 px-5 py-2.5 text-xs font-extrabold rounded-full whitespace-nowrap"
                      >
                        Test Application in Candidate View
                      </button>
                    )}
                  </motion.div>
                ) : (
                  <motion.div layout className="space-y-5">
                    <AnimatePresence mode="popLayout">
                      {filteredApplications.map((app) => {
                        const questionsOpen = Boolean(expandedQuestions[app.id]);
                        const messagesOpen = Boolean(expandedMessages[app.id]);

                        return (
                          <motion.article
                            key={`${activeJob.id}-${app.id}`}
                            layout
                            initial={{ opacity: 0, y: 18, scale: 0.985 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -12, scale: 0.98 }}
                            transition={{
                              type: 'spring',
                              stiffness: 320,
                              damping: 28,
                            }}
                            className="brutal-card brutal-card-hover rounded-2xl p-6"
                          >
                            <div className="flex flex-col sm:flex-row gap-6">
                              {/* Oversized Bold Match Score Ring */}
                              <MatchScoreGauge score={app.matchScore} />

                              {/* Candidate Core Details */}
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2.5">
                                      <h3 className="text-xl font-extrabold text-[#0B0B0B] tracking-tight">
                                        {app.candidateName}
                                      </h3>
                                      <motion.span
                                        key={`${app.id}-${app.status}`}
                                        initial={{ scale: 0.88, opacity: 0.6 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                                        className={`inline-flex items-center px-3 py-0.5 text-xs font-extrabold border rounded-full whitespace-nowrap ${getStatusBadgeClasses(
                                          app.status
                                        )}`}
                                      >
                                        {app.status}
                                      </motion.span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600 mt-1">
                                      <span className="font-medium text-[#0B0B0B]">
                                        {app.candidateEmail}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {app.resumeSource === 'pdf'
                                          ? `PDF: ${app.resumeFileName || 'resume.pdf'}`
                                          : 'Pasted Resume'}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">
                                        Applied {formatTimestamp(app.createdAt)}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Stage Dropdown + One-Click Email Candidate Pill */}
                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <label htmlFor={`stage-${app.id}`} className="sr-only">
                                      Pipeline Stage for {app.candidateName}
                                    </label>
                                    <select
                                      id={`stage-${app.id}`}
                                      value={app.status}
                                      disabled={updatingStatusId === app.id}
                                      onChange={(e) =>
                                        handleStageChange(
                                          app,
                                          e.target.value as ApplicationStatus
                                        )
                                      }
                                      className="px-3.5 py-1.5 text-xs font-bold bg-[#F4F4F0] border border-[#0B0B0B] rounded-full text-[#0B0B0B] focus:outline-none focus:bg-white disabled:opacity-50"
                                    >
                                      {APPLICATION_STATUSES.map((status) => (
                                        <option key={status} value={status}>
                                          Stage: {status}
                                        </option>
                                      ))}
                                    </select>

                                    <a
                                      href={buildCandidateEmailDraft(app, activeJob).gmailUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn-brutal-yellow inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold rounded-full whitespace-nowrap shrink-0"
                                    >
                                      <Mail className="w-3.5 h-3.5" />
                                      Email Candidate
                                    </a>

                                    <button
                                      type="button"
                                      onClick={() => void handleCopyEmail(app, activeJob)}
                                      title="Copy pre-written email invite"
                                      className="nav-pill inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-full bg-white whitespace-nowrap shrink-0"
                                    >
                                      {copiedAppId === app.id ? (
                                        <>
                                          <Check className="w-3.5 h-3.5" />
                                          Copied!
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3.5 h-3.5" />
                                          Copy Email
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {app.status === 'Interview' &&
                                  isSafeHttpsUrl(activeJob.interviewLink) && (
                                    <motion.div
                                      initial={{ opacity: 0, y: 6 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      className="mt-3 flex items-center justify-between gap-3 px-4 py-2.5 bg-[#F5DF19] border border-[#0B0B0B] rounded-xl text-xs font-semibold text-[#0B0B0B]"
                                    >
                                      <span>
                                        Interview scheduling link is unlocked for this candidate in their My Applications view.
                                      </span>
                                      <a
                                        href={activeJob.interviewLink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-extrabold underline whitespace-nowrap shrink-0"
                                      >
                                        Open link
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    </motion.div>
                                  )}

                                {/* 2-Sentence Recruiter Summary */}
                                <p className="mt-3 text-sm text-neutral-800 leading-relaxed">
                                  {app.summary}
                                </p>

                                {/* Pill-Shaped Matched (Green) & Missing (Red) Skills */}
                                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <div>
                                    <div className="text-xs font-bold text-[#0B0B0B] mb-2">
                                      Matched Skills ({app.matchedSkills.length})
                                    </div>
                                    {app.matchedSkills.length === 0 ? (
                                      <span className="text-xs text-neutral-500">
                                        None identified
                                      </span>
                                    ) : (
                                      <div className="flex flex-wrap gap-1.5">
                                        {app.matchedSkills.map((skill) => (
                                          <span
                                            key={skill}
                                            className="inline-flex items-center gap-1 px-3 py-0.5 text-xs font-bold bg-[#BBF7D0] text-[#052E16] border border-[#0B0B0B] rounded-full"
                                          >
                                            <Check className="w-3 h-3 shrink-0" />
                                            {skill}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  <div>
                                    <div className="text-xs font-bold text-[#0B0B0B] mb-2">
                                      Missing Skills ({app.missingSkills.length})
                                    </div>
                                    {app.missingSkills.length === 0 ? (
                                      <span className="text-xs text-emerald-800 font-bold">
                                        No key skill gaps detected
                                      </span>
                                    ) : (
                                      <div className="flex flex-wrap gap-1.5">
                                        {app.missingSkills.map((skill) => (
                                          <span
                                            key={skill}
                                            className="inline-flex items-center gap-1 px-3 py-0.5 text-xs font-bold bg-[#FECDD3] text-[#4C0519] border border-[#0B0B0B] rounded-full"
                                          >
                                            <Minus className="w-3 h-3 shrink-0" />
                                            {skill}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Action Row: Interview Questions & Messages Toggles */}
                                <div className="mt-4 pt-3 border-t border-[#0B0B0B]/15 flex flex-wrap items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedQuestions((prev) => ({
                                        ...prev,
                                        [app.id]: !prev[app.id],
                                      }))
                                    }
                                    className="nav-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full bg-white whitespace-nowrap"
                                  >
                                    {questionsOpen ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                    Interview Questions ({app.suggestedQuestions.length})
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedMessages((prev) => ({
                                        ...prev,
                                        [app.id]: !prev[app.id],
                                      }))
                                    }
                                    className="nav-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full bg-white whitespace-nowrap"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    {messagesOpen ? 'Hide Messages' : 'Messages'}
                                  </button>
                                </div>

                                {/* Expandable 3 Tailored Interview Questions */}
                                <AnimatePresence initial={false}>
                                  {questionsOpen && (
                                    <motion.div
                                      initial={{ opacity: 0, y: 6 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      exit={{ opacity: 0, y: -4 }}
                                      transition={{ duration: 0.18 }}
                                      className="mt-3 p-4 bg-[#F4F4F0] border border-[#0B0B0B] rounded-xl"
                                    >
                                      <h4 className="text-xs font-extrabold uppercase tracking-tight text-[#0B0B0B] mb-2.5">
                                        Tailored Technical Interview Questions
                                      </h4>
                                      <ol className="space-y-2 list-decimal list-inside text-sm text-[#0B0B0B] leading-relaxed">
                                        {app.suggestedQuestions.map((question, index) => (
                                          <li key={index}>{question}</li>
                                        ))}
                                      </ol>
                                    </motion.div>
                                  )}
                                </AnimatePresence>

                                {/* Expandable Direct Message Thread */}
                                {messagesOpen && (
                                  <MessageThread
                                    application={app}
                                    viewerRole="recruiter"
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
              </>
            )}
          </section>
        </div>
      </div>

      <AnimatePresence>
        {showPostModal && (
          <PostJobModal
            currentUser={currentUser}
            onClose={() => setShowPostModal(false)}
            onCreated={(jobId) => setSelectedJobId(jobId)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
