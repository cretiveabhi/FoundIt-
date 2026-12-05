import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { LogOut } from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  seedSampleJobsIfNeeded,
} from './firebase';
import type { Application, CandidateTab, Job, UserRoleView } from './types';
import { CandidateView } from './components/CandidateView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FoundItLogo } from './components/FoundItLogo';
import { HeroSection } from './components/HeroSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { RecruiterView } from './components/RecruiterView';

function parseJobDoc(id: string, data: Record<string, unknown>): Job {
  return {
    id,
    title: String(data.title ?? ''),
    company: String(data.company ?? ''),
    minExperience: typeof data.minExperience === 'number' ? data.minExperience : 0,
    requiredSkills: Array.isArray(data.requiredSkills) ? data.requiredSkills.map(String) : [],
    description: String(data.description ?? ''),
    interviewLink: String(data.interviewLink ?? ''),
    status: data.status === 'closed' ? 'closed' : 'open',
    recruiterId: String(data.recruiterId ?? ''),
    createdAt: (data.createdAt as Job['createdAt']) ?? null,
    updatedAt: (data.updatedAt as Job['updatedAt']) ?? null,
  };
}

function parseApplicationDoc(id: string, data: Record<string, unknown>): Application {
  const validStatus = ['Applied', 'Shortlisted', 'Interview', 'Rejected', 'Hired'].includes(
    String(data.status)
  )
    ? (String(data.status) as Application['status'])
    : 'Applied';

  return {
    id,
    jobId: String(data.jobId ?? ''),
    jobTitle: String(data.jobTitle ?? ''),
    company: String(data.company ?? ''),
    interviewLink: String(data.interviewLink ?? ''),
    recruiterId: String(data.recruiterId ?? ''),
    applicantId: String(data.applicantId ?? ''),
    candidateName: String(data.candidateName ?? ''),
    candidateEmail: String(data.candidateEmail ?? ''),
    candidateEmailLower: String(data.candidateEmailLower ?? '').toLowerCase(),
    resumeSource: data.resumeSource === 'pdf' ? 'pdf' : 'text',
    resumeFileName: String(data.resumeFileName ?? ''),
    resumeExcerpt: String(data.resumeExcerpt ?? ''),
    matchScore: typeof data.matchScore === 'number' ? data.matchScore : 0,
    matchedSkills: Array.isArray(data.matchedSkills) ? data.matchedSkills.map(String) : [],
    missingSkills: Array.isArray(data.missingSkills) ? data.missingSkills.map(String) : [],
    summary: String(data.summary ?? ''),
    suggestedQuestions: Array.isArray(data.suggestedQuestions)
      ? data.suggestedQuestions.map(String)
      : [],
    status: validStatus,
    createdAt: (data.createdAt as Application['createdAt']) ?? null,
    updatedAt: (data.updatedAt as Application['updatedAt']) ?? null,
  };
}

function FoundItShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [roleView, setRoleView] = useState<UserRoleView>('candidate');
  const [candidateTab, setCandidateTab] = useState<CandidateTab>('jobs');
  const [recruiterJobs, setRecruiterJobs] = useState<Job[]>([]);
  const [openJobs, setOpenJobs] = useState<Job[]>([]);
  const [recruiterApps, setRecruiterApps] = useState<Application[]>([]);
  const [candidateApps, setCandidateApps] = useState<Application[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    void seedSampleJobsIfNeeded(user).catch((err) => {
      console.error('Sample job seeding error:', err);
    });
  }, [authReady, user]);

  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) {
      setRecruiterJobs([]);
      setOpenJobs([]);
      setRecruiterApps([]);
      setCandidateApps([]);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    let loadedStreams = 0;
    const markLoaded = () => {
      loadedStreams += 1;
      if (loadedStreams >= 2) setDataLoading(false);
    };

    const unsubRecruiterJobs = onSnapshot(
      query(collection(db, 'jobs'), where('recruiterId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => parseJobDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setRecruiterJobs(list);
        markLoaded();
      },
      (err) => {
        markLoaded();
        handleFirestoreError(err, OperationType.LIST, 'jobs');
      }
    );

    const unsubOpenJobs = onSnapshot(
      query(collection(db, 'jobs'), where('status', '==', 'open'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => parseJobDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setOpenJobs(list);
        markLoaded();
      },
      (err) => {
        markLoaded();
        handleFirestoreError(err, OperationType.LIST, 'jobs');
      }
    );

    const unsubRecruiterApps = onSnapshot(
      query(collection(db, 'applications'), where('recruiterId', '==', uid), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) =>
          parseApplicationDoc(d.id, d.data() as Record<string, unknown>)
        );
        setRecruiterApps(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'applications');
      }
    );

    const unsubCandidateApps = onSnapshot(
      query(collection(db, 'applications'), where('applicantId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) =>
          parseApplicationDoc(d.id, d.data() as Record<string, unknown>)
        );
        setCandidateApps(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'applications');
      }
    );

    return () => {
      unsubRecruiterJobs();
      unsubOpenJobs();
      unsubRecruiterApps();
      unsubCandidateApps();
    };
  }, [authReady, uid]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const navigateCandidateJobs = () => {
    setRoleView('candidate');
    setCandidateTab('jobs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateRecruiter = () => {
    setRoleView('recruiter');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateMyApplications = () => {
    setRoleView('candidate');
    setCandidateTab('applications');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F4F4F0] text-[#0B0B0B] flex flex-col">
      {/* Minimalist Buttermax-Inspired Top Navbar */}
      <header className="sticky top-0 z-40 bg-[#F5DF19] border-b border-[#0B0B0B]">
        <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Far Left: Minimalist Geometric Brand Icon */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              navigateCandidateJobs();
            }}
            aria-label="FoundIt! Home"
            className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0B0B] rounded-xl"
          >
            <FoundItLogo variant="icon" />
          </a>

          {/* Top Center: Small Oval Brand Emblem */}
          <button
            type="button"
            onClick={navigateCandidateJobs}
            className="hidden lg:inline-flex absolute left-1/2 -translate-x-1/2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0B0B] rounded-full"
          >
            <FoundItLogo variant="emblem" />
          </button>

          {/* Top Right: Compact Rounded Pill Buttons with Hover Invert */}
          <nav aria-label="Primary navigation" className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={navigateCandidateJobs}
              className={`nav-pill px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 ${
                roleView === 'candidate' && candidateTab === 'jobs' ? 'nav-pill-active' : ''
              }`}
            >
              Candidate View
            </button>
            <button
              type="button"
              onClick={navigateRecruiter}
              className={`nav-pill px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 ${
                roleView === 'recruiter' ? 'nav-pill-active' : ''
              }`}
            >
              Recruiter View
            </button>
            <button
              type="button"
              onClick={navigateMyApplications}
              className={`nav-pill px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 ${
                roleView === 'candidate' && candidateTab === 'applications'
                  ? 'nav-pill-active'
                  : ''
              }`}
            >
              My Applications
            </button>

            {authReady && user ? (
              <button
                type="button"
                onClick={handleSignOut}
                title={`Signed in as ${user.email ?? user.displayName ?? 'User'}`}
                aria-label="Sign out"
                className="nav-pill inline-flex items-center justify-center w-8 h-8 rounded-full shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            ) : authReady ? (
              <button
                type="button"
                disabled={signingIn}
                onClick={handleSignIn}
                className="btn-brutal-primary px-3.5 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {signingIn ? '...' : 'Sign In'}
              </button>
            ) : null}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1">
        {!authReady ? (
          <div className="bg-[#F5DF19] min-h-[70vh] flex items-center justify-center p-6">
            <div className="brutal-card rounded-2xl p-8 max-w-md w-full space-y-3">
              <div className="h-5 bg-neutral-200 rounded animate-pulse w-1/2" />
              <div className="h-4 bg-neutral-100 rounded animate-pulse w-full" />
              <div className="h-4 bg-neutral-100 rounded animate-pulse w-3/4" />
            </div>
          </div>
        ) : !user ? (
          <div>
            <HeroSection
              isSignedIn={false}
              signingIn={signingIn}
              authError={authError}
              onPrimaryAction={handleSignIn}
              onScrollDown={() => {
                document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
            <HowItWorksSection />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {roleView === 'recruiter' ? (
              <motion.div
                key="recruiter-view"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <RecruiterView
                  currentUser={user}
                  jobs={recruiterJobs}
                  applications={recruiterApps}
                  loading={dataLoading}
                  onSwitchToCandidate={navigateCandidateJobs}
                />
              </motion.div>
            ) : (
              <motion.div
                key="candidate-view"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <CandidateView
                  currentUser={user}
                  openJobs={openJobs}
                  myApplications={candidateApps}
                  loading={dataLoading}
                  activeTab={candidateTab}
                  onTabChange={setCandidateTab}
                />
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {/* High-Contrast Pitch-Black Neo-Brutalist Footer */}
      <footer className="bg-[#0B0B0B] text-white border-t border-[#0B0B0B]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-9 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <FoundItLogo variant="full" inverted />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-neutral-300">
            <button
              type="button"
              onClick={navigateCandidateJobs}
              className="hover:text-[#F5DF19] transition-colors"
            >
              Candidate View
            </button>
            <button
              type="button"
              onClick={navigateRecruiter}
              className="hover:text-[#F5DF19] transition-colors"
            >
              Recruiter View
            </button>
            <button
              type="button"
              onClick={navigateMyApplications}
              className="hover:text-[#F5DF19] transition-colors"
            >
              My Applications
            </button>
            <span aria-hidden="true">·</span>
            <span className="font-mono">© {new Date().getFullYear()} FoundIt!</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <FoundItShell />
      </ErrorBoundary>
    </MotionConfig>
  );
}
