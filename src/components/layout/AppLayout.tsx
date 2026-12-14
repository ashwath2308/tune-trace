import type { ReactNode } from 'react';
import { AmbientParticles } from '../visuals/AmbientParticles';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#1F2123] text-[#F8F2E9]">
      <AmbientParticles />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
