import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

const footerLinks = [
  { label: 'Home', to: '/' },
  { label: 'New Check', to: '/check' },
  { label: 'Result', to: '/result' },
  { label: 'History', to: '/history' },
  { label: 'Build Library', to: '/build-library' },
];

export function Footer() {
  return (
    <footer className="relative z-10 border-t border-[#DDD6FE]/14 bg-[#0B0615]/95">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-start">
          <div className="max-w-sm space-y-3">
            <BrandLogo />
            <p className="text-sm leading-relaxed text-[#DDD6FE]/85">
              Check your tone before you release it. Private, browser-native music intelligence for
              pre-release composition review.
            </p>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2.5 text-sm">
            {footerLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="text-[#DDD6FE]/85 transition-colors hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Copyright-screening disclaimer */}
        <div className="mt-10 rounded-2xl border border-[#DDD6FE]/18 bg-[#130B23]/85 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DDD6FE]" />
            <div className="space-y-1 text-xs leading-relaxed text-[#DDD6FE]/85">
              <p className="font-mono text-[11px] uppercase tracking-wider text-white">
                Copyright-Screening Disclaimer
              </p>
              <p>
                TUNE TRACE is a pre-release creative inspection interface designed to help musicians
                and producers review potential melodic, rhythmic, and textural overlaps against
                reference material inside their browser. It does not constitute legal advice,
                copyright clearance, or an official licensing determination. Always consult qualified
                legal counsel for formal rights and clearance decisions before commercial release.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-2 border-t border-[#DDD6FE]/12 pt-6 text-xs text-[#C4B5FD]/80 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} TUNE TRACE. AI Music Intelligence Interface.</p>
          <p className="font-mono text-[11px] text-[#DDD6FE]/75">
            LOCAL BROWSER SANDBOX · ZERO CLOUD UPLOAD
          </p>
        </div>
      </div>
    </footer>
  );
}
