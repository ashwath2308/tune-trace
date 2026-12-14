import { useEffect, useRef } from 'react';
import { Activity, AudioWaveform, Music2 } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { PITCH_CLASS_NAMES } from '../../lib/audio-features/chroma';
import type { AudioFeatureResult } from '../../lib/audio-features/feature-types';

interface AudioFeatureVisualizationsProps {
  features: AudioFeatureResult;
}

function useCanvasDraw(
  draw: (context: CanvasRenderingContext2D, width: number, height: number) => void,
  dependencies: readonly unknown[],
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const render = () => {
      const bounds = canvas.getBoundingClientRect();
      const width = Math.floor(bounds.width);
      const height = Math.floor(bounds.height);
      if (width <= 0 || height <= 0) return;

      canvas.width = width;
      canvas.height = height;
      context.setTransform(1, 0, 0, 1, 0, 0);
      draw(context, width, height);
    };

    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, dependencies);

  return canvasRef;
}

function drawSpectrogram(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  features: AudioFeatureResult,
): void {
  const { spectrogram, frameTimestamps, frequencyBins, stftConfiguration } = features;
  const frameCount = frameTimestamps.length;
  const binCount = stftConfiguration.binCount;
  let maximum = 0;
  for (const magnitude of spectrogram) maximum = Math.max(maximum, magnitude);

  context.clearRect(0, 0, width, height);
  context.fillStyle = '#0B0615';
  context.fillRect(0, 0, width, height);
  if (maximum <= 0 || frameCount === 0) return;

  const image = context.createImageData(width, height);
  const maximumDb = 20 * Math.log10(maximum);
  for (let x = 0; x < width; x += 1) {
    const frame = Math.min(frameCount - 1, Math.floor((x / width) * frameCount));
    for (let y = 0; y < height; y += 1) {
      const bin = Math.min(binCount - 1, Math.floor(((height - 1 - y) / height) * binCount));
      const magnitude = spectrogram[frame * binCount + bin]!;
      const decibels = magnitude > 0 ? 20 * Math.log10(magnitude) : -120;
      const intensity = Math.max(0, Math.min(1, (decibels - (maximumDb - 72)) / 72));
      const offset = (y * width + x) * 4;
      image.data[offset] = Math.round(25 + intensity * 112);
      image.data[offset + 1] = Math.round(11 + intensity * 198);
      image.data[offset + 2] = Math.round(45 + intensity * 210);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  context.strokeStyle = 'rgba(221, 214, 254, 0.18)';
  context.lineWidth = 1;
  for (let index = 1; index < 4; index += 1) {
    const y = (height * index) / 4;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.fillStyle = 'rgba(255,255,255,0.75)';
  context.font = '10px monospace';
  context.fillText(`${Math.round(frequencyBins[binCount - 1]!)} Hz`, 8, 14);
  context.fillText('0 Hz', 8, height - 6);
}

function drawChroma(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  features: AudioFeatureResult,
): void {
  const frameCount = features.frameTimestamps.length;
  const pitchCount = PITCH_CLASS_NAMES.length;
  const cellHeight = height / pitchCount;
  const image = context.createImageData(width, height);

  for (let x = 0; x < width; x += 1) {
    const frame = Math.min(frameCount - 1, Math.floor((x / width) * frameCount));
    for (let y = 0; y < height; y += 1) {
      const pitchClass = Math.min(pitchCount - 1, Math.floor(y / cellHeight));
      const energy = features.chroma[frame * pitchCount + pitchClass] ?? 0;
      const intensity = Math.max(0, Math.min(1, Math.sqrt(energy * pitchCount)));
      const offset = (y * width + x) * 4;
      image.data[offset] = Math.round(25 + intensity * 150);
      image.data[offset + 1] = Math.round(11 + intensity * 220);
      image.data[offset + 2] = Math.round(45 + intensity * 210);
      image.data[offset + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  context.strokeStyle = 'rgba(221, 214, 254, 0.24)';
  context.lineWidth = 1;
  for (let pitchClass = 0; pitchClass <= pitchCount; pitchClass += 1) {
    const y = Math.round(pitchClass * cellHeight);
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
}

function drawOnsetStrength(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  features: AudioFeatureResult,
): void {
  const values = features.onsetStrength;
  const frameCount = values.length;
  const padding = 8;
  const plotHeight = height - padding * 2;
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#0B0615';
  context.fillRect(0, 0, width, height);
  context.strokeStyle = 'rgba(221, 214, 254, 0.14)';
  context.lineWidth = 1;
  for (let index = 1; index < 4; index += 1) {
    const y = padding + (plotHeight * index) / 4;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  if (frameCount === 0) return;
  context.beginPath();
  context.strokeStyle = '#67E8F9';
  context.lineWidth = 1.5;
  values.forEach((value, frame) => {
    const x = (frame / Math.max(1, frameCount - 1)) * width;
    const y = padding + (1 - value) * plotHeight;
    if (frame === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();

  context.fillStyle = '#DDD6FE';
  for (const timestamp of features.onsetTimestamps) {
    const x = (timestamp / features.metadata.durationSeconds) * width;
    context.fillRect(x - 1, padding, 2, plotHeight);
  }
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${remaining.toFixed(1).padStart(4, '0')}`;
}

export function AudioFeatureVisualizations({ features }: AudioFeatureVisualizationsProps) {
  const spectrogramRef = useCanvasDraw(
    (context, width, height) => drawSpectrogram(context, width, height, features),
    [features],
  );
  const chromaRef = useCanvasDraw(
    (context, width, height) => drawChroma(context, width, height, features),
    [features],
  );
  const onsetRef = useCanvasDraw(
    (context, width, height) => drawOnsetStrength(context, width, height, features),
    [features],
  );

  const frameCount = features.frameTimestamps.length;
  const binCount = features.stftConfiguration.binCount;

  return (
    <div className="space-y-5">
      <GlassCard accent="violet" className="p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#67E8F9]" />
            <div>
              <h2 className="font-display text-sm font-semibold text-white">STFT Spectrogram</h2>
              <p className="text-xs text-[#DDD6FE]/75">
                Hann-windowed magnitude spectrum · frame × frequency bin
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] text-[#C4B5FD]">
            {frameCount} frames · {binCount} bins
          </span>
        </div>
        <div className="h-52 overflow-hidden rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615] sm:h-64">
          <canvas
            ref={spectrogramRef}
            role="img"
            aria-label="Spectrogram calculated from the uploaded audio; time runs left to right and frequency runs bottom to top."
            className="block h-full w-full"
          />
        </div>
        <div className="mt-2 flex justify-between font-mono text-[10px] text-[#A89BBF]">
          <span>0:00</span>
          <span>{formatDuration(features.metadata.durationSeconds)}</span>
        </div>
      </GlassCard>

      <GlassCard className="p-5 sm:p-6">
        <div className="mb-3 flex items-center gap-2">
          <Music2 className="h-4 w-4 text-[#67E8F9]" />
          <div>
            <h2 className="font-display text-sm font-semibold text-white">12-Class Chroma</h2>
            <p className="text-xs text-[#DDD6FE]/75">
              Normalized pitch-class energy per frame; color intensity indicates relative energy.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2">
          <div className="flex h-48 flex-col justify-between py-0.5 font-mono text-[9px] text-[#DDD6FE]/80 sm:h-56">
            {PITCH_CLASS_NAMES.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
          <div className="h-48 overflow-hidden rounded-lg border border-[#DDD6FE]/15 bg-[#0B0615] sm:h-56">
            <canvas
              ref={chromaRef}
              role="img"
              aria-label="Chroma heatmap calculated from uploaded audio with pitch classes C through B shown from top to bottom."
              className="block h-full w-full"
            />
          </div>
        </div>
        <div className="mt-2 flex justify-between font-mono text-[10px] text-[#A89BBF]">
          <span>0:00</span>
          <span>{formatDuration(features.metadata.durationSeconds)}</span>
        </div>
      </GlassCard>

      <GlassCard accent="cyan" className="p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AudioWaveform className="h-4 w-4 text-[#67E8F9]" />
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Spectral Flux Onset Strength
              </h2>
              <p className="text-xs text-[#DDD6FE]/75">
                Positive spectral change between adjacent frames; markers are detected attacks, not beats.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] text-[#C4B5FD]">
            {features.onsetTimestamps.length} detected
          </span>
        </div>
        <div className="h-36 overflow-hidden rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]">
          <canvas
            ref={onsetRef}
            role="img"
            aria-label="Normalized spectral flux onset strength calculated from the uploaded audio; vertical markers indicate detected spectral attacks."
            className="block h-full w-full"
          />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-lg border border-[#DDD6FE]/12 bg-[#0B0615]/70 p-3">
            <p className="font-mono text-[10px] uppercase text-[#A89BBF]">Onset density</p>
            <p className="mt-1 text-white">
              {features.rhythmicFeatures.onsetDensityPerMinute.toFixed(1)} / min
            </p>
          </div>
          <div className="rounded-lg border border-[#DDD6FE]/12 bg-[#0B0615]/70 p-3">
            <p className="font-mono text-[10px] uppercase text-[#A89BBF]">Median onset interval</p>
            <p className="mt-1 text-white">
              {features.rhythmicFeatures.medianInterOnsetIntervalSeconds === null
                ? 'Not enough onsets'
                : `${features.rhythmicFeatures.medianInterOnsetIntervalSeconds.toFixed(3)} s`}
            </p>
          </div>
          <div className="rounded-lg border border-[#DDD6FE]/12 bg-[#0B0615]/70 p-3">
            <p className="font-mono text-[10px] uppercase text-[#A89BBF]">Interpretation</p>
            <p className="mt-1 text-white">Spectral attacks, not beat tracking</p>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
