import {
  FINGERPRINT_ALGORITHM_VERSION,
  FINGERPRINT_HASH_FORMAT,
  resolveFingerprintConfiguration,
} from './fingerprint-config';
import { detectSpectralPeaks } from './peak-detection';
import type {
  FingerprintAnchorTargetPair,
  FingerprintConfiguration,
  FingerprintProgress,
  FingerprintRecord,
  FingerprintSet,
  FingerprintSourceMetadata,
  FingerprintSpectrogram,
} from './fingerprint-types';

export function packFingerprintHash(
  anchorFrequencyBin: number,
  targetFrequencyBin: number,
  deltaFrames: number,
): number {
  if (
    !Number.isInteger(anchorFrequencyBin) ||
    anchorFrequencyBin < 0 ||
    anchorFrequencyBin > 2_047 ||
    !Number.isInteger(targetFrequencyBin) ||
    targetFrequencyBin < 0 ||
    targetFrequencyBin > 2_047 ||
    !Number.isInteger(deltaFrames) ||
    deltaFrames < 1 ||
    deltaFrames > 1_023
  ) {
    throw new RangeError('Fingerprint hash fields exceed the packed v1 representation.');
  }

  return (
    ((anchorFrequencyBin << 21) |
      (targetFrequencyBin << 10) |
      deltaFrames) >>>
    0
  );
}

export function createFingerprintRecord(
  pair: FingerprintAnchorTargetPair,
): FingerprintRecord {
  return {
    ...pair,
    hash: packFingerprintHash(
      pair.anchor.frequencyBin,
      pair.target.frequencyBin,
      pair.deltaFrames,
    ),
  };
}

interface PairGenerationResult {
  records: FingerprintRecord[];
  truncated: boolean;
}

function countAnchorPairs(
  anchor: FingerprintSet['peaks'][number],
  peaksByFrame: FingerprintSet['peaks'][],
  configuration: FingerprintConfiguration,
): number {
  let count = 0;
  const firstTargetFrame = anchor.frameIndex + configuration.minimumTargetDeltaFrames;
  const lastTargetFrame = Math.min(
    peaksByFrame.length - 1,
    anchor.frameIndex + configuration.maximumTargetDeltaFrames,
  );

  for (let frame = firstTargetFrame; frame <= lastTargetFrame; frame += 1) {
    for (const target of peaksByFrame[frame] ?? []) {
      if (
        Math.abs(target.frequencyBin - anchor.frequencyBin) >=
        configuration.minimumAnchorTargetFrequencyDistanceBins
      ) {
        count += 1;
        if (count >= configuration.maximumPairsPerAnchor) {
          return configuration.maximumPairsPerAnchor;
        }
      }
    }
  }
  return count;
}

function allocateFramePairQuotas(
  framePairCounts: Uint32Array,
  totalPairCount: number,
  maximumFingerprints: number,
): Uint32Array {
  if (totalPairCount <= maximumFingerprints) {
    return framePairCounts.slice();
  }

  const quotas = new Uint32Array(framePairCounts.length);
  const nonEmptyFrames: number[] = [];
  for (let frame = 0; frame < framePairCounts.length; frame += 1) {
    if (framePairCounts[frame]! > 0) nonEmptyFrames.push(frame);
  }

  if (maximumFingerprints < nonEmptyFrames.length) {
    for (let slot = 0; slot < maximumFingerprints; slot += 1) {
      const position =
        maximumFingerprints === 1
          ? Math.floor((nonEmptyFrames.length - 1) / 2)
          : Math.round(
              (slot * (nonEmptyFrames.length - 1)) /
                (maximumFingerprints - 1),
            );
      quotas[nonEmptyFrames[position]!] = 1;
    }
    return quotas;
  }

  for (const frame of nonEmptyFrames) quotas[frame] = 1;
  const remainingBudget = maximumFingerprints - nonEmptyFrames.length;
  const remainingPairs = totalPairCount - nonEmptyFrames.length;
  if (remainingBudget === 0 || remainingPairs === 0) return quotas;

  const remainders: Array<{ frame: number; fraction: number }> = [];
  let allocated = nonEmptyFrames.length;
  for (const frame of nonEmptyFrames) {
    const additionalPairs = framePairCounts[frame]! - 1;
    const proportionalShare = (remainingBudget * additionalPairs) / remainingPairs;
    const wholeShare = Math.floor(proportionalShare);
    quotas[frame] += wholeShare;
    allocated += wholeShare;
    if (quotas[frame]! < framePairCounts[frame]!) {
      remainders.push({ frame, fraction: proportionalShare - wholeShare });
    }
  }

  remainders.sort(
    (left, right) =>
      right.fraction - left.fraction ||
      left.frame - right.frame,
  );
  for (let index = 0; allocated < maximumFingerprints; index += 1) {
    const frame = remainders[index % remainders.length]!.frame;
    if (quotas[frame]! < framePairCounts[frame]!) {
      quotas[frame] += 1;
      allocated += 1;
    }
  }
  return quotas;
}

function createAnchorTargetPairs(
  peaks: FingerprintSet['peaks'],
  configuration: FingerprintConfiguration,
  onProgress?: (progress: FingerprintProgress) => void,
): PairGenerationResult {
  const peaksByFrame: FingerprintSet['peaks'][] = [];
  for (const peak of peaks) {
    (peaksByFrame[peak.frameIndex] ??= []).push(peak);
  }

  const framePairCounts = new Uint32Array(peaksByFrame.length);
  let totalPairCount = 0;
  let processedAnchors = 0;
  for (let frame = 0; frame < peaksByFrame.length; frame += 1) {
    for (const anchor of peaksByFrame[frame] ?? []) {
      const pairCount = countAnchorPairs(anchor, peaksByFrame, configuration);
      framePairCounts[frame] += pairCount;
      totalPairCount += pairCount;
      processedAnchors += 1;
      if (onProgress && processedAnchors % 128 === 0) {
        onProgress({
          stage: 'pairing',
          progress: 50 + Math.round((processedAnchors / peaks.length) * 20),
        });
      }
    }
  }

  const framePairQuotas = allocateFramePairQuotas(
    framePairCounts,
    totalPairCount,
    configuration.maximumFingerprints,
  );
  const records: FingerprintRecord[] = [];
  processedAnchors = 0;
  for (let frame = 0; frame < peaksByFrame.length; frame += 1) {
    let remainingFrameQuota = framePairQuotas[frame]!;
    if (remainingFrameQuota === 0) continue;

    for (const anchor of peaksByFrame[frame] ?? []) {
      if (remainingFrameQuota === 0) break;
      const targets: FingerprintSet['peaks'] = [];
      const firstTargetFrame =
        anchor.frameIndex + configuration.minimumTargetDeltaFrames;
      const lastTargetFrame = Math.min(
        peaksByFrame.length - 1,
        anchor.frameIndex + configuration.maximumTargetDeltaFrames,
      );

      for (
        let targetFrame = firstTargetFrame;
        targetFrame <= lastTargetFrame;
        targetFrame += 1
      ) {
        for (const target of peaksByFrame[targetFrame] ?? []) {
          if (
            Math.abs(target.frequencyBin - anchor.frequencyBin) >=
            configuration.minimumAnchorTargetFrequencyDistanceBins
          ) {
            targets.push(target);
          }
        }
      }

      targets.sort(
        (left, right) =>
          right.normalizedStrength - left.normalizedStrength ||
          left.frameIndex - right.frameIndex ||
          left.frequencyBin - right.frequencyBin,
      );

      const pairCount = Math.min(
        configuration.maximumPairsPerAnchor,
        remainingFrameQuota,
        targets.length,
      );
      for (let index = 0; index < pairCount; index += 1) {
        const target = targets[index]!;
        records.push(
          createFingerprintRecord({
            anchor,
            target,
            deltaFrames: target.frameIndex - anchor.frameIndex,
          }),
        );
      }
      remainingFrameQuota -= pairCount;
      processedAnchors += 1;
      if (onProgress && processedAnchors % 128 === 0) {
        onProgress({
          stage: 'pairing',
          progress: 70 + Math.round((processedAnchors / peaks.length) * 25),
        });
      }
    }
  }

  return {
    records,
    truncated: totalPairCount > configuration.maximumFingerprints,
  };
}

export function extractFingerprintsFromSpectrogram(
  input: FingerprintSpectrogram,
  sourceMetadata: FingerprintSourceMetadata,
  configurationOverrides: Partial<FingerprintConfiguration> = {},
  onProgress?: (progress: FingerprintProgress) => void,
): FingerprintSet {
  const startedAt = performance.now();
  const configuration = resolveFingerprintConfiguration(configurationOverrides);
  if (input.stftConfiguration.binCount > 2_048) {
    throw new RangeError('Fingerprint hash v1 supports at most 2,048 frequency bins.');
  }
  if (configuration.maximumFrequencyHz >= input.stftConfiguration.sampleRate / 2) {
    throw new RangeError('Maximum fingerprint frequency must be below the STFT Nyquist frequency.');
  }

  onProgress?.({ stage: 'peak-detection', progress: 5 });
  const peakResult = detectSpectralPeaks(input, configuration);
  onProgress?.({ stage: 'pairing', progress: 50 });
  const pairGeneration = createAnchorTargetPairs(
    peakResult.peaks,
    configuration,
    onProgress,
  );

  const warnings = [...peakResult.warnings];
  if (pairGeneration.truncated) {
    warnings.push(
      `Fingerprint count exceeded the configured limit of ${configuration.maximumFingerprints}; records were distributed across the timeline.`,
    );
  }

  const result: FingerprintSet = {
    algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
    hashFormat: FINGERPRINT_HASH_FORMAT,
    configuration,
    metadata: {
      ...sourceMetadata,
      stftConfiguration: input.stftConfiguration,
      frameCount: input.frameTimestamps.length,
      peakCount: peakResult.peaks.length,
      fingerprintCount: pairGeneration.records.length,
      processingDurationMs: Math.max(0, performance.now() - startedAt),
    },
    peaks: peakResult.peaks,
    records: pairGeneration.records,
    warnings,
  };
  onProgress?.({ stage: 'complete', progress: 100 });
  return result;
}
