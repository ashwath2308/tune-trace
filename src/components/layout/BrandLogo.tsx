import { Link } from 'react-router-dom';

interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <Link
      to="/"
      className="group inline-flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DDD6FE]/70"
    >
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#DDD6FE]/35 bg-gradient-to-br from-[#26164A] via-[#170E2E] to-[#0B0615] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_0_24px_-6px_rgba(139,92,246,0.65)] transition-all duration-200 group-hover:border-[#FFFFFF]/55 group-hover:shadow-[0_0_30px_-4px_rgba(196,181,253,0.75)]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 12H6L8.5 5.5L11.5 18.5L14.5 8.5L17 15L19 12H21"
            stroke="url(#tune-trace-white-lavender-grad)"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="11.5" cy="18.5" r="1.2" fill="#67E8F9" opacity="0.9" />
          <defs>
            <linearGradient
              id="tune-trace-white-lavender-grad"
              x1="3"
              y1="12"
              x2="21"
              y2="12"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#C4B5FD" />
              <stop offset="0.5" stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#A855F7" />
            </linearGradient>
          </defs>
        </svg>
      </span>

      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-sm font-bold tracking-[0.18em] text-white sm:text-base">
            TUNE{' '}
            <span className="bg-gradient-to-r from-[#EDE9FE] via-[#C4B5FD] to-[#A855F7] bg-clip-text text-transparent">
              TRACE
            </span>
          </span>
          <span className="mt-0.5 hidden font-mono text-[9px] uppercase tracking-[0.22em] text-[#DDD6FE]/80 sm:block">
            Music Intelligence
          </span>
        </span>
      )}
    </Link>
  );
}
