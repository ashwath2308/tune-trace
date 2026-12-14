import { NavLink } from 'react-router-dom';
import {
  Clock,
  Database,
  Info,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Settings,
  Sigma,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export const sidebarNavItems = [
  { label: 'Overview', to: '/workspace', icon: LayoutDashboard },
  { label: 'New Analysis', to: '/check', icon: PlusCircle },
  { label: 'Analysis History', to: '/history', icon: Clock },
  { label: 'Reference Library', to: '/build-library', icon: Database },
  { label: 'Mathematical Analysis', to: '/math', icon: Sigma },
  { label: 'Settings', to: '/settings', icon: Settings },
  { label: 'About TuneTrace', to: '/about', icon: Info },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-[#0B0615]/75 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Mobile Drawer */}
      <aside
        aria-label="Mobile Navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-68 flex-col border-r border-[#DDD6FE]/14 bg-[#0B0615]/96 px-3 py-4 backdrop-blur-xl transition-transform duration-200 md:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-6 flex items-center justify-between px-2">
          <BrandLogo />
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDD6FE]/20 bg-[#1A1030]/80 text-[#DDD6FE] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1">
          {sidebarNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border border-[#DDD6FE]/25 bg-gradient-to-r from-[#8B5CF6]/25 to-[#6D28D9]/15 text-white shadow-[0_0_20px_-8px_rgba(139,92,246,0.65)]'
                      : 'text-[#DDD6FE]/80 hover:bg-[#8B5CF6]/12 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-4 rounded-xl border border-[#DDD6FE]/12 bg-[#130B23]/80 p-3 font-mono text-[10px] uppercase tracking-wider text-[#A89BBF]">
          Zero-Upload Browser Sandbox
        </div>
      </aside>

      {/* Tablet & Desktop Collapsible Sidebar */}
      <aside
        aria-label="Workspace Navigation"
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[#DDD6FE]/14 bg-[#0B0615]/82 py-4 backdrop-blur-xl transition-[width] duration-200 md:flex ${
          collapsed ? 'w-[74px] px-2.5' : 'w-60 px-3'
        }`}
      >
        <div
          className={`mb-6 flex items-center ${
            collapsed ? 'justify-center' : 'justify-between px-1.5'
          }`}
        >
          <BrandLogo compact={collapsed} />
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDD6FE]/18 bg-[#130B23]/80 text-[#C4B5FD] transition-colors hover:border-[#DDD6FE]/40 hover:text-white cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="mb-4 flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDD6FE]/18 bg-[#130B23]/80 text-[#C4B5FD] transition-colors hover:border-[#DDD6FE]/40 hover:text-white cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 space-y-1">
          {sidebarNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center rounded-xl py-2.5 text-sm font-medium transition-all duration-150 ${
                    collapsed ? 'justify-center px-0' : 'gap-3 px-3'
                  } ${
                    isActive
                      ? 'border border-[#DDD6FE]/25 bg-gradient-to-r from-[#8B5CF6]/25 to-[#6D28D9]/15 text-white shadow-[0_0_20px_-8px_rgba(139,92,246,0.65)]'
                      : 'border border-transparent text-[#DDD6FE]/80 hover:bg-[#8B5CF6]/12 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-4 border-t border-[#DDD6FE]/12 pt-3">
          {collapsed ? (
            <div
              title="Local Browser Sandbox"
              className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDD6FE]/15 bg-[#130B23]/75"
            >
              <span className="h-2 w-2 rounded-full bg-[#67E8F9]" />
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-[#DDD6FE]/12 bg-[#130B23]/75 px-3 py-2.5">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#67E8F9]" />
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] uppercase tracking-wider text-white">
                  Local Sandbox
                </p>
                <p className="truncate font-mono text-[10px] text-[#A89BBF]">
                  Audio stays on device
                </p>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
