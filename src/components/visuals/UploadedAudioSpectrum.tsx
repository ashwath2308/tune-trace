import { useEffect, useRef } from 'react';
import { BarChart3 } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';

interface UploadedAudioSpectrumProps {
  fileName: string;
  duration: number;
  currentTime: number;
  peaks: number[];
  isPlaying: boolean;
  analyserNode: AnalyserNode | null;
  onSeek: (time: number) => void;
}

function formatSeconds(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export function UploadedAudioSpectrum({
  fileName,
  duration,
  currentTime,
  peaks,
  isPlaying,
  analyserNode,
  onSeek,
}: UploadedAudioSpectrumProps) {
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const specCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Draw actual decoded audio waveform + playback progress
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawWaveform = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = rect.width;
      const height = rect.height;
      if (width <= 0 || height <= 0) return;

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const midY = height / 2;
      const count = peaks.length || 1;
      const step = width / count;
      const barW = Math.max(1.5, step * 0.62);
      const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

      ctx.beginPath();
      ctx.strokeStyle = 'rgba(221, 214, 254, 0.14)';
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const amp = Math.max(0.05, peaks[i] ?? 0.05);
        const barH = amp * (height * 0.84);
        const x = i * step + (step - barW) / 2;
        const y = midY - barH / 2;
        const isPlayed = i / count <= progressRatio;

        ctx.fillStyle = isPlayed ? '#DDD6FE' : 'rgba(139, 92, 246, 0.45)';
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 1.5);
        ctx.fill();
      }

      if (progressRatio > 0) {
        const px = progressRatio * width;
        ctx.beginPath();
        ctx.strokeStyle = '#67E8F9';
        ctx.lineWidth = 1.5;
        ctx.moveTo(px, 4);
        ctx.lineTo(px, height - 4);
        ctx.stroke();
      }
    };

    drawWaveform();
    const ro = new ResizeObserver(drawWaveform);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [peaks, currentTime, duration]);

  // Draw live FFT frequency spectrum from AnalyserNode
  useEffect(() => {
    const canvas = specCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const freqData = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;

    const drawSpectrum = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = rect.width;
      const height = rect.height;
      if (width > 0 && height > 0) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        const bars = 48;
        const step = width / bars;
        const barW = Math.max(2, step * 0.62);

        if (analyserNode && freqData && isPlaying) {
          analyserNode.getByteFrequencyData(freqData);
        }

        for (let i = 0; i < bars; i++) {
          const binIdx = freqData
            ? Math.min(freqData.length - 1, Math.floor((i / bars) * (freqData.length * 0.75)))
            : 0;
          const level = isPlaying && freqData ? freqData[binIdx] / 255 : 0.04;
          const barH = Math.max(3, level * (height - 12));
          const x = i * step + (step - barW) / 2;
          const y = height - barH;

          const grad = ctx.createLinearGradient(0, y, 0, height);
          grad.addColorStop(0, '#FFFFFF');
          grad.addColorStop(0.45, '#C4B5FD');
          grad.addColorStop(1, '#6D28D9');
          ctx.fillStyle = grad;

          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, 2);
          ctx.fill();
        }
      }

      if (isPlaying && analyserNode) {
        rafId = window.requestAnimationFrame(drawSpectrum);
      }
    };

    drawSpectrum();
    const ro = new ResizeObserver(drawSpectrum);
    ro.observe(canvas);

    return () => {
      ro.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, analyserNode]);

  return (
    <GlassCard accent="cyan" className="p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD6FE]/14 pb-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#67E8F9]" />
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-white">
            Uploaded Track Signal — Waveform &amp; Frequency Spectrum
          </span>
        </div>
        <span className="font-mono text-xs text-[#DDD6FE]">
          {fileName} · {formatSeconds(currentTime)} / {formatSeconds(duration)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[#DDD6FE]/80">
            Actual Audio Waveform (PCM Amplitude)
          </p>
          <div
            className="h-28 w-full cursor-crosshair overflow-hidden rounded-xl border border-[#DDD6FE]/16 bg-[#0B0615]/90 p-2"
            onPointerDown={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
              onSeek(ratio * duration);
            }}
          >
            <canvas ref={waveCanvasRef} className="pointer-events-none block h-full w-full" />
          </div>
        </div>

        <div>
          <p className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#DDD6FE]/80">
            <span>Frequency Spectrum (FFT)</span>
            <span>{isPlaying ? 'Live' : 'Paused'}</span>
          </p>
          <div className="h-28 w-full overflow-hidden rounded-xl border border-[#DDD6FE]/16 bg-[#0B0615]/90 p-2">
            <canvas ref={specCanvasRef} className="block h-full w-full" />
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
