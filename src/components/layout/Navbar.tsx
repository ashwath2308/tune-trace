import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GlowButton } from '../ui/GlowButton';

const navItems = [
  { label: 'Home', to: '/' },
  { label: 'New Check', to: '/check' },
  { label: 'History', to: '/history' },
  { label: 'Build Library', to: '/build-library' },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-[#4B4F55] bg-[#1F2123]/82 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo />

        {/* Desktop Navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `relative rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#C98552]/20 text-[#F8F2E9]'
                    : 'text-[#B3B6BA] hover:bg-[#C98552]/12 hover:text-[#F8F2E9]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 -bottom-[1px] h-[2px] bg-[#C98552]"
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Desktop CTA & Mobile Menu Toggle */}
        <div className="flex items-center gap-3">
          <GlowButton to="/check" size="sm" className="hidden sm:inline-flex">
            Get Started
            <ArrowUpRight className="h-3.5 w-3.5" />
          </GlowButton>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#4B4F55] bg-[#34373B]/85 text-[#F8F2E9] transition-colors hover:border-[#C98552] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#4B4F55] bg-[#1F2123]/96 px-4 pb-5 pt-3 backdrop-blur-xl md:hidden">
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border border-[#4B4F55] bg-[#C98552]/20 text-[#F8F2E9]'
                      : 'text-[#B3B6BA] hover:bg-[#C98552]/12 hover:text-[#F8F2E9]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-4 border-t border-[#4B4F55] pt-4">
            <GlowButton
              to="/check"
              size="md"
              className="w-full"
              onClick={() => setMobileOpen(false)}
            >
              Get Started
              <ArrowUpRight className="h-4 w-4" />
            </GlowButton>
          </div>
        </div>
      )}
    </header>
  );
}
