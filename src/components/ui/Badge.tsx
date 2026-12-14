import type { ReactNode } from 'react';

interface BadgeProps {
  children: ReactNode;
  tone?: 'violet' | 'cyan' | 'neutral';
  className?: string;
}

const toneClasses: Record<'violet' | 'cyan' | 'neutral', string> = {
  violet: 'border-[#4B4F55] bg-[#C98552]/12 text-[#F8F2E9]',
  cyan: 'border-[#B85C3E] bg-[#C98552]/12 text-[#F8F2E9]',
  neutral: 'border-[#4B4F55] bg-[#34373B]/85 text-[#B3B6BA]',
};

export function Badge({ children, tone = 'violet', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-3.5 py-1 font-mono text-[11px] uppercase tracking-wider ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
