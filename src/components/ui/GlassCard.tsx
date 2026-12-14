import type { HTMLAttributes, ReactNode } from 'react';

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  hoverable?: boolean;
  accent?: 'none' | 'violet' | 'cyan';
}

export function GlassCard({
  children,
  hoverable = false,
  accent = 'none',
  className = '',
  ...props
}: GlassCardProps) {
  const accentRing =
    accent === 'violet'
      ? 'border-[#4B4F55]'
      : accent === 'cyan'
        ? 'border-[#B85C3E]'
        : '';

  return (
    <div
      className={`glass-panel rounded-2xl ${
        hoverable ? 'glass-panel-hover hover:-translate-y-0.5' : ''
      } ${accentRing} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
