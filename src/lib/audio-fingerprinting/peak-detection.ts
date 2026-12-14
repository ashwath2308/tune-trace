import type {
  DetectedSpectralPeak,
  FingerprintConfiguration,
  FingerprintSpectrogram,
} from './fingerprint-types';

export interface PeakDetectionResult {
  peaks: DetectedSpectralPeak[];
  warnings: string[];
}

function localNoiseFloor(
  spectrogram: Float32Array,
  frameOffset: number,
  frequencyBin: number,
  minimumBin: number,
  maximumBin: number,
  peakNeighborhoodBins: number,
  noiseNeighborhoodBins: number,
  scratch: Float32Array,
): number {
  let noiseMagnitudeCount = 0;
  const addNoiseMagnitude = (bin: number) => {
    if (bin < minimumBin || bin > maximumBin) return;
    const magnitude = spectrogram[frameOffset + bin]!;
    if (Number.isFinite(magnitude) && magnitude >= 0) {
      scratch[noiseMagnitudeCount] = magnitude;
      noiseMagnitudeCount += 1;
    }
  };
  for (
    let distance = peakNeighborhoodBins + 1;
    distance <= noiseNeighborhoodBins;
    distance += 1
  ) {
    addNoiseMagnitude(frequencyBin - distance);
    addNoiseMagnitude(frequencyBin + distance);
  }
  if (noiseMagnitudeCount === 0) return 0;

  for (let index = 1; index < noiseMagnitudeCount; index += 1) {
    const value = scratch[index]!;
    let position = index - 1;
    while (position >= 0 && scratch[position]! > value) {
      scratch[position + 1] = scratch[position]!;
      position -= 1;
    }
    scratch[position + 1] = value;
  }
  const middle = Math.floor(noiseMagnitudeCount / 2);
  return noiseMagnitudeCount % 2 === 0
    ? (scratch[middle - 1]! + scratch[middle]!) / 2
    : scratch[middle]!;
}

export function detectSpectralPeaks(
  input: FingerprintSpectrogram,
  configuration: FingerprintConfiguration,
): PeakDetectionResult {
  const { frequencyBins, frameTimestamps, spectrogram, stftConfiguration } = input;
  const { binCount, sampleRate, fftSize, hopSize } = stftConfiguration;
  const frameCount = frameTimestamps.length;

  if (
    !Number.isInteger(frameCount) ||
    frameCount < 1 ||
    !Number.isInteger(binCount) ||
    binCount < 2 ||
    binCount !== frequencyBins.length ||
    spectrogram.length !== frameCount * binCount ||
    !Number.isFinite(sampleRate) ||
    sampleRate <= 0 ||
    !Number.isInteger(fftSize) ||
    fftSize < 2 ||
    binCount !== fftSize / 2 + 1 ||
    !Number.isInteger(hopSize) ||
    hopSize < 1
  ) {
    throw new RangeError('Invalid STFT dimensions for fingerprint peak detection.');
  }

  for (let bin = 0; bin < binCount; bin += 1) {
    const frequency = frequencyBins[bin]!;
    if (
      !Number.isFinite(frequency) ||
      frequency < 0 ||
      frequency > sampleRate / 2 ||
      (bin > 0 && frequency <= frequencyBins[bin - 1]!)
    ) {
      throw new RangeError('STFT frequency bins must be finite and strictly increasing.');
    }
  }
  for (let frame = 0; frame < frameCount; frame += 1) {
    const timestamp = frameTimestamps[frame]!;
    if (
      !Number.isFinite(timestamp) ||
      timestamp < 0 ||
      (frame > 0 && timestamp <= frameTimestamps[frame - 1]!)
    ) {
      throw new RangeError('STFT frame timestamps must be finite and strictly increasing.');
    }
  }

  let minimumBin = -1;
  let maximumBin = -1;
  for (let bin = 0; bin < frequencyBins.length; bin += 1) {
    if (
      minimumBin < 0 &&
      frequencyBins[bin]! >= configuration.minimumFrequencyHz
    ) {
      minimumBin = bin;
    }
    if (frequencyBins[bin]! <= configuration.maximumFrequencyHz) maximumBin = bin;
  }
  if (minimumBin < 0 || maximumBin < minimumBin) {
    return { peaks: [], warnings: ['No STFT bins fall inside the configured fingerprint band.'] };
  }

  let globalMaximum = 0;
  const frameMaximums = new Float32Array(frameCount);
  for (let frame = 0; frame < frameCount; frame += 1) {
    const offset = frame * binCount;
    let frameMaximum = 0;
    for (let bin = minimumBin; bin <= maximumBin; bin += 1) {
      const magnitude = spectrogram[offset + bin]!;
      if (Number.isFinite(magnitude) && magnitude > frameMaximum) {
        frameMaximum = magnitude;
      }
    }
    frameMaximums[frame] = frameMaximum;
    globalMaximum = Math.max(globalMaximum, frameMaximum);
  }

  if (globalMaximum <= 0) {
    return { peaks: [], warnings: ['No non-silent spectral peaks were detected.'] };
  }

  const peakNoiseNeighborhoodBins = Math.min(
    configuration.peakNoiseNeighborhoodBins,
    binCount - 1,
  );
  const peakFrequencyNeighborhoodBins = Math.min(
    configuration.peakFrequencyNeighborhoodBins,
    binCount - 1,
  );
  const noiseMagnitudeScratch = new Float32Array(
    2 * Math.max(0, peakNoiseNeighborhoodBins - peakFrequencyNeighborhoodBins),
  );
  const candidates: DetectedSpectralPeak[] = [];

  for (let frame = 0; frame < frameCount; frame += 1) {
    const frameMaximum = frameMaximums[frame]!;
    if (frameMaximum <= 0) continue;

    const frameThreshold = frameMaximum * configuration.minimumFramePeakRatio;
    const currentFrameOffset = frame * binCount;
    const frameCandidates: DetectedSpectralPeak[] = [];
    const firstNeighborFrame = Math.max(
      0,
      frame - configuration.peakTimeNeighborhoodFrames,
    );
    const lastNeighborFrame = Math.min(
      frameCount - 1,
      frame + configuration.peakTimeNeighborhoodFrames,
    );

    for (let bin = minimumBin; bin <= maximumBin; bin += 1) {
      const magnitude = spectrogram[currentFrameOffset + bin]!;
      if (
        !Number.isFinite(magnitude) ||
        magnitude < configuration.minimumPeakMagnitude ||
        magnitude < frameThreshold
      ) {
        continue;
      }
      const firstNeighborBin = Math.max(
        0,
        bin - peakFrequencyNeighborhoodBins,
      );
      const lastNeighborBin = Math.min(
        binCount - 1,
        bin + peakFrequencyNeighborhoodBins,
      );
      const currentIndex = frame * binCount + bin;
      let isLocalMaximum = true;

      for (let neighborFrame = firstNeighborFrame; neighborFrame <= lastNeighborFrame && isLocalMaximum; neighborFrame += 1) {
        const neighborOffset = neighborFrame * binCount;
        for (let neighborBin = firstNeighborBin; neighborBin <= lastNeighborBin; neighborBin += 1) {
          if (neighborFrame === frame && neighborBin === bin) continue;
          const neighborMagnitude = spectrogram[neighborOffset + neighborBin]!;
          const neighborIndex = neighborFrame * binCount + neighborBin;
          if (
            Number.isFinite(neighborMagnitude) &&
            (neighborMagnitude > magnitude ||
              (neighborMagnitude === magnitude && neighborIndex < currentIndex))
          ) {
            isLocalMaximum = false;
            break;
          }
        }
      }

      if (isLocalMaximum) {
        const noiseFloor = localNoiseFloor(
          spectrogram,
          currentFrameOffset,
          bin,
          minimumBin,
          maximumBin,
          peakFrequencyNeighborhoodBins,
          peakNoiseNeighborhoodBins,
          noiseMagnitudeScratch,
        );
        if (
          noiseFloor > 0 &&
          magnitude < noiseFloor * configuration.minimumPeakContrastRatio
        ) {
          continue;
        }
        frameCandidates.push({
          frequencyBin: bin,
          frequencyHz: frequencyBins[bin]!,
          frameIndex: frame,
          timeSeconds: frameTimestamps[frame]!,
          magnitude,
          normalizedStrength: magnitude / globalMaximum,
        });
      }
    }

    frameCandidates.sort(
      (left, right) =>
        right.normalizedStrength - left.normalizedStrength ||
        left.frequencyBin - right.frequencyBin,
    );
    const candidateLimitPerFrame = Math.min(
      configuration.maximumDetectedPeaks,
      configuration.maximumPeaksPerFrame *
        (2 * configuration.minimumPeakSeparationFrames + 1),
    );
    candidates.push(...frameCandidates.slice(0, candidateLimitPerFrame));
  }

  candidates.sort(
    (left, right) =>
      right.normalizedStrength - left.normalizedStrength ||
      left.frameIndex - right.frameIndex ||
      left.frequencyBin - right.frequencyBin,
  );

  const framePeakCounts = new Uint8Array(frameCount);
  const peaksByFrame: DetectedSpectralPeak[][] = Array.from(
    { length: frameCount },
    () => [],
  );
  let peaks: DetectedSpectralPeak[] = [];
  for (const candidate of candidates) {
    if (framePeakCounts[candidate.frameIndex]! >= configuration.maximumPeaksPerFrame) {
      continue;
    }

    let tooClose = false;
    const firstNearbyFrame = Math.max(
      0,
      candidate.frameIndex - configuration.minimumPeakSeparationFrames,
    );
    const lastNearbyFrame = Math.min(
      frameCount - 1,
      candidate.frameIndex + configuration.minimumPeakSeparationFrames,
    );
    for (let frame = firstNearbyFrame; frame <= lastNearbyFrame && !tooClose; frame += 1) {
      tooClose = peaksByFrame[frame]!.some(
        (selected) =>
          Math.abs(selected.frequencyBin - candidate.frequencyBin) <=
          configuration.minimumPeakSeparationBins,
      );
    }
    if (tooClose) continue;

    peaks.push(candidate);
    peaksByFrame[candidate.frameIndex]!.push(candidate);
    framePeakCounts[candidate.frameIndex] += 1;
  }

  const exceededPeakLimit = peaks.length > configuration.maximumDetectedPeaks;
  if (exceededPeakLimit) {
    const baseQuota = Math.floor(
      configuration.maximumDetectedPeaks / frameCount,
    );
    const remainder =
      configuration.maximumDetectedPeaks - baseQuota * frameCount;
    const frameQuotas = new Uint8Array(frameCount);
    frameQuotas.fill(baseQuota);

    for (let slot = 0; slot < remainder; slot += 1) {
      const frame =
        remainder === 1
          ? Math.floor((frameCount - 1) / 2)
          : Math.round((slot * (frameCount - 1)) / (remainder - 1));
      frameQuotas[frame] += 1;
    }

    const retained = new Set<DetectedSpectralPeak>();
    const timeDistributedPeaks: DetectedSpectralPeak[] = [];
    for (let frame = 0; frame < frameCount; frame += 1) {
      for (const peak of peaksByFrame[frame]!.slice(0, frameQuotas[frame])) {
        retained.add(peak);
        timeDistributedPeaks.push(peak);
      }
    }
    for (const peak of peaks) {
      if (timeDistributedPeaks.length >= configuration.maximumDetectedPeaks) break;
      if (!retained.has(peak)) timeDistributedPeaks.push(peak);
    }
    peaks = timeDistributedPeaks;
  }

  peaks.sort(
    (left, right) =>
      left.frameIndex - right.frameIndex ||
      left.frequencyBin - right.frequencyBin,
  );

  const warnings = exceededPeakLimit
    ? [
        `Peak count exceeded the configured limit of ${configuration.maximumDetectedPeaks}; retained peaks were distributed across the timeline.`,
      ]
    : peaks.length === 0
      ? ['No spectral peaks passed the configured magnitude and local-contrast thresholds.']
      : [];
  return { peaks, warnings };
}
