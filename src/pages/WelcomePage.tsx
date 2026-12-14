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
          <Lock className="h-3 w-3 text-[#C98552]" />
          Local Browser Sandbox
        </Badge>
      </header>

      {/* Centered Welcome Stage */}
      <main className="mx-auto my-10 w-full max-w-3xl">
        <GlassCard accent="violet" className="relative overflow-hidden p-7 sm:p-11">

          <div className="relative text-center">
            <Badge tone="violet" className="mb-5">
              <Sparkles className="h-3 w-3 text-[#C98552]" />
              AI Music Intelligence Laboratory
            </Badge>

            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F8F2E9] sm:text-5xl">
              Welcome to{' '}
              <span className="text-[#C98552]">
                TuneTrace
              </span>
            </h1>

            <p className="mx-auto mt-4 max-w-xl text-base font-medium text-[#B3B6BA] sm:text-lg">
              Your personal AI-powered music similarity analysis workspace.
            </p>

            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[#B3B6BA] sm:text-base">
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
                <p className="font-mono text-[11px] text-[#EBC6A5]">
                  Please review and accept the Terms &amp; Conditions below to continue.
                </p>
              )}
            </div>
          </div>

          {/* Terms & Conditions Section */}
          <div className="relative mt-10 rounded-2xl border border-[#4B4F55] bg-[#181A1C]/75 p-5 sm:p-6">
            <div className="mb-3.5 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#B3B6BA]" />
              <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-[#F8F2E9]">
                Terms &amp; Conditions
              </h2>
            </div>

            <ol className="space-y-2 text-xs leading-relaxed text-[#B3B6BA] sm:text-sm">
              {termsItems.map((item, idx) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 font-mono text-[11px] text-[#C98552]">
                    0{idx + 1}.
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>

            <label className="mt-5 flex cursor-pointer items-center gap-3 border-t border-[#4B4F55] pt-4 select-none">
              <button
                type="button"
                role="checkbox"
                aria-checked={agreed}
                onClick={handleToggleAgree}
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                  agreed
                    ? 'border-[#C98552] bg-[#C98552] text-[#141517]'
                    : 'border-[#4B4F55] bg-[#292B2E] text-transparent hover:border-[#C98552]'
                }`}
              >
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
              <span className="text-sm font-medium text-[#F8F2E9]">
                I agree to the Terms &amp; Conditions.
              </span>
            </label>
          </div>
        </GlassCard>
      </main>

      {/* Subtle Bottom Metadata */}
      <footer className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-2 text-center font-mono text-[11px] text-[#B3B6BA] sm:flex-row">
        <span>TUNE TRACE · AI MUSIC INTELLIGENCE</span>
        <span>CLIENT-SIDE ANALYSIS · ZERO CLOUD UPLOAD</span>
      </footer>
    </div>
  );
}
