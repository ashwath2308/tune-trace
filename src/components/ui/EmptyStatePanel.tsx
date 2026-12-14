import type { ReactNode } from 'react';
import { GlassCard } from './GlassCard';

interface EmptyStatePanelProps {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
  secondaryNote?: string;
}

export function EmptyStatePanel({
  icon,
  eyebrow,
  title,
  description,
  action,
  secondaryNote,
}: EmptyStatePanelProps) {
  return (
    <GlassCard accent="violet" className="relative overflow-hidden p-8 sm:p-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-52 w-96 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#6D28D9]/30 via-[#C4B5FD]/20 to-[#6D28D9]/30 blur-3xl"
      />

      <div className="relative flex flex-col items-center text-center">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#DDD6FE]/35 bg-gradient-to-br from-[#241645] to-[#130B23] text-white shadow-[0_0_28px_-8px_rgba(196,181,253,0.45)]">
          {icon}
        </div>

        <span className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#DDD6FE]">
          {eyebrow}
        </span>

        <h2 className="font-display text-xl font-semibold text-white sm:text-2xl">
          {title}
        </h2>

        <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#DDD6FE]/85 sm:text-base">
          {description}
        </p>

        {action && (
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">{action}</div>
        )}

        {secondaryNote && (
          <p className="mt-6 rounded-xl border border-[#DDD6FE]/20 bg-[#0B0615]/80 px-4 py-2 font-mono text-xs text-[#DDD6FE]">
            {secondaryNote}
          </p>
        )}
      </div>
    </GlassCard>
  );
}
