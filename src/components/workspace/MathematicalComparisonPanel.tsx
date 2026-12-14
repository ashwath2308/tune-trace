import { useEffect, useRef, useState } from 'react';
import { AlertCircle, LoaderCircle, Sigma } from 'lucide-react';
import type { AudioFeatureResult } from '../../lib/audio-features/feature-types';
import {
  compareMathematicalFeatures,
  createMathematicalComparisonFeatures,
  type MathematicalComparisonResult,
} from '../../lib/audio-features/mathematical-comparison';
import {
  getReferenceLibraryMathematicalComparisonFeatures,
  getReferenceLibraryTracks,
} from '../../lib/reference-library/reference-library-storage';
import type { ReferenceLibraryTrackSummary } from '../../lib/reference-library/reference-library-types';
import { GlassCard } from '../ui/GlassCard';
import { GlowButton } from '../ui/GlowButton';

type ComparisonRow =
  | {
      reference: ReferenceLibraryTrackSummary;
      status: 'completed';
      result: MathematicalComparisonResult;
    }
  | {
      reference: ReferenceLibraryTrackSummary;
      status: 'unavailable' | 'error';
      message: string;
    };

type ComparisonStatus = 'idle' | 'running' | 'completed' | 'cancelled' | 'failed';

function formatNumber(value: number | null, digits = 4): string {
  return value === null ? 'Unavailable' : value.toFixed(digits);
}

function ComparisonMetric({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="rounded-lg border border-[#DDD6FE]/12 bg-[#0B0615]/70 p-3">
      <p className="font-mono text-[10px] uppercase tracking-wider text-[#A89BBF]">
        {label}
      </p>
      <p className="mt-1 break-words font-display text-base font-semibold text-white">{value}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-[#DDD6FE]/70">{description}</p>
    </div>
  );
}

export function MathematicalComparisonPanel({
  features,
  queryFileName,
}: {
  features: AudioFeatureResult;
  queryFileName: string;
}) {
  const [status, setStatus] = useState<ComparisonStatus>('idle');
  const [rows, setRows] = useState<ComparisonRow[]>([]);
  const [eligibleCount, setEligibleCount] = useState(0);
  const [checkedCount, setCheckedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStatus('idle');
    setRows([]);
    setEligibleCount(0);
    setCheckedCount(0);
    setError(null);
  }, [features]);

  useEffect(
    () => () => {
      controllerRef.current?.abort();
    },
    [],
  );

  const compareAgainstLibrary = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus('running');
    setRows([]);
    setEligibleCount(0);
    setCheckedCount(0);
    setError(null);

    try {
      const tracks = await getReferenceLibraryTracks();
      const eligibleTracks = tracks.filter(
        (track) => track.processingStatus === 'completed',
      );
      setEligibleCount(eligibleTracks.length);
      const queryFeatures = createMathematicalComparisonFeatures(features);

      for (const reference of eligibleTracks) {
        if (controller.signal.aborted) {
          setStatus('cancelled');
          return;
        }

        let row: ComparisonRow;
        try {
          const referenceFeatures =
            await getReferenceLibraryMathematicalComparisonFeatures(reference.id);
          if (!referenceFeatures) {
            row = {
              reference,
              status: 'unavailable',
              message:
                'This older library entry has no saved mathematical analysis. Reprocess the original audio in the library to generate it.',
            };
          } else {
            row = {
              reference,
              status: 'completed',
              result: compareMathematicalFeatures(queryFeatures, referenceFeatures),
            };
          }
        } catch (comparisonError) {
          row = {
            reference,
            status: 'error',
            message:
              comparisonError instanceof Error
                ? comparisonError.message
                : 'Mathematical feature comparison failed.',
          };
        }

        if (controller.signal.aborted) {
          setStatus('cancelled');
          return;
        }
        setRows((currentRows) => [...currentRows, row]);
        setCheckedCount((currentCount) => currentCount + 1);
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }

      setStatus('completed');
    } catch (comparisonError) {
      if (controller.signal.aborted) {
        setStatus('cancelled');
      } else {
        setStatus('failed');
        setError(
          comparisonError instanceof Error
            ? comparisonError.message
            : 'Unable to compare mathematical features with the library.',
        );
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

  const cancelComparison = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStatus('cancelled');
  };

  return (
    <GlassCard accent="violet" className="p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2">
            <Sigma className="h-4 w-4 text-[#67E8F9]" />
            <h2 className="font-display text-base font-semibold text-white">
              Pairwise Mathematical Features
            </h2>
          </div>
          <p className="mt-2 text-sm text-[#DDD6FE]/80">
            Compare the calculated chroma and spectral-flux features for{' '}
            <span className="font-semibold text-white">{queryFileName}</span> against each
            completed reference saved in this browser.
          </p>
        </div>
        {status === 'running' ? (
          <GlowButton variant="secondary" size="sm" onClick={cancelComparison}>
            Cancel comparison
          </GlowButton>
        ) : (
          <GlowButton size="sm" onClick={() => void compareAgainstLibrary()}>
            Compare with local library
          </GlowButton>
        )}
      </div>

      <p className="mt-3 text-xs leading-relaxed text-[#A89BBF]">
        Cosine similarity compares aggregate pitch-class distributions. DTW reports an
        uncalibrated chroma path distance. Cross-correlation reports spectral-flux correlation
        and time lag. These are mathematical feature measurements, not fingerprint-match
        evidence, probabilities, or legal conclusions.
      </p>

      {status === 'running' && (
        <p className="mt-4 flex items-center gap-2 text-sm text-[#DDD6FE]/85" role="status">
          <LoaderCircle className="h-4 w-4 animate-spin text-[#67E8F9]" />
          Comparing reference {checkedCount + 1} of {eligibleCount || '…'}
        </p>
      )}
      {status === 'cancelled' && (
        <p className="mt-4 text-sm text-amber-100" role="status">
          Comparison cancelled after {checkedCount} reference tracks.
        </p>
      )}
      {status === 'failed' && error && (
        <p className="mt-4 flex items-start gap-2 text-sm text-rose-100" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
      {status === 'completed' && eligibleCount === 0 && (
        <p className="mt-4 text-sm text-[#DDD6FE]/80" role="status">
          No completed reference tracks are available in the local library.
        </p>
      )}

      {rows.length > 0 && (
        <ol className="mt-4 space-y-3">
          {rows.map((row) => (
            <li
              key={row.reference.id}
              className="rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/65 p-4"
            >
              <h3 className="font-display text-sm font-semibold text-white">
                {row.reference.title}
              </h3>
              <p className="mt-0.5 text-xs text-[#A89BBF]">
                {row.reference.artistName || 'Artist not provided'} ·{' '}
                {row.reference.originalFilename}
              </p>
              {row.status === 'completed' ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <ComparisonMetric
                    label="Cosine similarity · mean chroma"
                    value={formatNumber(row.result.cosineSimilarity)}
                    description="Dimensionless value; unavailable when either aggregate chroma vector is zero."
                  />
                  <ComparisonMetric
                    label="DTW distance · chroma"
                    value={
                      row.result.dynamicTimeWarpingDistance === null
                        ? 'Unavailable'
                        : `${formatNumber(row.result.dynamicTimeWarpingDistance)} · ${row.result.dynamicTimeWarpingPathLength} path steps`
                    }
                    description="Euclidean chroma cost averaged over the selected alignment path; lower is a smaller feature distance."
                  />
                  <ComparisonMetric
                    label="Cross-correlation · spectral flux"
                    value={
                      row.result.crossCorrelationCoefficient === null ||
                      row.result.crossCorrelationLagSeconds === null
                        ? 'Unavailable'
                        : `${formatNumber(row.result.crossCorrelationCoefficient)} · lag ${
                            row.result.crossCorrelationLagSeconds >= 0 ? '+' : ''
                          }${row.result.crossCorrelationLagSeconds.toFixed(3)}s`
                    }
                    description={
                      row.result.crossCorrelationOverlapFrames === null
                        ? 'Undefined for zero-variance sequences.'
                        : `Maximum normalized correlation over ${row.result.crossCorrelationOverlapFrames} overlapping frames; positive lag means the reference is later.`
                    }
                  />
                </div>
              ) : (
                <p
                  className={`mt-3 text-xs ${
                    row.status === 'error' ? 'text-rose-100' : 'text-amber-100'
                  }`}
                  role={row.status === 'error' ? 'alert' : 'status'}
                >
                  {row.message}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </GlassCard>
  );
}
