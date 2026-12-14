import type { FingerprintSet } from '../audio-fingerprinting/fingerprint-types';
import type { MathematicalAudioSignature } from './mathematical-signature-types';

export type ReferenceLibraryProcessingStatus =
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ReferenceLibraryTrackSummary {
  id: string;
  title: string;
  artistName: string | null;
  originalFilename: string;
  durationSeconds: number;
  sampleRate: number;
  fingerprintCount: number;
  fingerprintAlgorithmVersion: string | null;
  fingerprintHashFormat: string | null;
  dateAdded: number;
  processingStatus: ReferenceLibraryProcessingStatus;
  errorDetails: string | null;
}

export interface ReferenceLibraryTrack extends ReferenceLibraryTrackSummary {
  fingerprints: FingerprintSet | null;
}

export interface NewReferenceLibraryTrack {
  id: string;
  title: string;
  artistName: string | null;
  originalFilename: string;
  durationSeconds: number;
  sampleRate: number;
  dateAdded: number;
  sourceDigest: string;
}

export interface StoredFingerprintColumns {
  configuration: FingerprintSet['configuration'];
  metadata: FingerprintSet['metadata'];
  warnings: string[];
  peakFrequencyBins: Uint16Array;
  peakFrequencyHz: Float32Array;
  peakFrameIndices: Uint32Array;
  peakTimes: Float32Array;
  peakMagnitudes: Float32Array;
  peakNormalizedStrengths: Float32Array;
  recordAnchorPeakIndices: Uint32Array;
  recordTargetPeakIndices: Uint32Array;
  recordDeltaFrames: Uint16Array;
  hashes: Uint32Array;
}

export interface StoredReferenceLibraryTrack extends ReferenceLibraryTrackSummary {
  activeSourceDigest?: string;
  processingLeaseExpiresAt?: number;
  fingerprintColumns?: StoredFingerprintColumns;
  mathematicalSignature?: MathematicalAudioSignature;
}
