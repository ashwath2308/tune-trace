import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Lock, Menu } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { Sidebar, sidebarNavItems } from './Sidebar';

interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 1024;
    }
    return false;
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768 && window.innerWidth < 1024) {
        setCollapsed(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const currentNav = sidebarNavItems.find((item) => item.to === pathname);
  const pageLabel =
    currentNav?.label ?? (pathname === '/result' ? 'Analysis Result' : 'TuneTrace Workspace');

  return (
    <div className="relative flex min-h-screen w-full">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Workspace Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#DDD6FE]/12 bg-[#0B0615]/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDD6FE]/20 bg-[#1A1030]/80 text-white md:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="md:hidden">
              <BrandLogo compact />
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#C4B5FD]/80">
                Workspace
              </span>
              <span className="text-[#A89BBF]/50">/</span>
              <span className="font-display text-sm font-medium text-white">{pageLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-[#DDD6FE]/20 bg-[#130B23]/85 px-3 py-1 font-mono text-[11px] text-[#DDD6FE] sm:inline-flex">
              <Lock className="h-3 w-3 text-[#67E8F9]" />
              Private Local Mode
            </span>
            <Link
              to="/"
              className="rounded-lg border border-[#DDD6FE]/20 bg-[#130B23]/75 px-3 py-1.5 font-mono text-[11px] text-[#DDD6FE] transition-colors hover:border-[#DDD6FE]/45 hover:text-white"
            >
              Welcome
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
