import type { ReactNode } from 'react';

interface BadgeProps {
  children: ReactNode;
  tone?: 'violet' | 'cyan' | 'neutral';
  className?: string;
}

const toneClasses: Record<'violet' | 'cyan' | 'neutral', string> = {
  violet: 'border-[#DDD6FE]/30 bg-[#8B5CF6]/18 text-[#F5F3FF]',
  cyan: 'border-[#67E8F9]/30 bg-[#67E8F9]/12 text-[#ECFEFF]',
  neutral: 'border-[#DDD6FE]/20 bg-[#1A1030]/85 text-[#DDD6FE]',
};

export function Badge({ children, tone = 'violet', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-[11px] uppercase tracking-wider ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
