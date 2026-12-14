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

      <div className="relative flex flex-col items-center text-center">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#4B4F55] bg-[#292B2E] text-[#F8F2E9]">
          {icon}
        </div>

        <span className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#B3B6BA]">
          {eyebrow}
        </span>

        <h2 className="font-display text-xl font-semibold text-[#F8F2E9] sm:text-2xl">
          {title}
        </h2>

        <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#B3B6BA] sm:text-base">
          {description}
        </p>

        {action && (
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">{action}</div>
        )}

        {secondaryNote && (
          <p className="mt-6 rounded-xl border border-[#4B4F55] bg-[#181A1C]/80 px-4 py-2 font-mono text-xs text-[#B3B6BA]">
            {secondaryNote}
          </p>
        )}
      </div>
    </GlassCard>
  );
}
