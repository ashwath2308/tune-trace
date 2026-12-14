import {
  getLocalFingerprintCoverage,
  type LocalFingerprintCoverage,
} from '../audio-fingerprinting/local-fingerprint-coverage';
import {
  MATCH_CLASSIFICATION_THRESHOLDS,
  resolveMatchClassificationThresholds,
  type MatchClassificationThresholds,
} from './match-classification-config';
import type {
  ReferenceComparisonSession,
  ReferenceTrackComparison,
} from './reference-comparison-types';

export type MatchClassification =
  | 'strong-overlap'
  | 'partial-match'
  | 'low-coverage-match'
  | 'no-significant-match'
  | 'inconclusive'
  | 'processing-error';

/** Display order of the result groups. Ranking inside a group is separate. */
export const MATCH_CLASSIFICATION_ORDER: readonly MatchClassification[] = [
  'strong-overlap',
  'partial-match',
  'low-coverage-match',
  'no-significant-match',
  'inconclusive',
  'processing-error',
];

export const MATCH_CLASSIFICATION_TEXT: Readonly<
  Record<MatchClassification, { status: string; explanation: string }>
> = {
  'strong-overlap': {
    status: 'Strong fingerprint overlap',
    explanation:
      'Strong local fingerprint overlap detected. Review the corresponding audio segments.',
  },
  'partial-match': {
    status: 'Potential partial match',
    explanation:
      'Partial fingerprint overlap detected. Review the matching segment and supporting evidence.',
  },
  'low-coverage-match': {
    status: 'Supported match, low coverage',
    explanation:
      'The matcher found a supported local alignment, but fingerprint coverage is below the partial-match threshold. Review the corresponding audio segments.',
  },
  'no-significant-match': {
    status: 'No match',
    explanation: `There is no match with this song. The fingerprint match is below ${MATCH_CLASSIFICATION_THRESHOLDS.partialMatchMinimumPercentage}%.`,
  },
  inconclusive: {
    status: 'Inconclusive',
    explanation:
      'There is not enough supporting fingerprint evidence to classify this comparison, regardless of the percentage shown.',
  },
  'processing-error': {
    status: 'Processing error',
    explanation: 'This reference could not be compared, so no result is available for it.',
  },
};

export const COMPARISON_DISCLAIMER =
  'TuneTrace is a screening aid. A high score does not prove infringement, a low score does not guarantee originality, and results are limited to the selected reference library. Not legal advice.';

export interface ClassifiedMatch {
  classification: MatchClassification;
  /** Null when there is no matching segment or its counts are unusable. */
  coverage: LocalFingerprintCoverage | null;
}

/**
 * Coverage selects between labels, but a positive label also requires the
 * matcher's own support requirements to be met by the segment being measured.
 */
export function classifyReferenceComparison(
  comparison: ReferenceTrackComparison,
  thresholdOverrides: Partial<MatchClassificationThresholds> = {},
): ClassifiedMatch {
  const thresholds = resolveMatchClassificationThresholds(thresholdOverrides);
  const { match, outcome } = comparison;
  if (outcome === 'error' || !match) {
    return { classification: 'processing-error', coverage: null };
  }

  const segment = match.strongestLocalSegment;
  const coverage = getLocalFingerprintCoverage(segment);
  const classified = (classification: MatchClassification): ClassifiedMatch => ({
    classification,
    coverage,
  });

  if (outcome === 'inconclusive') return classified('inconclusive');
  if (!segment) {
    return classified(
      outcome === 'no-alignment' ? 'no-significant-match' : 'inconclusive',
    );
  }
  if (!coverage) return classified('inconclusive');

  if (coverage.percentage < thresholds.partialMatchMinimumPercentage) {
    // Copied audio can fall below the threshold, so matcher support is never hidden.
    return classified(
      outcome === 'supported-match' ? 'low-coverage-match' : 'no-significant-match',
    );
  }
  if (outcome !== 'supported-match' || !segment.meetsSupportRequirements) {
    return classified('inconclusive');
  }
  return classified(
    coverage.percentage >= thresholds.strongMatchMinimumPercentage
      ? 'strong-overlap'
      : 'partial-match',
  );
}

export interface RankedClassifiedComparison extends ClassifiedMatch {
  comparison: ReferenceTrackComparison;
  /** 1-based position across all results, by evidence rather than by label. */
  rank: number;
}

export interface MatchClassificationGroup {
  classification: MatchClassification;
  items: RankedClassifiedComparison[];
}

/** Groups already-ranked comparisons without altering their evidence ranking. */
export function groupRankedComparisons(
  rankedComparisons: ReferenceTrackComparison[],
): MatchClassificationGroup[] {
  const classified = rankedComparisons.map((comparison, index) => ({
    comparison,
    rank: index + 1,
    ...classifyReferenceComparison(comparison),
  }));
  return MATCH_CLASSIFICATION_ORDER.map((classification) => ({
    classification,
    items: classified.filter((item) => item.classification === classification),
  })).filter((group) => group.items.length > 0);
}

export type ComparisonSummary =
  | 'not-completed'
  | 'empty-library'
  | 'no-eligible-references'
  | 'no-significant-match'
  | 'low-coverage-only'
  | 'no-match-with-unresolved'
  | 'matches-found';

/** Keeps "nothing to compare with" distinct from "compared, nothing found". */
export function summarizeComparisonSession(
  session: Pick<
    ReferenceComparisonSession,
    'status' | 'eligibleReferenceCount' | 'skippedReferenceCount' | 'results'
  >,
): ComparisonSummary {
  if (session.status !== 'completed') return 'not-completed';
  if (session.eligibleReferenceCount === 0) {
    return session.skippedReferenceCount > 0 ? 'no-eligible-references' : 'empty-library';
  }
  const classifications = session.results.map(
    (result) => classifyReferenceComparison(result).classification,
  );
  if (
    classifications.some(
      (value) => value === 'strong-overlap' || value === 'partial-match',
    )
  ) {
    return 'matches-found';
  }
  if (classifications.includes('low-coverage-match')) return 'low-coverage-only';
  return classifications.length > 0 &&
    classifications.every((value) => value === 'no-significant-match')
    ? 'no-significant-match'
    : 'no-match-with-unresolved';
}

/**
 * Rounds down to one decimal so a value just under a threshold (39.96%) is
 * never displayed as having reached it (40.0%).
 */
export function formatCoveragePercentage(percentage: number): string {
  return `${(Math.floor(percentage * 10 + 1e-9) / 10).toFixed(1)}%`;
}
