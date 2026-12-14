import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ComparisonSummaryMessage } from '../../../components/comparison/ComparisonSummaryMessage';
import {
  FINGERPRINT_ALGORITHM_VERSION,
  FINGERPRINT_HASH_FORMAT,
  resolveFingerprintConfiguration,
} from '../../audio-fingerprinting/fingerprint-config';
import { matchFingerprintSets } from '../../audio-fingerprinting/fingerprint-matching';
import type {
  FingerprintMatchOutcome,
  FingerprintMatchResult,
  FingerprintSet,
  MatchedTimeSegment,
} from '../../audio-fingerprinting/fingerprint-types';
import { rankReferenceComparisons } from '../compare-fingerprint-to-library';
import {
  classifyReferenceComparison,
  formatCoveragePercentage,
  groupRankedComparisons,
  summarizeComparisonSession,
} from '../match-classification';
import {
  MATCH_CLASSIFICATION_THRESHOLDS,
  resolveMatchClassificationThresholds,
} from '../match-classification-config';
import type {
  ReferenceComparisonSession,
  ReferenceTrackComparison,
} from '../reference-comparison-types';
import type { ReferenceLibraryTrackSummary } from '../reference-library-types';

function reference(id: string): ReferenceLibraryTrackSummary {
  return {
    id,
    title: `Track ${id}`,
    artistName: null,
    originalFilename: `${id}.wav`,
    durationSeconds: 30,
    sampleRate: 22_050,
    fingerprintCount: 1_000,
    fingerprintAlgorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
    fingerprintHashFormat: FINGERPRINT_HASH_FORMAT,
    dateAdded: 1,
    processingStatus: 'completed',
    errorDetails: null,
  };
}

function segment(
  matched: number,
  total: number,
  overrides: Partial<MatchedTimeSegment> = {},
): MatchedTimeSegment {
  return {
    queryStartSeconds: 1,
    queryEndSeconds: 3,
    referenceStartSeconds: 4,
    referenceEndSeconds: 6,
    estimatedOffsetSeconds: -3,
    matchedFingerprintPairs: matched,
    distinctHashes: matched,
    distinctQueryFingerprints: matched,
    totalQueryFingerprints: total,
    distinctReferenceFingerprints: matched,
    weightedEvidence: matched,
    meetsSupportRequirements: true,
    ...overrides,
  };
}

function comparison(
  strongest: MatchedTimeSegment | null,
  outcome: FingerprintMatchOutcome = 'supported-match',
  id = 'reference',
): ReferenceTrackComparison {
  const match: FingerprintMatchResult = {
    outcome,
    queryFingerprintCount: 1_000,
    referenceFingerprintCount: 1_000,
    matchingHashCount: strongest?.distinctHashes ?? 0,
    candidatePairsEvaluated: strongest?.matchedFingerprintPairs ?? 0,
    strongestOffsetCluster: null,
    offsetClusters: [],
    strongestLocalSegment: strongest,
    estimatedTimeOffsetSeconds: strongest?.estimatedOffsetSeconds ?? null,
    matchedSegments: strongest ? [strongest] : [],
    evidence: {
      level: outcome === 'supported-match' ? 'supported' : 'limited',
      distinctHashes: strongest?.distinctHashes ?? 0,
      matchedFingerprintPairs: strongest?.matchedFingerprintPairs ?? 0,
      distinctQueryFingerprints: strongest?.distinctQueryFingerprints ?? 0,
      distinctReferenceFingerprints: strongest?.distinctReferenceFingerprints ?? 0,
      queryCoverage: 0,
      referenceCoverage: 0,
      reason: null,
    },
    processingDurationMs: 1,
    algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
    warnings: [],
  };
  return { reference: reference(id), outcome, match, error: null };
}

function none(): ReferenceTrackComparison {
  return comparison(null, 'no-alignment', 'none');
}

function failed(id = 'failed'): ReferenceTrackComparison {
  return { reference: reference(id), outcome: 'error', match: null, error: 'Worker failed.' };
}

function session(
  results: ReferenceTrackComparison[],
  overrides: Partial<ReferenceComparisonSession> = {},
): ReferenceComparisonSession {
  return {
    status: 'completed',
    query: null,
    results,
    error: null,
    eligibleReferenceCount: results.length,
    skippedReferenceCount: 0,
    checkedReferenceCount: results.length,
    currentReferenceTitle: null,
    ...overrides,
  };
}

function recordSet(
  records: Array<{ hash: number; timeSeconds: number }>,
  durationSeconds = 60,
): FingerprintSet {
  return {
    algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
    hashFormat: FINGERPRINT_HASH_FORMAT,
    configuration: resolveFingerprintConfiguration(),
    metadata: {
      durationSeconds,
      originalSampleRate: 22_050,
      analysisSampleRate: 22_050,
      channelCount: 1,
      stftConfiguration: {
        sampleRate: 22_050,
        fftSize: 2_048,
        hopSize: 512,
        binCount: 1_025,
      },
      frameCount: 2_584,
      peakCount: records.length,
      fingerprintCount: records.length,
      processingDurationMs: 0,
    },
    peaks: [],
    records: records.map(({ hash, timeSeconds }, index) => {
      const peak = {
        frameIndex: index,
        timeSeconds,
        frequencyBin: 100,
        frequencyHz: 1_000,
        magnitude: 1,
        normalizedStrength: 1,
      };
      return {
        hash,
        anchor: peak,
        target: { ...peak, frameIndex: index + 2 },
        deltaFrames: 2,
      };
    }) as FingerprintSet['records'],
    warnings: [],
  };
}

function compareRecords(query: FingerprintSet, target: FingerprintSet): ReferenceTrackComparison {
  const match = matchFingerprintSets(query, target);
  return { reference: reference('matched'), outcome: match.outcome, match, error: null };
}

describe('classification thresholds', () => {
  it.each([
    [399, 1_000, 'low-coverage-match'],
    [3_999, 10_000, 'low-coverage-match'],
    [400, 1_000, 'partial-match'],
    [699, 1_000, 'partial-match'],
    [6_999, 10_000, 'partial-match'],
    [700, 1_000, 'strong-overlap'],
    [1_000, 1_000, 'strong-overlap'],
  ] as const)('classifies %i of %i supported fingerprints as %s', (matched, total, expected) => {
    expect(classifyReferenceComparison(comparison(segment(matched, total))).classification).toBe(
      expected,
    );
  });

  it.each([0, 1, 399])(
    'reports no significant match for %i of 1000 fingerprints without matcher support',
    (matched) => {
      const weak = segment(matched, 1_000, { meetsSupportRequirements: false });
      const result = classifyReferenceComparison(comparison(weak, 'no-alignment'));
      expect(result.classification).toBe('no-significant-match');
      expect(result.coverage?.percentage).toBeCloseTo(matched / 10);
    },
  );

  it('treats ratios of exactly 40% and 70% as inclusive for every denominator', () => {
    for (let total = 10; total <= 5_000; total += 10) {
      const classify = (matched: number) =>
        classifyReferenceComparison(comparison(segment(matched, total))).classification;
      expect(classify((total * 4) / 10)).toBe('partial-match');
      expect(classify((total * 7) / 10)).toBe('strong-overlap');
    }
  });

  it('never displays a value as having reached a threshold it is below', () => {
    expect(formatCoveragePercentage(39.96)).toBe('39.9%');
    expect(formatCoveragePercentage(69.99)).toBe('69.9%');
    expect(formatCoveragePercentage(39.9)).toBe('39.9%');
    expect(formatCoveragePercentage(40)).toBe('40.0%');
    expect(formatCoveragePercentage(100)).toBe('100.0%');
  });

  it('uses the centralized, configurable thresholds', () => {
    expect(MATCH_CLASSIFICATION_THRESHOLDS).toEqual({
      partialMatchMinimumPercentage: 40,
      strongMatchMinimumPercentage: 70,
    });
    const sixty = comparison(segment(60, 100));
    expect(classifyReferenceComparison(sixty).classification).toBe('partial-match');
    expect(
      classifyReferenceComparison(sixty, { strongMatchMinimumPercentage: 60 }).classification,
    ).toBe('strong-overlap');
    expect(() =>
      resolveMatchClassificationThresholds({ partialMatchMinimumPercentage: 70 }),
    ).toThrow(RangeError);
  });
});

describe('classification evidence requirements', () => {
  it('reports no significant match when no fingerprints are shared', () => {
    const result = classifyReferenceComparison(comparison(null, 'no-alignment'));
    expect(result.classification).toBe('no-significant-match');
    expect(result.coverage).toBeNull();
  });

  it('is inconclusive without a percentage when the denominator is zero', () => {
    const result = classifyReferenceComparison(comparison(segment(0, 0)));
    expect(result.classification).toBe('inconclusive');
    expect(result.coverage).toBeNull();
  });

  it.each(['inconclusive', 'no-alignment'] as const)(
    'is inconclusive at 100%% coverage when the matcher outcome is %s',
    (outcome) => {
      const unsupported = segment(3, 3, { meetsSupportRequirements: false });
      const result = classifyReferenceComparison(comparison(unsupported, outcome));
      expect(result.classification).toBe('inconclusive');
      expect(result.coverage?.percentage).toBe(100);
    },
  );

  it('is inconclusive at low coverage when the matcher had insufficient fingerprints', () => {
    const low = segment(1, 10, { meetsSupportRequirements: false });
    expect(classifyReferenceComparison(comparison(low, 'inconclusive')).classification).toBe(
      'inconclusive',
    );
  });

  it('requires the measured segment itself to be supported', () => {
    const unsupported = segment(90, 100, { meetsSupportRequirements: false });
    expect(
      classifyReferenceComparison(comparison(unsupported, 'supported-match')).classification,
    ).toBe('inconclusive');
  });

  it('classifies failures as processing errors', () => {
    expect(classifyReferenceComparison(failed()).classification).toBe('processing-error');
  });
});

describe('classification of real matcher output', () => {
  const shared = Array.from({ length: 12 }, (_, index) => ({
    hash: 8_000 + index,
    timeSeconds: 10 + index * 0.08,
  }));

  it('counts a query fingerprint once when the reference repeats it', () => {
    const query = [
      ...shared,
      ...shared.map(({ timeSeconds }, index) => ({ hash: 9_000 + index, timeSeconds })),
    ];
    const result = compareRecords(recordSet(query), recordSet([...shared, ...shared]));
    const strongest = result.match!.strongestLocalSegment!;

    expect(strongest.matchedFingerprintPairs).toBe(24);
    expect(classifyReferenceComparison(result).coverage).toEqual({
      matchedFingerprints: 12,
      totalQueryFingerprints: 24,
      percentage: 50,
    });
    expect(classifyReferenceComparison(result).classification).toBe('partial-match');
  });

  it('uses the strongest local segment instead of whole-song coverage', () => {
    const unrelated = Array.from({ length: 300 }, (_, index) => ({
      hash: 20_000 + index,
      timeSeconds: 15 + index * 0.1,
    }));
    const result = compareRecords(recordSet([...shared, ...unrelated]), recordSet(shared));
    const withFiller = compareRecords(
      recordSet([...shared, ...unrelated]),
      recordSet([
        ...shared,
        ...unrelated.map(({ timeSeconds }, index) => ({ hash: 40_000 + index, timeSeconds })),
      ]),
    );

    for (const candidate of [result, withFiller]) {
      expect(candidate.match!.evidence.queryCoverage).toBeLessThan(0.05);
      const classified = classifyReferenceComparison(candidate);
      expect(classified.coverage?.percentage).toBe(100);
      expect(classified.classification).toBe('strong-overlap');
    }
  });
});

describe('grouping and summary', () => {
  it('groups by classification while keeping evidence rank independent', () => {
    const results = [
      failed(),
      comparison(segment(300, 1_000), 'supported-match', 'most-evidence'),
      comparison(segment(50, 100), 'supported-match', 'partial'),
      comparison(segment(20, 20), 'supported-match', 'strong-small'),
      comparison(segment(90, 100), 'supported-match', 'strong-large'),
      comparison(segment(2, 2, { meetsSupportRequirements: false }), 'no-alignment', 'weak'),
    ];
    const groups = groupRankedComparisons(rankReferenceComparisons(results));

    expect(
      groups.map(({ classification, items }) => [
        classification,
        items.map((item) => [item.comparison.reference.id, item.rank]),
      ]),
    ).toEqual([
      ['strong-overlap', [['strong-large', 2], ['strong-small', 4]]],
      ['partial-match', [['partial', 3]]],
      ['low-coverage-match', [['most-evidence', 1]]],
      ['inconclusive', [['weak', 5]]],
      ['processing-error', [['failed', 6]]],
    ]);
  });

  it('distinguishes an empty library from a completed comparison with no match', () => {
    expect(summarizeComparisonSession(session([]))).toBe('empty-library');
    expect(summarizeComparisonSession(session([], { skippedReferenceCount: 2 }))).toBe(
      'no-eligible-references',
    );
    const low = comparison(
      segment(10, 100, { meetsSupportRequirements: false }),
      'no-alignment',
    );
    const supportedLow = comparison(segment(10, 100));
    expect(summarizeComparisonSession(session([supportedLow, none(), failed()]))).toBe(
      'low-coverage-only',
    );
    expect(summarizeComparisonSession(session([low, none()]))).toBe('no-significant-match');
    expect(summarizeComparisonSession(session([low, failed()]))).toBe('no-match-with-unresolved');
    expect(summarizeComparisonSession(session([low, comparison(segment(50, 100))]))).toBe(
      'matches-found',
    );
    expect(summarizeComparisonSession(session([low], { status: 'cancelled' }))).toBe(
      'not-completed',
    );
  });

  it('renders the no-match message only after a comparison actually ran', () => {
    const render = (value: ReferenceComparisonSession) =>
      renderToStaticMarkup(createElement(ComparisonSummaryMessage, { session: value }));
    const noMatch = render(session([comparison(null, 'no-alignment')]));

    expect(noMatch).toContain(
      'No match. The fingerprint match is below 40% for every song in your selected reference library.',
    );
    expect(noMatch).toContain(
      'This result is limited to the reference songs currently available in your library. It does not establish that the uploaded composition is original.',
    );
    const lowCoverage = render(session([comparison(segment(30, 100))]));
    expect(lowCoverage).toContain('supported match with low coverage');
    expect(lowCoverage).not.toContain('for every song');
    expect(render(session([]))).toBe('');
    expect(render(session([failed()]))).not.toContain('for every song');
  });
});
