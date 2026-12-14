import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Sparkles } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { createLevels, readBand, updateLevels } from '../../lib/audio-visuals/live-levels';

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
  /** When true, movement comes only from the playing track; otherwise a fixed idle pattern runs. */
  followAudio?: boolean;
  isAudioPlaying?: boolean;
  analyserNode?: AnalyserNode | null;
}

interface AudioTap {
  analyser: AnalyserNode;
  frequency: Uint8Array<ArrayBuffer>;
  samples: Uint8Array<ArrayBuffer>;
}

const WAVE_POINTS = 96;

function createParticles(): FreqParticle[] {
  return Array.from({ length: 34 }, (_, idx) => ({
    t: Math.random(),
    speed: 0.0007 + Math.random() * 0.0014,
    offsetY: (Math.random() - 0.5) * 44,
    radius: 1 + Math.random() * 1.8,
    alpha: 0.35 + Math.random() * 0.55,
    isCyan: idx % 7 === 0,
  }));
}

export function WaveformVisualizer({
  speedMultiplier = 1,
  followAudio = false,
  isAudioPlaying = false,
  analyserNode = null,
}: WaveformVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const tapRef = useRef<AudioTap | null>(null);
  // Kept across effect runs so hovering or pausing does not restart the animation.
  const [motion] = useState(() => ({
    phase: 0,
    particles: createParticles(),
    levels: createLevels(),
    peaks: createLevels(),
    wave: new Float32Array(WAVE_POINTS),
    bars: new Float32Array(0),
  }));

  // A separate, finer analyser fed by the player's one, so playback and the spectrum are unaffected.
  useEffect(() => {
    if (!analyserNode) return;
    const analyser = analyserNode.context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.6;
    analyserNode.connect(analyser);
    tapRef.current = {
      analyser,
      frequency: new Uint8Array(analyser.frequencyBinCount),
      samples: new Uint8Array(analyser.fftSize),
    };
    motion.peaks = createLevels();
    return () => {
      tapRef.current = null;
      try {
        analyserNode.disconnect(analyser);
      } catch {
        // The player already tore down its audio graph.
      }
    };
  }, [analyserNode, motion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationFrameId = 0;
    const { particles, levels, peaks, wave } = motion;
    let width = 0;
    let height = 0;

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

    const readAudio = () => {
      const tap = isAudioPlaying ? tapRef.current : null;
      if (tap) {
        tap.analyser.getByteFrequencyData(tap.frequency);
        tap.analyser.getByteTimeDomainData(tap.samples);
      }
      const sampleRate = tap?.analyser.context.sampleRate ?? 44_100;
      updateLevels(levels, peaks, tap?.frequency ?? null, sampleRate);

      // Smoothed outline of the sound wave itself, averaged down to a few points.
      const chunk = tap ? Math.floor(tap.samples.length / WAVE_POINTS) : 0;
      for (let i = 0; i < WAVE_POINTS; i++) {
        let target = 0;
        if (tap) {
          for (let j = 0; j < chunk; j++) target += tap.samples[i * chunk + j] - 128;
          target /= chunk * 128;
        }
        wave[i] += (target - wave[i]) * 0.3;
      }
      for (let i = 1; i < WAVE_POINTS - 1; i++) {
        wave[i] = (wave[i - 1] + wave[i] * 2 + wave[i + 1]) / 4;
      }

      // One bar per slice of pitch: low notes on the left, high notes on the right.
      const barCount = Math.max(44, Math.floor(width / 10));
      if (motion.bars.length !== barCount) motion.bars = new Float32Array(barCount);
      for (let i = 0; i < barCount; i++) {
        const from = 50 * Math.pow(160, i / barCount);
        const to = 50 * Math.pow(160, (i + 1) / barCount);
        const target = tap ? Math.pow(readBand(tap.frequency, sampleRate, from, to), 1.8) : 0;
        const current = motion.bars[i];
        motion.bars[i] = current + (target - current) * (target > current ? 0.5 : 0.14);
      }
    };

    const waveAt = (t: number) => {
      const position = t * (WAVE_POINTS - 1);
      const index = Math.min(WAVE_POINTS - 2, Math.floor(position));
      return wave[index] + (wave[index + 1] - wave[index]) * (position - index);
    };

    // Vertical offset of the main line: the strongest band swells the curve, the live sound wave shapes it.
    const primaryOffset = (t: number, currentPhase: number) => {
      const slow = Math.sin(t * 11 + currentPhase * 1.35) * (height * 0.24);
      const fast = Math.sin(t * 22 - currentPhase * 0.85) * (height * 0.09);
      if (!followAudio) return slow + fast;
      const swell = Math.max(levels.bass, levels.mid * 0.8, levels.high * 0.6);
      return slow * swell + fast * levels.mid * 1.4 - waveAt(t) * height * 0.45;
    };

    const drawFrame = (currentPhase: number) => {
      if (width <= 0 || height <= 0) return;

      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const midY = height / 2;
      const minDim = Math.min(width, height);

      // Subtle concentric circular sound-wave resonance patterns (white-lavender)
      const ringCount = 5;
      for (let r = 1; r <= ringCount; r++) {
        const pulse = followAudio
          ? levels.bass * (4 + r * 3)
          : Math.sin(currentPhase * 0.8 - r * 0.7) * 4;
        const radius = minDim * (0.14 * r) + pulse;
        if (radius <= 0) continue;

        ctx.beginPath();
        ctx.arc(cx, midY, radius, 0, Math.PI * 2);
        ctx.strokeStyle =
          r === 2
            ? 'rgba(184, 92, 62, 0.1)'
            : `rgba(235, 198, 165, ${Math.max(0.04, 0.17 - r * 0.025)})`;
        ctx.lineWidth = r === 1 ? 1.25 : 1;
        ctx.stroke();
      }

      // Faint coordinate crosshairs
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(235, 198, 165, 0.1)';
      ctx.lineWidth = 1;
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.moveTo(cx, 12);
      ctx.lineTo(cx, height - 12);
      ctx.stroke();

      // Harmonic density bars (flat terracotta)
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
        const barHeight = followAudio
          ? Math.max(3, (motion.bars[i] ?? 0) * height * 0.85)
          : Math.max(4, Math.abs(env) * (height * 0.48));
        const x = i * barStep + (barStep - barWidth) / 2;
        const y = midY - barHeight / 2;

        ctx.fillStyle = 'rgba(184, 92, 62, 0.42)';
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 0);
        ctx.fill();
      }

      const harmonicGain = followAudio ? levels.mid * 1.4 : 1;
      const phaseGain = followAudio ? levels.high * 1.8 : 1;

      // Secondary phase trace: follows the high sounds
      ctx.beginPath();
      for (let x = 0; x <= width; x += 2) {
        const t = x / width;
        const win = Math.pow(Math.sin(t * Math.PI), 1.1);
        const y =
          midY +
          win *
            phaseGain *
            (Math.sin(t * 20 - currentPhase * 1.25) * (height * 0.12) +
              Math.cos(t * 37 + currentPhase * 0.7) * (height * 0.05));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(184, 92, 62, 0.48)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Secondary harmonic contour: follows the middle sounds
      ctx.beginPath();
      for (let x = 0; x <= width; x += 2) {
        const t = x / width;
        const win = Math.sin(t * Math.PI);
        const y =
          midY +
          win *
            harmonicGain *
            (Math.cos(t * 14 + currentPhase * 0.95) * (height * 0.18) +
              Math.sin(t * 26 - currentPhase * 1.2) * (height * 0.07));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(201, 133, 82, 0.75)';
      ctx.lineWidth = 1.7;
      ctx.stroke();

      // Primary harmonic trace
      ctx.beginPath();
      for (let x = 0; x <= width; x += 2) {
        const t = x / width;
        const win = Math.pow(Math.sin(t * Math.PI), 0.75);
        const y =
          midY +
          win * primaryOffset(t, currentPhase);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#F8F2E9';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Floating frequency particles (mostly white & lavender)
      for (const p of particles) {
        if (!reducedMotion && isPlaying) {
          p.t += p.speed * (followAudio ? levels.overall * 2.5 : 1);
          if (p.t > 1) p.t = 0;
        }
        const win = Math.sin(p.t * Math.PI);
        const px = p.t * width;
        const waveY =
          midY +
          win * primaryOffset(p.t, currentPhase);
        const py = waveY + p.offsetY * win * (followAudio ? 0.25 + levels.high * 1.2 : 1);

        ctx.beginPath();
        ctx.arc(px, py, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.isCyan
          ? `rgba(184, 92, 62, ${p.alpha * win})`
          : `rgba(248, 242, 233, ${p.alpha * win})`;
        ctx.fill();
      }

      // Interactive inspection scanline
      if (hoverX !== null && hoverX >= 0 && hoverX <= width) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(248, 242, 233, 0.55)';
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
          win * primaryOffset(normHover, currentPhase);

        ctx.beginPath();
        ctx.arc(hoverX, traceY, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#F8F2E9';
        ctx.fill();
      }
    };

    const render = () => {
      if (followAudio && isPlaying && !reducedMotion) readAudio();
      drawFrame(motion.phase);
      if (isPlaying && !reducedMotion) {
        motion.phase += followAudio ? 0.05 * levels.overall : 0.024 * speedMultiplier;
        animationFrameId = window.requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      resizeObserver.disconnect();
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying, hoverX, speedMultiplier, followAudio, isAudioPlaying, motion]);

  return (
    <GlassCard accent="violet" className="relative overflow-hidden p-4 sm:p-6">
      {/* Console Top Header */}
      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#4B4F55] pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-[#F8F2E9]" />
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F8F2E9]">
            Harmonic Manifold · Visual Preview
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-3.5 font-mono text-[11px] text-[#B3B6BA] sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#F8F2E9]" />
              Melodic Contour
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#C98552]" />
              Harmonic Field
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#B85C3E]" />
              Phase
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            aria-label={isPlaying ? 'Pause waveform preview' : 'Play waveform preview'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#4B4F55] bg-[#34373B]/85 px-2.5 py-1.5 font-mono text-[11px] text-[#F8F2E9] transition-colors hover:border-[#C98552] hover:bg-[#C98552]/25 cursor-pointer"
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
          className="hidden shrink-0 select-none flex-col justify-between whitespace-nowrap py-2 text-right font-mono text-[10px] text-[#B3B6BA] sm:flex"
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
          className="relative h-52 w-full overflow-hidden rounded-xl border border-[#4B4F55] bg-[#181A1C]/92 sm:h-64"
        >
          <canvas ref={canvasRef} className="block h-full w-full" />
        </div>
      </div>

      {/* Bottom Time Ruler & Architecture Tag */}
      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[10px] text-[#B3B6BA]">
        <div className="flex items-center gap-4 sm:gap-8">
          <span>00:00</span>
          <span>00:45</span>
          <span className="hidden sm:inline">01:30</span>
          <span>02:15</span>
          <span>03:00</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[#F8F2E9]">
          <Sparkles className="h-3 w-3 text-[#C98552]" />
          AI Signal Topology Preview
        </span>
      </div>
    </GlassCard>
  );
}
