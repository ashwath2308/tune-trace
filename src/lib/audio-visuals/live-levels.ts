/** Display-only helpers that turn live analyser data into movement. Not used for analysis or matching. */

export interface LiveLevels {
  bass: number;
  mid: number;
  high: number;
  overall: number;
}

export type LevelPeaks = LiveLevels;

type Band = keyof LiveLevels;

const BAND_RANGES_HZ: Record<Band, readonly [number, number]> = {
  bass: [40, 250],
  mid: [250, 2_000],
  high: [2_000, 8_000],
  overall: [40, 8_000],
};
const BANDS = Object.keys(BAND_RANGES_HZ) as Band[];

/** Keeps near-silence from being scaled up into full movement. */
const MIN_PEAK = 0.12;
const PEAK_DECAY = 0.9995;
const ATTACK = 0.45;
const RELEASE = 0.1;

export function createLevels(value = 0): LiveLevels {
  return { bass: value, mid: value, high: value, overall: value };
}

/** Mean analyser level (0-1) between two frequencies. */
export function readBand(
  frequencyData: Uint8Array,
  sampleRate: number,
  fromHz: number,
  toHz: number,
): number {
  const hzPerBin = sampleRate / 2 / frequencyData.length;
  const start = Math.min(frequencyData.length - 1, Math.max(0, Math.floor(fromHz / hzPerBin)));
  const end = Math.min(frequencyData.length, Math.max(start + 1, Math.ceil(toHz / hzPerBin)));
  let sum = 0;
  for (let bin = start; bin < end; bin += 1) sum += frequencyData[bin];
  return sum / (end - start) / 255;
}

/**
 * Moves levels toward the current sound: quick rise on a hit, slower fall after it.
 * Each band is scaled by its own recent peak, so quiet and loud tracks both move.
 * Pass null when nothing is playing and the levels settle to zero.
 */
export function updateLevels(
  levels: LiveLevels,
  peaks: LevelPeaks,
  frequencyData: Uint8Array | null,
  sampleRate: number,
): void {
  for (const band of BANDS) {
    let target = 0;
    if (frequencyData) {
      const raw = readBand(frequencyData, sampleRate, ...BAND_RANGES_HZ[band]);
      peaks[band] = Math.max(MIN_PEAK, raw, peaks[band] * PEAK_DECAY);
      target = Math.pow(raw / peaks[band], 2.4);
    }
    levels[band] += (target - levels[band]) * (target > levels[band] ? ATTACK : RELEASE);
  }
}
