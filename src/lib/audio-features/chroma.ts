const PITCH_CLASS_COUNT = 12;

export const PITCH_CLASS_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export function extractChroma(
  spectrogram: Float32Array,
  frameCount: number,
  frequencyBins: Float32Array,
  minimumFrameEnergy = 1e-16,
): Float32Array {
  if (!Number.isInteger(frameCount) || frameCount < 0) {
    throw new RangeError('Frame count must be a non-negative integer.');
  }
  if (spectrogram.length !== frameCount * frequencyBins.length) {
    throw new RangeError('Spectrogram dimensions do not match the provided frame count.');
  }

  const chroma = new Float32Array(frameCount * PITCH_CLASS_COUNT);
  const frameEnergyByPitch = new Float64Array(PITCH_CLASS_COUNT);
  const binCount = frequencyBins.length;

  for (let frame = 0; frame < frameCount; frame += 1) {
    const frameOffset = frame * binCount;
    const chromaOffset = frame * PITCH_CLASS_COUNT;
    let totalEnergy = 0;
    frameEnergyByPitch.fill(0);

    for (let bin = 1; bin < binCount; bin += 1) {
      const frequency = frequencyBins[bin]!;
      const magnitude = spectrogram[frameOffset + bin]!;
      if (!Number.isFinite(frequency) || frequency <= 0 || !Number.isFinite(magnitude)) {
        continue;
      }

      const midiNote = Math.round(69 + 12 * Math.log2(frequency / 440));
      const pitchClass = ((midiNote % PITCH_CLASS_COUNT) + PITCH_CLASS_COUNT) % PITCH_CLASS_COUNT;
      const energy = magnitude * magnitude;
      if (!Number.isFinite(energy)) continue;

      frameEnergyByPitch[pitchClass] += energy;
      totalEnergy += energy;
    }

    if (totalEnergy > minimumFrameEnergy && Number.isFinite(totalEnergy)) {
      for (let pitchClass = 0; pitchClass < PITCH_CLASS_COUNT; pitchClass += 1) {
        const normalized = frameEnergyByPitch[pitchClass]! / totalEnergy;
        chroma[chromaOffset + pitchClass] = Number.isFinite(normalized) ? normalized : 0;
      }
    } else {
      chroma.fill(0, chromaOffset, chromaOffset + PITCH_CLASS_COUNT);
    }
  }

  return chroma;
}
