import {
  ANALYSIS_SAMPLE_RATE,
  FEATURE_EXTRACTION_VERSION,
  type AudioFeatureMetadata,
  type AudioFeatureResult,
  type FeatureExtractionOptions,
} from './feature-types';
import { computeStft } from './stft';
import type { StftResult } from './stft';
import { extractChroma } from './chroma';
import { detectOnsets, summarizeRhythm } from './onset-detection';

export function resampleToMono(
  channels: Float32Array[],
  sourceSampleRate: number,
  targetSampleRate = ANALYSIS_SAMPLE_RATE,
): Float32Array {
  if (
    channels.length === 0 ||
    !Number.isFinite(sourceSampleRate) ||
    sourceSampleRate <= 0 ||
    !Number.isFinite(targetSampleRate) ||
    targetSampleRate <= 0
  ) {
    throw new RangeError('Resampling requires audio channels and valid sample rates.');
  }

  const sourceLength = channels[0]!.length;
  if (sourceLength === 0 || channels.some((channel) => channel.length !== sourceLength)) {
    throw new RangeError('Audio channels must have the same non-zero sample count.');
  }

  const mono = new Float32Array(sourceLength);
  for (const channel of channels) {
    for (let sample = 0; sample < sourceLength; sample += 1) {
      const value = channel[sample]!;
      if (Number.isFinite(value)) mono[sample] += value / channels.length;
    }
  }

  if (sourceSampleRate === targetSampleRate) return mono;

  const outputLength = Math.max(1, Math.round((sourceLength * targetSampleRate) / sourceSampleRate));
  const output = new Float32Array(outputLength);
  const ratio = sourceSampleRate / targetSampleRate;
  const cutoff = Math.min(1, targetSampleRate / sourceSampleRate) * 0.94;
  const radius = Math.min(256, Math.ceil(12 / cutoff));

  for (let outputIndex = 0; outputIndex < outputLength; outputIndex += 1) {
    const position = outputIndex * ratio;
    const first = Math.max(0, Math.floor(position) - radius + 1);
    const last = Math.min(sourceLength - 1, Math.floor(position) + radius);
    let weightedSum = 0;
    let weightSum = 0;

    for (let sourceIndex = first; sourceIndex <= last; sourceIndex += 1) {
      const distance = sourceIndex - position;
      const windowPosition = distance / radius;
      const argument = distance * cutoff;
      const sinc = argument === 0 ? 1 : Math.sin(Math.PI * argument) / (Math.PI * argument);
      const window = 0.5 + 0.5 * Math.cos(Math.PI * windowPosition);
      const weight = cutoff * sinc * window;
      weightedSum += mono[sourceIndex]! * weight;
      weightSum += weight;
    }

    const value = weightSum === 0 ? 0 : weightedSum / weightSum;
    output[outputIndex] = Number.isFinite(value) ? value : 0;
  }

  return output;
}

export function extractFeaturesFromSamples(
  samples: Float32Array,
  metadata: AudioFeatureMetadata,
  onProgress?: FeatureExtractionOptions['onProgress'],
): AudioFeatureResult {
  const startedAt = performance.now();
  onProgress?.({ stage: 'stft', progress: 10 });
  const stft = computeStft(samples, ANALYSIS_SAMPLE_RATE, {
    onFrameProgress: (completed, total) => {
      onProgress?.({
        stage: 'stft',
        progress: 10 + Math.round((completed / total) * 70),
      });
    },
  });

  return extractAudioFeaturesFromStft(stft, metadata, startedAt, onProgress);
}

export function extractAudioFeaturesFromStft(
  stft: StftResult,
  metadata: AudioFeatureMetadata,
  startedAt = performance.now(),
  onProgress?: FeatureExtractionOptions['onProgress'],
): AudioFeatureResult {
  onProgress?.({ stage: 'chroma', progress: 82 });
  const chroma = extractChroma(
    stft.spectrogram,
    stft.frameTimestamps.length,
    stft.frequencyBins,
  );

  onProgress?.({ stage: 'onsets', progress: 90 });
  const onsetResult = detectOnsets(
    stft.spectrogram,
    stft.frameTimestamps.length,
    stft.configuration.binCount,
    stft.frameTimestamps,
  );
  const rhythmicFeatures = summarizeRhythm(onsetResult.onsetTimestamps, metadata.durationSeconds);
  const processingDurationMs = Math.max(0, performance.now() - startedAt);

  onProgress?.({ stage: 'complete', progress: 100 });
  return {
    metadata,
    stftConfiguration: stft.configuration,
    frequencyBins: stft.frequencyBins,
    frameTimestamps: stft.frameTimestamps,
    spectrogram: stft.spectrogram,
    chroma,
    onsetStrength: onsetResult.onsetStrength,
    onsetTimestamps: onsetResult.onsetTimestamps,
    rhythmicFeatures,
    processingDurationMs,
    featureExtractionVersion: FEATURE_EXTRACTION_VERSION,
  };
}
