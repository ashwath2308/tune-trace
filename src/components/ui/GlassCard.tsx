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
      ? 'border-[#DDD6FE]/25 shadow-[0_24px_64px_-24px_rgba(139,92,246,0.48)]'
      : accent === 'cyan'
        ? 'border-[#67E8F9]/25 shadow-[0_24px_64px_-24px_rgba(139,92,246,0.42)]'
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
