export const FEATURE_EXTRACTION_VERSION = '1.0.0';
export const ANALYSIS_SAMPLE_RATE = 22_050;
export const FFT_SIZE = 2_048;
export const HOP_SIZE = 512;

export interface StftConfiguration {
  sampleRate: number;
  fftSize: number;
  hopSize: number;
  binCount: number;
}

export interface AudioFeatureMetadata {
  fileName?: string;
  durationSeconds: number;
  originalSampleRate: number;
  analysisSampleRate: number;
  channelCount: number;
  sampleCount: number;
}

export interface RhythmicFeatures {
  onsetCount: number;
  onsetDensityPerMinute: number;
  medianInterOnsetIntervalSeconds: number | null;
}

export interface AudioFeatureResult {
  metadata: AudioFeatureMetadata;
  stftConfiguration: StftConfiguration;
  frequencyBins: Float32Array;
  frameTimestamps: Float32Array;
  /** Frame-major magnitude data: frame * binCount + frequency bin. */
  spectrogram: Float32Array;
  /** Frame-major normalized pitch-class energy, ordered C through B. */
  chroma: Float32Array;
  /** Normalized positive spectral flux, one value per STFT frame. */
  onsetStrength: Float32Array;
  onsetTimestamps: Float32Array;
  rhythmicFeatures: RhythmicFeatures;
  processingDurationMs: number;
  featureExtractionVersion: string;
}

export interface FeatureExtractionProgress {
  stage: 'resampling' | 'stft' | 'chroma' | 'onsets' | 'complete';
  progress: number;
}

export interface FeatureExtractionOptions {
  signal?: AbortSignal;
  fileName?: string;
  onProgress?: (progress: FeatureExtractionProgress) => void;
}

export interface FeatureWorkerRequest {
  channels: Float32Array[];
  sampleRate: number;
  durationSeconds: number;
  fileName?: string;
}

export type FeatureWorkerResponse =
  | { type: 'progress'; progress: FeatureExtractionProgress }
  | { type: 'result'; result: AudioFeatureResult }
  | { type: 'error'; message: string };
