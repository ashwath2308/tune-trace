import type {
  FingerprintMatchOutcome,
  FingerprintMatchResult,
} from '../audio-fingerprinting/fingerprint-types';
import type { ReferenceLibraryTrackSummary } from './reference-library-types';

export type ReferenceComparisonOutcome = FingerprintMatchOutcome | 'error';

export interface ReferenceTrackComparison {
  reference: ReferenceLibraryTrackSummary;
  outcome: ReferenceComparisonOutcome;
  match: FingerprintMatchResult | null;
  error: string | null;
}

export interface ReferenceComparisonProgress {
  eligibleReferenceCount: number;
  skippedReferenceCount: number;
  checkedReferenceCount: number;
  currentReferenceTitle: string | null;
}

export type ReferenceComparisonStatus =
  | 'running'
  | 'completed'
  | 'cancelled'
  | 'failed';

export interface ReferenceComparisonQuery {
  fingerprintTrackId: string;
  fileName: string;
  durationSeconds: number;
  sampleRate: number;
  fingerprintCount: number;
}

export interface ReferenceComparisonSession extends ReferenceComparisonProgress {
  status: ReferenceComparisonStatus;
  query: ReferenceComparisonQuery | null;
  results: ReferenceTrackComparison[];
  error: string | null;
}
