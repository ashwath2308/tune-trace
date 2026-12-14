import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FINGERPRINT_ALGORITHM_VERSION,
  FINGERPRINT_HASH_FORMAT,
  resolveFingerprintConfiguration,
} from '../../audio-fingerprinting/fingerprint-config';
import type {
  FingerprintMatchResult,
  FingerprintSet,
} from '../../audio-fingerprinting/fingerprint-types';
import type {
  ReferenceLibraryTrack,
  ReferenceLibraryTrackSummary,
} from '../reference-library-types';
import {
  compareFingerprintToLibrary,
  rankReferenceComparisons,
} from '../compare-fingerprint-to-library';

const {
  createFingerprintMatchSession,
  matchFingerprintReference,
  disposeMatchSession,
  getReferenceLibraryTrack,
  getReferenceLibraryTracks,
} = vi.hoisted(() => ({
    createFingerprintMatchSession: vi.fn(),
    matchFingerprintReference: vi.fn(),
    disposeMatchSession: vi.fn(),
    getReferenceLibraryTrack: vi.fn(),
    getReferenceLibraryTracks: vi.fn(),
  }));

vi.mock('../../audio-fingerprinting/fingerprint-client', () => ({
  createFingerprintMatchSession,
}));

vi.mock('../reference-library-storage', () => ({
  getReferenceLibraryTrack,
  getReferenceLibraryTracks,
}));

const fingerprints: FingerprintSet = {
  algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
  hashFormat: FINGERPRINT_HASH_FORMAT,
  configuration: resolveFingerprintConfiguration(),
  metadata: {
    durationSeconds: 1,
    originalSampleRate: 22_050,
    analysisSampleRate: 22_050,
    channelCount: 1,
    stftConfiguration: {
      sampleRate: 22_050,
      fftSize: 2_048,
      hopSize: 512,
      binCount: 1_025,
    },
    frameCount: 1,
    peakCount: 0,
    fingerprintCount: 0,
    processingDurationMs: 0,
  },
  peaks: [],
  records: [],
  warnings: [],
};

function summary(
  id: string,
  processingStatus: ReferenceLibraryTrackSummary['processingStatus'] = 'completed',
): ReferenceLibraryTrackSummary {
  return {
    id,
    title: `Track ${id}`,
    artistName: null,
    originalFilename: `${id}.wav`,
    durationSeconds: 1,
    sampleRate: 22_050,
    fingerprintCount: 0,
    fingerprintAlgorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
    fingerprintHashFormat: FINGERPRINT_HASH_FORMAT,
    dateAdded: 1,
    processingStatus,
    errorDetails: null,
  };
}

function fullTrack(
  trackSummary: ReferenceLibraryTrackSummary,
  trackFingerprints: FingerprintSet | null = fingerprints,
): ReferenceLibraryTrack {
  return { ...trackSummary, fingerprints: trackFingerprints };
}

function matchResult(
  outcome: FingerprintMatchResult['outcome'],
  distinctHashes = 0,
  matchedFingerprintPairs = 0,
): FingerprintMatchResult {
  const strongestLocalSegment =
    distinctHashes > 0 || matchedFingerprintPairs > 0
      ? {
          queryStartSeconds: 0.1,
          queryEndSeconds: 0.5,
          referenceStartSeconds: 0.1,
          referenceEndSeconds: 0.5,
          estimatedOffsetSeconds: 0,
          matchedFingerprintPairs,
          distinctHashes,
          distinctQueryFingerprints: matchedFingerprintPairs,
          totalQueryFingerprints: matchedFingerprintPairs,
          distinctReferenceFingerprints: matchedFingerprintPairs,
          weightedEvidence: matchedFingerprintPairs,
          meetsSupportRequirements: outcome === 'supported-match',
        }
      : null;
  return {
    outcome,
    queryFingerprintCount: 12,
    referenceFingerprintCount: 12,
    matchingHashCount: distinctHashes,
    candidatePairsEvaluated: matchedFingerprintPairs,
    strongestOffsetCluster: null,
    offsetClusters: [],
    strongestLocalSegment,
    estimatedTimeOffsetSeconds: null,
    matchedSegments: strongestLocalSegment ? [strongestLocalSegment] : [],
    evidence: {
      level: outcome === 'supported-match' ? 'supported' : 'insufficient',
      distinctHashes,
      matchedFingerprintPairs,
      distinctQueryFingerprints: matchedFingerprintPairs,
      distinctReferenceFingerprints: matchedFingerprintPairs,
      queryCoverage: 0,
      referenceCoverage: 0,
      reason: null,
    },
    processingDurationMs: 1,
    algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
    warnings: [],
  };
}

describe('compareFingerprintToLibrary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createFingerprintMatchSession).mockReturnValue({
      match: matchFingerprintReference,
      dispose: disposeMatchSession,
    });
  });

  it('returns an empty batch when the library has no eligible references', async () => {
    vi.mocked(getReferenceLibraryTracks).mockResolvedValue([
      summary('processing', 'processing'),
      summary('failed', 'failed'),
    ]);

    const progress = vi.fn();
    const batch = await compareFingerprintToLibrary(fingerprints, {
      onProgress: progress,
    });

    expect(batch).toEqual({
      eligibleReferenceCount: 0,
      skippedReferenceCount: 2,
      results: [],
    });
    expect(createFingerprintMatchSession).not.toHaveBeenCalled();
    expect(progress).toHaveBeenLastCalledWith({
      eligibleReferenceCount: 0,
      skippedReferenceCount: 2,
      checkedReferenceCount: 0,
      currentReferenceTitle: null,
    });
  });

  it('continues past corrupted reference data and worker failures', async () => {
    const references = [summary('corrupted'), summary('worker-error'), summary('good')];
    vi.mocked(getReferenceLibraryTracks).mockResolvedValue(references);
    vi.mocked(getReferenceLibraryTrack)
      .mockRejectedValueOnce(new Error('Stored peak data is inconsistent.'))
      .mockResolvedValueOnce(fullTrack(references[1]!))
      .mockResolvedValueOnce(fullTrack(references[2]!));
    vi.mocked(matchFingerprintReference)
      .mockRejectedValueOnce(new Error('Worker failed.'))
      .mockResolvedValueOnce(matchResult('supported-match', 10, 12));

    const batch = await compareFingerprintToLibrary(fingerprints);

    expect(batch.eligibleReferenceCount).toBe(3);
    expect(batch.results.map((result) => result.outcome)).toEqual([
      'error',
      'error',
      'supported-match',
    ]);
    expect(batch.results[0]?.error).toContain('inconsistent');
    expect(batch.results[1]?.error).toBe('Worker failed.');
    expect(matchFingerprintReference).toHaveBeenCalledTimes(2);
    expect(disposeMatchSession).toHaveBeenCalledOnce();
  });

  it('preserves the matcher outcome for incompatible fingerprints', async () => {
    const reference = summary('incompatible');
    vi.mocked(getReferenceLibraryTracks).mockResolvedValue([reference]);
    vi.mocked(getReferenceLibraryTrack).mockResolvedValue(fullTrack(reference));
    vi.mocked(matchFingerprintReference).mockResolvedValue(
      matchResult('inconclusive'),
    );

    const batch = await compareFingerprintToLibrary(fingerprints);

    expect(batch.results[0]?.outcome).toBe('inconclusive');
    expect(batch.results[0]?.error).toBeNull();
  });

  it('stops cleanly when cancelled before the next reference', async () => {
    const controller = new AbortController();
    controller.abort();
    vi.mocked(getReferenceLibraryTracks).mockResolvedValue([summary('one')]);

    await expect(
      compareFingerprintToLibrary(fingerprints, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(getReferenceLibraryTrack).not.toHaveBeenCalled();
  });

  it('propagates cancellation from an active matcher without checking later references', async () => {
    const controller = new AbortController();
    const references = [summary('active'), summary('not-checked')];
    vi.mocked(getReferenceLibraryTracks).mockResolvedValue(references);
    vi.mocked(getReferenceLibraryTrack).mockResolvedValue(fullTrack(references[0]!));
    vi.mocked(matchFingerprintReference).mockImplementationOnce(async () => {
      controller.abort();
      throw new DOMException('Aborted', 'AbortError');
    });

    await expect(
      compareFingerprintToLibrary(fingerprints, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(getReferenceLibraryTrack).toHaveBeenCalledTimes(1);
    expect(matchFingerprintReference).toHaveBeenCalledTimes(1);
    expect(disposeMatchSession).toHaveBeenCalledOnce();
  });
});

describe('rankReferenceComparisons', () => {
  it('orders maximum local evidence first without converting counts into scores', () => {
    const reference = summary('higher-pairs');
    const supported = {
      reference,
      outcome: 'supported-match' as const,
      match: {
        ...matchResult('supported-match', 8, 10),
        matchingHashCount: 100,
      },
      error: null,
    };
    const strongerSupported = {
      ...supported,
      reference: summary('more-hashes'),
      match: {
        ...matchResult('supported-match', 11, 12),
        matchingHashCount: 1,
      },
    };
    const inconclusive = {
      reference: summary('inconclusive'),
      outcome: 'inconclusive' as const,
      match: matchResult('inconclusive'),
      error: null,
    };
    const noAlignment = {
      reference: summary('no-alignment'),
      outcome: 'no-alignment' as const,
      match: matchResult('no-alignment'),
      error: null,
    };

    expect(
      rankReferenceComparisons([noAlignment, supported, inconclusive, strongerSupported]).map(
        (result) => result.reference.id,
      ),
    ).toEqual(['more-hashes', 'higher-pairs', 'inconclusive', 'no-alignment']);
  });
});
