import { describe, expect, it } from 'vitest';
import { createLevels, readBand, updateLevels } from '../live-levels';

const SAMPLE_RATE = 44_100;
const BINS = 1_024;

function spectrum(fromHz: number, toHz: number, value: number): Uint8Array {
  const hzPerBin = SAMPLE_RATE / 2 / BINS;
  return Uint8Array.from({ length: BINS }, (_, bin) =>
    bin * hzPerBin >= fromHz && bin * hzPerBin <= toHz ? value : 0,
  );
}

function run(data: Uint8Array | null, frames: number, levels = createLevels(), peaks = createLevels()) {
  for (let i = 0; i < frames; i += 1) updateLevels(levels, peaks, data, SAMPLE_RATE);
  return { levels, peaks };
}

describe('live levels', () => {
  it('reads the mean level of a band', () => {
    expect(readBand(new Uint8Array(BINS).fill(255), SAMPLE_RATE, 40, 250)).toBe(1);
    expect(readBand(new Uint8Array(BINS), SAMPLE_RATE, 40, 250)).toBe(0);
  });

  it('raises only the band that has sound', () => {
    const { levels } = run(spectrum(0, 260, 220), 30);
    expect(levels.bass).toBeGreaterThan(0.8);
    expect(levels.mid).toBeLessThan(0.1);
    expect(levels.high).toBe(0);
  });

  it('stays still for silence and settles when playback stops', () => {
    expect(run(new Uint8Array(BINS), 30).levels.overall).toBe(0);
    const playing = run(spectrum(0, 9_000, 220), 30);
    expect(playing.levels.overall).toBeGreaterThan(0.8);
    expect(run(null, 120, playing.levels, playing.peaks).levels.overall).toBeLessThan(0.01);
  });
});
