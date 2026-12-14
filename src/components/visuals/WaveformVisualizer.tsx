import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Sparkles } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';

interface FreqParticle {
  t: number;
  speed: number;
  offsetY: number;
  radius: number;
  alpha: number;
  isCyan: boolean;
}

interface WaveformVisualizerProps {
  speedMultiplier?: number;
}

export function WaveformVisualizer({ speedMultiplier = 1 }: WaveformVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [hoverX, setHoverX] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationFrameId = 0;
    let phase = 0;
    let width = 0;
    let height = 0;

    const particles: FreqParticle[] = Array.from({ length: 34 }, (_, idx) => ({
      t: Math.random(),
      speed: 0.0007 + Math.random() * 0.0014,
      offsetY: (Math.random() - 0.5) * 44,
      radius: 1 + Math.random() * 1.8,
      alpha: 0.35 + Math.random() * 0.55,
      isCyan: idx % 7 === 0,
    }));

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();

    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    const drawFrame = (currentPhase: number) => {
      if (width <= 0 || height <= 0) return;

      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const midY = height / 2;
      const minDim = Math.min(width, height);

      // Subtle concentric circular sound-wave resonance patterns (white-lavender)
      const ringCount = 5;
      for (let r = 1; r <= ringCount; r++) {
        const pulse = Math.sin(currentPhase * 0.8 - r * 0.7) * 4;
        const radius = minDim * (0.14 * r) + pulse;
        if (radius <= 0) continue;

        ctx.beginPath();
        ctx.arc(cx, midY, radius, 0, Math.PI * 2);
        ctx.strokeStyle =
          r === 2
            ? 'rgba(103, 232, 249, 0.1)'
            : `rgba(221, 214, 254, ${Math.max(0.04, 0.17 - r * 0.025)})`;
        ctx.lineWidth = r === 1 ? 1.25 : 1;
        ctx.stroke();
      }

      // Faint coordinate crosshairs
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(221, 214, 254, 0.1)';
      ctx.lineWidth = 1;
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.moveTo(cx, 12);
      ctx.lineTo(cx, height - 12);
      ctx.stroke();

      // Harmonic density bars (crisp lavender-violet gradient)
      const barCount = Math.max(44, Math.floor(width / 10));
      const barStep = width / barCount;
      const barWidth = Math.max(1.5, barStep * 0.36);

      for (let i = 0; i < barCount; i++) {
        const norm = i / barCount;
        const env =
          Math.sin(norm * Math.PI) *
          (0.45 +
            0.3 * Math.sin(norm * 13 + currentPhase * 0.85) +
            0.2 * Math.cos(norm * 29 - currentPhase * 1.1));
        const barHeight = Math.max(4, Math.abs(env) * (height * 0.48));
        const x = i * barStep + (barStep - barWidth) / 2;
        const y = midY - barHeight / 2;

        const barGrad = ctx.createLinearGradient(0, y, 0, y + barHeight);
        barGrad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
        barGrad.addColorStop(0.5, 'rgba(196, 181, 253, 0.32)');
        barGrad.addColorStop(1, 'rgba(255, 255, 255, 0.16)');

        ctx.fillStyle = barGrad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }

      // Secondary cyan precision phase trace (subtle accent)
      ctx.beginPath();
      for (let x = 0; x <= width; x += 2) {
        const t = x / width;
        const win = Math.pow(Math.sin(t * Math.PI), 1.1);
        const y =
          midY +
          win *
            (Math.sin(t * 20 - currentPhase * 1.25) * (height * 0.12) +
              Math.cos(t * 37 + currentPhase * 0.7) * (height * 0.05));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.48)';
      ctx.lineWidth = 1.25;
      ctx.shadowColor = 'rgba(103, 232, 249, 0.35)';
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Secondary lavender-violet harmonic contour
      ctx.beginPath();
      for (let x = 0; x <= width; x += 2) {
        const t = x / width;
        const win = Math.sin(t * Math.PI);
        const y =
          midY +
          win *
            (Math.cos(t * 14 + currentPhase * 0.95) * (height * 0.18) +
              Math.sin(t * 26 - currentPhase * 1.2) * (height * 0.07));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(196, 181, 253, 0.75)';
      ctx.lineWidth = 1.7;
      ctx.shadowColor = 'rgba(139, 92, 246, 0.55)';
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Primary crisp white-to-lavender glowing AI harmonic trace
      ctx.beginPath();
      for (let x = 0; x <= width; x += 2) {
        const t = x / width;
        const win = Math.pow(Math.sin(t * Math.PI), 0.75);
        const y =
          midY +
          win *
            (Math.sin(t * 11 + currentPhase * 1.35) * (height * 0.24) +
              Math.sin(t * 22 - currentPhase * 0.85) * (height * 0.09));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const primaryGrad = ctx.createLinearGradient(0, 0, width, 0);
      primaryGrad.addColorStop(0, '#A855F7');
      primaryGrad.addColorStop(0.28, '#DDD6FE');
      primaryGrad.addColorStop(0.5, '#FFFFFF');
      primaryGrad.addColorStop(0.72, '#DDD6FE');
      primaryGrad.addColorStop(1, '#8B5CF6');

      ctx.strokeStyle = primaryGrad;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = 'rgba(221, 214, 254, 0.65)';
      ctx.shadowBlur = 16;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Floating frequency particles (mostly white & lavender)
      for (const p of particles) {
        if (!reducedMotion && isPlaying) {
          p.t += p.speed;
          if (p.t > 1) p.t = 0;
        }
        const win = Math.sin(p.t * Math.PI);
        const px = p.t * width;
        const waveY =
          midY +
          win *
            (Math.sin(p.t * 11 + currentPhase * 1.35) * (height * 0.24) +
              Math.sin(p.t * 22 - currentPhase * 0.85) * (height * 0.09));
        const py = waveY + p.offsetY * win;

        ctx.beginPath();
        ctx.arc(px, py, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.isCyan
          ? `rgba(103, 232, 249, ${p.alpha * win})`
          : `rgba(255, 255, 255, ${p.alpha * win})`;
        ctx.fill();
      }

      // Interactive inspection scanline
      if (hoverX !== null && hoverX >= 0 && hoverX <= width) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.moveTo(hoverX, 10);
        ctx.lineTo(hoverX, height - 10);
        ctx.stroke();
        ctx.setLineDash([]);

        const normHover = hoverX / width;
        const win = Math.pow(Math.sin(normHover * Math.PI), 0.75);
        const traceY =
          midY +
          win *
            (Math.sin(normHover * 11 + currentPhase * 1.35) * (height * 0.24) +
              Math.sin(normHover * 22 - currentPhase * 0.85) * (height * 0.09));

        ctx.beginPath();
        ctx.arc(hoverX, traceY, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = 'rgba(221, 214, 254, 0.9)';
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    };

    const render = () => {
      drawFrame(phase);
      if (isPlaying && !reducedMotion) {
        phase += 0.024 * speedMultiplier;
        animationFrameId = window.requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      resizeObserver.disconnect();
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying, hoverX, speedMultiplier]);

  return (
    <GlassCard accent="violet" className="relative overflow-hidden p-4 sm:p-6">
      {/* Ambient Violet Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 -top-20 h-56 w-56 rounded-full bg-[#6D28D9]/32 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -right-16 h-56 w-56 rounded-full bg-[#C4B5FD]/15 blur-3xl"
      />

      {/* Console Top Header */}
      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD6FE]/14 pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-white shadow-[0_0_12px_#DDD6FE]" />
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-white">
            Harmonic Manifold · Visual Preview
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-3.5 font-mono text-[11px] text-[#DDD6FE] sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-white" />
              Melodic Contour
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#C4B5FD]" />
              Harmonic Field
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#67E8F9]" />
              Phase
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            aria-label={isPlaying ? 'Pause waveform preview' : 'Play waveform preview'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6FE]/30 bg-[#1A1030]/85 px-2.5 py-1.5 font-mono text-[11px] text-white transition-colors hover:border-white/55 hover:bg-[#8B5CF6]/25 cursor-pointer"
          >
            {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {isPlaying ? 'Pause' : 'Resume'}
          </button>
        </div>
      </div>

      {/* Waveform Canvas Stage */}
      <div className="relative flex items-stretch gap-3">
        <div
          aria-hidden="true"
          className="hidden shrink-0 select-none flex-col justify-between whitespace-nowrap py-2 text-right font-mono text-[10px] text-[#DDD6FE]/80 sm:flex"
        >
          <span>+1.0 Φ</span>
          <span>+0.5</span>
          <span>0.0</span>
          <span>-0.5</span>
          <span>-1.0 Φ</span>
        </div>

        <div
          ref={containerRef}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setHoverX(e.clientX - rect.left);
          }}
          onMouseLeave={() => setHoverX(null)}
          className="relative h-52 w-full overflow-hidden rounded-xl border border-[#DDD6FE]/18 bg-[#0B0615]/92 shadow-[inset_0_0_40px_rgba(109,40,217,0.2)] sm:h-64"
        >
          <canvas ref={canvasRef} className="block h-full w-full" />
        </div>
      </div>

      {/* Bottom Time Ruler & Architecture Tag */}
      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[10px] text-[#DDD6FE]/80">
        <div className="flex items-center gap-4 sm:gap-8">
          <span>00:00</span>
          <span>00:45</span>
          <span className="hidden sm:inline">01:30</span>
          <span>02:15</span>
          <span>03:00</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-white">
          <Sparkles className="h-3 w-3 text-[#67E8F9]" />
          AI Signal Topology Preview
        </span>
      </div>
    </GlassCard>
  );
}
