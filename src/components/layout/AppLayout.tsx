import type { ReactNode } from 'react';
import { AmbientParticles } from '../visuals/AmbientParticles';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0B0615] text-white">
      {/* Mathematical coordinate grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-ai-matrix opacity-70"
      />

      {/* Deep violet radial ambient lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-56 left-1/2 h-[38rem] w-[54rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.22)_0%,rgba(109,40,217,0.12)_45%,transparent_75%)] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/3 -left-40 h-[28rem] w-[28rem] rounded-full bg-[#6D28D9]/18 blur-[140px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 right-0 h-[26rem] w-[26rem] rounded-full bg-[#A855F7]/12 blur-[150px]"
      />

      <AmbientParticles />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
