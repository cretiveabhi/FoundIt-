import { motion } from 'framer-motion';
import { Cpu, FileUp, Sparkles } from 'lucide-react';

const STEPS = [
  {
    number: '01',
    title: 'Upload Resume',
    summary: 'Drop in a PDF or paste plain text.',
    detail:
      'FoundIt! extracts project history and technical skills cleanly, with native PDF support for scanned resumes.',
    icon: FileUp,
    yellow: false,
  },
  {
    number: '02',
    title: 'AI Resume Analysis',
    summary: 'Structured evaluation against the role bar.',
    detail:
      'Intelligent skill matching scores candidate fit from 0–100, maps matched vs. missing skills, and writes a crisp 2-sentence hiring brief.',
    icon: Cpu,
    yellow: true,
  },
  {
    number: '03',
    title: 'Instant Match & Prep',
    summary: 'Ranked pipeline & unlocked interviews.',
    detail:
      'Get 3 gap-targeted technical interview questions, real-time messaging, and automatic interview link unlock.',
    icon: Sparkles,
    yellow: false,
  },
] as const;

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="bg-[#F4F4F0] border-b border-[#0B0B0B] py-16 lg:py-20"
    >
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <span className="inline-block font-mono text-xs font-bold tracking-tight text-[#0B0B0B] uppercase mb-2">
              How FoundIt! Works
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B0B0B] tracking-tight">
              Three steps from resume to technical interview.
            </h2>
          </div>
          <p className="text-sm text-neutral-700 max-w-md">
            Built with intelligent skill matching and real-time pipeline sync so recruiters and candidates see transparent results immediately.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <motion.article
                key={step.number}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{
                  duration: 0.45,
                  delay: idx * 0.08,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={`${
                  step.yellow ? 'brutal-card-yellow' : 'brutal-card'
                } brutal-card-hover rounded-2xl p-6 flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <span className="font-mono tabular-nums text-3xl font-extrabold text-[#0B0B0B]">
                      {step.number}
                    </span>
                    <div
                      className={`w-10 h-10 rounded-full border border-[#0B0B0B] flex items-center justify-center ${
                        step.yellow ? 'bg-[#0B0B0B] text-[#F5DF19]' : 'bg-[#F5DF19] text-[#0B0B0B]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="text-xl font-extrabold text-[#0B0B0B] tracking-tight">
                    {step.title}
                  </h3>
                  <p className="text-xs font-bold text-[#0B0B0B] mt-1">{step.summary}</p>
                  <p className="text-sm text-neutral-800 mt-3 leading-relaxed">{step.detail}</p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
