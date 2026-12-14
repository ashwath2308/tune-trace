import type { FingerprintConfiguration } from './fingerprint-types';

export const FINGERPRINT_ALGORITHM_VERSION = '1.2.0';
export const FINGERPRINT_HASH_FORMAT = 'packed-u32-11-11-10-v1';

export const DEFAULT_FINGERPRINT_CONFIGURATION: Readonly<FingerprintConfiguration> =
  Object.freeze({
    peakFrequencyNeighborhoodBins: 2,
    peakTimeNeighborhoodFrames: 1,
    peakNoiseNeighborhoodBins: 8,
    minimumPeakMagnitude: 0.000001,
    minimumPeakContrastRatio: 5,
    minimumFramePeakRatio: 0.035,
    minimumFrequencyHz: 80,
    maximumFrequencyHz: 5_000,
    minimumPeakSeparationFrames: 1,
    minimumPeakSeparationBins: 2,
    maximumPeaksPerFrame: 5,
    maximumDetectedPeaks: 50_000,
    minimumTargetDeltaFrames: 2,
    maximumTargetDeltaFrames: 48,
    minimumAnchorTargetFrequencyDistanceBins: 3,
    maximumPairsPerAnchor: 3,
    maximumFingerprints: 100_000,
    minimumFingerprintsForEvidence: 24,
    minimumDistinctHashesForEvidence: 8,
    minimumMatchedPairsForEvidence: 10,
    minimumEvidenceSpanSeconds: 0.25,
    offsetBinFrames: 2,
    offsetClusterToleranceFrames: 2,
    maximumPairingsPerHash: 512,
    maximumCandidatePairings: 250_000,
    maximumOffsetClusters: 8,
    maximumSegmentGapSeconds: 0.5,
  });

export function resolveFingerprintConfiguration(
  overrides: Partial<FingerprintConfiguration> = {},
): FingerprintConfiguration {
  const configuration = {
    ...DEFAULT_FINGERPRINT_CONFIGURATION,
    ...overrides,
  };
  validateFingerprintConfiguration(configuration);
  return configuration;
}

export function validateFingerprintConfiguration(
  configuration: FingerprintConfiguration,
): void {
  const integerFields: (keyof FingerprintConfiguration)[] = [
    'peakFrequencyNeighborhoodBins',
    'peakTimeNeighborhoodFrames',
    'peakNoiseNeighborhoodBins',
    'minimumPeakSeparationFrames',
    'minimumPeakSeparationBins',
    'maximumPeaksPerFrame',
    'maximumDetectedPeaks',
    'minimumTargetDeltaFrames',
    'maximumTargetDeltaFrames',
    'minimumAnchorTargetFrequencyDistanceBins',
    'maximumPairsPerAnchor',
    'maximumFingerprints',
    'minimumFingerprintsForEvidence',
    'minimumDistinctHashesForEvidence',
    'minimumMatchedPairsForEvidence',
    'offsetBinFrames',
    'offsetClusterToleranceFrames',
    'maximumPairingsPerHash',
    'maximumCandidatePairings',
    'maximumOffsetClusters',
  ];

  for (const field of integerFields) {
    const value = configuration[field];
    if (!Number.isInteger(value) || value < 0) {
      throw new RangeError(`${field} must be a non-negative integer.`);
    }
  }

  const positiveFields: (keyof FingerprintConfiguration)[] = [
    'minimumFramePeakRatio',
    'minimumPeakMagnitude',
    'minimumPeakContrastRatio',
    'minimumFrequencyHz',
    'maximumFrequencyHz',
    'minimumEvidenceSpanSeconds',
    'maximumSegmentGapSeconds',
  ];
  for (const field of positiveFields) {
    const value = configuration[field];
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new RangeError(`${field} must be a positive finite number.`);
    }
  }

  if (
    configuration.minimumFramePeakRatio > 1 ||
    configuration.minimumPeakContrastRatio < 1 ||
    configuration.peakNoiseNeighborhoodBins <=
      configuration.peakFrequencyNeighborhoodBins ||
    configuration.maximumFrequencyHz <= configuration.minimumFrequencyHz ||
    configuration.minimumTargetDeltaFrames < 1 ||
    configuration.maximumTargetDeltaFrames < configuration.minimumTargetDeltaFrames ||
    configuration.maximumTargetDeltaFrames > 1023 ||
    configuration.maximumPeaksPerFrame < 1 ||
    configuration.maximumPeaksPerFrame > 255 ||
    configuration.maximumDetectedPeaks < 1 ||
    configuration.maximumFingerprints < 1 ||
    configuration.maximumPairsPerAnchor < 1 ||
    configuration.minimumFingerprintsForEvidence < 1 ||
    configuration.minimumDistinctHashesForEvidence < 1 ||
    configuration.minimumMatchedPairsForEvidence < 1 ||
    configuration.offsetBinFrames < 1 ||
    configuration.maximumPairingsPerHash < 1 ||
    configuration.maximumCandidatePairings < 1 ||
    configuration.maximumOffsetClusters < 1
  ) {
    throw new RangeError('Fingerprint configuration values are outside supported limits.');
  }
}

export function fingerprintConfigurationsEqual(
  left: FingerprintConfiguration,
  right: FingerprintConfiguration,
): boolean {
  return Object.keys(left)
    .sort()
    .every((key) => left[key as keyof FingerprintConfiguration] === right[key as keyof FingerprintConfiguration]);
}
