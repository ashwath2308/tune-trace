import { useEffect, useRef } from 'react';

// U+FE0E asks for the plain text glyph, so symbols take the canvas fill colour instead of emoji art.
const SYMBOLS = ['♪', '♫', '♩', '♬', '♭', '♯'].map((symbol) => `${symbol}\uFE0E`);

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  symbol: string;
  tilt: number;
  swayPhase: number;
}

export function AmbientParticles() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const count = 28;
    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.16,
      vy: -0.08 - Math.random() * 0.14,
      size: 24 + Math.random() * 18,
      alpha: 0.35 + Math.random() * 0.25,
      symbol: SYMBOLS[idx % SYMBOLS.length],
      tilt: (Math.random() - 0.5) * 0.4,
      swayPhase: Math.random() * Math.PI * 2,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const p of particles) {
        if (!reducedMotion) {
          p.x += p.vx;
          p.y += p.vy;
          p.swayPhase += 0.008;
          if (p.y < -50) {
            p.y = height + 50;
            p.x = Math.random() * width;
          }
          if (p.x < -50) p.x = width + 50;
          if (p.x > width + 50) p.x = -50;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.tilt + Math.sin(p.swayPhase) * 0.15);
        ctx.font = `${p.size}px "Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols 2", "Noto Music", sans-serif`;
        ctx.fillStyle = `rgba(201, 133, 82, ${p.alpha})`;
        ctx.fillText(p.symbol, 0, 0);
        ctx.restore();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-75"
    />
  );
}
