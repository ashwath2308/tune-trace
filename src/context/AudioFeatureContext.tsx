import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAudioUpload } from '../hooks/useAudioUpload';
import { extractAudioFeatures } from '../lib/audio-features/extract-features';
import { extractAudioFingerprints } from '../lib/audio-fingerprinting/fingerprint-client';
import { compareFingerprintToLibrary } from '../lib/reference-library/compare-fingerprint-to-library';
import type {
  ReferenceComparisonProgress,
  ReferenceComparisonSession,
  ReferenceTrackComparison,
} from '../lib/reference-library/reference-comparison-types';
import type {
  AudioFeatureResult,
  FeatureExtractionProgress,
} from '../lib/audio-features/feature-types';
import type { FingerprintTrackState } from '../types/audio.types';

export type FeatureExtractionStatus =
  | 'idle'
  | 'running'
  | 'completed'
  | 'cancelled'
  | 'failed';

interface AudioFeatureContextValue {
  track: ReturnType<typeof useAudioUpload>['track'];
  isDecoding: boolean;
  uploadError: string | null;
  loadFile: ReturnType<typeof useAudioUpload>['loadFile'];
  removeTrack: () => void;
  clearUploadError: () => void;
  features: AudioFeatureResult | null;
  extractionStatus: FeatureExtractionStatus;
  extractionProgress: FeatureExtractionProgress | null;
  extractionError: string | null;
  fingerprintTracks: FingerprintTrackState[];
  referenceComparison: ReferenceComparisonSession | null;
  startExtraction: () => Promise<void>;
  cancelExtraction: () => void;
  cancelFingerprintExtraction: (trackId: string) => void;
  removeFingerprintTrack: (trackId: string) => void;
  compareFingerprintsToLibrary: (trackId: string) => Promise<void>;
  cancelReferenceComparison: () => void;
}

const AudioFeatureContext = createContext<AudioFeatureContextValue | null>(null);

export function AudioFeatureProvider({ children }: { children: ReactNode }) {
  const upload = useAudioUpload();
  const [features, setFeatures] = useState<AudioFeatureResult | null>(null);
  const [featureTrackId, setFeatureTrackId] = useState<string | null>(null);
  const [extractionStatus, setExtractionStatus] = useState<FeatureExtractionStatus>('idle');
  const [extractionProgress, setExtractionProgress] =
    useState<FeatureExtractionProgress | null>(null);
  const [extractionError, setExtractionError] = useState<string | null>(null);
  const [fingerprintTracks, setFingerprintTracks] = useState<FingerprintTrackState[]>([]);
  const [referenceComparison, setReferenceComparison] =
    useState<ReferenceComparisonSession | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const jobIdRef = useRef(0);
  const fingerprintControllerRef = useRef<AbortController | null>(null);
  const fingerprintJobIdRef = useRef(0);
  const activeFingerprintTrackIdRef = useRef<string | null>(null);
  const nextFingerprintTrackIdRef = useRef(0);
  const comparisonControllerRef = useRef<AbortController | null>(null);
  const comparisonJobIdRef = useRef(0);
  const activeComparisonFingerprintTrackIdRef = useRef<string | null>(null);

  useEffect(() => {
    comparisonJobIdRef.current += 1;
    comparisonControllerRef.current?.abort();
    comparisonControllerRef.current = null;
    activeComparisonFingerprintTrackIdRef.current = null;
    setReferenceComparison(null);
    controllerRef.current?.abort();
    controllerRef.current = null;
    jobIdRef.current += 1;
    setFeatures(null);
    setFeatureTrackId(null);
    setExtractionStatus('idle');
    setExtractionProgress(null);
    setExtractionError(null);

    return () => {
      comparisonJobIdRef.current += 1;
      comparisonControllerRef.current?.abort();
      comparisonControllerRef.current = null;
      activeComparisonFingerprintTrackIdRef.current = null;
      jobIdRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [upload.track]);

  useEffect(() => {
    const track = upload.track;
    if (!track) return;

    const controller = new AbortController();
    const jobId = ++fingerprintJobIdRef.current;
    const fingerprintTrackId =
      `${track.id}-fingerprint-${++nextFingerprintTrackIdRef.current}`;
    fingerprintControllerRef.current = controller;
    activeFingerprintTrackIdRef.current = fingerprintTrackId;
    setFingerprintTracks((currentTracks) => [
      ...currentTracks,
      {
        id: fingerprintTrackId,
        sourceTrackId: track.id,
        fileName: track.metadata.fileName,
        durationSeconds: track.metadata.duration,
        sampleRate: track.metadata.sampleRate,
        fingerprintCount: null,
        fingerprints: null,
        processingStatus: 'running',
        progress: { stage: 'resampling', progress: 0 },
        error: null,
      },
    ]);

    const updateCurrentFingerprintTrack = (
      update: Partial<FingerprintTrackState>,
    ) => {
      setFingerprintTracks((currentTracks) =>
        currentTracks.map((fingerprintTrack) =>
          fingerprintTrack.id === fingerprintTrackId
            ? { ...fingerprintTrack, ...update }
            : fingerprintTrack,
        ),
      );
    };

    void extractAudioFingerprints(track.audioBuffer, {
      signal: controller.signal,
      fileName: track.metadata.fileName,
      onProgress: (progress) => {
        if (jobId === fingerprintJobIdRef.current) {
          updateCurrentFingerprintTrack({ progress });
        }
      },
    })
      .then((fingerprints) => {
        if (jobId !== fingerprintJobIdRef.current) return;
        updateCurrentFingerprintTrack({
          fingerprintCount: fingerprints.records.length,
          fingerprints,
          processingStatus: 'completed',
          progress: { stage: 'complete', progress: 100 },
        });
      })
      .catch((error: unknown) => {
        if (jobId !== fingerprintJobIdRef.current) return;
        const cancelled =
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === 'AbortError');
        updateCurrentFingerprintTrack({
          processingStatus: cancelled ? 'cancelled' : 'failed',
          progress: null,
          error: cancelled
            ? null
            : error instanceof Error
              ? error.message
              : 'Fingerprint extraction failed.',
        });
      })
      .finally(() => {
        if (jobId === fingerprintJobIdRef.current) {
          fingerprintControllerRef.current = null;
          activeFingerprintTrackIdRef.current = null;
        }
      });

    return () => {
      if (fingerprintControllerRef.current !== controller) return;
      controller.abort();
      fingerprintControllerRef.current = null;
      activeFingerprintTrackIdRef.current = null;
      fingerprintJobIdRef.current += 1;
      updateCurrentFingerprintTrack({
        processingStatus: 'cancelled',
        progress: null,
      });
    };
  }, [upload.track]);

  const startExtraction = useCallback(async () => {
    if (!upload.track || extractionStatus === 'running') return;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const jobId = ++jobIdRef.current;
    setFeatures(null);
    setFeatureTrackId(null);
    setExtractionStatus('running');
    setExtractionProgress({ stage: 'resampling', progress: 0 });
    setExtractionError(null);

    try {
      const result = await extractAudioFeatures(upload.track.audioBuffer, {
        signal: controller.signal,
        fileName: upload.track.metadata.fileName,
        onProgress: setExtractionProgress,
      });
      if (jobId !== jobIdRef.current) return;
      setFeatures(result);
      setFeatureTrackId(upload.track.id);
      setExtractionProgress({ stage: 'complete', progress: 100 });
      setExtractionStatus('completed');
    } catch (error) {
      if (jobId !== jobIdRef.current) return;
      if (controller.signal.aborted) {
        setExtractionStatus('cancelled');
      } else {
        setExtractionStatus('failed');
        setExtractionError(
          error instanceof Error ? error.message : 'Audio feature extraction failed.',
        );
      }
    } finally {
      if (jobId === jobIdRef.current) controllerRef.current = null;
    }
  }, [extractionStatus, upload.track]);

  const cancelExtraction = useCallback(() => {
    if (!controllerRef.current) return;
    jobIdRef.current += 1;
    controllerRef.current.abort();
    controllerRef.current = null;
    setExtractionStatus('cancelled');
    setExtractionProgress(null);
  }, []);

  const cancelFingerprintExtraction = useCallback((trackId: string) => {
    if (
      activeFingerprintTrackIdRef.current !== trackId ||
      !fingerprintControllerRef.current
    ) {
      return;
    }

    fingerprintJobIdRef.current += 1;
    fingerprintControllerRef.current.abort();
    fingerprintControllerRef.current = null;
    activeFingerprintTrackIdRef.current = null;
    setFingerprintTracks((currentTracks) =>
      currentTracks.map((fingerprintTrack) =>
        fingerprintTrack.id === trackId
          ? {
              ...fingerprintTrack,
              processingStatus: 'cancelled',
              progress: null,
            }
          : fingerprintTrack,
      ),
    );
  }, []);

  const removeFingerprintTrack = useCallback((trackId: string) => {
    if (activeFingerprintTrackIdRef.current === trackId) {
      fingerprintControllerRef.current?.abort();
      fingerprintControllerRef.current = null;
      activeFingerprintTrackIdRef.current = null;
      fingerprintJobIdRef.current += 1;
    }
    if (activeComparisonFingerprintTrackIdRef.current === trackId) {
      comparisonControllerRef.current?.abort();
      comparisonControllerRef.current = null;
      activeComparisonFingerprintTrackIdRef.current = null;
      comparisonJobIdRef.current += 1;
      setReferenceComparison(null);
    }
    setFingerprintTracks((currentTracks) =>
      currentTracks.filter((fingerprintTrack) => fingerprintTrack.id !== trackId),
    );
  }, []);

  const compareFingerprintsToLibrary = useCallback(
    async (trackId: string) => {
      const fingerprintTrack = fingerprintTracks.find(
        (candidate) => candidate.id === trackId,
      );
      const sourceTrack = upload.track;
      if (
        !fingerprintTrack ||
        !sourceTrack ||
        fingerprintTrack.sourceTrackId !== sourceTrack.id ||
        fingerprintTrack.processingStatus !== 'completed' ||
        !fingerprintTrack.fingerprints
      ) {
        setReferenceComparison({
          status: 'failed',
          query: null,
          eligibleReferenceCount: 0,
          skippedReferenceCount: 0,
          checkedReferenceCount: 0,
          currentReferenceTitle: null,
          results: [],
          error: 'Wait for fingerprint extraction to finish before comparing this track.',
        });
        return;
      }

      comparisonControllerRef.current?.abort();
      const controller = new AbortController();
      const jobId = ++comparisonJobIdRef.current;
      comparisonControllerRef.current = controller;
      activeComparisonFingerprintTrackIdRef.current = fingerprintTrack.id;
      const query = {
        fingerprintTrackId: fingerprintTrack.id,
        fileName: fingerprintTrack.fileName,
        durationSeconds: fingerprintTrack.durationSeconds,
        sampleRate: fingerprintTrack.sampleRate,
        fingerprintCount: fingerprintTrack.fingerprints.records.length,
      };
      setReferenceComparison({
        status: 'running',
        query,
        eligibleReferenceCount: 0,
        skippedReferenceCount: 0,
        checkedReferenceCount: 0,
        currentReferenceTitle: null,
        results: [],
        error: null,
      });

      const updateProgress = (progress: ReferenceComparisonProgress) => {
        if (jobId !== comparisonJobIdRef.current) return;
        setReferenceComparison((current) =>
          current?.query?.fingerprintTrackId === fingerprintTrack.id
            ? { ...current, ...progress }
            : current,
        );
      };
      const appendResult = (result: ReferenceTrackComparison) => {
        if (jobId !== comparisonJobIdRef.current) return;
        setReferenceComparison((current) =>
          current?.query?.fingerprintTrackId === fingerprintTrack.id
            ? { ...current, results: [...current.results, result] }
            : current,
        );
      };

      try {
        const batch = await compareFingerprintToLibrary(
          fingerprintTrack.fingerprints,
          {
            signal: controller.signal,
            onProgress: updateProgress,
            onResult: appendResult,
          },
        );
        if (jobId !== comparisonJobIdRef.current) return;
        setReferenceComparison((current) =>
          current?.query?.fingerprintTrackId === fingerprintTrack.id
            ? {
                ...current,
                status: 'completed',
                eligibleReferenceCount: batch.eligibleReferenceCount,
                skippedReferenceCount: batch.skippedReferenceCount,
                checkedReferenceCount: batch.results.length,
                currentReferenceTitle: null,
              }
            : current,
        );
      } catch (error) {
        if (jobId !== comparisonJobIdRef.current) return;
        const cancelled =
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === 'AbortError');
        setReferenceComparison((current) =>
          current?.query?.fingerprintTrackId === fingerprintTrack.id
            ? {
                ...current,
                status: cancelled ? 'cancelled' : 'failed',
                currentReferenceTitle: null,
                error: cancelled
                  ? null
                  : error instanceof Error
                    ? error.message
                    : 'Reference comparison failed.',
              }
            : current,
        );
      } finally {
        if (jobId === comparisonJobIdRef.current) {
          comparisonControllerRef.current = null;
          activeComparisonFingerprintTrackIdRef.current = null;
        }
      }
    },
    [fingerprintTracks, upload.track],
  );

  const cancelReferenceComparison = useCallback(() => {
    comparisonControllerRef.current?.abort();
  }, []);

  const removeTrack = useCallback(() => {
    cancelExtraction();
    const sourceTrackId = upload.track?.id;
    if (sourceTrackId) {
      const activeFingerprintTrackId = activeFingerprintTrackIdRef.current;
      if (activeFingerprintTrackId) {
        cancelFingerprintExtraction(activeFingerprintTrackId);
      }
      setFingerprintTracks((currentTracks) =>
        currentTracks.filter(
          (fingerprintTrack) => fingerprintTrack.sourceTrackId !== sourceTrackId,
        ),
      );
    }
    upload.removeTrack();
  }, [
    cancelExtraction,
    cancelFingerprintExtraction,
    upload.removeTrack,
    upload.track,
  ]);

  const value: AudioFeatureContextValue = {
    track: upload.track,
    isDecoding: upload.isDecoding,
    uploadError: upload.errorMsg,
    loadFile: upload.loadFile,
    removeTrack,
    clearUploadError: upload.clearError,
    features: featureTrackId === upload.track?.id ? features : null,
    extractionStatus,
    extractionProgress,
    extractionError,
    fingerprintTracks,
    referenceComparison,
    startExtraction,
    cancelExtraction,
    cancelFingerprintExtraction,
    removeFingerprintTrack,
    compareFingerprintsToLibrary,
    cancelReferenceComparison,
  };

  return <AudioFeatureContext.Provider value={value}>{children}</AudioFeatureContext.Provider>;
}

export function useAudioFeatures(): AudioFeatureContextValue {
  const context = useContext(AudioFeatureContext);
  if (!context) {
    throw new Error('useAudioFeatures must be used within an AudioFeatureProvider.');
  }
  return context;
}
