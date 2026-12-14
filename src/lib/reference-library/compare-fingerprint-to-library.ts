import type {
  FingerprintSet,
} from '../audio-fingerprinting/fingerprint-types';
import { createFingerprintMatchSession } from '../audio-fingerprinting/fingerprint-client';
import type { ReferenceLibraryTrackSummary } from './reference-library-types';
import {
  getReferenceLibraryTrack,
  getReferenceLibraryTracks,
} from './reference-library-storage';
import type {
  ReferenceComparisonProgress,
  ReferenceTrackComparison,
} from './reference-comparison-types';

interface CompareFingerprintToLibraryOptions {
  signal?: AbortSignal;
  onProgress?: (progress: ReferenceComparisonProgress) => void;
  onResult?: (result: ReferenceTrackComparison) => void;
}

interface LibraryComparisonBatch {
  eligibleReferenceCount: number;
  skippedReferenceCount: number;
  results: ReferenceTrackComparison[];
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected reference comparison error occurred.';
}

function abortError(): DOMException {
  return new DOMException('Reference comparison was cancelled.', 'AbortError');
}

function createTrackError(
  reference: ReferenceLibraryTrackSummary,
  error: unknown,
): ReferenceTrackComparison {
  return {
    reference,
    outcome: 'error',
    match: null,
    error: getErrorMessage(error),
  };
}

export async function compareFingerprintToLibrary(
  query: FingerprintSet,
  options: CompareFingerprintToLibraryOptions = {},
): Promise<LibraryComparisonBatch> {
  const summaries = await getReferenceLibraryTracks();
  if (options.signal?.aborted) throw abortError();
  const eligibleReferences = summaries.filter(
    (reference) => reference.processingStatus === 'completed',
  );
  const skippedReferenceCount = summaries.length - eligibleReferences.length;
  const results: ReferenceTrackComparison[] = [];

  options.onProgress?.({
    eligibleReferenceCount: eligibleReferences.length,
    skippedReferenceCount,
    checkedReferenceCount: 0,
    currentReferenceTitle: null,
  });

  const matchSession =
    eligibleReferences.length > 0
      ? createFingerprintMatchSession(query, { signal: options.signal })
      : null;
  try {
    for (const [index, referenceSummary] of eligibleReferences.entries()) {
      if (options.signal?.aborted) throw abortError();
      options.onProgress?.({
        eligibleReferenceCount: eligibleReferences.length,
        skippedReferenceCount,
        checkedReferenceCount: results.length,
        currentReferenceTitle: referenceSummary.title,
      });

      let result: ReferenceTrackComparison;
      try {
        const reference = await getReferenceLibraryTrack(referenceSummary.id);
        if (options.signal?.aborted) throw abortError();
        if (!reference || reference.processingStatus !== 'completed') {
          throw new Error('The saved reference track is no longer available.');
        }
        if (!reference.fingerprints) {
          throw new Error('The saved reference track has no fingerprint data.');
        }
        if (
          reference.fingerprints.records.length !== reference.fingerprintCount
        ) {
          throw new Error(
            'The saved fingerprint count does not match its stored fingerprint data.',
          );
        }

        if (!matchSession) {
          throw new Error('Fingerprint matching session was not initialized.');
        }
        const match = await matchSession.match(reference.fingerprints);
        result = {
          reference: referenceSummary,
          outcome: match.outcome,
          match,
          error: null,
        };
      } catch (error) {
        if (
          options.signal?.aborted ||
          (error instanceof DOMException && error.name === 'AbortError')
        ) {
          throw abortError();
        }
        result = createTrackError(referenceSummary, error);
      }

      results.push(result);
      options.onResult?.(result);
      options.onProgress?.({
        eligibleReferenceCount: eligibleReferences.length,
        skippedReferenceCount,
        checkedReferenceCount: results.length,
        currentReferenceTitle:
          index + 1 < eligibleReferences.length
            ? eligibleReferences[index + 1]!.title
            : null,
      });
    }
  } finally {
    matchSession?.dispose();
  }

  if (options.signal?.aborted) throw abortError();
  return {
    eligibleReferenceCount: eligibleReferences.length,
    skippedReferenceCount,
    results,
  };
}

const OUTCOME_RANK: Record<ReferenceTrackComparison['outcome'], number> = {
  'supported-match': 0,
  inconclusive: 1,
  'no-alignment': 2,
  error: 3,
};

export function rankReferenceComparisons(
  comparisons: ReferenceTrackComparison[],
): ReferenceTrackComparison[] {
  return [...comparisons].sort((left, right) => {
    const leftSegment = left.match?.strongestLocalSegment;
    const rightSegment = right.match?.strongestLocalSegment;
    return (
      (rightSegment?.distinctHashes ?? 0) - (leftSegment?.distinctHashes ?? 0) ||
      (rightSegment?.matchedFingerprintPairs ?? 0) -
        (leftSegment?.matchedFingerprintPairs ?? 0) ||
      (rightSegment?.weightedEvidence ?? 0) -
        (leftSegment?.weightedEvidence ?? 0) ||
      (OUTCOME_RANK[left.outcome] - OUTCOME_RANK[right.outcome]) ||
      (right.match?.matchedSegments.length ?? 0) -
        (left.match?.matchedSegments.length ?? 0) ||
      left.reference.title.localeCompare(right.reference.title)
    );
  });
}
