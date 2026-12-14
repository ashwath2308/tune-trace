import { describe, expect, it } from 'vitest';
import { computeStft } from '../../audio-features/stft';
import {
  ANALYSIS_SAMPLE_RATE,
  HOP_SIZE,
} from '../../audio-features/feature-types';
import { resolveFingerprintConfiguration } from '../fingerprint-config';
import {
  extractFingerprintsFromSpectrogram,
  packFingerprintHash,
} from '../fingerprint-extraction';
import { matchFingerprintSets } from '../fingerprint-matching';
import { detectSpectralPeaks } from '../peak-detection';
import type {
  FingerprintConfiguration,
  FingerprintRecord,
  FingerprintSet,
  FingerprintSpectrogram,
} from '../fingerprint-types';

const EVENT_FREQUENCIES: Array<[number, number]> = [
  [220, 880],
  [277, 1_108],
  [330, 990],
  [392, 1_176],
  [247, 988],
  [311, 1_244],
  [370, 1_110],
  [262, 1_048],
  [349, 1_047],
  [294, 1_176],
  [415, 1_245],
  [233, 932],
  [349, 1_396],
  [294, 882],
  [440, 1_320],
  [262, 786],
  [370, 1_480],
  [311, 933],
  [415, 1_660],
  [247, 741],
];
const EVENT_DURATION_SECONDS = 0.24;
const TEST_FFT_SIZE = 2_048;
const TEST_HOP_SIZE = 512;
const TEST_BIN_COUNT = TEST_FFT_SIZE / 2 + 1;

function createSyntheticSpectrogram(frameCount: number): FingerprintSpectrogram {
  const durationSeconds =
    ((frameCount - 1) * TEST_HOP_SIZE + TEST_FFT_SIZE) / ANALYSIS_SAMPLE_RATE;
  return {
    stftConfiguration: {
      sampleRate: ANALYSIS_SAMPLE_RATE,
      fftSize: TEST_FFT_SIZE,
      hopSize: TEST_HOP_SIZE,
      binCount: TEST_BIN_COUNT,
    },
    frequencyBins: Float32Array.from(
      { length: TEST_BIN_COUNT },
      (_, bin) => (bin * ANALYSIS_SAMPLE_RATE) / TEST_FFT_SIZE,
    ),
    frameTimestamps: Float32Array.from(
      { length: frameCount },
      (_, frame) =>
        Math.min(
          durationSeconds,
          (frame * TEST_HOP_SIZE + TEST_FFT_SIZE / 2) / ANALYSIS_SAMPLE_RATE,
        ),
    ),
    spectrogram: new Float32Array(frameCount * TEST_BIN_COUNT),
  };
}

function setSyntheticMagnitude(
  input: FingerprintSpectrogram,
  frame: number,
  bin: number,
  magnitude: number,
): void {
  input.spectrogram[
    frame * input.stftConfiguration.binCount + bin
  ] = magnitude;
}

function detectSyntheticPeaks(
  input: FingerprintSpectrogram,
  configuration: Parameters<typeof resolveFingerprintConfiguration>[0] = {},
) {
  return detectSpectralPeaks(
    input,
    resolveFingerprintConfiguration(configuration),
  );
}

function createSyntheticRecording(
  frequencies = EVENT_FREQUENCIES,
  amplitude = 0.35,
): Float32Array {
  const samplesPerEvent = Math.round(
    EVENT_DURATION_SECONDS * ANALYSIS_SAMPLE_RATE,
  );
  const samples = new Float32Array(frequencies.length * samplesPerEvent);
  frequencies.forEach(([firstFrequency, secondFrequency], eventIndex) => {
    const eventStart = eventIndex * samplesPerEvent;
    for (let offset = 0; offset < samplesPerEvent; offset += 1) {
      const time = offset / ANALYSIS_SAMPLE_RATE;
      const edgeFade = Math.min(1, offset / 256, (samplesPerEvent - offset) / 256);
      samples[eventStart + offset] =
        amplitude *
        edgeFade *
        (0.65 * Math.sin(2 * Math.PI * firstFrequency * time) +
          0.35 * Math.sin(2 * Math.PI * secondFrequency * time));
    }
  });
  return samples;
}

function extract(samples: Float32Array, fileName = 'synthetic-test-audio.wav'): FingerprintSet {
  const stft = computeStft(samples, ANALYSIS_SAMPLE_RATE);
  return extractFingerprintsFromSpectrogram(
    {
      stftConfiguration: stft.configuration,
      frequencyBins: stft.frequencyBins,
      frameTimestamps: stft.frameTimestamps,
      spectrogram: stft.spectrogram,
    },
    {
      fileName,
      durationSeconds: samples.length / ANALYSIS_SAMPLE_RATE,
      originalSampleRate: ANALYSIS_SAMPLE_RATE,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: 1,
    },
  );
}

function extractFromSyntheticSpectrogram(
  input: FingerprintSpectrogram,
  configuration: Partial<FingerprintConfiguration> = {},
): FingerprintSet {
  return extractFingerprintsFromSpectrogram(
    input,
    {
      durationSeconds:
        input.frameTimestamps.length *
        (input.stftConfiguration.hopSize / input.stftConfiguration.sampleRate),
      originalSampleRate: input.stftConfiguration.sampleRate,
      analysisSampleRate: input.stftConfiguration.sampleRate,
      channelCount: 1,
    },
    configuration,
  );
}

function scale(samples: Float32Array, factor: number): Float32Array {
  return Float32Array.from(samples, (sample) => sample * factor);
}

function createRecord(hash: number, timeSeconds: number, index: number): FingerprintRecord {
  const frameIndex = Math.round(
    (timeSeconds * ANALYSIS_SAMPLE_RATE) / TEST_HOP_SIZE,
  );
  const anchor = {
    frequencyBin: (index % 1_000) + 10,
    frequencyHz: 200 + index,
    frameIndex,
    timeSeconds,
    magnitude: 1,
    normalizedStrength: 1,
  };
  const target = {
    ...anchor,
    frequencyBin: (index % 1_000) + 20,
    frequencyHz: 400 + index,
    frameIndex: frameIndex + 4,
    timeSeconds: timeSeconds + 0.1,
  };
  return { anchor, target, deltaFrames: 4, hash };
}

function createRecordSet(
  input: Array<{ hash: number; timeSeconds: number }>,
  durationSeconds = 30,
): FingerprintSet {
  const configuration = resolveFingerprintConfiguration();
  return {
    algorithmVersion: '1.2.0',
    hashFormat: 'packed-u32-11-11-10-v1',
    configuration,
    metadata: {
      durationSeconds,
      originalSampleRate: ANALYSIS_SAMPLE_RATE,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: 1,
      stftConfiguration: {
        sampleRate: ANALYSIS_SAMPLE_RATE,
        fftSize: TEST_FFT_SIZE,
        hopSize: TEST_HOP_SIZE,
        binCount: TEST_BIN_COUNT,
      },
      frameCount: Math.ceil(
        (durationSeconds * ANALYSIS_SAMPLE_RATE) / TEST_HOP_SIZE,
      ),
      peakCount: input.length,
      fingerprintCount: input.length,
      processingDurationMs: 0,
    },
    peaks: [],
    records: input.map((record, index) =>
      createRecord(record.hash, record.timeSeconds, index),
    ),
    warnings: [],
  };
}

function addUniqueFiller(
  records: Array<{ hash: number; timeSeconds: number }>,
  startHash: number,
  count: number,
  startTimeSeconds = 20,
): void {
  for (let index = 0; index < count; index += 1) {
    records.push({
      hash: startHash + index,
      timeSeconds: startTimeSeconds + index * 0.1,
    });
  }
}

function sharedUniqueHashRatio(left: FingerprintSet, right: FingerprintSet): number {
  const leftHashes = new Set(left.records.map(({ hash }) => hash));
  const rightHashes = new Set(right.records.map(({ hash }) => hash));
  const sharedHashCount = [...leftHashes].filter((hash) => rightHashes.has(hash)).length;
  return sharedHashCount / Math.min(leftHashes.size, rightHashes.size);
}

describe('spectral peak detection (deterministic synthetic spectrograms)', () => {
  it('detects a single-frequency spectral peak', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 2, 100, 1);

    const { peaks } = detectSyntheticPeaks(input);
    expect(peaks.map(({ frameIndex, frequencyBin }) => [frameIndex, frequencyBin]))
      .toContainEqual([2, 100]);
  });

  it('detects multiple separated frequency peaks in one frame', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 2, 100, 0.8);
    setSyntheticMagnitude(input, 2, 160, 0.6);

    const { peaks } = detectSyntheticPeaks(input);
    expect(peaks.filter(({ frameIndex }) => frameIndex === 2).map(({ frequencyBin }) => frequencyBin))
      .toEqual([100, 160]);
  });

  it('converts a frequency bin to its STFT frequency in hertz', () => {
    const input = createSyntheticSpectrogram(3);
    setSyntheticMagnitude(input, 1, 123, 1);

    const peak = detectSyntheticPeaks(input).peaks.find(({ frequencyBin }) => frequencyBin === 123);
    expect(peak?.frequencyHz).toBeCloseTo((123 * ANALYSIS_SAMPLE_RATE) / TEST_FFT_SIZE);
  });

  it('uses the configured frequency neighborhood when selecting local maxima', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 2, 100, 0.7);
    setSyntheticMagnitude(input, 2, 101, 0.9);

    const { peaks } = detectSyntheticPeaks(input, {
      peakFrequencyNeighborhoodBins: 1,
      peakTimeNeighborhoodFrames: 0,
    });
    expect(peaks.map(({ frequencyBin }) => frequencyBin)).toEqual([101]);
  });

  it('uses the configured time neighborhood when selecting local maxima', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 2, 100, 0.5);
    setSyntheticMagnitude(input, 3, 100, 0.9);

    const { peaks } = detectSyntheticPeaks(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 1,
    });
    expect(peaks.map(({ frameIndex }) => frameIndex)).toEqual([3]);
  });

  it('applies minimum separation in both frame and frequency dimensions', () => {
    const input = createSyntheticSpectrogram(6);
    setSyntheticMagnitude(input, 2, 100, 0.9);
    setSyntheticMagnitude(input, 2, 101, 0.7);
    setSyntheticMagnitude(input, 4, 100, 0.6);

    const { peaks } = detectSyntheticPeaks(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 2,
      minimumPeakSeparationFrames: 2,
    });
    expect(peaks.map(({ frameIndex, frequencyBin }) => [frameIndex, frequencyBin]))
      .toEqual([[2, 100]]);
  });

  it('keeps alternate frame candidates when stronger peaks fail time separation', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 1, 100, 0.9);
    setSyntheticMagnitude(input, 2, 100, 0.8);
    setSyntheticMagnitude(input, 2, 200, 0.7);

    const { peaks } = detectSyntheticPeaks(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 2,
      minimumPeakSeparationFrames: 2,
      maximumPeaksPerFrame: 1,
    });
    expect(peaks.map(({ frameIndex, frequencyBin }) => [frameIndex, frequencyBin]))
      .toContainEqual([2, 200]);
  });

  it('resolves equal-height neighboring peaks deterministically', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 2, 100, 0.8);
    setSyntheticMagnitude(input, 2, 101, 0.8);

    const first = detectSyntheticPeaks(input, {
      peakFrequencyNeighborhoodBins: 1,
      peakTimeNeighborhoodFrames: 0,
    }).peaks;
    const second = detectSyntheticPeaks(input, {
      peakFrequencyNeighborhoodBins: 1,
      peakTimeNeighborhoodFrames: 0,
    }).peaks;
    expect(first.map(({ frameIndex, frequencyBin }) => [frameIndex, frequencyBin]))
      .toEqual([[2, 100]]);
    expect(second).toEqual(first);
  });

  it('returns no peaks for exact silence', () => {
    const { peaks } = detectSyntheticPeaks(createSyntheticSpectrogram(5));
    expect(peaks).toEqual([]);
  });

  it('rejects near-silence below the configured absolute signal floor', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 2, 100, 1e-12);

    const result = detectSyntheticPeaks(input);
    expect(result.peaks).toEqual([]);
    expect(result.warnings).not.toHaveLength(0);
  });

  it('rejects weak background-noise maxima around a clear synthetic tone', () => {
    const input = createSyntheticSpectrogram(5);
    let seed = 0x9e37_79b9;
    for (let frame = 0; frame < 5; frame += 1) {
      for (let bin = 8; bin <= 464; bin += 1) {
        seed = (1664525 * seed + 1013904223) >>> 0;
        const variation = (seed / 0xffff_ffff) * 0.0005;
        setSyntheticMagnitude(input, frame, bin, 0.01 + variation);
      }
    }
    setSyntheticMagnitude(input, 2, 100, 1);

    const { peaks } = detectSyntheticPeaks(input);
    expect(peaks.length).toBeGreaterThan(0);
    expect(peaks.every(({ frameIndex }) => frameIndex === 2)).toBe(true);
  });

  it('does not report abundant peaks for deterministic broadband noise alone', () => {
    let seed = 0x8765_4321;
    const noise = Float32Array.from(
      { length: ANALYSIS_SAMPLE_RATE },
      () => {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return ((seed / 0xffff_ffff) * 2 - 1) * 0.001;
      },
    );
    const stft = computeStft(noise, ANALYSIS_SAMPLE_RATE);
    const result = detectSyntheticPeaks({
      stftConfiguration: stft.configuration,
      frequencyBins: stft.frequencyBins,
      frameTimestamps: stft.frameTimestamps,
      spectrogram: stft.spectrogram,
    });

    expect(result.peaks.length).toBeLessThan(10);
  });

  it('retains a quiet-section peak after a much louder synthetic transient', () => {
    const input = createSyntheticSpectrogram(8);
    setSyntheticMagnitude(input, 0, 100, 1);
    for (let frame = 4; frame < 8; frame += 1) {
      setSyntheticMagnitude(input, frame, 200, 0.001);
    }

    const { peaks } = detectSyntheticPeaks(input);
    expect(peaks.some(({ frameIndex, frequencyBin }) => frameIndex >= 4 && frequencyBin === 200))
      .toBe(true);
  });

  it('produces the same peak locations at different recording gain levels', () => {
    const baseline = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(baseline, 1, 100, 0.8);
    setSyntheticMagnitude(baseline, 3, 180, 0.4);
    const attenuated = {
      ...baseline,
      spectrogram: Float32Array.from(baseline.spectrogram, (value) => value * 0.25),
    };
    const amplified = {
      ...baseline,
      spectrogram: Float32Array.from(baseline.spectrogram, (value) => value * 2),
    };

    const locations = (input: FingerprintSpectrogram) =>
      detectSyntheticPeaks(input).peaks.map(({ frameIndex, frequencyBin }) => [
        frameIndex,
        frequencyBin,
      ]);
    expect(locations(attenuated)).toEqual(locations(baseline));
    expect(locations(amplified)).toEqual(locations(baseline));
  });

  it('enforces the configured maximum number of peaks per frame', () => {
    const input = createSyntheticSpectrogram(3);
    setSyntheticMagnitude(input, 1, 100, 0.5);
    setSyntheticMagnitude(input, 1, 150, 0.9);
    setSyntheticMagnitude(input, 1, 200, 0.7);

    const { peaks } = detectSyntheticPeaks(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      maximumPeaksPerFrame: 2,
    });
    expect(peaks.map(({ frequencyBin }) => frequencyBin)).toEqual([150, 200]);
  });

  it('distributes a small total peak limit across the recording timeline', () => {
    const input = createSyntheticSpectrogram(4);
    [1, 0.01, 0.01, 0.01].forEach((magnitude, frame) => {
      setSyntheticMagnitude(input, frame, 100 + frame * 20, magnitude);
    });

    const { peaks } = detectSyntheticPeaks(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      minimumPeakSeparationFrames: 0,
      maximumDetectedPeaks: 2,
    });
    expect(peaks).toHaveLength(2);
    expect(peaks[0]!.frameIndex).toBe(0);
    expect(peaks[1]!.frameIndex).toBe(3);
    expect(detectSyntheticPeaks(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      minimumPeakSeparationFrames: 0,
      maximumDetectedPeaks: 2,
    }).warnings[0]).toContain('distributed across the timeline');
  });

  it('uses the STFT frame-center timestamp for each detected peak', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 3, 123, 1);

    const peak = detectSyntheticPeaks(input).peaks[0]!;
    const expectedFrameCenter =
      (3 * TEST_HOP_SIZE + TEST_FFT_SIZE / 2) / ANALYSIS_SAMPLE_RATE;
    expect(peak.timeSeconds).toBeCloseTo(expectedFrameCenter, 6);
  });

  it('handles a short synthetic audio clip with a single STFT frame', () => {
    const samples = Float32Array.from(
      { length: 256 },
      (_, sample) => 0.5 * Math.sin((2 * Math.PI * 440 * sample) / ANALYSIS_SAMPLE_RATE),
    );
    const stft = computeStft(samples, ANALYSIS_SAMPLE_RATE);
    const result = detectSyntheticPeaks({
      stftConfiguration: stft.configuration,
      frequencyBins: stft.frequencyBins,
      frameTimestamps: stft.frameTimestamps,
      spectrogram: stft.spectrogram,
    });

    expect(stft.frameTimestamps).toHaveLength(1);
    expect(result.peaks.every(({ frameIndex }) => frameIndex === 0)).toBe(true);
  });

  it('ignores non-finite magnitudes and never emits non-finite peak fields', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 2, 100, 0.9);
    setSyntheticMagnitude(input, 2, 101, Number.NaN);
    setSyntheticMagnitude(input, 2, 102, Number.POSITIVE_INFINITY);

    const { peaks } = detectSyntheticPeaks(input);
    expect(peaks.length).toBeGreaterThan(0);
    expect(
      peaks.every((peak) =>
        [
          peak.frequencyHz,
          peak.timeSeconds,
          peak.magnitude,
          peak.normalizedStrength,
        ].every(Number.isFinite),
      ),
    ).toBe(true);
  });

  it('rejects STFT metadata containing non-finite frame timestamps', () => {
    const input = createSyntheticSpectrogram(3);
    input.frameTimestamps[1] = Number.NaN;
    setSyntheticMagnitude(input, 1, 100, 1);

    expect(() => detectSyntheticPeaks(input)).toThrow(RangeError);
  });

  it('rejects non-finite or unordered STFT frequency-bin metadata', () => {
    const nonFiniteInput = createSyntheticSpectrogram(3);
    nonFiniteInput.frequencyBins[100] = Number.NaN;
    const unorderedInput = createSyntheticSpectrogram(3);
    unorderedInput.frequencyBins[100] = unorderedInput.frequencyBins[99]!;

    expect(() => detectSyntheticPeaks(nonFiniteInput)).toThrow(RangeError);
    expect(() => detectSyntheticPeaks(unorderedInput)).toThrow(RangeError);
  });
});

describe('fingerprint generation (deterministic synthetic inputs)', () => {
  it('encodes all configured frequency and time fields within the versioned hash', () => {
    const hash = packFingerprintHash(2_047, 2_046, 1_023);

    expect((hash >>> 21) & 0x7ff).toBe(2_047);
    expect((hash >>> 10) & 0x7ff).toBe(2_046);
    expect(hash & 0x3ff).toBe(1_023);
    expect(packFingerprintHash(2_047, 2_047, 1_023)).toBe(0xffff_ffff);
  });

  it('pairs only targets within the configured frame window and frequency distance', () => {
    const input = createSyntheticSpectrogram(8);
    setSyntheticMagnitude(input, 1, 100, 1);
    setSyntheticMagnitude(input, 3, 101, 0.9);
    setSyntheticMagnitude(input, 3, 150, 0.8);
    setSyntheticMagnitude(input, 5, 300, 0.7);

    const result = extractFromSyntheticSpectrogram(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      minimumPeakSeparationFrames: 0,
      minimumTargetDeltaFrames: 2,
      maximumTargetDeltaFrames: 3,
      minimumAnchorTargetFrequencyDistanceBins: 3,
    });
    const anchorRecords = result.records.filter(
      ({ anchor }) => anchor.frameIndex === 1,
    );

    expect(anchorRecords).toHaveLength(1);
    expect(anchorRecords[0]!.target.frequencyBin).toBe(150);
    expect(anchorRecords[0]!.deltaFrames).toBe(2);
  });

  it('limits each anchor to its strongest configured target peaks', () => {
    const input = createSyntheticSpectrogram(7);
    setSyntheticMagnitude(input, 1, 100, 1);
    setSyntheticMagnitude(input, 3, 150, 0.5);
    setSyntheticMagnitude(input, 3, 200, 0.9);
    setSyntheticMagnitude(input, 3, 250, 0.7);

    const result = extractFromSyntheticSpectrogram(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      minimumPeakSeparationFrames: 0,
      minimumTargetDeltaFrames: 2,
      maximumTargetDeltaFrames: 2,
      maximumPairsPerAnchor: 2,
    });

    expect(
      result.records
        .filter(({ anchor }) => anchor.frameIndex === 1)
        .map(({ target }) => target.frequencyBin),
    ).toEqual([200, 250]);
  });

  it('preserves repeated anchor-target patterns as duplicate hashes with distinct times', () => {
    const input = createSyntheticSpectrogram(16);
    for (const startFrame of [0, 10]) {
      setSyntheticMagnitude(input, startFrame, 100, 1);
      setSyntheticMagnitude(input, startFrame + 2, 200, 0.8);
    }

    const result = extractFromSyntheticSpectrogram(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      minimumPeakSeparationFrames: 0,
      minimumTargetDeltaFrames: 2,
      maximumTargetDeltaFrames: 2,
      maximumPairsPerAnchor: 1,
    });
    const repeatedRecords = result.records.filter(
      ({ anchor, target }) =>
        anchor.frequencyBin === 100 && target.frequencyBin === 200,
    );

    expect(repeatedRecords).toHaveLength(2);
    expect(repeatedRecords[0]!.hash).toBe(repeatedRecords[1]!.hash);
    expect(repeatedRecords[0]!.anchor.timeSeconds).not.toBe(
      repeatedRecords[1]!.anchor.timeSeconds,
    );
  });

  it('distributes a fingerprint limit over the timeline and reports truncation', () => {
    const input = createSyntheticSpectrogram(24);
    for (const startFrame of [0, 6, 12, 18]) {
      setSyntheticMagnitude(input, startFrame, 100, 1);
      setSyntheticMagnitude(input, startFrame + 2, 150, 0.8);
    }

    const result = extractFromSyntheticSpectrogram(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      minimumPeakSeparationFrames: 0,
      minimumTargetDeltaFrames: 2,
      maximumTargetDeltaFrames: 2,
      maximumPairsPerAnchor: 1,
      maximumFingerprints: 2,
    });

    expect(result.records).toHaveLength(2);
    expect(result.records.map(({ anchor }) => anchor.frameIndex)).toEqual([0, 18]);
    expect(result.warnings.join(' ')).toContain('limit');
  });

  it('does not report truncation when generation exactly reaches the configured limit', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 1, 100, 1);
    setSyntheticMagnitude(input, 3, 150, 0.8);

    const result = extractFromSyntheticSpectrogram(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      minimumPeakSeparationFrames: 0,
      minimumTargetDeltaFrames: 2,
      maximumTargetDeltaFrames: 2,
      maximumPairsPerAnchor: 1,
      maximumFingerprints: 1,
    });

    expect(result.records).toHaveLength(1);
    expect(result.warnings.join(' ')).not.toContain('limit');
  });

  it('generates different hashes for different target-frequency combinations', () => {
    const firstInput = createSyntheticSpectrogram(5);
    const secondInput = createSyntheticSpectrogram(5);
    for (const input of [firstInput, secondInput]) {
      setSyntheticMagnitude(input, 1, 100, 1);
    }
    setSyntheticMagnitude(firstInput, 3, 150, 0.8);
    setSyntheticMagnitude(secondInput, 3, 151, 0.8);

    const configuration = {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      minimumPeakSeparationFrames: 0,
      minimumTargetDeltaFrames: 2,
      maximumTargetDeltaFrames: 2,
      maximumPairsPerAnchor: 1,
    };
    const first = extractFromSyntheticSpectrogram(firstInput, configuration);
    const second = extractFromSyntheticSpectrogram(secondInput, configuration);
    const firstHash = first.records.find(({ anchor }) => anchor.frameIndex === 1)?.hash;
    const secondHash = second.records.find(({ anchor }) => anchor.frameIndex === 1)?.hash;

    expect(firstHash).not.toBe(secondHash);
  });

  it('preserves the anchor timestamp and extraction metadata on each record', () => {
    const input = createSyntheticSpectrogram(5);
    setSyntheticMagnitude(input, 1, 100, 1);
    setSyntheticMagnitude(input, 3, 150, 0.8);

    const result = extractFromSyntheticSpectrogram(input, {
      peakFrequencyNeighborhoodBins: 0,
      peakTimeNeighborhoodFrames: 0,
      minimumPeakSeparationBins: 0,
      minimumPeakSeparationFrames: 0,
      minimumTargetDeltaFrames: 2,
      maximumTargetDeltaFrames: 2,
      maximumPairsPerAnchor: 1,
    });
    const record = result.records[0]!;

    expect(record.anchor.timeSeconds).toBe(input.frameTimestamps[1]);
    expect(record.anchor.frameIndex).toBe(1);
    expect(result.metadata.peakCount).toBe(result.peaks.length);
    expect(result.metadata.fingerprintCount).toBe(result.records.length);
    expect(result.hashFormat).toBe('packed-u32-11-11-10-v1');
    expect(result.algorithmVersion).toBe('1.2.0');
  });

  it('preserves substantial hash overlap under moderate gain changes', () => {
    const base = createSyntheticRecording();
    const reference = extract(base);
    const attenuated = extract(scale(base, 0.2));
    const amplified = extract(scale(base, 2));

    expect(sharedUniqueHashRatio(attenuated, reference)).toBeGreaterThan(0.95);
    expect(sharedUniqueHashRatio(amplified, reference)).toBeGreaterThan(0.95);
  });

  it('returns no fingerprints for near-silent synthetic audio', () => {
    const quiet = extract(scale(createSyntheticRecording(), 1e-12));

    expect(quiet.peaks).toEqual([]);
    expect(quiet.records).toEqual([]);
  });

  it('rejects invalid target-window and packed-hash boundary values', () => {
    expect(() =>
      extractFromSyntheticSpectrogram(createSyntheticSpectrogram(5), {
        minimumTargetDeltaFrames: 1_024,
        maximumTargetDeltaFrames: 1_024,
      }),
    ).toThrow(RangeError);
    expect(() => packFingerprintHash(0, 0, 0)).toThrow(RangeError);
    expect(() => packFingerprintHash(0, 0, 1_024)).toThrow(RangeError);
    expect(() =>
      extractFromSyntheticSpectrogram(createSyntheticSpectrogram(5), {
        maximumFrequencyHz: ANALYSIS_SAMPLE_RATE / 2,
      }),
    ).toThrow(RangeError);
  });
});

describe('audio fingerprint extraction and matching (synthetic signals)', () => {
  it('packs anchor, target, and time delta into distinct deterministic hashes', () => {
    const first = packFingerprintHash(123, 456, 20);
    const second = packFingerprintHash(123, 457, 20);
    const third = packFingerprintHash(123, 456, 21);

    expect(new Set([first, second, third]).size).toBe(3);
    expect(first).toBe(packFingerprintHash(123, 456, 20));
    expect(() => packFingerprintHash(2_048, 0, 1)).toThrow(RangeError);
  });

  it('creates deterministic fingerprints and aligns identical recordings', () => {
    const audio = createSyntheticRecording();
    const first = extract(audio);
    const second = extract(audio);
    const result = matchFingerprintSets(first, second);

    expect(first.records.length).toBeGreaterThan(24);
    expect(first.records.map(({ hash }) => hash)).toEqual(
      second.records.map(({ hash }) => hash),
    );
    expect(result.outcome).toBe('supported-match');
    expect(result.estimatedTimeOffsetSeconds).toBeCloseTo(0, 1);
    expect(result.evidence.distinctHashes).toBeGreaterThanOrEqual(8);
    expect(result.matchedSegments.length).toBeGreaterThan(0);
  });

  it.each([
    ['reduced volume', 0.3],
    ['increased volume', 1.7],
  ])('matches an identical recording with %s', (_label, factor) => {
    const reference = extract(createSyntheticRecording());
    const query = extract(scale(createSyntheticRecording(), factor));

    expect(matchFingerprintSets(query, reference).outcome).toBe('supported-match');
    expect(sharedUniqueHashRatio(query, reference)).toBeGreaterThan(0.95);
  });

  it('finds an excerpt cropped from a longer synthetic recording', () => {
    const fullRecording = createSyntheticRecording();
    const samplesPerEvent = Math.round(
      EVENT_DURATION_SECONDS * ANALYSIS_SAMPLE_RATE,
    );
    const excerptStartEvent = 5;
    const excerpt = fullRecording.slice(excerptStartEvent * samplesPerEvent);
    const result = matchFingerprintSets(extract(excerpt), extract(fullRecording));

    expect(result.outcome).toBe('supported-match');
    expect(result.estimatedTimeOffsetSeconds).toBeCloseTo(
      -excerptStartEvent * EVENT_DURATION_SECONDS,
      1,
    );
  });

  it('finds a short excerpt embedded at a different position in a longer unrelated reference', () => {
    const sharedRecords = Array.from({ length: 12 }, (_, index) => ({
      hash: 500 + index,
      queryTime: 0.2 + index * 0.1,
      referenceTime: 14.2 + index * 0.1,
    }));
    const queryRecords = sharedRecords.map(({ hash, queryTime }) => ({
      hash,
      timeSeconds: queryTime,
    }));
    const referenceRecords = sharedRecords.map(({ hash, referenceTime }) => ({
      hash,
      timeSeconds: referenceTime,
    }));
    addUniqueFiller(queryRecords, 0xf000_0000, 12, 5);
    addUniqueFiller(referenceRecords, 0xe000_0000, 28, 25);

    const result = matchFingerprintSets(
      createRecordSet(queryRecords, 10),
      createRecordSet(referenceRecords, 40),
    );

    expect(result.outcome).toBe('supported-match');
    expect(result.strongestLocalSegment?.distinctHashes).toBe(12);
    expect(result.strongestLocalSegment?.queryStartSeconds).toBeCloseTo(0.2, 2);
    expect(result.strongestLocalSegment?.referenceStartSeconds).toBeCloseTo(14.2, 2);
    expect(result.strongestLocalSegment?.totalQueryFingerprints).toBe(12);
    expect(result.estimatedTimeOffsetSeconds).toBeCloseTo(-14, 2);
    expect(result.strongestLocalSegment?.queryEndSeconds).toBeLessThan(2);
  });

  it('returns multiple independently offset local regions without summing them into one match', () => {
    const firstRegion = Array.from({ length: 10 }, (_, index) => ({
      hash: 1_000 + index,
      queryTime: 0.2 + index * 0.1,
      referenceTime: 10.2 + index * 0.1,
    }));
    const secondRegion = Array.from({ length: 10 }, (_, index) => ({
      hash: 2_000 + index,
      queryTime: 5.2 + index * 0.1,
      referenceTime: 22.2 + index * 0.1,
    }));
    const queryRecords = [...firstRegion, ...secondRegion].map(
      ({ hash, queryTime }) => ({ hash, timeSeconds: queryTime }),
    );
    const referenceRecords = [...firstRegion, ...secondRegion].map(
      ({ hash, referenceTime }) => ({ hash, timeSeconds: referenceTime }),
    );
    addUniqueFiller(queryRecords, 0xf000_0000, 8, 12);
    addUniqueFiller(referenceRecords, 0xe000_0000, 8, 30);

    const result = matchFingerprintSets(
      createRecordSet(queryRecords, 24),
      createRecordSet(referenceRecords, 40),
    );

    expect(result.outcome).toBe('supported-match');
    expect(result.matchingHashCount).toBe(20);
    expect(result.strongestLocalSegment?.distinctHashes).toBe(10);
    expect(result.matchedSegments).toHaveLength(2);
    expect(
      result.matchedSegments.map((segment) => segment.estimatedOffsetSeconds),
    ).toEqual(expect.arrayContaining([expect.closeTo(-10, 2), expect.closeTo(-17, 2)]));
    expect(result.matchedSegments.every((segment) => segment.meetsSupportRequirements))
      .toBe(true);
  });

  it('does not treat many repeated occurrences of one common hash as distinct evidence', () => {
    const repeatedRecords = Array.from({ length: 40 }, (_, index) => ({
      hash: 77,
      timeSeconds: index * 0.1,
    }));
    const result = matchFingerprintSets(
      createRecordSet(repeatedRecords, 8),
      createRecordSet(repeatedRecords, 8),
    );

    expect(result.outcome).toBe('no-alignment');
    expect(result.strongestLocalSegment?.matchedFingerprintPairs).toBeGreaterThan(10);
    expect(result.strongestLocalSegment?.distinctHashes).toBe(1);
    expect(result.strongestLocalSegment?.distinctQueryFingerprints).toBeGreaterThan(1);
    expect(result.evidence.distinctHashes).toBe(1);
    expect(result.warnings).toContain(
      'Pairings for one or more common hashes were sampled to limit computation.',
    );
  });

  it('counts unmatched query fingerprints in the strongest segment denominator', () => {
    const shared = Array.from({ length: 12 }, (_, index) => ({
      hash: 8_000 + index,
      timeSeconds: 0.2 + index * 0.08,
    }));
    const queryRecords = [
      ...shared,
      ...Array.from({ length: 12 }, (_, index) => ({
        hash: 9_000 + index,
        timeSeconds: 0.2 + index * 0.08,
      })),
    ];

    const result = matchFingerprintSets(
      createRecordSet(queryRecords, 5),
      createRecordSet(shared, 5),
    );

    expect(result.strongestLocalSegment?.distinctQueryFingerprints).toBe(12);
    expect(result.strongestLocalSegment?.totalQueryFingerprints).toBe(24);
  });

  it('keeps scattered accidental hash matches out of a single supported segment', () => {
    const scattered = Array.from({ length: 12 }, (_, index) => ({
      hash: 3_000 + index,
      queryTime: index,
      referenceTime: index,
    }));
    const queryRecords = scattered.map(({ hash, queryTime }) => ({
      hash,
      timeSeconds: queryTime,
    }));
    const referenceRecords = scattered.map(({ hash, referenceTime }) => ({
      hash,
      timeSeconds: referenceTime,
    }));
    addUniqueFiller(queryRecords, 0xf000_0000, 12, 15);
    addUniqueFiller(referenceRecords, 0xe000_0000, 12, 15);

    const result = matchFingerprintSets(
      createRecordSet(queryRecords, 30),
      createRecordSet(referenceRecords, 30),
    );

    expect(result.outcome).toBe('no-alignment');
    expect(result.matchingHashCount).toBe(12);
    expect(result.strongestLocalSegment?.distinctHashes).toBe(1);
    expect(result.strongestLocalSegment?.queryEndSeconds).toBe(
      result.strongestLocalSegment?.queryStartSeconds,
    );
    expect(result.matchedSegments).toHaveLength(1);
  });

  it('uses the configured overlapping local-window duration', () => {
    const shared = Array.from({ length: 10 }, (_, index) => ({
      hash: 4_000 + index,
      queryTime: 0.1 + index * 0.1,
      referenceTime: 4.1 + index * 0.1,
    }));
    const queryRecords = shared.map(({ hash, queryTime }) => ({
      hash,
      timeSeconds: queryTime,
    }));
    const referenceRecords = shared.map(({ hash, referenceTime }) => ({
      hash,
      timeSeconds: referenceTime,
    }));
    addUniqueFiller(queryRecords, 0xf000_0000, 16, 10);
    addUniqueFiller(referenceRecords, 0xe000_0000, 16, 10);

    const result = matchFingerprintSets(
      createRecordSet(queryRecords, 20),
      createRecordSet(referenceRecords, 20),
      { windowDurationSeconds: 0.4, overlapRatio: 0.5 },
    );

    expect(result.strongestLocalSegment?.distinctHashes).toBeLessThan(10);
    expect(result.strongestLocalSegment?.distinctHashes).toBeGreaterThanOrEqual(3);
  });

  it('handles large configured offset tolerances using only populated histogram bins', () => {
    const shared = Array.from({ length: 12 }, (_, index) => ({
      hash: 5_000 + index,
      timeSeconds: 0.1 + index * 0.1,
    }));
    const queryRecords = [...shared];
    const referenceRecords = [...shared];
    addUniqueFiller(queryRecords, 0xf000_0000, 12, 20);
    addUniqueFiller(referenceRecords, 0xe000_0000, 12, 20);
    const query = createRecordSet(queryRecords, 30);
    const reference = createRecordSet(referenceRecords, 30);
    query.configuration = {
      ...query.configuration,
      offsetClusterToleranceFrames: Number.MAX_SAFE_INTEGER,
    };
    reference.configuration = { ...query.configuration };

    expect(matchFingerprintSets(query, reference).outcome).toBe('supported-match');
  });

  it('estimates the offset of a time-shifted synthetic recording', () => {
    const audio = createSyntheticRecording();
    const delayFrames = 13;
    const delaySamples = delayFrames * HOP_SIZE;
    const shifted = new Float32Array(delaySamples + audio.length);
    shifted.set(audio, delaySamples);
    const result = matchFingerprintSets(extract(shifted), extract(audio));

    expect(result.outcome).toBe('supported-match');
    expect(result.estimatedTimeOffsetSeconds).toBeCloseTo(
      delaySamples / ANALYSIS_SAMPLE_RATE,
      1,
    );
  });

  it('does not align a different deterministic frequency sequence', () => {
    const unrelatedFrequencies = [...EVENT_FREQUENCIES].reverse().map(
      ([first, second]) => [first * 1.13, second * 0.91] as [number, number],
    );
    const query = extract(createSyntheticRecording(unrelatedFrequencies));
    const reference = extract(createSyntheticRecording());
    const result = matchFingerprintSets(query, reference);

    expect(result.outcome).not.toBe('supported-match');
    expect(result.evidence.level).not.toBe('supported');
  });

  it('returns insufficient evidence for silence and very short recordings', () => {
    const silence = extract(new Float32Array(ANALYSIS_SAMPLE_RATE));
    const shortClip = extract(
      createSyntheticRecording(EVENT_FREQUENCIES.slice(0, 2)),
    );
    const reference = extract(createSyntheticRecording());

    expect(matchFingerprintSets(silence, reference).outcome).toBe('inconclusive');
    expect(matchFingerprintSets(shortClip, reference).outcome).toBe('inconclusive');
  });

  it('retains a match in deterministic low-level additive noise', () => {
    const clean = createSyntheticRecording();
    let seed = 0x1234_5678;
    const noisy = Float32Array.from(clean, (sample) => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      const noise = (seed / 0xffff_ffff) * 2 - 1;
      return sample + noise * 0.01;
    });

    expect(matchFingerprintSets(extract(noisy), extract(clean)).outcome).toBe(
      'supported-match',
    );
  });

  it('reports incompatible extraction configurations instead of comparing hashes', () => {
    const query = extract(createSyntheticRecording());
    const reference = extract(createSyntheticRecording());
    reference.configuration = {
      ...reference.configuration,
      minimumFramePeakRatio: reference.configuration.minimumFramePeakRatio / 2,
    };

    const result = matchFingerprintSets(query, reference);
    expect(result.outcome).toBe('inconclusive');
    expect(result.warnings[0]).toContain('same version and configuration');
  });
});
