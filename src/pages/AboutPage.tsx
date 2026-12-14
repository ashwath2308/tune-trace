import { Info, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { GlassCard } from '../components/ui/GlassCard';
import { GlowButton } from '../components/ui/GlowButton';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-[#4B4F55] pb-5">
        <Badge tone="violet" className="mb-3">
          <Info className="h-3 w-3 text-[#C98552]" />
          About TuneTrace
        </Badge>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8F2E9] sm:text-3xl">
          AI Music Intelligence, Privately in Your Browser
        </h1>
        <p className="mt-2 text-sm text-[#B3B6BA]">
          Check your tone before you release it.
        </p>
      </div>

      <GlassCard accent="violet" className="space-y-4 p-6 sm:p-8">
        <div className="flex items-center gap-2.5 text-[#F8F2E9]">
          <Lock className="h-4 w-4 text-[#C98552]" />
          <h2 className="font-display text-lg font-semibold">Your audio never leaves your device.</h2>
        </div>
        <p className="text-sm leading-relaxed text-[#B3B6BA]">
          TuneTrace is built for musicians, composers, and producers who want pre-release visibility
          into potential melodic, rhythmic, harmonic, and textural overlaps without uploading
          unreleased demos to external servers.
        </p>

        <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
          <div className="rounded-xl border border-[#4B4F55] bg-[#181A1C]/75 p-4">
            <div className="flex items-center gap-2 text-[#F8F2E9]">
              <ShieldCheck className="h-4 w-4 text-[#B3B6BA]" />
              <h3 className="text-sm font-semibold">Local Scope</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#B3B6BA]">
              All inspections operate strictly against the reference catalog you choose locally in
              your browser.
            </p>
          </div>
          <div className="rounded-xl border border-[#4B4F55] bg-[#181A1C]/75 p-4">
            <div className="flex items-center gap-2 text-[#F8F2E9]">
              <ShieldAlert className="h-4 w-4 text-[#C98552]" />
              <h3 className="text-sm font-semibold">Screening Only</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#B3B6BA]">
              High similarity does not prove copyright infringement, and low similarity does not
              guarantee originality.
            </p>
          </div>
        </div>
      </GlassCard>

      <GlassCard className="p-6">
        <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-[#F8F2E9]">
          Copyright-Screening Disclaimer
        </h2>
        <p className="mt-2.5 text-xs leading-relaxed text-[#B3B6BA] sm:text-sm">
          TUNE TRACE is a pre-release creative inspection tool, not a legal authority. It does not
          constitute legal advice, copyright clearance, or an official licensing determination.
          Always consult qualified legal counsel for formal rights and clearance decisions prior to
          commercial release.
        </p>
        <div className="mt-5">
          <GlowButton to="/workspace" size="sm">
            Return to Workspace
          </GlowButton>
        </div>
      </GlassCard>
    </div>
  );
}
