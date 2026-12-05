import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';

interface MatchScoreGaugeProps {
  score: number;
  size?: 'sm' | 'md' | 'lg';
  animateOnMount?: boolean;
}

export function MatchScoreGauge({
  score,
  size = 'md',
  animateOnMount = false,
}: MatchScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const dimensions = size === 'sm' ? 68 : size === 'lg' ? 112 : 92;
  const strokeWidth = size === 'sm' ? 5 : size === 'lg' ? 7 : 6;
  const radius = (dimensions - strokeWidth - 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (clamped / 100) * circumference;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const isInView = useInView(containerRef, { once: true, amount: 0.2 });
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = animateOnMount || isInView;

  const [displayScore, setDisplayScore] = useState(prefersReducedMotion ? clamped : 0);

  useEffect(() => {
    if (!shouldAnimate) return;
    if (prefersReducedMotion) {
      setDisplayScore(clamped);
      return;
    }
    const controls = animate(0, clamped, {
      duration: 0.95,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplayScore(Math.round(latest)),
    });
    return () => controls.stop();
  }, [clamped, shouldAnimate, prefersReducedMotion]);

  const tone =
    clamped >= 75
      ? {
          ring: '#16A34A',
          bg: 'bg-[#F5DF19]',
          label: 'Strong Match',
        }
      : clamped >= 50
        ? {
            ring: '#D97706',
            bg: 'bg-[#FEF3C7]',
            label: 'Moderate Fit',
          }
        : {
            ring: '#E11D48',
            bg: 'bg-[#FFE4E6]',
            label: 'Low Match',
          };

  return (
    <div ref={containerRef} className="flex flex-col items-center shrink-0">
      <div
        className={`relative flex items-center justify-center rounded-full border border-[#0B0B0B] ${tone.bg}`}
        style={{ width: dimensions, height: dimensions }}
        role="img"
        aria-label={`Match score ${clamped} out of 100, ${tone.label}`}
      >
        <svg
          width={dimensions}
          height={dimensions}
          viewBox={`0 0 ${dimensions} ${dimensions}`}
          className="-rotate-90"
        >
          <circle
            cx={dimensions / 2}
            cy={dimensions / 2}
            r={radius}
            fill="none"
            stroke="rgba(11, 11, 11, 0.14)"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={dimensions / 2}
            cy={dimensions / 2}
            r={radius}
            fill="none"
            stroke={tone.ring}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: prefersReducedMotion ? targetOffset : circumference }}
            animate={{ strokeDashoffset: shouldAnimate ? targetOffset : circumference }}
            transition={{ duration: 1.0, ease: [0.16, 1, 0.3, 1] }}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute flex flex-col items-center leading-none">
          <span
            className={`font-mono tabular-nums font-extrabold text-[#0B0B0B] ${
              size === 'sm' ? 'text-base' : size === 'lg' ? 'text-3xl' : 'text-2xl'
            }`}
          >
            {displayScore}
            <span className="text-xs font-bold">%</span>
          </span>
        </div>
      </div>
      <span className="mt-2 text-[11px] font-bold tracking-tight text-[#0B0B0B] whitespace-nowrap">
        {tone.label}
      </span>
    </div>
  );
}
