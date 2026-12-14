import { FFT_SIZE, HOP_SIZE, type StftConfiguration } from './feature-types';

export interface StftResult {
  configuration: StftConfiguration;
  frequencyBins: Float32Array;
  frameTimestamps: Float32Array;
  spectrogram: Float32Array;
}

export interface StftOptions {
  fftSize?: number;
  hopSize?: number;
  onFrameProgress?: (completedFrames: number, totalFrames: number) => void;
}

function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value > 0 && (value & (value - 1)) === 0;
}

function fft(real: Float64Array, imaginary: Float64Array): void {
  const size = real.length;

  for (let i = 1, j = 0; i < size; i += 1) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
    }
  }

  for (let span = 2; span <= size; span <<= 1) {
    const angle = (-2 * Math.PI) / span;
    const stepReal = Math.cos(angle);
    const stepImaginary = Math.sin(angle);

    for (let start = 0; start < size; start += span) {
      let twiddleReal = 1;
      let twiddleImaginary = 0;
      const halfSpan = span >> 1;

      for (let offset = 0; offset < halfSpan; offset += 1) {
        const even = start + offset;
        const odd = even + halfSpan;
        const productReal =
          twiddleReal * real[odd]! - twiddleImaginary * imaginary[odd]!;
        const productImaginary =
          twiddleReal * imaginary[odd]! + twiddleImaginary * real[odd]!;
        const evenReal = real[even]!;
        const evenImaginary = imaginary[even]!;

        real[even] = evenReal + productReal;
        imaginary[even] = evenImaginary + productImaginary;
        real[odd] = evenReal - productReal;
        imaginary[odd] = evenImaginary - productImaginary;

        const nextTwiddleReal =
          twiddleReal * stepReal - twiddleImaginary * stepImaginary;
        twiddleImaginary =
          twiddleReal * stepImaginary + twiddleImaginary * stepReal;
        twiddleReal = nextTwiddleReal;
      }
    }
  }
}

export function computeStft(
  samples: Float32Array,
  sampleRate: number,
  options: StftOptions = {},
): StftResult {
  const fftSize = options.fftSize ?? FFT_SIZE;
  const hopSize = options.hopSize ?? HOP_SIZE;

  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new RangeError('Sample rate must be a positive finite number.');
  }
  if (samples.length === 0) {
    throw new RangeError('STFT requires at least one audio sample.');
  }
  if (!isPowerOfTwo(fftSize) || fftSize < 2) {
    throw new RangeError('FFT size must be a power of two greater than one.');
  }
  if (!Number.isInteger(hopSize) || hopSize < 1) {
    throw new RangeError('Hop size must be a positive integer.');
  }

  const frameCount = Math.max(
    1,
    Math.ceil(Math.max(0, samples.length - fftSize) / hopSize) + 1,
  );
  const binCount = fftSize / 2 + 1;
  const frequencyBins = new Float32Array(binCount);
  const frameTimestamps = new Float32Array(frameCount);
  const spectrogram = new Float32Array(frameCount * binCount);
  const window = new Float64Array(fftSize);
  const real = new Float64Array(fftSize);
  const imaginary = new Float64Array(fftSize);

  for (let n = 0; n < fftSize; n += 1) {
    window[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (fftSize - 1));
  }
  for (let bin = 0; bin < binCount; bin += 1) {
    frequencyBins[bin] = (bin * sampleRate) / fftSize;
  }

  for (let frame = 0; frame < frameCount; frame += 1) {
    const frameStart = frame * hopSize;
    frameTimestamps[frame] = Math.min(
      samples.length / sampleRate,
      (frameStart + fftSize / 2) / sampleRate,
    );

    for (let n = 0; n < fftSize; n += 1) {
      const sample = samples[frameStart + n] ?? 0;
      real[n] = Number.isFinite(sample) ? sample * window[n]! : 0;
      imaginary[n] = 0;
    }

    fft(real, imaginary);

    const outputOffset = frame * binCount;
    for (let bin = 0; bin < binCount; bin += 1) {
      const magnitude = Math.hypot(real[bin]!, imaginary[bin]!);
      spectrogram[outputOffset + bin] = Number.isFinite(magnitude)
        ? Math.min(magnitude, 3.4028234663852886e38)
        : 0;
    }

    if (options.onFrameProgress && (frame % 16 === 0 || frame === frameCount - 1)) {
      options.onFrameProgress(frame + 1, frameCount);
    }
  }

  return {
    configuration: { sampleRate, fftSize, hopSize, binCount },
    frequencyBins,
    frameTimestamps,
    spectrogram,
  };
}
