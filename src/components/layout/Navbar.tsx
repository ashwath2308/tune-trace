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
    <header className="sticky top-0 z-50 border-b border-[#DDD6FE]/14 bg-[#0B0615]/82 backdrop-blur-xl">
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
                    ? 'bg-[#8B5CF6]/20 text-white'
                    : 'text-[#DDD6FE]/85 hover:bg-[#8B5CF6]/12 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-gradient-to-r from-[#A855F7] via-white to-[#C4B5FD]"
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
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDD6FE]/25 bg-[#1A1030]/85 text-white transition-colors hover:border-[#FFFFFF]/45 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#DDD6FE]/14 bg-[#0B0615]/96 px-4 pb-5 pt-3 backdrop-blur-xl md:hidden">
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
                      ? 'border border-[#DDD6FE]/30 bg-[#8B5CF6]/20 text-white'
                      : 'text-[#DDD6FE]/85 hover:bg-[#8B5CF6]/12 hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-4 border-t border-[#DDD6FE]/14 pt-4">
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
