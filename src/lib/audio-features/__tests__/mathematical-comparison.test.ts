import { describe, expect, it } from 'vitest';
import type { AudioFeatureResult } from '../feature-types';
import {
  compareMathematicalFeatures,
  createMathematicalComparisonFeatures,
  type MathematicalComparisonFeatures,
} from '../mathematical-comparison';

const CHROMA_DIMENSIONS = 12;

function comparisonFeatures(
  chromaFrames: number[][],
  onsetStrength: number[],
): MathematicalComparisonFeatures {
  const chroma = Float32Array.from(chromaFrames.flat());
  return {
    analysisVersion: '1.0.0',
    sampleRateHz: 22_050,
    fftSize: 2_048,
    hopSize: 512,
    frameStride: 1,
    framePeriodSeconds: 0.1,
    durationSeconds: chromaFrames.length * 0.1,
    frameCount: chromaFrames.length,
    chroma,
    onsetStrength: Float32Array.from(onsetStrength),
  };
}

function pitchFrame(pitchClass: number): number[] {
  return Array.from({ length: CHROMA_DIMENSIONS }, (_, index) =>
    index === pitchClass ? 1 : 0,
  );
}

function audioFeatures(
  chromaFrames: number[][],
  onsetStrength: number[],
): AudioFeatureResult {
  const frameCount = chromaFrames.length;
  const binCount = 1_025;
  return {
    metadata: {
      durationSeconds: Math.max(frameCount * 512 / 22_050, 0.01),
      originalSampleRate: 22_050,
      analysisSampleRate: 22_050,
      channelCount: 1,
      sampleCount: frameCount * 512,
    },
    stftConfiguration: {
      sampleRate: 22_050,
      fftSize: 2_048,
      hopSize: 512,
      binCount,
    },
    frequencyBins: new Float32Array(binCount),
    frameTimestamps: Float32Array.from(
      { length: frameCount },
      (_, index) => index * 512 / 22_050,
    ),
    spectrogram: new Float32Array(frameCount * binCount),
    chroma: Float32Array.from(chromaFrames.flat()),
    onsetStrength: Float32Array.from(onsetStrength),
    onsetTimestamps: new Float32Array(),
    rhythmicFeatures: {
      onsetCount: 0,
      onsetDensityPerMinute: 0,
      medianInterOnsetIntervalSeconds: null,
    },
    processingDurationMs: 1,
    featureExtractionVersion: '1.0.0',
  };
}

describe('mathematical audio comparisons', () => {
  it('calculates cosine similarity from the actual aggregate chroma values', () => {
    const query = comparisonFeatures([pitchFrame(0), pitchFrame(1)], [0, 0]);
    const scaledReference = comparisonFeatures(
      [pitchFrame(0).map((value) => value * 2), pitchFrame(1).map((value) => value * 2)],
      [0, 0],
    );
    const orthogonalReference = comparisonFeatures(
      [pitchFrame(2), pitchFrame(2)],
      [0, 0],
    );

    expect(
      compareMathematicalFeatures(query, scaledReference).cosineSimilarity,
    ).toBeCloseTo(1);
    expect(
      compareMathematicalFeatures(query, orthogonalReference).cosineSimilarity,
    ).toBe(0);
  });

  it('aligns a repeated chroma sequence with a zero normalized DTW distance', () => {
    const query = comparisonFeatures(
      [pitchFrame(0), pitchFrame(1), pitchFrame(0)],
      [0, 0, 0],
    );
    const stretchedReference = comparisonFeatures(
      [pitchFrame(0), pitchFrame(0), pitchFrame(1), pitchFrame(0)],
      [0, 0, 0, 0],
    );

    const result = compareMathematicalFeatures(query, stretchedReference);

    expect(result.dynamicTimeWarpingDistance).toBe(0);
    expect(result.dynamicTimeWarpingPathLength).toBeGreaterThanOrEqual(4);
  });

  it('returns the time lag of a shifted spectral-flux sequence', () => {
    const query = comparisonFeatures(
      [pitchFrame(0), pitchFrame(0), pitchFrame(0), pitchFrame(0)],
      [0, 1, 0, 0],
    );
    const reference = comparisonFeatures(
      [pitchFrame(0), pitchFrame(0), pitchFrame(0), pitchFrame(0)],
      [0, 0, 1, 0],
    );

    const result = compareMathematicalFeatures(query, reference);

    expect(result.crossCorrelationCoefficient).toBeCloseTo(1);
    expect(result.crossCorrelationLagSeconds).toBeCloseTo(0.1);
    expect(result.crossCorrelationOverlapFrames).toBe(3);
  });

  it('does not report a high correlation from a short chance overlap of unrelated tracks', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    const randomTrack = (frameCount: number) =>
      comparisonFeatures(
        Array.from({ length: frameCount }, () => pitchFrame(0)),
        Array.from({ length: frameCount }, random),
      );

    for (let pair = 0; pair < 10; pair += 1) {
      const result = compareMathematicalFeatures(randomTrack(500), randomTrack(480));
      expect(result.crossCorrelationOverlapFrames).toBeGreaterThanOrEqual(240);
      expect(result.crossCorrelationCoefficient).toBeLessThan(0.35);
    }
  });

  it('still locates a short excerpt inside a longer track', () => {
    let seed = 11;
    const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    const onsets = Array.from({ length: 400 }, random);
    const track = (values: number[]) =>
      comparisonFeatures(values.map(() => pitchFrame(0)), values);

    const result = compareMathematicalFeatures(track(onsets.slice(300, 360)), track(onsets));

    expect(result.crossCorrelationCoefficient).toBeGreaterThan(0.95);
    expect(result.crossCorrelationLagSeconds).toBeCloseTo(30);
    expect(result.crossCorrelationOverlapFrames).toBe(60);
  });

  it('returns unavailable measures for silence and handles one-frame input', () => {
    const silent = comparisonFeatures([Array(CHROMA_DIMENSIONS).fill(0)], [0]);
    const silentResult = compareMathematicalFeatures(silent, silent);
    expect(silentResult.cosineSimilarity).toBeNull();
    expect(silentResult.dynamicTimeWarpingDistance).toBeNull();
    expect(silentResult.crossCorrelationCoefficient).toBeNull();

    const oneFrame = comparisonFeatures([pitchFrame(0)], [1]);
    const shortResult = compareMathematicalFeatures(oneFrame, oneFrame);
    expect(shortResult.cosineSimilarity).toBeCloseTo(1);
    expect(shortResult.dynamicTimeWarpingDistance).toBe(0);
    expect(shortResult.crossCorrelationCoefficient).toBeNull();
  });

  it('rejects malformed or incompatible feature data rather than fabricating a result', () => {
    const query = comparisonFeatures([pitchFrame(0)], [0]);
    const malformed = {
      ...query,
      chroma: new Float32Array(CHROMA_DIMENSIONS - 1),
    };
    expect(() => compareMathematicalFeatures(query, malformed)).toThrow(
      'Stored comparison features are incomplete or inconsistent.',
    );

    expect(() =>
      compareMathematicalFeatures(query, {
        ...query,
        analysisVersion: '2.0.0',
      }),
    ).toThrow('Audio features use incompatible analysis versions or parameters.');
  });

  it('prepares compact feature arrays using the existing STFT hop parameters', () => {
    const input = audioFeatures(
      Array.from({ length: 22 }, () => pitchFrame(3)),
      Array.from({ length: 22 }, (_, index) => index / 21),
    );
    const compact = createMathematicalComparisonFeatures(input);

    expect(compact.frameStride).toBe(11);
    expect(compact.frameCount).toBe(2);
    expect(compact.chroma).toHaveLength(2 * CHROMA_DIMENSIONS);
    expect(compact.onsetStrength[0]).toBeCloseTo(0.2381, 3);
    expect(compact.framePeriodSeconds).toBeCloseTo((11 * 512) / 22_050);
  });

  it('rejects missing feature frames', () => {
    const input = audioFeatures([], []);
    expect(() => createMathematicalComparisonFeatures(input)).toThrow(
      'Audio features have invalid dimensions or analysis parameters.',
    );
  });
});
