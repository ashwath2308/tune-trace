import { describe, expect, it } from 'vitest';
import { extractChroma } from '../chroma';
import {
  extractAudioFeaturesFromStft,
  extractFeaturesFromSamples,
  resampleToMono,
} from '../feature-processing';
import { detectOnsets } from '../onset-detection';
import { computeStft } from '../stft';
import { ANALYSIS_SAMPLE_RATE, FFT_SIZE, HOP_SIZE } from '../feature-types';

function sineWave(frequency: number, sampleCount: number, amplitude = 0.5): Float32Array {
  return Float32Array.from(
    { length: sampleCount },
    (_, sample) => amplitude * Math.sin((2 * Math.PI * frequency * sample) / ANALYSIS_SAMPLE_RATE),
  );
}

describe('STFT', () => {
  it('creates valid frequency bins, frame times, and a magnitude peak for a sine tone', () => {
    const result = computeStft(sineWave(440, FFT_SIZE * 2), ANALYSIS_SAMPLE_RATE);
    const bin = Math.round((440 * FFT_SIZE) / ANALYSIS_SAMPLE_RATE);

    expect(result.configuration).toEqual({
      sampleRate: ANALYSIS_SAMPLE_RATE,
      fftSize: FFT_SIZE,
      hopSize: HOP_SIZE,
      binCount: FFT_SIZE / 2 + 1,
    });
    expect(result.frequencyBins[bin]).toBeCloseTo((bin * ANALYSIS_SAMPLE_RATE) / FFT_SIZE);
    expect(result.spectrogram.length).toBe(
      result.frameTimestamps.length * result.configuration.binCount,
    );
    expect(result.spectrogram[bin]).toBeGreaterThan(result.spectrogram[bin + 2]!);
    expect([...result.frameTimestamps].every(Number.isFinite)).toBe(true);
    expect([...result.spectrogram].every(Number.isFinite)).toBe(true);
  });

  it('zero-pads a clip shorter than one window into one finite frame', () => {
    const result = computeStft(sineWave(440, 100), ANALYSIS_SAMPLE_RATE);
    expect(result.frameTimestamps).toHaveLength(1);
    expect([...result.spectrogram].every(Number.isFinite)).toBe(true);
  });
});

describe('chroma extraction', () => {
  it('normalizes pitch-class energy and maps a C4 tone to C', () => {
    const stft = computeStft(sineWave(261.6256, FFT_SIZE), ANALYSIS_SAMPLE_RATE);
    const chroma = extractChroma(
      stft.spectrogram,
      stft.frameTimestamps.length,
      stft.frequencyBins,
    );
    const frame = chroma.subarray(0, 12);

    expect(frame).toHaveLength(12);
    expect(frame[0]).toBeGreaterThan(frame[1]!);
    expect(Array.from(frame).reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 5);
  });

  it('returns zero vectors for silent frames', () => {
    const stft = computeStft(new Float32Array(FFT_SIZE), ANALYSIS_SAMPLE_RATE);
    const chroma = extractChroma(
      stft.spectrogram,
      stft.frameTimestamps.length,
      stft.frequencyBins,
    );
    expect([...chroma]).toEqual(Array(12).fill(0));
  });
});

describe('spectral-flux onset detection', () => {
  it('normalizes flux and detects separated local spectral attacks', () => {
    const frames = 8;
    const bins = 2;
    const spectrum = new Float32Array(frames * bins);
    for (let frame = 2; frame <= 3; frame += 1) spectrum[frame * bins] = 1;
    for (let frame = 5; frame <= 6; frame += 1) spectrum[frame * bins] = 1;
    const timestamps = Float32Array.from({ length: frames }, (_, frame) => frame * 0.1);

    const result = detectOnsets(spectrum, frames, bins, timestamps, {
      threshold: 0.5,
      minimumSeparationSeconds: 0.1,
    });

    expect([...result.onsetStrength].every((value) => value >= 0 && value <= 1)).toBe(true);
    expect(result.onsetTimestamps).toHaveLength(2);
    expect(result.onsetTimestamps[0]).toBeCloseTo(0.2);
    expect(result.onsetTimestamps[1]).toBeCloseTo(0.5);
  });

  it('returns no onset timestamps for silence', () => {
    const frames = 4;
    const result = detectOnsets(
      new Float32Array(frames * 3),
      frames,
      3,
      Float32Array.from({ length: frames }, (_, frame) => frame * 0.1),
    );
    expect([...result.onsetStrength]).toEqual([0, 0, 0, 0]);
    expect(result.onsetTimestamps).toHaveLength(0);
  });
});

describe('feature extraction consistency', () => {
  it('derives feature arrays directly from an existing STFT result', () => {
    const samples = sineWave(440, FFT_SIZE * 2);
    const metadata = {
      durationSeconds: samples.length / ANALYSIS_SAMPLE_RATE,
      originalSampleRate: ANALYSIS_SAMPLE_RATE,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: 1,
      sampleCount: samples.length,
    };
    const stft = computeStft(samples, ANALYSIS_SAMPLE_RATE);
    const shared = extractAudioFeaturesFromStft(stft, metadata);
    const standalone = extractFeaturesFromSamples(samples, metadata);

    expect([...shared.spectrogram]).toEqual([...standalone.spectrogram]);
    expect([...shared.chroma]).toEqual([...standalone.chroma]);
    expect([...shared.onsetStrength]).toEqual([...standalone.onsetStrength]);
    expect([...shared.frameTimestamps]).toEqual([...standalone.frameTimestamps]);
  });

  it('resamples a stereo source to the configured analysis rate and finite mono samples', () => {
    const sourceRate = 48_000;
    const samples = Float32Array.from(
      { length: sourceRate },
      (_, sample) => 0.4 * Math.sin((2 * Math.PI * 440 * sample) / sourceRate),
    );
    const mono = resampleToMono([samples, samples], sourceRate);

    expect(mono).toHaveLength(ANALYSIS_SAMPLE_RATE);
    expect([...mono].every(Number.isFinite)).toBe(true);
    expect(Math.max(...mono.slice(100, 1_000))).toBeGreaterThan(0.2);
  });

  it('keeps a fully silent clip finite and returns empty onset and chroma activity', () => {
    const samples = new Float32Array(ANALYSIS_SAMPLE_RATE);
    const result = extractFeaturesFromSamples(samples, {
      durationSeconds: 1,
      originalSampleRate: ANALYSIS_SAMPLE_RATE,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: 1,
      sampleCount: samples.length,
    });

    expect([...result.spectrogram, ...result.chroma, ...result.onsetStrength].every(Number.isFinite))
      .toBe(true);
    expect([...result.chroma].every((value) => value === 0)).toBe(true);
    expect([...result.onsetStrength].every((value) => value === 0)).toBe(true);
    expect(result.onsetTimestamps).toHaveLength(0);
  });

  it('extracts valid features from a synthetic voiced, harmonic signal', () => {
    const duration = 0.8;
    const samples = Float32Array.from(
      { length: Math.floor(ANALYSIS_SAMPLE_RATE * duration) },
      (_, sample) => {
        const time = sample / ANALYSIS_SAMPLE_RATE;
        const envelope = Math.max(0, Math.sin(Math.PI * time / duration));
        return envelope * (
          0.45 * Math.sin(2 * Math.PI * 120 * time) +
          0.35 * Math.sin(2 * Math.PI * 720 * time) +
          0.2 * Math.sin(2 * Math.PI * 1_440 * time)
        );
      },
    );
    const result = extractFeaturesFromSamples(samples, {
      durationSeconds: duration,
      originalSampleRate: ANALYSIS_SAMPLE_RATE,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: 1,
      sampleCount: samples.length,
    });

    expect(result.frameTimestamps.length).toBeGreaterThan(1);
    expect([...result.chroma].some((value) => value > 0)).toBe(true);
    expect([...result.onsetStrength].every((value) => value >= 0 && value <= 1)).toBe(true);
  });

  it('produces deterministic finite feature arrays for repeated processing', () => {
    const samples = sineWave(440, Math.floor(ANALYSIS_SAMPLE_RATE * 0.25));
    const metadata = {
      durationSeconds: samples.length / ANALYSIS_SAMPLE_RATE,
      originalSampleRate: ANALYSIS_SAMPLE_RATE,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: 1,
      sampleCount: samples.length,
    };
    const first = extractFeaturesFromSamples(samples, metadata);
    const second = extractFeaturesFromSamples(samples, metadata);

    expect([...first.spectrogram]).toEqual([...second.spectrogram]);
    expect([...first.chroma]).toEqual([...second.chroma]);
    expect([...first.onsetStrength]).toEqual([...second.onsetStrength]);
    expect([...first.spectrogram, ...first.chroma, ...first.onsetStrength].every(Number.isFinite))
      .toBe(true);
    expect(first.processingDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('handles a longer in-limit multitone clip with aligned feature dimensions', () => {
    const sampleCount = Math.floor(ANALYSIS_SAMPLE_RATE * 29.5);
    const samples = Float32Array.from({ length: sampleCount }, (_, sample) => {
      const time = sample / ANALYSIS_SAMPLE_RATE;
      const envelope = 0.25 + 0.2 * Math.sin((2 * Math.PI * 2 * time) / 29.5);
      return envelope * (
        0.55 * Math.sin(2 * Math.PI * 220 * time) +
        0.3 * Math.sin(2 * Math.PI * 329.63 * time) +
        0.15 * Math.sin(2 * Math.PI * 440 * time)
      );
    });
    const result = extractFeaturesFromSamples(samples, {
      durationSeconds: 29.5,
      originalSampleRate: ANALYSIS_SAMPLE_RATE,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: 1,
      sampleCount,
    });

    expect(result.frameTimestamps.length).toBeGreaterThan(1_200);
    expect(result.chroma.length).toBe(result.frameTimestamps.length * 12);
    expect(result.onsetStrength.length).toBe(result.frameTimestamps.length);
    expect([...result.spectrogram, ...result.chroma, ...result.onsetStrength].every(Number.isFinite))
      .toBe(true);
  });
});
