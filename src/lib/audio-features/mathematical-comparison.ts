import type { AudioFeatureResult } from './feature-types';

export const MATHEMATICAL_COMPARISON_VERSION = '1';
export const MATHEMATICAL_COMPARISON_TARGET_FRAME_PERIOD_SECONDS = 0.25;
export const MATHEMATICAL_COMPARISON_MAX_FRAMES = 512;
// Short overlaps at extreme lags correlate strongly by chance, even for unrelated tracks.
export const CROSS_CORRELATION_MIN_OVERLAP_RATIO = 0.5;
const CHROMA_DIMENSIONS = 12;

export interface MathematicalComparisonFeatures {
  analysisVersion: string;
  sampleRateHz: number;
  fftSize: number;
  hopSize: number;
  frameStride: number;
  framePeriodSeconds: number;
  durationSeconds: number;
  frameCount: number;
  chroma: Float32Array;
  onsetStrength: Float32Array;
}

export interface MathematicalComparisonResult {
  cosineSimilarity: number | null;
  dynamicTimeWarpingDistance: number | null;
  dynamicTimeWarpingPathLength: number | null;
  crossCorrelationCoefficient: number | null;
  crossCorrelationLagSeconds: number | null;
  crossCorrelationOverlapFrames: number | null;
}

export function createMathematicalComparisonFeatures(
  features: AudioFeatureResult,
): MathematicalComparisonFeatures {
  const { stftConfiguration, frameTimestamps, chroma, onsetStrength } = features;
  const frameCount = frameTimestamps.length;
  const { sampleRate, fftSize, hopSize } = stftConfiguration;
  if (
    !Number.isInteger(frameCount) ||
    frameCount < 1 ||
    !Number.isFinite(sampleRate) ||
    sampleRate <= 0 ||
    !Number.isInteger(fftSize) ||
    fftSize < 2 ||
    !Number.isInteger(hopSize) ||
    hopSize < 1 ||
    !Number.isInteger(stftConfiguration.binCount) ||
    stftConfiguration.binCount < 1 ||
    features.frequencyBins.length !== stftConfiguration.binCount ||
    features.spectrogram.length !== frameCount * stftConfiguration.binCount ||
    !frameTimestamps.every(Number.isFinite) ||
    chroma.length !== frameCount * CHROMA_DIMENSIONS ||
    onsetStrength.length !== frameCount ||
    !Number.isFinite(features.metadata.durationSeconds) ||
    features.metadata.durationSeconds <= 0
  ) {
    throw new TypeError('Audio features have invalid dimensions or analysis parameters.');
  }

  const frameStride = Math.max(
    1,
    Math.round(
      MATHEMATICAL_COMPARISON_TARGET_FRAME_PERIOD_SECONDS /
        (hopSize / sampleRate),
    ),
  );
  const compactFrameCount = Math.ceil(frameCount / frameStride);
  const compactChroma = new Float32Array(compactFrameCount * CHROMA_DIMENSIONS);
  const compactOnsetStrength = new Float32Array(compactFrameCount);

  for (let compactFrame = 0; compactFrame < compactFrameCount; compactFrame += 1) {
    const firstFrame = compactFrame * frameStride;
    const lastFrame = Math.min(frameCount, firstFrame + frameStride);
    const framesInBlock = lastFrame - firstFrame;
    const chromaOffset = compactFrame * CHROMA_DIMENSIONS;

    for (let frame = firstFrame; frame < lastFrame; frame += 1) {
      const sourceOffset = frame * CHROMA_DIMENSIONS;
      const onset = onsetStrength[frame]!;
      if (!Number.isFinite(onset) || onset < 0) {
        throw new TypeError('Audio onset-strength data contains invalid values.');
      }
      compactOnsetStrength[compactFrame] += onset / framesInBlock;

      for (let pitchClass = 0; pitchClass < CHROMA_DIMENSIONS; pitchClass += 1) {
        const value = chroma[sourceOffset + pitchClass]!;
        if (!Number.isFinite(value) || value < 0) {
          throw new TypeError('Audio chroma data contains invalid values.');
        }
        compactChroma[chromaOffset + pitchClass] += value / framesInBlock;
      }
    }
  }

  return {
    analysisVersion: features.featureExtractionVersion,
    sampleRateHz: sampleRate,
    fftSize,
    hopSize,
    frameStride,
    framePeriodSeconds: (hopSize * frameStride) / sampleRate,
    durationSeconds: features.metadata.durationSeconds,
    frameCount: compactFrameCount,
    chroma: compactChroma,
    onsetStrength: compactOnsetStrength,
  };
}

function validatePair(
  query: MathematicalComparisonFeatures,
  reference: MathematicalComparisonFeatures,
): void {
  for (const data of [query, reference]) {
    if (
      !Number.isInteger(data.frameCount) ||
      data.frameCount < 1 ||
      typeof data.analysisVersion !== 'string' ||
      data.analysisVersion.length === 0 ||
      !(data.chroma instanceof Float32Array) ||
      !(data.onsetStrength instanceof Float32Array) ||
      data.chroma.length !== data.frameCount * CHROMA_DIMENSIONS ||
      data.onsetStrength.length !== data.frameCount ||
      !Number.isFinite(data.framePeriodSeconds) ||
      data.framePeriodSeconds <= 0 ||
      !Number.isFinite(data.durationSeconds) ||
      data.durationSeconds <= 0 ||
      !Number.isFinite(data.sampleRateHz) ||
      data.sampleRateHz <= 0 ||
      !Number.isInteger(data.fftSize) ||
      !Number.isInteger(data.hopSize) ||
      !Number.isInteger(data.frameStride) ||
      data.frameStride < 1
    ) {
      throw new TypeError('Stored comparison features are incomplete or inconsistent.');
    }
    for (const value of data.chroma) {
      if (!Number.isFinite(value) || value < 0) {
        throw new TypeError('Stored chroma data contains invalid values.');
      }
    }
    for (const value of data.onsetStrength) {
      if (!Number.isFinite(value) || value < 0) {
        throw new TypeError('Stored onset-strength data contains invalid values.');
      }
    }
  }

  const matchingParameters =
    query.analysisVersion === reference.analysisVersion &&
    query.sampleRateHz === reference.sampleRateHz &&
    query.fftSize === reference.fftSize &&
    query.hopSize === reference.hopSize &&
    query.frameStride === reference.frameStride;
  if (!matchingParameters) {
    throw new Error('Audio features use incompatible analysis versions or parameters.');
  }
}

function meanChromaVector(features: MathematicalComparisonFeatures): Float64Array {
  const mean = new Float64Array(CHROMA_DIMENSIONS);
  for (let frame = 0; frame < features.frameCount; frame += 1) {
    const offset = frame * CHROMA_DIMENSIONS;
    for (let pitchClass = 0; pitchClass < CHROMA_DIMENSIONS; pitchClass += 1) {
      mean[pitchClass] += features.chroma[offset + pitchClass]!;
    }
  }
  return mean;
}

function cosineSimilarity(
  query: MathematicalComparisonFeatures,
  reference: MathematicalComparisonFeatures,
): number | null {
  const queryMean = meanChromaVector(query);
  const referenceMean = meanChromaVector(reference);
  let dotProduct = 0;
  let queryNormSquared = 0;
  let referenceNormSquared = 0;
  for (let index = 0; index < CHROMA_DIMENSIONS; index += 1) {
    const left = queryMean[index]!;
    const right = referenceMean[index]!;
    dotProduct += left * right;
    queryNormSquared += left * left;
    referenceNormSquared += right * right;
  }

  const denominator = Math.sqrt(queryNormSquared * referenceNormSquared);
  return denominator > 0 ? Math.max(-1, Math.min(1, dotProduct / denominator)) : null;
}

function averageChromaFrames(
  features: MathematicalComparisonFeatures,
  stride: number,
): Float32Array {
  const frameCount = Math.ceil(features.frameCount / stride);
  const result = new Float32Array(frameCount * CHROMA_DIMENSIONS);
  for (let frame = 0; frame < frameCount; frame += 1) {
    const first = frame * stride;
    const last = Math.min(features.frameCount, first + stride);
    const count = last - first;
    const destinationOffset = frame * CHROMA_DIMENSIONS;
    for (let sourceFrame = first; sourceFrame < last; sourceFrame += 1) {
      const sourceOffset = sourceFrame * CHROMA_DIMENSIONS;
      for (let pitchClass = 0; pitchClass < CHROMA_DIMENSIONS; pitchClass += 1) {
        result[destinationOffset + pitchClass] +=
          features.chroma[sourceOffset + pitchClass]! / count;
      }
    }
  }

  for (let frame = 0; frame < frameCount; frame += 1) {
    const offset = frame * CHROMA_DIMENSIONS;
    let energy = 0;
    for (let pitchClass = 0; pitchClass < CHROMA_DIMENSIONS; pitchClass += 1) {
      energy += result[offset + pitchClass]!;
    }
    if (energy > 0) {
      for (let pitchClass = 0; pitchClass < CHROMA_DIMENSIONS; pitchClass += 1) {
        result[offset + pitchClass] /= energy;
      }
    }
  }
  return result;
}

function averageOnsetFrames(
  features: MathematicalComparisonFeatures,
  stride: number,
): Float64Array {
  const frameCount = Math.ceil(features.frameCount / stride);
  const result = new Float64Array(frameCount);
  for (let frame = 0; frame < frameCount; frame += 1) {
    const first = frame * stride;
    const last = Math.min(features.frameCount, first + stride);
    let total = 0;
    for (let sourceFrame = first; sourceFrame < last; sourceFrame += 1) {
      total += features.onsetStrength[sourceFrame]!;
    }
    result[frame] = total / (last - first);
  }
  return result;
}

function dynamicTimeWarpingDistance(
  query: MathematicalComparisonFeatures,
  reference: MathematicalComparisonFeatures,
  stride: number,
): { distance: number; pathLength: number } | null {
  const queryChroma = averageChromaFrames(query, stride);
  const referenceChroma = averageChromaFrames(reference, stride);
  const queryFrameCount = queryChroma.length / CHROMA_DIMENSIONS;
  const referenceFrameCount = referenceChroma.length / CHROMA_DIMENSIONS;
  const queryHasEnergy = queryChroma.some((value) => value > 0);
  const referenceHasEnergy = referenceChroma.some((value) => value > 0);
  if (!queryHasEnergy && !referenceHasEnergy) return null;

  let previousCosts = new Float64Array(referenceFrameCount + 1);
  let currentCosts = new Float64Array(referenceFrameCount + 1);
  let previousLengths = new Uint32Array(referenceFrameCount + 1);
  let currentLengths = new Uint32Array(referenceFrameCount + 1);
  previousCosts.fill(Number.POSITIVE_INFINITY);
  previousCosts[0] = 0;

  for (let queryFrame = 1; queryFrame <= queryFrameCount; queryFrame += 1) {
    currentCosts.fill(Number.POSITIVE_INFINITY);
    currentLengths.fill(0);
    for (let referenceFrame = 1; referenceFrame <= referenceFrameCount; referenceFrame += 1) {
      const queryOffset = (queryFrame - 1) * CHROMA_DIMENSIONS;
      const referenceOffset = (referenceFrame - 1) * CHROMA_DIMENSIONS;
      let squaredDistance = 0;
      for (let pitchClass = 0; pitchClass < CHROMA_DIMENSIONS; pitchClass += 1) {
        const difference =
          queryChroma[queryOffset + pitchClass]! -
          referenceChroma[referenceOffset + pitchClass]!;
        squaredDistance += difference * difference;
      }
      const localDistance = Math.sqrt(squaredDistance);
      let predecessorCost = previousCosts[referenceFrame - 1]!;
      let predecessorLength = previousLengths[referenceFrame - 1]!;

      if (previousCosts[referenceFrame]! < predecessorCost) {
        predecessorCost = previousCosts[referenceFrame]!;
        predecessorLength = previousLengths[referenceFrame]!;
      }
      if (currentCosts[referenceFrame - 1]! < predecessorCost) {
        predecessorCost = currentCosts[referenceFrame - 1]!;
        predecessorLength = currentLengths[referenceFrame - 1]!;
      }

      currentCosts[referenceFrame] = predecessorCost + localDistance;
      currentLengths[referenceFrame] = predecessorLength + 1;
    }
    [previousCosts, currentCosts] = [currentCosts, previousCosts];
    [previousLengths, currentLengths] = [currentLengths, previousLengths];
  }

  const totalDistance = previousCosts[referenceFrameCount]!;
  const pathLength = previousLengths[referenceFrameCount]!;
  return pathLength > 0
    ? { distance: totalDistance / pathLength, pathLength }
    : null;
}

function normalizedCrossCorrelation(
  query: MathematicalComparisonFeatures,
  reference: MathematicalComparisonFeatures,
  stride: number,
): { coefficient: number; lagSeconds: number; overlapFrames: number } | null {
  const queryValues = averageOnsetFrames(query, stride);
  const referenceValues = averageOnsetFrames(reference, stride);
  const queryMean =
    queryValues.reduce((sum, value) => sum + value, 0) / queryValues.length;
  const referenceMean =
    referenceValues.reduce((sum, value) => sum + value, 0) /
    referenceValues.length;
  const minimumOverlapFrames = Math.max(
    2,
    Math.ceil(
      Math.min(queryValues.length, referenceValues.length) *
        CROSS_CORRELATION_MIN_OVERLAP_RATIO,
    ),
  );
  let best: { coefficient: number; lag: number; overlapFrames: number } | null = null;

  for (
    let lag = -(queryValues.length - 1);
    lag < referenceValues.length;
    lag += 1
  ) {
    const firstQueryIndex = Math.max(0, -lag);
    const lastQueryIndex = Math.min(
      queryValues.length,
      referenceValues.length - lag,
    );
    const overlapFrames = lastQueryIndex - firstQueryIndex;
    if (overlapFrames < minimumOverlapFrames) continue;

    let numerator = 0;
    let queryVariance = 0;
    let referenceVariance = 0;
    for (let queryIndex = firstQueryIndex; queryIndex < lastQueryIndex; queryIndex += 1) {
      const queryValue = queryValues[queryIndex]! - queryMean;
      const referenceValue = referenceValues[queryIndex + lag]! - referenceMean;
      numerator += queryValue * referenceValue;
      queryVariance += queryValue * queryValue;
      referenceVariance += referenceValue * referenceValue;
    }
    const denominator = Math.sqrt(queryVariance * referenceVariance);
    if (denominator === 0) continue;
    const coefficient = Math.max(-1, Math.min(1, numerator / denominator));
    if (
      !best ||
      coefficient > best.coefficient ||
      (coefficient === best.coefficient && Math.abs(lag) < Math.abs(best.lag))
    ) {
      best = { coefficient, lag, overlapFrames };
    }
  }

  return best
    ? {
        coefficient: best.coefficient,
        lagSeconds: best.lag * query.framePeriodSeconds * stride,
        overlapFrames: best.overlapFrames,
      }
    : null;
}

export function compareMathematicalFeatures(
  query: MathematicalComparisonFeatures,
  reference: MathematicalComparisonFeatures,
): MathematicalComparisonResult {
  validatePair(query, reference);
  const commonStride = Math.max(
    1,
    Math.ceil(
      Math.max(query.frameCount, reference.frameCount) /
        MATHEMATICAL_COMPARISON_MAX_FRAMES,
    ),
  );
  const dtw = dynamicTimeWarpingDistance(query, reference, commonStride);
  const crossCorrelation = normalizedCrossCorrelation(
    query,
    reference,
    commonStride,
  );

  return {
    cosineSimilarity: cosineSimilarity(query, reference),
    dynamicTimeWarpingDistance: dtw?.distance ?? null,
    dynamicTimeWarpingPathLength: dtw?.pathLength ?? null,
    crossCorrelationCoefficient: crossCorrelation?.coefficient ?? null,
    crossCorrelationLagSeconds: crossCorrelation?.lagSeconds ?? null,
    crossCorrelationOverlapFrames: crossCorrelation?.overlapFrames ?? null,
  };
}
