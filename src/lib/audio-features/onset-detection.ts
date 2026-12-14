export interface OnsetDetectionOptions {
  threshold?: number;
  minimumSeparationSeconds?: number;
}

export interface OnsetDetectionResult {
  onsetStrength: Float32Array;
  onsetTimestamps: Float32Array;
}

export function detectOnsets(
  spectrogram: Float32Array,
  frameCount: number,
  binCount: number,
  frameTimestamps: Float32Array,
  options: OnsetDetectionOptions = {},
): OnsetDetectionResult {
  if (
    !Number.isInteger(frameCount) ||
    frameCount < 0 ||
    !Number.isInteger(binCount) ||
    binCount < 1 ||
    spectrogram.length !== frameCount * binCount ||
    frameTimestamps.length !== frameCount
  ) {
    throw new RangeError('Invalid spectrogram dimensions for onset detection.');
  }

  const threshold = options.threshold ?? 0.25;
  const minimumSeparationSeconds = options.minimumSeparationSeconds ?? 0.1;
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new RangeError('Onset threshold must be between zero and one.');
  }
  if (!Number.isFinite(minimumSeparationSeconds) || minimumSeparationSeconds < 0) {
    throw new RangeError('Minimum onset separation must be a non-negative number.');
  }

  const onsetStrength = new Float32Array(frameCount);
  let maximumFlux = 0;

  for (let frame = 1; frame < frameCount; frame += 1) {
    const previousOffset = (frame - 1) * binCount;
    const currentOffset = frame * binCount;
    let flux = 0;

    for (let bin = 0; bin < binCount; bin += 1) {
      const previous = spectrogram[previousOffset + bin]!;
      const current = spectrogram[currentOffset + bin]!;
      if (Number.isFinite(previous) && Number.isFinite(current)) {
        flux += Math.max(0, current - previous);
      }
    }

    if (Number.isFinite(flux)) {
      onsetStrength[frame] = flux;
      maximumFlux = Math.max(maximumFlux, flux);
    }
  }

  if (maximumFlux > 0) {
    for (let frame = 0; frame < frameCount; frame += 1) {
      onsetStrength[frame] /= maximumFlux;
    }
  }

  const candidates: { frame: number; strength: number; time: number }[] = [];
  for (let frame = 1; frame < frameCount - 1; frame += 1) {
    const strength = onsetStrength[frame]!;
    if (
      strength >= threshold &&
      strength > onsetStrength[frame - 1]! &&
      strength >= onsetStrength[frame + 1]!
    ) {
      candidates.push({
        frame,
        strength,
        time: frameTimestamps[frame]!,
      });
    }
  }

  candidates.sort((a, b) => b.strength - a.strength || a.frame - b.frame);
  const selected: typeof candidates = [];
  for (const candidate of candidates) {
    if (
      Number.isFinite(candidate.time) &&
      selected.every(
        (existing) =>
          Math.abs(existing.time - candidate.time) >= minimumSeparationSeconds,
      )
    ) {
      selected.push(candidate);
    }
  }
  selected.sort((a, b) => a.time - b.time);

  return {
    onsetStrength,
    onsetTimestamps: Float32Array.from(selected, ({ time }) => time),
  };
}

export function summarizeRhythm(
  onsetTimestamps: Float32Array,
  durationSeconds: number,
): {
  onsetCount: number;
  onsetDensityPerMinute: number;
  medianInterOnsetIntervalSeconds: number | null;
} {
  const validTimes = Array.from(onsetTimestamps).filter(Number.isFinite);
  const intervals = validTimes
    .slice(1)
    .map((time, index) => time - validTimes[index]!)
    .filter((interval) => interval > 0)
    .sort((a, b) => a - b);
  const middle = Math.floor(intervals.length / 2);
  const medianInterOnsetIntervalSeconds =
    intervals.length === 0
      ? null
      : intervals.length % 2 === 0
        ? (intervals[middle - 1]! + intervals[middle]!) / 2
        : intervals[middle]!;

  return {
    onsetCount: validTimes.length,
    onsetDensityPerMinute:
      Number.isFinite(durationSeconds) && durationSeconds > 0
        ? (validTimes.length / durationSeconds) * 60
        : 0,
    medianInterOnsetIntervalSeconds,
  };
}
