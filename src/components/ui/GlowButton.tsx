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
    'bg-[#C98552] text-[#141517] font-semibold border border-[#C98552] hover:brightness-110 active:brightness-95',
  secondary:
    'bg-[#34373B]/75 text-[#F8F2E9] border border-[#4B4F55] hover:border-[#C98552] hover:bg-[#C98552]/20 hover:text-[#F8F2E9] shadow-[inset_0_1px_0_rgba(248,242,233,0.1)]',
  ghost:
    'text-[#B3B6BA] hover:text-[#F8F2E9] hover:bg-[#C98552]/15',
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

  const classes = `inline-flex items-center justify-center font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C98552]/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1F2123] cursor-pointer whitespace-nowrap ${variantStyles[variant]} ${sizeStyles[size]} ${className}`;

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
