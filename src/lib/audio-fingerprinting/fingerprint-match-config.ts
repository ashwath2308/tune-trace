import type { FingerprintLocalMatchConfiguration } from './fingerprint-types';

export const DEFAULT_FINGERPRINT_LOCAL_MATCH_CONFIGURATION: Readonly<FingerprintLocalMatchConfiguration> =
  Object.freeze({
    windowDurationSeconds: 2,
    overlapRatio: 0.5,
    maximumSegments: 8,
  });

export function resolveFingerprintLocalMatchConfiguration(
  overrides: Partial<FingerprintLocalMatchConfiguration> = {},
): FingerprintLocalMatchConfiguration {
  const configuration = {
    ...DEFAULT_FINGERPRINT_LOCAL_MATCH_CONFIGURATION,
    ...overrides,
  };

  if (
    !Number.isFinite(configuration.windowDurationSeconds) ||
    configuration.windowDurationSeconds <= 0 ||
    configuration.windowDurationSeconds > 60
  ) {
    throw new RangeError('windowDurationSeconds must be greater than 0 and at most 60.');
  }
  if (
    !Number.isFinite(configuration.overlapRatio) ||
    configuration.overlapRatio <= 0 ||
    configuration.overlapRatio >= 1
  ) {
    throw new RangeError('overlapRatio must be greater than 0 and less than 1.');
  }
  if (
    !Number.isInteger(configuration.maximumSegments) ||
    configuration.maximumSegments < 1 ||
    configuration.maximumSegments > 32
  ) {
    throw new RangeError('maximumSegments must be an integer from 1 to 32.');
  }

  return configuration;
}
