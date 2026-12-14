import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

type Variant = 'primary' | 'secondary' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

interface BaseProps {
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  className?: string;
}

type ButtonProps = BaseProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    to?: never;
    href?: never;
  };

type LinkProps = BaseProps & {
  to: string;
  href?: never;
  onClick?: () => void;
};

type AnchorProps = BaseProps & {
  href: string;
  to?: never;
  onClick?: () => void;
};

export type GlowButtonProps = ButtonProps | LinkProps | AnchorProps;

const variantStyles: Record<Variant, string> = {
  primary:
    'bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A855F7] text-white font-semibold border border-[#EDE9FE]/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_12px_32px_-8px_rgba(139,92,246,0.72)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_16px_40px_-6px_rgba(196,181,253,0.5)] hover:brightness-110 active:brightness-95',
  secondary:
    'bg-[#1A1030]/75 text-white border border-[#DDD6FE]/35 hover:border-[#FFFFFF]/55 hover:bg-[#8B5CF6]/20 hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]',
  ghost:
    'text-[#DDD6FE] hover:text-white hover:bg-[#8B5CF6]/15',
};

const sizeStyles: Record<Size, string> = {
  sm: 'px-3.5 py-2 text-xs rounded-lg gap-1.5',
  md: 'px-5 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-6 py-3.5 text-sm sm:text-base rounded-xl gap-2.5',
};

export function GlowButton(props: GlowButtonProps) {
  const {
    children,
    variant = 'primary',
    size = 'md',
    className = '',
  } = props;

  const classes = `inline-flex items-center justify-center font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DDD6FE]/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0615] cursor-pointer whitespace-nowrap ${variantStyles[variant]} ${sizeStyles[size]} ${className}`;

  if ('to' in props && props.to !== undefined) {
    return (
      <Link to={props.to} onClick={props.onClick} className={classes}>
        {children}
      </Link>
    );
  }

  if ('href' in props && props.href !== undefined) {
    return (
      <a href={props.href} onClick={props.onClick} className={classes}>
        {children}
      </a>
    );
  }

  const { variant: _v, size: _s, className: _c, children: _ch, ...buttonRest } = props;
  return (
    <button type="button" className={classes} {...buttonRest}>
      {children}
    </button>
  );
}
