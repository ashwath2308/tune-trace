/**
 * Provisional product-display rules. These boundaries have not been validated
 * against labelled real-world recordings and are not accuracy thresholds. They
 * do not affect the matcher or its evidence requirements.
 */
export interface MatchClassificationThresholds {
  /** Coverage at or above this percentage can be a potential partial match. */
  partialMatchMinimumPercentage: number;
  /** Coverage at or above this percentage can be a strong overlap. */
  strongMatchMinimumPercentage: number;
}

export const MATCH_CLASSIFICATION_THRESHOLDS: Readonly<MatchClassificationThresholds> =
  Object.freeze({
    partialMatchMinimumPercentage: 40,
    strongMatchMinimumPercentage: 70,
  });

export function resolveMatchClassificationThresholds(
  overrides: Partial<MatchClassificationThresholds> = {},
): MatchClassificationThresholds {
  const thresholds = { ...MATCH_CLASSIFICATION_THRESHOLDS, ...overrides };
  const { partialMatchMinimumPercentage, strongMatchMinimumPercentage } = thresholds;
  if (
    !Number.isFinite(partialMatchMinimumPercentage) ||
    !Number.isFinite(strongMatchMinimumPercentage) ||
    partialMatchMinimumPercentage <= 0 ||
    strongMatchMinimumPercentage > 100 ||
    partialMatchMinimumPercentage >= strongMatchMinimumPercentage
  ) {
    throw new RangeError(
      'Match classification thresholds must satisfy 0 < partial < strong <= 100.',
    );
  }
  return thresholds;
}
