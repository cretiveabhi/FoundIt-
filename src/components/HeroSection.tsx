import { useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import { ArrowDown, ArrowRight, Check } from 'lucide-react';

interface HeroSectionProps {
  isSignedIn: boolean;
  signingIn?: boolean;
  authError?: string | null;
  onPrimaryAction: () => void;
  onScrollDown: () => void;
  openJobCount?: number;
}

const TELEMETRY_FRAMES = [
  {
    id: 'fullstack',
    score: 96,
    headline: '96% Skill Match • React • Node.js',
    role: 'Senior Full-Stack Engineer',
    company: 'Northstar Systems',
    skills: ['React', 'Node.js', 'TypeScript', 'PostgreSQL'],
    status: 'Interview Ready',
  },
  {
    id: 'systems',
    score: 91,
    headline: '91% Skill Match • Go • Kubernetes',
    role: 'Staff Distributed Systems',
    company: 'Vektor Cloud',
    skills: ['Go', 'Kubernetes', 'gRPC', 'Redis'],
    status: 'Shortlisted',
  },
  {
    id: 'prep',
    score: 94,
    headline: '94% Match • 3 Tailored Questions',
    role: 'AI Resume Analysis',
    company: 'Structured Rubric',
    skills: ['Architecture', 'Testing', 'Docker', 'CI/CD'],
    status: 'Link Unlocked',
  },
] as const;

export function HeroSection({
  isSignedIn,
  signingIn = false,
  authError = null,
  onPrimaryAction,
  onScrollDown,
  openJobCount = 2,
}: HeroSectionProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [manualFrame, setManualFrame] = useState<number | null>(null);
  const [scrollFrame, setScrollFrame] = useState(0);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    if (v < 0.35) {
      setScrollFrame(0);
    } else if (v < 0.72) {
      setScrollFrame(1);
    } else {
      setScrollFrame(2);
    }
  });

  const activeIdx = manualFrame ?? scrollFrame;
  const activeTelemetry = TELEMETRY_FRAMES[activeIdx];

  // Scroll-driven 3D tilt, rotation, and scale for the central translucent scanner card
  const cardRotateX = useTransform(scrollYProgress, [0, 0.5, 1], [6, -4, -14]);
  const cardRotateY = useTransform(scrollYProgress, [0, 0.5, 1], [-10, 4, 15]);
  const cardRotateZ = useTransform(scrollYProgress, [0, 0.5, 1], [-3, 1.5, 4.5]);
  const cardScale = useTransform(scrollYProgress, [0, 0.5, 1], [0.96, 1.05, 1.09]);
  const cardY = useTransform(scrollYProgress, [0, 1], [8, -22]);

  // Subtle parallax drift on the sweeping script & giant display wordmark
  const scriptX = useTransform(scrollYProgress, [0, 1], [-24, 34]);
  const wordmarkY = useTransform(scrollYProgress, [0, 1], [0, 26]);
  const scanBarScale = useTransform(scrollYProgress, [0, 1], [0.35, 1]);

  return (
    <section
      ref={containerRef}
      className="relative bg-[#F5DF19] border-b border-[#0B0B0B] h-[165vh] min-h-[920px]"
    >
      <div className="sticky top-16 h-[calc(100vh-4rem)] min-h-[580px] flex flex-col justify-between overflow-hidden px-4 sm:px-6 lg:px-8 py-6">
        {/* Top Micro Editorial Metadata Strip */}
        <div className="max-w-[1380px] w-full mx-auto flex items-center justify-between text-xs font-medium text-[#0B0B0B] z-30">
          <span className="whitespace-nowrap">AI-Powered Talent &amp; Role Matching</span>
          <span className="hidden sm:inline font-mono tabular-nums whitespace-nowrap">
            AI RESUME ANALYSIS · INTELLIGENT SKILL MATCHING
          </span>
        </div>

        {/* Central Layered Kinetic Stage */}
        <div className="relative flex-1 flex items-center justify-center w-full max-w-[1380px] mx-auto my-2">
          {/* Layer 0: Sweeping Black Brush-Script Flourish ("AI Match") */}
          <motion.div
            style={prefersReducedMotion ? undefined : { x: scriptX }}
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0"
          >
            <div className="relative -translate-y-12 sm:-translate-y-16 -rotate-6">
              <span className="font-script text-[clamp(4.2rem,14vw,11.5rem)] leading-none text-[#0B0B0B]/16 whitespace-nowrap block">
                AI Match
              </span>
              <svg
                viewBox="0 0 540 54"
                fill="none"
                className="w-[82%] mx-auto -mt-3 sm:-mt-5 text-[#0B0B0B]/25"
              >
                <path
                  d="M12 36C128 12 332 4 528 24"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <path
                  d="M78 46C205 28 368 25 492 38"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </motion.div>

          {/* Layer 1: Back Solid Oversized "FoundIt!" Wordmark */}
          <motion.div
            style={prefersReducedMotion ? undefined : { y: wordmarkY }}
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-10"
          >
            <h1 className="font-display font-extrabold text-[clamp(4.4rem,18.5vw,16.5rem)] leading-[0.84] tracking-[-0.065em] text-[#0B0B0B] whitespace-nowrap text-center">
              FoundIt!
            </h1>
          </motion.div>

          {/* Layer 2: Floating 3D Translucent Glass / Hardware AI Resume Scanner Card */}
          <motion.div
            style={
              prefersReducedMotion
                ? undefined
                : {
                    rotateX: cardRotateX,
                    rotateY: cardRotateY,
                    rotateZ: cardRotateZ,
                    scale: cardScale,
                    y: cardY,
                    transformPerspective: 1100,
                    transformStyle: 'preserve-3d',
                  }
            }
            initial={{ opacity: 0, scale: 0.9, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-20 w-full max-w-[380px] sm:max-w-[430px]"
          >
            <div className="relative rounded-3xl bg-white/52 backdrop-blur-md border border-[#0B0B0B] shadow-[8px_8px_0px_#0B0B0B] p-5 sm:p-6 overflow-hidden">
              {/* Hardware corner registration bolts */}
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full border border-[#0B0B0B] bg-[#F5DF19] absolute top-3 left-3"
              />
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full border border-[#0B0B0B] bg-[#F5DF19] absolute top-3 right-3"
              />
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full border border-[#0B0B0B] bg-[#F5DF19] absolute bottom-3 left-3"
              />
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full border border-[#0B0B0B] bg-[#F5DF19] absolute bottom-3 right-3"
              />

              {/* Subtle optical scanline sweeping across the translucent acrylic */}
              {!prefersReducedMotion && (
                <motion.div
                  aria-hidden="true"
                  animate={{ y: ['-100%', '480%'] }}
                  transition={{ duration: 3.4, repeat: Infinity, ease: 'linear' }}
                  className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-transparent via-[#0B0B0B]/[0.07] to-transparent"
                />
              )}

              {/* Card Hardware Top Header */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#0B0B0B]/25 px-2">
                <span className="font-mono text-[11px] font-bold tracking-tight text-[#0B0B0B] uppercase">
                  AI Resume Scanner
                </span>
                <div className="flex items-center gap-1">
                  {TELEMETRY_FRAMES.map((frame, i) => (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => setManualFrame(i)}
                      aria-label={`Preview ${frame.role}`}
                      className={`w-5 h-5 rounded-full border border-[#0B0B0B] font-mono text-[10px] font-bold transition-colors ${
                        activeIdx === i
                          ? 'bg-[#0B0B0B] text-[#F5DF19]'
                          : 'bg-white/75 text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-[#F5DF19]'
                      }`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>

              {/* Animated Live Match Telemetry Readout */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTelemetry.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="pt-4 space-y-4 px-1"
                >
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold text-neutral-800">
                        {activeTelemetry.company}
                      </div>
                      <div className="text-base font-extrabold text-[#0B0B0B] leading-tight mt-0.5">
                        {activeTelemetry.role}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums font-extrabold text-5xl leading-none tracking-tight text-[#0B0B0B]">
                      {activeTelemetry.score}
                      <span className="text-xl">%</span>
                    </div>
                  </div>

                  {/* Live Telemetry Strip */}
                  <div className="rounded-full border border-[#0B0B0B] bg-[#0B0B0B] text-[#F5DF19] px-3.5 py-1.5 font-mono text-xs font-semibold truncate">
                    {activeTelemetry.headline}
                  </div>

                  {/* Skill Pills inside Scanner */}
                  <div className="flex flex-wrap gap-1.5">
                    {activeTelemetry.skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1 rounded-full border border-[#0B0B0B] bg-white/85 px-2.5 py-0.5 text-[11px] font-bold text-[#0B0B0B]"
                      >
                        <Check className="w-3 h-3 shrink-0" />
                        {skill}
                      </span>
                    ))}
                  </div>

                  {/* Scroll-linked scan progress bar */}
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#0B0B0B] mb-1">
                      <span>SCAN TELEMETRY</span>
                      <span className="font-bold">{activeTelemetry.status}</span>
                    </div>
                    <div className="h-2 w-full rounded-full border border-[#0B0B0B] bg-white/70 overflow-hidden">
                      <motion.div
                        style={
                          prefersReducedMotion
                            ? { width: `${activeTelemetry.score}%` }
                            : { scaleX: scanBarScale, transformOrigin: 'left' }
                        }
                        className="h-full w-full bg-[#0B0B0B]"
                      />
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>

          {/* Layer 3: Foreground Overlapping Outlined + Clipped "FoundIt!" Typography */}
          <motion.div
            style={prefersReducedMotion ? undefined : { y: wordmarkY }}
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-30"
          >
            <span className="font-display font-extrabold text-[clamp(4.4rem,18.5vw,16.5rem)] leading-[0.84] tracking-[-0.065em] hero-stroke-text whitespace-nowrap text-center">
              FoundIt!
            </span>
          </motion.div>
        </div>

        {/* Bottom CTA & Centered Minimalist Scroll Arrow */}
        <div className="max-w-[1380px] w-full mx-auto flex flex-col items-center gap-3 z-30">
          {authError && (
            <div
              className="px-4 py-2 text-xs font-medium bg-[#FFE4E6] text-[#4C0519] border border-[#0B0B0B] rounded-full"
              role="alert"
            >
              {authError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={signingIn}
              onClick={onPrimaryAction}
              className="btn-brutal-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold rounded-full whitespace-nowrap disabled:opacity-60"
            >
              {isSignedIn
                ? `Explore Open Roles (${openJobCount})`
                : signingIn
                  ? 'Connecting with Google...'
                  : 'Sign in with Google'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <motion.button
            type="button"
            onClick={onScrollDown}
            aria-label="Scroll down to explore roles"
            animate={prefersReducedMotion ? undefined : { y: [0, 6, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            className="mt-1 inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#0B0B0B] bg-transparent hover:bg-[#0B0B0B] text-[#0B0B0B] hover:text-[#F5DF19] transition-colors"
          >
            <ArrowDown className="w-4 h-4" />
          </motion.button>
        </div>
      </div>
    </section>
  );
}
