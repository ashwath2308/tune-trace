import { Link } from 'react-router-dom';
import { Activity, AudioWaveform, Info, Music2, RotateCcw, XCircle } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { GlowButton } from '../ui/GlowButton';
import type { FeatureExtractionStatus } from '../../context/AudioFeatureContext';
import type { FeatureExtractionProgress } from '../../lib/audio-features/feature-types';
import {
  MAX_AUDIO_DURATION_SECONDS,
  MAX_AUDIO_FILE_SIZE_MB,
} from '../../lib/audio-validation';

interface AnalysisControlsProps {
  hasAudio: boolean;
  status: FeatureExtractionStatus;
  progress: number;
  progressStage?: FeatureExtractionProgress['stage'];
  error: string | null;
  hasFeatures: boolean;
  onStart: () => void;
  onCancel: () => void;
  onRetry: () => void;
}

const stages = [
  { label: 'STFT Spectrogram', icon: Activity },
  { label: '12-Class Chroma', icon: Music2 },
  { label: 'Spectral Flux Onsets', icon: AudioWaveform },
];

export function AnalysisControls({
  hasAudio,
  status,
  progress,
  progressStage,
  error,
  hasFeatures,
  onStart,
  onCancel,
  onRetry,
}: AnalysisControlsProps) {
  return (
    <GlassCard className="p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div className="flex-1 space-y-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#B3B6BA]">
              Local Feature Extraction
            </p>
            <p className="mt-1 text-xs text-[#B3B6BA]">
              Feature analysis runs in a browser worker. Fingerprint comparison is a separate
              operation against your local reference library.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {stages.map(({ label, icon: Icon }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#4B4F55] bg-[#181A1C]/75 px-2.5 py-1.5 font-mono text-[10px] text-[#F8F2E9]"
              >
                <Icon className="h-3 w-3 text-[#C98552]" />
                {label}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {status === 'running' ? (
            <GlowButton variant="secondary" size="md" onClick={onCancel}>
              <XCircle className="h-4 w-4" />
              Cancel
            </GlowButton>
          ) : status === 'completed' ? (
            <GlowButton variant="secondary" size="md" onClick={onRetry} disabled={!hasAudio}>
              <RotateCcw className="h-4 w-4" />
              Recalculate
            </GlowButton>
          ) : (
            <GlowButton
              size="md"
              onClick={status === 'failed' || status === 'cancelled' ? onRetry : onStart}
              disabled={!hasAudio}
              className={!hasAudio ? 'cursor-not-allowed opacity-50' : ''}
            >
              <Activity className="h-4 w-4" />
              {status === 'failed' || status === 'cancelled' ? 'Retry Extraction' : 'Extract Features'}
            </GlowButton>
          )}
        </div>
      </div>

      {(status !== 'idle' || !hasAudio) && (
        <div className="mt-5 border-t border-[#4B4F55] pt-4">
          {status !== 'idle' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-4 font-mono text-xs text-[#B3B6BA]">
                <span>
                  {status === 'running'
                    ? `Computing ${progressStage ?? 'audio features'}...`
                    : status === 'cancelled'
                      ? 'Feature extraction cancelled'
                      : status === 'failed'
                        ? 'Feature extraction failed'
                        : 'Feature extraction complete'}
                </span>
                <span className="shrink-0 text-[#F8F2E9]">{Math.round(progress)}%</span>
              </div>
              <div
                className="h-2 w-full overflow-hidden border border-[#4B4F55] bg-[#181A1C]"
                role="progressbar"
                aria-valuenow={Math.round(progress)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full bg-[#C98552] transition-all duration-150"
                  style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                />
              </div>
            </div>
          )}

          {status === 'completed' && hasFeatures && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#4B4F55] bg-[#181A1C]/80 px-4 py-3 text-xs leading-relaxed text-[#B3B6BA]">
              <span>
                STFT, chroma, and onset features were calculated from this track. Fingerprint
                comparison evidence appears in the separate comparison report.
              </span>
              <Link
                to="/math"
                className="shrink-0 font-mono text-xs text-[#EBC6A5] underline-offset-4 hover:text-[#F8F2E9] hover:underline"
              >
                View feature data
              </Link>
            </div>
          )}

          {status === 'failed' && error && (
            <p role="alert" className="mt-3 text-xs leading-relaxed text-rose-200">
              {error}
            </p>
          )}

          {!hasAudio && status === 'idle' && (
            <p className="font-mono text-xs text-[#B3B6BA]">
              Upload an MP3 or WAV track (up to {MAX_AUDIO_DURATION_SECONDS / 60} minutes,{' '}
              {MAX_AUDIO_FILE_SIZE_MB} MB) above to extract features.
            </p>
          )}
          {status === 'cancelled' && (
            <p className="mt-2 text-xs text-[#B3B6BA]">
              No partial feature result was kept. You can run the extraction again.
            </p>
          )}
        </div>
      )}

      <div className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-[#B3B6BA]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C98552]" />
        <p>Detected onsets indicate spectral attacks, not musical beats or tempo.</p>
      </div>
    </GlassCard>
  );
}
