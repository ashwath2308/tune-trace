import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { BrandLogo } from '../components/layout/BrandLogo';
import { Badge } from '../components/ui/Badge';
import { GlassCard } from '../components/ui/GlassCard';
import { GlowButton } from '../components/ui/GlowButton';

const termsItems = [
  'TuneTrace is an audio similarity screening tool, not a legal authority.',
  'Audio is processed locally in the browser.',
  'Results are limited to the selected reference library.',
  'High similarity does not prove copyright infringement.',
  'Low similarity does not guarantee originality.',
];

export function WelcomePage() {
  const [agreed, setAgreed] = useState(() => {
    try {
      return window.sessionStorage.getItem('tunetrace_terms_agreed') === 'true';
    } catch {
      return false;
    }
  });
  const navigate = useNavigate();

  const handleToggleAgree = () => {
    setAgreed((prev) => {
      const next = !prev;
      try {
        window.sessionStorage.setItem('tunetrace_terms_agreed', String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const handleEnterWorkspace = () => {
    if (!agreed) return;
    navigate('/workspace');
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      {/* Subtle Top Header */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <BrandLogo />
        <Badge tone="violet">
          <Lock className="h-3 w-3 text-[#67E8F9]" />
          Local Browser Sandbox
        </Badge>
      </header>

      {/* Centered Welcome Stage */}
      <main className="mx-auto my-10 w-full max-w-3xl">
        <GlassCard accent="violet" className="relative overflow-hidden p-7 sm:p-11">
          {/* Soft ambient violet glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[28rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(196,181,253,0.18)_0%,rgba(139,92,246,0.16)_50%,transparent_75%)] blur-3xl"
          />

          <div className="relative text-center">
            <Badge tone="violet" className="mb-5">
              <Sparkles className="h-3 w-3 text-[#67E8F9]" />
              AI Music Intelligence Laboratory
            </Badge>

            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Welcome to{' '}
              <span className="bg-gradient-to-r from-white via-[#DDD6FE] to-[#A855F7] bg-clip-text text-transparent">
                TuneTrace
              </span>
            </h1>

            <p className="mx-auto mt-4 max-w-xl text-base font-medium text-[#DDD6FE] sm:text-lg">
              Your personal AI-powered music similarity analysis workspace.
            </p>

            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[#DDD6FE]/85 sm:text-base">
              Examine melodic contours, harmonic chroma patterns, rhythmic alignment, and spectral
              characteristics of your unreleased audio — all inside a private, zero-upload browser
              environment before you release.
            </p>

            <div className="mt-8 flex flex-col items-center gap-3">
              <GlowButton
                size="lg"
                onClick={handleEnterWorkspace}
                disabled={!agreed}
                className={
                  agreed
                    ? 'min-w-[230px]'
                    : 'min-w-[230px] cursor-not-allowed opacity-45 hover:brightness-100'
                }
              >
                Enter Workspace
                <ArrowRight className="h-4 w-4" />
              </GlowButton>
              {!agreed && (
                <p className="font-mono text-[11px] text-[#C4B5FD]/80">
                  Please review and accept the Terms &amp; Conditions below to continue.
                </p>
              )}
            </div>
          </div>

          {/* Terms & Conditions Section */}
          <div className="relative mt-10 rounded-2xl border border-[#DDD6FE]/18 bg-[#0B0615]/75 p-5 sm:p-6">
            <div className="mb-3.5 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#DDD6FE]" />
              <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-white">
                Terms &amp; Conditions
              </h2>
            </div>

            <ol className="space-y-2 text-xs leading-relaxed text-[#DDD6FE]/85 sm:text-sm">
              {termsItems.map((item, idx) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 font-mono text-[11px] text-[#A855F7]">
                    0{idx + 1}.
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>

            <label className="mt-5 flex cursor-pointer items-center gap-3 border-t border-[#DDD6FE]/12 pt-4 select-none">
              <button
                type="button"
                role="checkbox"
                aria-checked={agreed}
                onClick={handleToggleAgree}
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                  agreed
                    ? 'border-[#DDD6FE] bg-gradient-to-br from-[#7C3AED] to-[#A855F7] text-white shadow-[0_0_14px_rgba(139,92,246,0.6)]'
                    : 'border-[#DDD6FE]/35 bg-[#130B23] text-transparent hover:border-[#DDD6FE]/65'
                }`}
              >
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
              <span className="text-sm font-medium text-white">
                I agree to the Terms &amp; Conditions.
              </span>
            </label>
          </div>
        </GlassCard>
      </main>

      {/* Subtle Bottom Metadata */}
      <footer className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-2 text-center font-mono text-[11px] text-[#A89BBF]/75 sm:flex-row">
        <span>TUNE TRACE · AI MUSIC INTELLIGENCE</span>
        <span>CLIENT-SIDE ANALYSIS · ZERO CLOUD UPLOAD</span>
      </footer>
    </div>
  );
}
