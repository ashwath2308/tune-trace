import type { AudioFeatureResult } from '../audio-features/feature-types';
import type { MathematicalComparisonFeatures } from '../audio-features/mathematical-comparison';
import type {
  DetectedSpectralPeak,
  FingerprintConfiguration,
} from '../audio-fingerprinting/fingerprint-types';

export interface MathematicalAudioSignature {
  trackId: string;
  analysisVersion: string;
  processedAt: number;
  samplingRateHz: number;
  fftSize: number;
  hopSize: number;
  windowFunction: 'hann';
  waveformPeakEnvelope: Float32Array;
  features: AudioFeatureResult;
  fingerprintAlgorithmVersion: string;
  fingerprintHashFormat: string;
  fingerprintCount: number;
  fingerprintPeakCount: number;
  fingerprintConfiguration: FingerprintConfiguration;
}

export interface MathematicalSignatureDetails {
  signature: MathematicalAudioSignature | null;
  fingerprintPeakCount: number;
  fingerprintConfiguration: FingerprintConfiguration | null;
  spectralPeakPreview: DetectedSpectralPeak[];
  fingerprintHashPreview: Uint32Array;
}

export interface StoredMathematicalComparisonFeatures
  extends MathematicalComparisonFeatures {
  trackId: string;
  comparisonVersion: string;
}
