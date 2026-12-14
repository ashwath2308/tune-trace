import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileSearch,
  LoaderCircle,
  MinusCircle,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { EmptyStatePanel } from '../components/ui/EmptyStatePanel';
import { GlassCard } from '../components/ui/GlassCard';
import { GlowButton } from '../components/ui/GlowButton';
import { useAudioFeatures } from '../context/AudioFeatureContext';
import {
  rankReferenceComparisons,
} from '../lib/reference-library/compare-fingerprint-to-library';
import type {
  ReferenceComparisonSession,
  ReferenceTrackComparison,
} from '../lib/reference-library/reference-comparison-types';

function formatTime(seconds: number): string {
  return `${seconds.toFixed(3)}s`;
}

function getOutcomeLabel(comparison: ReferenceTrackComparison): string {
  if (comparison.outcome === 'error') return 'Comparison error';
  if (comparison.outcome === 'supported-match') return 'Supported match';
  if (comparison.outcome === 'inconclusive') return 'Inconclusive';
  return 'No supported local match';
}

function getOutcomeStyles(outcome: ReferenceTrackComparison['outcome']): string {
  if (outcome === 'supported-match') {
    return 'border-amber-300/35 bg-amber-400/10 text-amber-100';
  }
  if (outcome === 'inconclusive') {
    return 'border-violet-300/35 bg-violet-400/10 text-violet-100';
  }
  if (outcome === 'error') {
    return 'border-rose-300/35 bg-rose-400/10 text-rose-100';
  }
  return 'border-[#DDD6FE]/25 bg-[#1A1030]/65 text-[#DDD6FE]';
}

function MatchTimeline({
  label,
  durationSeconds,
  startSeconds,
  endSeconds,
}: {
  label: string;
  durationSeconds: number;
  startSeconds: number;
  endSeconds: number;
}) {
  const duration = Math.max(durationSeconds, 0.001);
  const startPercent = Math.max(0, Math.min(100, (startSeconds / duration) * 100));
  const endPercent = Math.max(0, Math.min(100, (endSeconds / duration) * 100));
  const widthPercent = Math.max(1, endPercent - startPercent);

  return (
    <div className="rounded-lg border border-[#DDD6FE]/10 bg-[#0B0615]/70 p-3">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-white">{label}</span>
        <span className="font-mono text-[#DDD6FE]/80">
          {formatTime(startSeconds)}–{formatTime(endSeconds)}
        </span>
      </div>
      <div
        role="img"
        aria-label={`${label} matching region from ${formatTime(startSeconds)} to ${formatTime(endSeconds)} of ${formatTime(durationSeconds)}.`}
        className="relative mt-2 h-3 overflow-hidden rounded-full bg-[#2D2142]"
      >
        <span
          className="absolute inset-y-0 rounded-full bg-gradient-to-r from-[#67E8F9] to-[#A78BFA] shadow-[0_0_12px_rgba(103,232,249,0.55)]"
          style={{ left: `${startPercent}%`, width: `${widthPercent}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-[#A89BBF]">
        <span>0s</span>
        <span>{formatTime(durationSeconds)}</span>
      </div>
    </div>
  );
}

function ComparisonCard({
  comparison,
  rank,
  queryFileName,
  queryDurationSeconds,
}: {
  comparison: ReferenceTrackComparison;
  rank: number;
  queryFileName: string;
  queryDurationSeconds: number;
}) {
  const match = comparison.match;
  const isSupported = comparison.outcome === 'supported-match';
  const strongestSegment = match?.strongestLocalSegment ?? null;
  const additionalSegments = strongestSegment
    ? match?.matchedSegments.filter((segment) => segment !== strongestSegment) ?? []
    : [];
  const strongestDuration = strongestSegment
    ? Math.max(
        0,
        Math.min(
          strongestSegment.queryEndSeconds - strongestSegment.queryStartSeconds,
          strongestSegment.referenceEndSeconds -
            strongestSegment.referenceStartSeconds,
        ),
      )
    : 0;

  return (
    <GlassCard className="p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-[#A89BBF]">Rank {rank}</span>
            <span
              className={`rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-wider ${getOutcomeStyles(comparison.outcome)}`}
            >
              {getOutcomeLabel(comparison)}
            </span>
          </div>
          <h3 className="mt-2 truncate font-display text-base font-semibold text-white">
            {comparison.reference.title}
          </h3>
          <p className="mt-0.5 text-sm text-[#DDD6FE]/80">
            {comparison.reference.artistName || 'Artist not provided'} ·{' '}
            {comparison.reference.originalFilename}
          </p>
          <p className="mt-1 break-all font-mono text-[10px] text-[#A89BBF]">
            Reference ID: {comparison.reference.id}
          </p>
        </div>
        <p className="shrink-0 font-mono text-[11px] text-[#A89BBF]">
          {(comparison.reference.sampleRate / 1000).toFixed(1)} kHz ·{' '}
          {comparison.reference.durationSeconds.toFixed(1)} s
        </p>
      </div>

      {comparison.error && (
        <p role="alert" className="mt-4 flex items-start gap-2 text-sm text-rose-100">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {comparison.error}
        </p>
      )}

      {match && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <EvidenceValue
              label="Max local distinct hashes"
              value={strongestSegment?.distinctHashes ?? 0}
            />
            <EvidenceValue
              label="Pairs in strongest region"
              value={strongestSegment?.matchedFingerprintPairs ?? 0}
            />
            <EvidenceValue label="Local regions" value={match.matchedSegments.length} />
            <EvidenceValue label="Shared hash values" value={match.matchingHashCount} />
          </div>

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#DDD6FE]/85">
            <span>
              Query / reference fingerprints: {match.queryFingerprintCount} /{' '}
              {match.referenceFingerprintCount}
            </span>
            <span>
              Offset (query − reference):{' '}
              {match.estimatedTimeOffsetSeconds === null
                ? 'Unavailable'
                : `${match.estimatedTimeOffsetSeconds >= 0 ? '+' : ''}${formatTime(match.estimatedTimeOffsetSeconds)}`}
            </span>
            <span>Matcher time: {match.processingDurationMs.toFixed(2)} ms</span>
          </div>

          {strongestSegment && (
            <section
              className="mt-4 rounded-xl border border-cyan-200/20 bg-[#0B0615]/75 p-4"
              aria-label="Strongest local fingerprint match"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-white">
                  Strongest local match
                </h4>
                <span
                  className={`rounded-md border px-2 py-1 font-mono text-[10px] uppercase ${
                    strongestSegment.meetsSupportRequirements
                      ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-100'
                      : 'border-violet-300/30 bg-violet-400/10 text-violet-100'
                  }`}
                >
                  {strongestSegment.meetsSupportRequirements
                    ? 'Meets support requirements'
                    : 'Inconclusive local evidence'}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#DDD6FE]/85">
                {strongestSegment.distinctHashes.toLocaleString()} distinct hashes ·{' '}
                {strongestSegment.matchedFingerprintPairs.toLocaleString()}{' '}
                matched pairs · {strongestDuration.toFixed(3)}s matched span · offset{' '}
                {strongestSegment.estimatedOffsetSeconds >= 0 ? '+' : ''}
                {formatTime(strongestSegment.estimatedOffsetSeconds)} (query − reference)
              </p>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <MatchTimeline
                  label={`Query · ${queryFileName}`}
                  durationSeconds={queryDurationSeconds}
                  startSeconds={strongestSegment.queryStartSeconds}
                  endSeconds={strongestSegment.queryEndSeconds}
                />
                <MatchTimeline
                  label={`Reference · ${comparison.reference.title}`}
                  durationSeconds={comparison.reference.durationSeconds}
                  startSeconds={strongestSegment.referenceStartSeconds}
                  endSeconds={strongestSegment.referenceEndSeconds}
                />
              </div>
              {!strongestSegment.meetsSupportRequirements && isSupported && (
                <p className="mt-2 text-xs text-amber-100/85">
                  This is the highest-evidence region; another local region meets the
                  matcher&apos;s support requirements.
                </p>
              )}
            </section>
          )}

          {match.evidence.reason && (
            <p className="mt-3 text-xs leading-relaxed text-[#DDD6FE]/80">
              Matcher note: {match.evidence.reason}
            </p>
          )}
          {match.warnings.length > 0 && (
            <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-amber-100/85">
              {match.warnings.map((warning, index) => (
                <li key={`${warning}-${index}`}>{warning}</li>
              ))}
            </ul>
          )}

          {additionalSegments.length > 0 && (
            <details className="mt-4 rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/65 p-3">
              <summary className="cursor-pointer text-sm font-medium text-white">
                Additional local matches ({additionalSegments.length})
              </summary>
              <ol className="mt-3 space-y-3">
                {additionalSegments.map((segment, index) => (
                  <li
                    key={`${segment.queryStartSeconds}-${segment.referenceStartSeconds}-${index}`}
                    className="rounded-lg border border-[#DDD6FE]/10 bg-[#120B20] p-3 text-xs text-[#DDD6FE]/90"
                  >
                    <p className="font-semibold text-white">
                      Local match {index + 2} ·{' '}
                      {segment.meetsSupportRequirements
                        ? 'supported evidence'
                        : 'inconclusive evidence'}
                    </p>
                    <p className="mt-1">
                      Query: {formatTime(segment.queryStartSeconds)}–{formatTime(segment.queryEndSeconds)}
                    </p>
                    <p>
                      Reference: {formatTime(segment.referenceStartSeconds)}–
                      {formatTime(segment.referenceEndSeconds)}
                    </p>
                    <p>
                      Offset: {segment.estimatedOffsetSeconds >= 0 ? '+' : ''}
                      {formatTime(segment.estimatedOffsetSeconds)} ·{' '}
                      {segment.matchedFingerprintPairs} matched pairs · {segment.distinctHashes}{' '}
                      distinct hashes
                    </p>
                  </li>
                ))}
              </ol>
            </details>
          )}
          {!strongestSegment && (
            <p className="mt-3 text-xs text-[#A89BBF]">
              No coherent local fingerprint region was found.
            </p>
          )}
        </>
      )}
    </GlassCard>
  );
}

function EvidenceValue({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/75 px-3 py-2.5">
      <p className="font-mono text-[10px] uppercase tracking-wider text-[#A89BBF]">{label}</p>
      <p className="mt-1 font-display text-lg font-semibold text-white">
        {value.toLocaleString()}
      </p>
    </div>
  );
}

function ComparisonStatus({ session }: { session: ReferenceComparisonSession }) {
  if (session.status === 'running') {
    return (
      <p className="flex items-center gap-2 text-sm text-[#DDD6FE]/85" role="status">
        <LoaderCircle className="h-4 w-4 animate-spin text-[#67E8F9]" />
        Comparing reference {session.checkedReferenceCount + 1} of{' '}
        {session.eligibleReferenceCount}
        {session.currentReferenceTitle ? ` · ${session.currentReferenceTitle}` : ''}
      </p>
    );
  }
  if (session.status === 'completed') {
    return (
      <p className="flex items-center gap-2 text-sm text-emerald-100" role="status">
        <CheckCircle2 className="h-4 w-4" />
        Checked {session.checkedReferenceCount} of {session.eligibleReferenceCount} eligible
        reference tracks.
      </p>
    );
  }
  if (session.status === 'cancelled') {
    return (
      <p className="flex items-center gap-2 text-sm text-amber-100" role="status">
        <MinusCircle className="h-4 w-4" />
        Comparison cancelled after {session.checkedReferenceCount} reference tracks.
      </p>
    );
  }
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-rose-100">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      {session.error ?? 'Reference comparison could not be completed.'}
    </p>
  );
}

export function ResultPage() {
  const { referenceComparison } = useAudioFeatures();
  const rankedComparisons = rankReferenceComparisons(referenceComparison?.results ?? []);
  const session = referenceComparison;
  const supportedCount = rankedComparisons.filter(
    (comparison) => comparison.outcome === 'supported-match',
  ).length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#DDD6FE]/14 pb-6 sm:flex-row sm:items-end">
        <div>
          <Badge tone="violet" className="mb-3">
            <FileSearch className="h-3 w-3 text-[#67E8F9]" />
            Local Reference Comparison
          </Badge>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Comparison Results
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#DDD6FE]/90">
            Matcher evidence from the selected local reference library. Results are not a legal
            determination or an originality guarantee.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <GlowButton to="/workspace" variant="secondary" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Workspace
          </GlowButton>
          <GlowButton to="/history" variant="ghost" size="sm">
            <Clock className="h-3.5 w-3.5" />
            History
          </GlowButton>
        </div>
      </div>

      {!session ? (
        <EmptyStatePanel
          icon={<FileSearch className="h-6 w-6" />}
          eyebrow="No Active Comparison"
          title="No comparison result is available"
          description="Upload a query track in the Workspace, wait for fingerprint extraction, then compare it against completed references in your local library."
          action={
            <>
              <GlowButton to="/workspace" size="md">
                Open Workspace
              </GlowButton>
              <GlowButton to="/build-library" variant="secondary" size="md">
                Manage Reference Library
              </GlowButton>
            </>
          }
          secondaryNote="Query audio and comparison state remain in memory for this browser session."
        />
      ) : (
        <div className="space-y-6">
          <GlassCard accent="violet" className="p-5 sm:p-6">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#DDD6FE]">
              Query track
            </p>
            <h2 className="mt-1 break-all font-display text-lg font-semibold text-white">
              {session.query?.fileName ?? 'Query metadata unavailable'}
            </h2>
            {session.query && (
              <p className="mt-1 text-sm text-[#DDD6FE]/85">
                {session.query.durationSeconds.toFixed(1)} s ·{' '}
                {(session.query.sampleRate / 1000).toFixed(1)} kHz ·{' '}
                {session.query.fingerprintCount.toLocaleString()} fingerprints
              </p>
            )}
            <div className="mt-4">
              <ComparisonStatus session={session} />
            </div>
            <p className="mt-3 text-xs text-[#DDD6FE]/75">
              Reference tracks checked: {session.checkedReferenceCount} /{' '}
              {session.eligibleReferenceCount} eligible
              {session.skippedReferenceCount > 0 &&
                ` · ${session.skippedReferenceCount} ineligible tracks skipped`}
            </p>
            {session.error && session.status !== 'failed' && (
              <p role="alert" className="mt-3 text-xs text-rose-100">
                {session.error}
              </p>
            )}
          </GlassCard>

          {session.status === 'completed' &&
            session.eligibleReferenceCount === 0 && (
              <EmptyStatePanel
                icon={<FileSearch className="h-6 w-6" />}
                eyebrow="No Eligible References"
                title="No completed reference tracks were available"
                description="Add and successfully fingerprint licensed reference audio in this browser before running a comparison."
                action={
                  <GlowButton to="/build-library" size="md">
                    Open Reference Library
                  </GlowButton>
                }
              />
            )}

          {session.status === 'completed' &&
            session.eligibleReferenceCount > 0 &&
            supportedCount === 0 && (
              <div
                className="rounded-xl border border-[#DDD6FE]/20 bg-[#1A1030]/65 px-4 py-3 text-sm text-[#EDE9FE]"
                role="status"
              >
                No supported local match was reported. Inconclusive results are not evidence of a
                match.
              </div>
            )}
          {session.status === 'cancelled' && supportedCount === 0 && (
            <div
              className="rounded-xl border border-amber-300/25 bg-amber-400/5 px-4 py-3 text-sm text-amber-100"
              role="status"
            >
              No supported local match was reported before cancellation. Unchecked references may
              still contain relevant evidence.
            </div>
          )}

          {rankedComparisons.length > 0 && (
            <section aria-labelledby="ranked-comparisons-heading">
              <div className="mb-4">
                <h2
                  id="ranked-comparisons-heading"
                  className="font-display text-xl font-semibold text-white"
                >
                  Ranked reference comparisons
                </h2>
                <p className="mt-1 text-xs text-[#DDD6FE]/75">
                  Ordered by maximum local distinct hashes, matched pairs, and weighted
                  evidence. Support status is shown separately; no probability score is calculated.
                </p>
              </div>
              <ol className="space-y-3">
                {rankedComparisons.map((comparison, index) => (
                  <li key={comparison.reference.id}>
                    <ComparisonCard
                      comparison={comparison}
                      rank={index + 1}
                      queryFileName={session.query?.fileName ?? 'Query track'}
                      queryDurationSeconds={session.query?.durationSeconds ?? 0}
                    />
                  </li>
                ))}
              </ol>
            </section>
          )}

          <p className="rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/70 px-4 py-3 text-xs leading-relaxed text-[#DDD6FE]/85">
            TuneTrace is a screening aid. A high score does not prove infringement, a low score does
            not guarantee originality, and results are limited to the selected reference library.
            Not legal advice.
          </p>
        </div>
      )}
    </div>
  );
}
