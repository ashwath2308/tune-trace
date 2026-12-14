import { Link } from 'react-router-dom';

interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <Link
      to="/"
      className="group inline-flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C98552]/70"
    >
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#4B4F55] bg-[#292B2E] transition-all duration-200 group-hover:border-[#C98552]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 12H6L8.5 5.5L11.5 18.5L14.5 8.5L17 15L19 12H21"
            stroke="#C98552"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="11.5" cy="18.5" r="1.2" fill="#C98552" opacity="0.9" />
        </svg>
      </span>

      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-sm font-bold tracking-[0.18em] text-[#F8F2E9] sm:text-base">
            TUNE{' '}
            <span className="text-[#C98552]">
              TRACE
            </span>
          </span>
          <span className="mt-0.5 hidden font-mono text-[9px] uppercase tracking-[0.22em] text-[#B3B6BA] sm:block">
            Music Intelligence
          </span>
        </span>
      )}
    </Link>
  );
}
