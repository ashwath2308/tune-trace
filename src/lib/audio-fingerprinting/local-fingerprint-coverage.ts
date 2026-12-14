import type { MatchedTimeSegment } from './fingerprint-types';

export interface LocalFingerprintCoverage {
  matchedFingerprints: number;
  totalQueryFingerprints: number;
  percentage: number;
}

export function getLocalFingerprintCoverage(
  segment: MatchedTimeSegment | null,
): LocalFingerprintCoverage | null {
  if (!segment) return null;

  const { distinctQueryFingerprints, totalQueryFingerprints } = segment;
  if (
    !Number.isInteger(distinctQueryFingerprints) ||
    !Number.isInteger(totalQueryFingerprints) ||
    distinctQueryFingerprints < 0 ||
    totalQueryFingerprints <= 0 ||
    distinctQueryFingerprints > totalQueryFingerprints
  ) {
    return null;
  }

  return {
    matchedFingerprints: distinctQueryFingerprints,
    totalQueryFingerprints,
    percentage: (distinctQueryFingerprints * 100) / totalQueryFingerprints,
  };
}
