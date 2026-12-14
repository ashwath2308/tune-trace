import { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { AlertCircle, FileAudio, LoaderCircle } from 'lucide-react';
import { AudioFeatureVisualizations } from '../workspace/AudioFeatureVisualizations';
import { GlowButton } from '../ui/GlowButton';
import { decodeAudioFile } from '../../lib/audio-decoder';
import { analyzeAudioWithFingerprints } from '../../lib/audio-fingerprinting/fingerprint-client';
import type { FingerprintProgress } from '../../lib/audio-fingerprinting/fingerprint-types';
import {
  computeReferenceFileDigest,
  getDuplicateReferenceTrack,
  getReferenceLibraryMathematicalSignature,
  saveReferenceTrackMathematicalSignature,
} from '../../lib/reference-library/reference-library-storage';
import type {
  MathematicalAudioSignature,
  MathematicalSignatureDetails,
} from '../../lib/reference-library/mathematical-signature-types';
import type { ReferenceLibraryTrackSummary } from '../../lib/reference-library/reference-library-types';

const equations = [
  {
    title: 'Waveform peak envelope',
    formula: String.raw`p_j=\max_{n\in B_j}|x[n]|`,
    description:
      'x[n] is a decoded PCM sample and B_j is one of the contiguous, near-equal sample blocks spanning the clip (96 buckets for normal-length audio). p_j is the bucket peak amplitude returned by the existing waveform analyzer; it is an envelope summary, not stored PCM.',
  },
  {
    title: 'Short-Time Fourier Transform',
    formula: String.raw`X(m,k)=\sum_{n=0}^{N-1}x[n+mH]w[n]e^{-j2\pi kn/N}`,
    description:
      'x[n] is the mono signal resampled to the analysis rate, m is a frame, k is a frequency bin, N is the FFT size, H is the hop size, and w[n] is the Hann window. The displayed matrix stores |X(m,k)|.',
  },
  {
    title: '12-class chroma',
    formula: String.raw`C_p(m)=\frac{\sum_{k:\,pc(k)=p}|X(m,k)|^2}{\sum_q\sum_{k:\,pc(k)=q}|X(m,k)|^2}`,
    description:
      'pc(k) maps a positive-frequency bin to its nearest MIDI pitch class. C through B are normalized per frame; a silent frame is represented by twelve zeros.',
  },
  {
    title: 'Positive spectral flux',
    formula: String.raw`F(m)=\sum_k\max(0,|X(m,k)|-|X(m-1,k)|),\qquad S(m)=\frac{F(m)}{\max_jF(j)}`,
    description:
      'F(m) sums positive magnitude increases from the previous frame. S(m) is the normalized sequence used by the existing onset detector; its markers indicate spectral attacks, not confirmed beats.',
  },
  {
    title: 'Spectral peak locations',
    formula: String.raw`\mathcal{P}=\operatorname{NMS}_{t,f}\{(m,k):f_k\in[f_{\min},f_{\max}],\ A[m,k]\ge\max(A_{\min},\rho_f M_m),\ A[m,k]\ge\rho_c\widetilde{A}^{\,noise}_{m,k}\}`,
    description:
      'A[m,k]=|X(m,k)|, M_m is the frame maximum, and A_tilde_noise is the median local noise magnitude. NMS is the existing time/frequency non-maximum suppression; detected peaks are then limited by configured spacing and count caps.',
  },
  {
    title: 'Packed fingerprint hash',
    formula: String.raw`h=\big((f_a\ll21)\,|\,(f_t\ll10)\,|\,\Delta\big)\bmod 2^{32}`,
    description:
      'f_a and f_t are the anchor and target frequency-bin indices; Δ is their frame separation. These are the existing packed-u32-11-11-10-v1 hashes; the signature displays stored hash samples without regenerating or modifying them.',
  },
] as const;

function createSignature(
  trackId: string,
  analysis: Awaited<ReturnType<typeof analyzeAudioWithFingerprints>>,
): MathematicalAudioSignature {
  const { features, fingerprints, waveformPeaks } = analysis;
  return {
    trackId,
    analysisVersion: features.featureExtractionVersion,
    processedAt: Date.now(),
    samplingRateHz: features.stftConfiguration.sampleRate,
    fftSize: features.stftConfiguration.fftSize,
    hopSize: features.stftConfiguration.hopSize,
    windowFunction: 'hann',
    waveformPeakEnvelope: waveformPeaks,
    features,
    fingerprintAlgorithmVersion: fingerprints.algorithmVersion,
    fingerprintHashFormat: fingerprints.hashFormat,
    fingerprintCount: fingerprints.records.length,
    fingerprintPeakCount: fingerprints.peaks.length,
    fingerprintConfiguration: fingerprints.configuration,
  };
}

function formatNumber(value: number, fractionDigits = 3): string {
  return Number.isFinite(value)
    ? value.toLocaleString(undefined, { maximumFractionDigits: fractionDigits })
    : 'Unavailable';
}

function maximumValue(values: Float32Array): number {
  let maximum = 0;
  for (const value of values) maximum = Math.max(maximum, value);
  return maximum;
}

function WaveformEnvelope({ peaks }: { peaks: Float32Array }) {
  const maximum = maximumValue(peaks);
  const points = Array.from(peaks, (peak, index) => {
    const x = (index / Math.max(1, peaks.length - 1)) * 800;
    const y = 66 - (maximum > 0 ? (peak / maximum) * 58 : 0);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  return (
    <svg
      viewBox="0 0 800 76"
      role="img"
      aria-label={`${peaks.length}-bucket peak-amplitude envelope calculated from decoded audio.`}
      className="h-20 w-full rounded-lg border border-[#4B4F55] bg-[#181A1C] p-1"
      preserveAspectRatio="none"
    >
      <line x1="0" y1="66" x2="800" y2="66" stroke="rgba(235,198,165,.25)" />
      <polyline
        points={points}
        fill="none"
        stroke="#C98552"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function MathematicalSignaturePanel({
  track,
}: {
  track: ReferenceLibraryTrackSummary;
}) {
  const [details, setDetails] = useState<MathematicalSignatureDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isBackfilling, setIsBackfilling] = useState(false);
  const [progress, setProgress] = useState<FingerprintProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const loadDetails = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await getReferenceLibraryMathematicalSignature(track.id);
      if (!result) throw new Error('This reference track is no longer in the library.');
      if (!mountedRef.current) return;
      setDetails(result);
    } catch (loadError) {
      if (!mountedRef.current) return;
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to retrieve the stored mathematical signature.',
      );
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    mountedRef.current = true;
    void getReferenceLibraryMathematicalSignature(track.id)
      .then((result) => {
        if (!active) return;
        if (!result) throw new Error('This reference track is no longer in the library.');
        setDetails(result);
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to retrieve the stored mathematical signature.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
      mountedRef.current = false;
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [track.id]);

  const handleBackfill = async (file: File | undefined) => {
    if (!file) return;
    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    setIsBackfilling(true);
    setProgress(null);
    setError(null);
    let decodedTrack: Awaited<ReturnType<typeof decodeAudioFile>> | null = null;
    try {
      const sourceDigest = await computeReferenceFileDigest(file);
      const duplicate = await getDuplicateReferenceTrack(sourceDigest);
      if (duplicate?.id !== track.id) {
        throw new Error(
          'Select the exact original audio file for this library track. The audio is not stored in the library.',
        );
      }

      decodedTrack = await decodeAudioFile(file);
      const analysis = await analyzeAudioWithFingerprints(
        decodedTrack.audioBuffer,
        Float32Array.from(decodedTrack.peaks),
        {
          fileName: file.name,
          signal: controller.signal,
          onProgress: setProgress,
        },
      );
      if (controller.signal.aborted) {
        throw new DOMException('Signature generation was cancelled.', 'AbortError');
      }
      if (analysis.fingerprints.records.length === 0) {
        throw new Error(
          'No fingerprints could be generated from this file, so a signature cannot be attached.',
        );
      }
      const signature = createSignature(track.id, analysis);
      await saveReferenceTrackMathematicalSignature(
        track.id,
        sourceDigest,
        analysis.fingerprints,
        signature,
      );
      await loadDetails();
    } catch (backfillError) {
      if (
        controller.signal.aborted ||
        (backfillError instanceof DOMException && backfillError.name === 'AbortError')
      ) {
        return;
      }
      setError(
        backfillError instanceof Error
          ? backfillError.message
          : 'Unable to generate and save the mathematical signature.',
      );
    } finally {
      if (decodedTrack) URL.revokeObjectURL(decodedTrack.objectUrl);
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        if (mountedRef.current) {
          setIsBackfilling(false);
          setProgress(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      }
    }
  };

  if (isLoading) {
    return (
      <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#4B4F55] bg-[#181A1C]/70 p-4 text-sm text-[#B3B6BA]">
        <LoaderCircle className="h-4 w-4 animate-spin" />
        Loading stored signature data…
      </div>
    );
  }

  const signature = details?.signature ?? null;
  const features = signature?.features;
  const fingerprintConfiguration =
    signature?.fingerprintConfiguration ?? details?.fingerprintConfiguration ?? null;
  const hashSamples = Array.from(details?.fingerprintHashPreview ?? []);
  const duration = features?.metadata.durationSeconds ?? track.durationSeconds;
  const maximumFrequency = fingerprintConfiguration?.maximumFrequencyHz ?? 5_000;

  return (
    <div className="mt-4 space-y-4 border-t border-[#4B4F55] pt-4">
      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      {!signature && (
        <div className="rounded-xl border border-[#B85C3E] bg-[#C98552]/5 p-4">
          <h4 className="text-sm font-semibold text-[#EBC6A5]">
            Mathematical signature not available
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-[#EBC6A5]">
            This track was saved without feature arrays. The original audio is not stored; select
            the exact source file to generate a signature locally without replacing its library
            fingerprints.
          </p>
          <input
            ref={fileInputRef}
            className="hidden"
            type="file"
            accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
            onChange={(event) => void handleBackfill(event.currentTarget.files?.[0])}
          />
          <GlowButton
            className="mt-3"
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isBackfilling}
          >
            {isBackfilling ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <FileAudio className="h-4 w-4" />
            )}
            {isBackfilling ? 'Generating signature locally' : 'Select original audio'}
          </GlowButton>
          {isBackfilling && progress && (
            <p className="mt-2 font-mono text-[11px] text-[#EBC6A5]">
              {progress.stage} · {Math.round(progress.progress)}%
            </p>
          )}
        </div>
      )}

      {details && (
        <section aria-label={`Mathematical signature for ${track.title}`} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[#4B4F55] bg-[#181A1C]/70 p-3">
              <p className="font-mono text-[10px] uppercase text-[#B3B6BA]">Track ID</p>
              <p className="mt-1 break-all font-mono text-xs text-[#F8F2E9]">{track.id}</p>
            </div>
            <div className="rounded-lg border border-[#4B4F55] bg-[#181A1C]/70 p-3">
              <p className="font-mono text-[10px] uppercase text-[#B3B6BA]">Analysis version</p>
              <p className="mt-1 text-xs text-[#F8F2E9]">
                {signature?.analysisVersion ?? 'No signature stored'}
              </p>
            </div>
            <div className="rounded-lg border border-[#4B4F55] bg-[#181A1C]/70 p-3">
              <p className="font-mono text-[10px] uppercase text-[#B3B6BA]">Analysis sampling rate</p>
              <p className="mt-1 text-xs text-[#F8F2E9]">
                {signature ? `${signature.samplingRateHz.toLocaleString()} Hz` : 'Unavailable'}
              </p>
            </div>
            <div className="rounded-lg border border-[#4B4F55] bg-[#181A1C]/70 p-3">
              <p className="font-mono text-[10px] uppercase text-[#B3B6BA]">Processed at</p>
              <p className="mt-1 text-xs text-[#F8F2E9]">
                {signature ? new Date(signature.processedAt).toLocaleString() : 'Unavailable'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#4B4F55] bg-[#181A1C]/70 p-4">
            <h4 className="text-sm font-semibold text-[#F8F2E9]">Analysis parameters</h4>
            <dl className="mt-3 grid gap-x-5 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-[#B3B6BA]">Original sample rate</dt>
                <dd className="text-[#F8F2E9]">
                  {features
                    ? `${features.metadata.originalSampleRate.toLocaleString()} Hz`
                    : `${track.sampleRate.toLocaleString()} Hz`}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">Decoded channels</dt>
                <dd className="text-[#F8F2E9]">
                  {features?.metadata.channelCount.toLocaleString() ?? 'Unavailable'}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">Resampled sample count</dt>
                <dd className="text-[#F8F2E9]">
                  {features?.metadata.sampleCount.toLocaleString() ?? 'Unavailable'}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">FFT size</dt>
                <dd className="text-[#F8F2E9]">
                  {signature?.fftSize.toLocaleString() ?? 'Unavailable'}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">Hop size</dt>
                <dd className="text-[#F8F2E9]">
                  {signature?.hopSize.toLocaleString() ?? 'Unavailable'}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">Window</dt>
                <dd className="text-[#F8F2E9]">{signature?.windowFunction ?? 'Unavailable'}</dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">STFT frames × bins</dt>
                <dd className="text-[#F8F2E9]">
                  {features
                    ? `${features.frameTimestamps.length.toLocaleString()} × ${features.stftConfiguration.binCount.toLocaleString()}`
                    : 'Unavailable'}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">Fingerprint algorithm</dt>
                <dd className="text-[#F8F2E9]">
                  {signature?.fingerprintAlgorithmVersion ??
                    track.fingerprintAlgorithmVersion ??
                    'Unavailable'}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">Fingerprint hash format</dt>
                <dd className="break-all font-mono text-[#F8F2E9]">
                  {signature?.fingerprintHashFormat ??
                    track.fingerprintHashFormat ??
                    'Unavailable'}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">Fingerprints</dt>
                <dd className="text-[#F8F2E9]">
                  {(signature?.fingerprintCount ?? track.fingerprintCount).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">Detected spectral peaks</dt>
                <dd className="text-[#F8F2E9]">
                  {(signature?.fingerprintPeakCount ?? details.fingerprintPeakCount).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-[#B3B6BA]">Feature frames</dt>
                <dd className="text-[#F8F2E9]">
                  {features?.frameTimestamps.length.toLocaleString() ?? 'Unavailable'}
                </dd>
              </div>
            </dl>
          </div>

          {fingerprintConfiguration && (
            <details className="rounded-xl border border-[#4B4F55] bg-[#181A1C]/70 p-4">
              <summary className="cursor-pointer text-sm font-semibold text-[#F8F2E9]">
                Fingerprint extraction parameters
              </summary>
              <dl className="mt-3 grid gap-x-5 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(fingerprintConfiguration).map(([name, value]) => (
                  <div key={name}>
                    <dt className="text-[#B3B6BA]">{name}</dt>
                    <dd className="font-mono text-[#F8F2E9]">{String(value)}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}

          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-[#F8F2E9]">Equations and variable definitions</h4>
            <div className="grid gap-3 lg:grid-cols-2">
              {equations.map((equation) => (
                <article
                  key={equation.title}
                  className="rounded-xl border border-[#4B4F55] bg-[#181A1C]/70 p-4"
                >
                  <h5 className="text-xs font-semibold text-[#B3B6BA]">{equation.title}</h5>
                  <div
                    className="my-3 overflow-x-auto rounded-lg border border-[#4B4F55] bg-[#292B2E]/90 px-3 py-3 text-center text-sm text-[#F8F2E9]"
                    dangerouslySetInnerHTML={{
                      __html: katex.renderToString(equation.formula, {
                        throwOnError: false,
                        displayMode: false,
                        strict: false,
                      }),
                    }}
                  />
                  <p className="text-xs leading-relaxed text-[#B3B6BA]">
                    {equation.description}
                  </p>
                </article>
              ))}
            </div>
          </div>

          {signature && (
            <>
              <div className="rounded-xl border border-[#4B4F55] bg-[#181A1C]/70 p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-[#F8F2E9]">Waveform peak envelope</h4>
                    <p className="text-xs text-[#B3B6BA]">
                      Existing decoded-PCM waveform analysis ·{' '}
                      {signature.waveformPeakEnvelope.length} buckets
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-[#EBC6A5]">
                    Peak amplitude {formatNumber(maximumValue(signature.waveformPeakEnvelope))}
                  </span>
                </div>
                <WaveformEnvelope peaks={signature.waveformPeakEnvelope} />
              </div>

              {details.spectralPeakPreview.length > 0 && (
                <div className="rounded-xl border border-[#4B4F55] bg-[#181A1C]/70 p-4">
                  <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-[#F8F2E9]">Spectral peak map</h4>
                      <p className="text-xs text-[#B3B6BA]">
                        {details.spectralPeakPreview.length.toLocaleString()} sampled locations from{' '}
                        {details.fingerprintPeakCount.toLocaleString()} stored detections
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-[#EBC6A5]">
                      0–{maximumFrequency.toLocaleString()} Hz · 0–{formatNumber(duration, 1)} s
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 800 180"
                    role="img"
                    aria-label="Sampled spectral peak locations from the stored fingerprint peak data."
                    className="h-44 w-full rounded-lg border border-[#4B4F55] bg-[#181A1C]"
                    preserveAspectRatio="none"
                  >
                    {details.spectralPeakPreview.map((peak, index) => (
                      <circle
                        key={`${peak.frameIndex}-${peak.frequencyBin}-${index}`}
                        cx={Math.max(0, Math.min(800, (peak.timeSeconds / duration) * 800))}
                        cy={180 - Math.max(0, Math.min(1, peak.frequencyHz / maximumFrequency)) * 180}
                        r="1.8"
                        fill="#C98552"
                        opacity={Math.max(0.35, Math.min(1, peak.normalizedStrength))}
                      />
                    ))}
                  </svg>
                </div>
              )}

              {hashSamples.length > 0 && (
                <div className="rounded-xl border border-[#4B4F55] bg-[#181A1C]/70 p-4">
                  <h4 className="text-sm font-semibold text-[#F8F2E9]">Stored fingerprint hash sample</h4>
                  <p className="mt-1 text-xs text-[#B3B6BA]">
                    First {hashSamples.length} unsigned 32-bit hashes; shown in hexadecimal from
                    the existing library data.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {hashSamples.map((hash, index) => (
                      <code
                        key={`${index}-${hash}`}
                        className="rounded-md border border-[#4B4F55] bg-[#292B2E] px-2 py-1 font-mono text-[11px] text-[#C98552]"
                      >
                        {hash.toString(16).padStart(8, '0')}
                      </code>
                    ))}
                  </div>
                </div>
              )}

              {features && <AudioFeatureVisualizations features={features} />}
              <p className="text-xs leading-relaxed text-[#B3B6BA]">
                These are calculated signal descriptors for this stored recording. They are not
                calibrated similarity scores and do not establish originality or infringement.
              </p>
            </>
          )}
        </section>
      )}
    </div>
  );
}
