import { describe, expect, it } from 'vitest';
import { getLocalFingerprintCoverage } from '../local-fingerprint-coverage';
import type { MatchedTimeSegment } from '../fingerprint-types';

function segment(
  distinctQueryFingerprints: number,
  totalQueryFingerprints: number,
): MatchedTimeSegment {
  return {
    queryStartSeconds: 1,
    queryEndSeconds: 2,
    referenceStartSeconds: 4,
    referenceEndSeconds: 5,
    estimatedOffsetSeconds: -3,
    matchedFingerprintPairs: distinctQueryFingerprints,
    distinctHashes: distinctQueryFingerprints,
    distinctQueryFingerprints,
    totalQueryFingerprints,
    distinctReferenceFingerprints: distinctQueryFingerprints,
    weightedEvidence: distinctQueryFingerprints,
    meetsSupportRequirements: true,
  };
}

describe('local fingerprint coverage', () => {
  it('calculates complete and partial coverage from distinct query fingerprints', () => {
    expect(getLocalFingerprintCoverage(segment(12, 12))?.percentage).toBe(100);
    expect(getLocalFingerprintCoverage(segment(6, 12))?.percentage).toBe(50);
  });

  it('does not report a percentage for no segment or a zero denominator', () => {
    expect(getLocalFingerprintCoverage(null)).toBeNull();
    expect(getLocalFingerprintCoverage(segment(0, 0))).toBeNull();
  });

  it('rejects inconsistent counts instead of showing an invalid percentage', () => {
    expect(getLocalFingerprintCoverage(segment(13, 12))).toBeNull();
  });
});
