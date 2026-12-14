import { Activity, AudioWaveform, Cpu, Music2, Sigma, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AudioFeatureVisualizations } from '../components/workspace/AudioFeatureVisualizations';
import { MathematicalComparisonPanel } from '../components/workspace/MathematicalComparisonPanel';
import { MathPanel } from '../components/workspace/MathPanel';
import { Badge } from '../components/ui/Badge';
import { GlassCard } from '../components/ui/GlassCard';
import { GlowButton } from '../components/ui/GlowButton';
import { useAudioFeatures } from '../context/AudioFeatureContext';
import {
  MAX_AUDIO_DURATION_SECONDS,
  MAX_AUDIO_FILE_SIZE_MB,
} from '../lib/audio-validation';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MathAnalysisPage() {
  const {
    track,
    features,
    extractionStatus,
    extractionProgress,
    extractionError,
    startExtraction,
    cancelExtraction,
  } = useAudioFeatures();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="border-b border-[#DDD6FE]/14 pb-5">
        <Badge tone="violet" className="mb-3">
          <Sigma className="h-3 w-3 text-[#67E8F9]" />
          Mathematical Audio Features
        </Badge>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Audio Feature Analysis
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#DDD6FE]/85">
          Inspect the actual spectrogram, pitch-class energy, and spectral attacks calculated from
          the track currently loaded in this browser session.
        </p>
      </div>

      <MathPanel defaultOpenAll />

      {!track ? (
        <GlassCard accent="violet" className="p-6 sm:p-8">
          <h2 className="font-display text-lg font-semibold text-white">
            Upload a track to calculate its features
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#DDD6FE]/85">
            Upload and decode an MP3 or WAV (up to {MAX_AUDIO_DURATION_SECONDS / 60} minutes and{' '}
            {MAX_AUDIO_FILE_SIZE_MB} MB) in the workspace first. Feature
            extraction uses that decoded audio locally; it does not decode the file again.
          </p>
          <div className="mt-5">
            <GlowButton to="/workspace" size="sm">
              Open Upload Workspace
            </GlowButton>
          </div>
        </GlassCard>
      ) : (
        <>
          <GlassCard className="p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#A89BBF]">
                  Loaded source · browser memory only
                </p>
                <h2 className="mt-1 truncate font-display text-base font-semibold text-white">
                  {track.metadata.fileName}
                </h2>
                <p className="mt-1 font-mono text-xs text-[#DDD6FE]/80">
                  {track.metadata.duration.toFixed(2)} s · {formatBytes(track.metadata.fileSizeBytes)} ·{' '}
                  {(track.metadata.sampleRate / 1000).toFixed(1)} kHz ·{' '}
                  {track.metadata.numberOfChannels} channel
                  {track.metadata.numberOfChannels === 1 ? '' : 's'}
                </p>
              </div>

              {extractionStatus === 'running' ? (
                <GlowButton variant="secondary" size="sm" onClick={cancelExtraction}>
                  <XCircle className="h-4 w-4" />
                  Cancel Extraction
                </GlowButton>
              ) : (
                <GlowButton
                  size="sm"
                  onClick={() => void startExtraction()}
                  disabled={Boolean(features)}
                >
                  <Cpu className="h-4 w-4" />
                  {features ? 'Features Calculated' : 'Calculate Features'}
                </GlowButton>
              )}
            </div>

            {extractionStatus === 'running' && (
              <div className="mt-4 border-t border-[#DDD6FE]/12 pt-4">
                <div className="mb-2 flex justify-between font-mono text-xs text-[#DDD6FE]">
                  <span>Calculating {extractionProgress?.stage ?? 'audio features'} in a worker</span>
                  <span>{Math.round(extractionProgress?.progress ?? 0)}%</span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded-full bg-[#0B0615]"
                  role="progressbar"
                  aria-valuenow={Math.round(extractionProgress?.progress ?? 0)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] via-[#C4B5FD] to-[#67E8F9]"
                    style={{ width: `${extractionProgress?.progress ?? 0}%` }}
                  />
                </div>
              </div>
            )}

            {extractionStatus === 'failed' && extractionError && (
              <p role="alert" className="mt-3 text-sm text-rose-200">
                Feature extraction failed: {extractionError}
              </p>
            )}
            {extractionStatus === 'cancelled' && (
              <p className="mt-3 text-xs text-[#DDD6FE]/75">
                Extraction cancelled; no partial feature data was retained.
              </p>
            )}
          </GlassCard>

          {features ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <GlassCard className="p-4">
                  <p className="font-mono text-[10px] uppercase text-[#A89BBF]">Processed in</p>
                  <p className="mt-1 font-display text-base font-semibold text-white">
                    {features.processingDurationMs.toFixed(1)} ms
                  </p>
                </GlassCard>
                <GlassCard className="p-4">
                  <p className="font-mono text-[10px] uppercase text-[#A89BBF]">Analysis rate</p>
                  <p className="mt-1 font-display text-base font-semibold text-white">
                    {features.stftConfiguration.sampleRate.toLocaleString()} Hz
                  </p>
                </GlassCard>
                <GlassCard className="p-4">
                  <p className="font-mono text-[10px] uppercase text-[#A89BBF]">STFT frames</p>
                  <p className="mt-1 font-display text-base font-semibold text-white">
                    {features.frameTimestamps.length.toLocaleString()}
                  </p>
                </GlassCard>
                <GlassCard className="p-4">
                  <p className="font-mono text-[10px] uppercase text-[#A89BBF]">Engine version</p>
                  <p className="mt-1 font-display text-base font-semibold text-white">
                    {features.featureExtractionVersion}
                  </p>
                </GlassCard>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-[#DDD6FE]/15 bg-[#130B23]/75 px-4 py-3 text-xs leading-relaxed text-[#DDD6FE]/85">
                <Activity className="mt-0.5 h-4 w-4 shrink-0 text-[#67E8F9]" />
                <p>
                  These plots show calculated features for this source only. Chroma is pitch-class
                  energy, not note transcription; detected spectral attacks are not asserted to be
                  beats. The pairwise measurements below use these extracted features and are
                  separate from the fingerprint matcher.
                </p>
              </div>

              <AudioFeatureVisualizations features={features} />
              <MathematicalComparisonPanel
                features={features}
                queryFileName={track.metadata.fileName}
              />
            </>
          ) : extractionStatus === 'idle' ? (
            <GlassCard className="p-5 text-sm text-[#DDD6FE]/85">
              This track is decoded and ready. Calculate features to view its STFT spectrogram,
              chroma matrix, and onset-strength sequence.
              <Link
                to="/workspace"
                className="ml-1 text-[#C4B5FD] underline-offset-4 hover:text-white hover:underline"
              >
                Or open the workspace.
              </Link>
            </GlassCard>
          ) : null}
        </>
      )}

      <GlassCard className="p-5 sm:p-6">
        <h2 className="font-display text-base font-semibold text-white">
          Implemented feature representations
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { title: 'STFT', description: 'Hann-windowed magnitude spectrum over overlapping frames.', icon: Activity },
            { title: 'Chroma', description: '12 normalized pitch-class energy values per frame.', icon: Music2 },
            { title: 'Spectral Flux', description: 'Normalized positive frame-to-frame spectral change.', icon: AudioWaveform },
          ].map(({ title, description, icon: Icon }) => (
            <div key={title} className="rounded-xl border border-[#DDD6FE]/12 bg-[#0B0615]/70 p-4">
              <Icon className="h-4 w-4 text-[#67E8F9]" />
              <h3 className="mt-2 text-sm font-semibold text-white">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#DDD6FE]/75">{description}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-[#A89BBF]">
          Cosine similarity, dynamic time warping, and normalized cross-correlation compare
          mathematical feature representations only; they do not prove that recordings match.
          Audio fingerprint matching remains a separate analysis.
        </p>
      </GlassCard>
    </div>
  );
}
