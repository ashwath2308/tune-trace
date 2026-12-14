import type {
  FingerprintProgress,
  FingerprintSet,
} from '../lib/audio-fingerprinting/fingerprint-types';

export interface AudioMetadata {
  fileName: string;
  fileSizeBytes: number;
  duration: number;
  sampleRate: number;
  numberOfChannels: number;
  mimeType: string;
}

export interface UploadedAudioTrack {
  id: string;
  objectUrl: string;
  metadata: AudioMetadata;
  audioBuffer: AudioBuffer;
  peaks: number[];
  isSilent: boolean;
}

export type FingerprintTrackStatus =
  | 'running'
  | 'completed'
  | 'cancelled'
  | 'failed';

export interface FingerprintTrackState {
  id: string;
  sourceTrackId: string;
  fileName: string;
  durationSeconds: number;
  sampleRate: number;
  fingerprintCount: number | null;
  fingerprints: FingerprintSet | null;
  processingStatus: FingerprintTrackStatus;
  progress: FingerprintProgress | null;
  error: string | null;
}

export interface ReferenceTrack {
  id: string;
  name: string;
  duration: number;
  objectUrl?: string;
}
