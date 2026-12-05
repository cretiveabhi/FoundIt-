interface FoundItLogoProps {
  variant?: 'icon' | 'emblem' | 'full';
  inverted?: boolean;
}

export function FoundItLogo({ variant = 'icon', inverted = false }: FoundItLogoProps) {
  const stroke = inverted ? '#F5DF19' : '#0B0B0B';
  const fill = inverted ? '#0B0B0B' : '#F5DF19';

  const iconSvg = (
    <svg
      width={34}
      height={34}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="10"
        fill={fill}
        stroke={stroke}
        strokeWidth="2"
      />
      <circle cx="17.5" cy="17.5" r="8.5" stroke={stroke} strokeWidth="2.6" />
      <path d="M24 24L30.5 30.5" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
      <path
        d="M14 17.6L16.6 20.2L21.6 15"
        stroke={stroke}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  if (variant === 'icon') {
    return iconSvg;
  }

  if (variant === 'emblem') {
    return (
      <span className="inline-flex items-center justify-center rounded-full border border-[#0B0B0B] bg-[#F5DF19] px-4 py-1 text-xs font-extrabold tracking-tight text-[#0B0B0B] whitespace-nowrap select-none">
        FoundIt!
      </span>
    );
  }

  return (
    <div className="inline-flex items-center gap-3 shrink-0">
      {iconSvg}
      <div className="flex flex-col leading-none">
        <span
          className={`text-lg font-extrabold tracking-tight whitespace-nowrap ${
            inverted ? 'text-[#F5DF19]' : 'text-[#0B0B0B]'
          }`}
        >
          FoundIt!
        </span>
        <span
          className={`text-[11px] font-medium mt-1 whitespace-nowrap ${
            inverted ? 'text-neutral-300' : 'text-neutral-700'
          }`}
        >
          AI-Powered Talent &amp; Role Matching
        </span>
      </div>
    </div>
  );
}
