import {
  AlertCircle,
  AudioWaveform,
  CheckCircle2,
  LoaderCircle,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { FingerprintTrackState } from '../../types/audio.types';
import { GlassCard } from '../ui/GlassCard';
import { GlowButton } from '../ui/GlowButton';

interface FingerprintStatusPanelProps {
  tracks: FingerprintTrackState[];
  onCancel: (trackId: string) => void;
  onRemove: (trackId: string) => void;
}

function getStatusLabel(track: FingerprintTrackState): string {
  if (track.processingStatus === 'running') {
    return `Generating fingerprints · ${track.progress?.stage ?? 'starting'}`;
  }
  if (track.processingStatus === 'completed') return 'Fingerprint generation complete';
  if (track.processingStatus === 'cancelled') return 'Fingerprint generation cancelled';
  return 'Fingerprint generation failed';
}

export function FingerprintStatusPanel({
  tracks,
  onCancel,
  onRemove,
}: FingerprintStatusPanelProps) {
  if (tracks.length === 0) return null;

  return (
    <GlassCard className="p-5 sm:p-6">
      <div className="mb-4">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[#DDD6FE]">
          Local Fingerprint Generation
        </p>
        <p className="mt-1 text-xs text-[#DDD6FE]/80">
          Fingerprints are generated in a browser worker and kept in memory for this session.
          Compare them with completed references saved in your local library.
        </p>
      </div>

      <ul className="space-y-3">
        {tracks.map((track) => (
          <li
            key={track.id}
            className="rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/75 p-4"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="flex min-w-0 items-start gap-3">
                {track.processingStatus === 'running' ? (
                  <LoaderCircle
                    className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#67E8F9]"
                    aria-hidden="true"
                  />
                ) : track.processingStatus === 'completed' ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"
                    aria-hidden="true"
                  />
                ) : track.processingStatus === 'failed' ? (
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-300"
                    aria-hidden="true"
                  />
                ) : (
                  <AudioWaveform
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#A89BBF]"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-semibold text-white">
                    {track.fileName}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#DDD6FE]/80">
                    {getStatusLabel(track)} · {track.durationSeconds.toFixed(1)} s ·{' '}
                    {(track.sampleRate / 1000).toFixed(1)} kHz
                  </p>
                  <p className="mt-1 text-xs text-[#DDD6FE]">
                    Fingerprints generated:{' '}
                    <span className="font-semibold text-white">
                      {track.fingerprintCount === null
                        ? '—'
                        : track.fingerprintCount.toLocaleString()}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {track.processingStatus === 'running' && (
                  <GlowButton
                    variant="secondary"
                    size="sm"
                    onClick={() => onCancel(track.id)}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel
                  </GlowButton>
                )}
                <GlowButton
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${track.fileName} fingerprints`}
                  onClick={() => onRemove(track.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </GlowButton>
              </div>
            </div>

            {track.processingStatus === 'running' && track.progress && (
              <div className="mt-3">
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B0615]"
                  role="progressbar"
                  aria-label={`Fingerprint generation progress for ${track.fileName}`}
                  aria-valuenow={Math.round(track.progress.progress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] via-[#C4B5FD] to-[#67E8F9] transition-all duration-150"
                    style={{
                      width: `${Math.min(100, Math.max(0, track.progress.progress))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {track.processingStatus === 'failed' && track.error && (
              <p role="alert" className="mt-3 text-xs leading-relaxed text-rose-200">
                {track.error}
              </p>
            )}
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}
