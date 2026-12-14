import type {
  AudioFeatureResult,
  StftConfiguration,
} from '../audio-features/feature-types';

export interface FingerprintConfiguration {
  peakFrequencyNeighborhoodBins: number;
  peakTimeNeighborhoodFrames: number;
  peakNoiseNeighborhoodBins: number;
  minimumPeakMagnitude: number;
  minimumPeakContrastRatio: number;
  minimumFramePeakRatio: number;
  minimumFrequencyHz: number;
  maximumFrequencyHz: number;
  minimumPeakSeparationFrames: number;
  minimumPeakSeparationBins: number;
  maximumPeaksPerFrame: number;
  maximumDetectedPeaks: number;
  minimumTargetDeltaFrames: number;
  maximumTargetDeltaFrames: number;
  minimumAnchorTargetFrequencyDistanceBins: number;
  maximumPairsPerAnchor: number;
  maximumFingerprints: number;
  minimumFingerprintsForEvidence: number;
  minimumDistinctHashesForEvidence: number;
  minimumMatchedPairsForEvidence: number;
  minimumEvidenceSpanSeconds: number;
  offsetBinFrames: number;
  offsetClusterToleranceFrames: number;
  maximumPairingsPerHash: number;
  maximumCandidatePairings: number;
  maximumOffsetClusters: number;
  maximumSegmentGapSeconds: number;
}

export interface FingerprintSourceMetadata {
  fileName?: string;
  durationSeconds: number;
  originalSampleRate: number;
  analysisSampleRate: number;
  channelCount: number;
}

export interface FingerprintSpectrogram {
  stftConfiguration: StftConfiguration;
  frequencyBins: Float32Array;
  frameTimestamps: Float32Array;
  spectrogram: Float32Array;
}

export interface DetectedSpectralPeak {
  frequencyBin: number;
  frequencyHz: number;
  frameIndex: number;
  timeSeconds: number;
  magnitude: number;
  normalizedStrength: number;
}

export interface FingerprintAnchorTargetPair {
  anchor: DetectedSpectralPeak;
  target: DetectedSpectralPeak;
  deltaFrames: number;
}

export interface FingerprintRecord extends FingerprintAnchorTargetPair {
  hash: number;
}

export interface FingerprintExtractionMetadata extends FingerprintSourceMetadata {
  stftConfiguration: StftConfiguration;
  frameCount: number;
  peakCount: number;
  fingerprintCount: number;
  processingDurationMs: number;
}

export interface FingerprintSet {
  algorithmVersion: string;
  hashFormat: string;
  configuration: FingerprintConfiguration;
  metadata: FingerprintExtractionMetadata;
  peaks: DetectedSpectralPeak[];
  records: FingerprintRecord[];
  warnings: string[];
}

export interface FingerprintProgress {
  stage: 'resampling' | 'stft' | 'peak-detection' | 'pairing' | 'matching' | 'complete';
  progress: number;
}

export interface FingerprintOperationOptions {
  signal?: AbortSignal;
  onProgress?: (progress: FingerprintProgress) => void;
}

export type FingerprintMatchOutcome =
  | 'supported-match'
  | 'no-alignment'
  | 'inconclusive';

export type FingerprintEvidenceLevel = 'supported' | 'limited' | 'insufficient';

export interface MatchedTimeSegment {
  queryStartSeconds: number;
  queryEndSeconds: number;
  referenceStartSeconds: number;
  referenceEndSeconds: number;
  estimatedOffsetSeconds: number;
  matchedFingerprintPairs: number;
  distinctHashes: number;
  distinctQueryFingerprints: number;
  totalQueryFingerprints: number;
  distinctReferenceFingerprints: number;
  weightedEvidence: number;
  meetsSupportRequirements: boolean;
}

export interface FingerprintLocalMatchConfiguration {
  windowDurationSeconds: number;
  overlapRatio: number;
  maximumSegments: number;
}

export interface FingerprintOffsetCluster {
  estimatedOffsetSeconds: number;
  matchedFingerprintPairs: number;
  distinctHashes: number;
  distinctQueryFingerprints: number;
  distinctReferenceFingerprints: number;
  weightedEvidence: number;
  matchedSegments: MatchedTimeSegment[];
}

export interface FingerprintMatchResult {
  outcome: FingerprintMatchOutcome;
  queryFingerprintCount: number;
  referenceFingerprintCount: number;
  matchingHashCount: number;
  candidatePairsEvaluated: number;
  strongestOffsetCluster: FingerprintOffsetCluster | null;
  offsetClusters: FingerprintOffsetCluster[];
  strongestLocalSegment: MatchedTimeSegment | null;
  estimatedTimeOffsetSeconds: number | null;
  matchedSegments: MatchedTimeSegment[];
  evidence: {
    level: FingerprintEvidenceLevel;
    distinctHashes: number;
    matchedFingerprintPairs: number;
    distinctQueryFingerprints: number;
    distinctReferenceFingerprints: number;
    queryCoverage: number;
    referenceCoverage: number;
    reason: string | null;
  };
  processingDurationMs: number;
  algorithmVersion: string;
  warnings: string[];
}

export interface FingerprintWorkerRequest {
  type: 'extract';
  channels: Float32Array[];
  sampleRate: number;
  durationSeconds: number;
  fileName?: string;
  configuration: FingerprintConfiguration;
}

export interface FingerprintMatchWorkerRequest {
  type: 'match';
  query: FingerprintSet;
  reference: FingerprintSet;
  localMatchConfiguration: FingerprintLocalMatchConfiguration;
}

export interface FingerprintMatchSessionStartRequest {
  type: 'start-match-session';
  query: FingerprintSet;
  localMatchConfiguration: FingerprintLocalMatchConfiguration;
}

export interface FingerprintMatchReferenceRequest {
  type: 'match-reference';
  requestId: number;
  reference: FingerprintSet;
}

export interface FingerprintAnalysisWorkerRequest
  extends Omit<FingerprintWorkerRequest, 'type'> {
  type: 'analyze';
  waveformPeaks: Float32Array;
}

export interface FingerprintAudioAnalysis {
  fingerprints: FingerprintSet;
  features: AudioFeatureResult;
  waveformPeaks: Float32Array;
}

export type FingerprintWorkerMessage =
  | FingerprintWorkerRequest
  | FingerprintAnalysisWorkerRequest
  | FingerprintMatchWorkerRequest
  | FingerprintMatchSessionStartRequest
  | FingerprintMatchReferenceRequest;

export type FingerprintWorkerResponse =
  | { type: 'progress'; progress: FingerprintProgress }
  | { type: 'extracted'; result: FingerprintSet }
  | { type: 'analyzed'; result: FingerprintAudioAnalysis }
  | { type: 'matched'; result: FingerprintMatchResult }
  | { type: 'match-session-ready' }
  | { type: 'matched-reference'; requestId: number; result: FingerprintMatchResult }
  | { type: 'match-reference-error'; requestId: number; message: string }
  | { type: 'error'; message: string };
