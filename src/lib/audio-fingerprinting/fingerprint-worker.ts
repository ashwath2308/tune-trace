/// <reference lib="webworker" />

import { ANALYSIS_SAMPLE_RATE } from '../audio-features/feature-types';
import {
  extractAudioFeaturesFromStft,
  resampleToMono,
} from '../audio-features/feature-processing';
import { computeStft } from '../audio-features/stft';
import { matchFingerprintSets } from './fingerprint-matching';
import { extractFingerprintsFromSpectrogram } from './fingerprint-extraction';
import type {
  FingerprintLocalMatchConfiguration,
  FingerprintSet,
  FingerprintWorkerMessage,
  FingerprintWorkerResponse,
} from './fingerprint-types';

const workerScope = self as DedicatedWorkerGlobalScope;
let sessionQuery: FingerprintSet | null = null;
let sessionLocalConfiguration: FingerprintLocalMatchConfiguration | null = null;

workerScope.addEventListener('message', (event: MessageEvent<FingerprintWorkerMessage>) => {
  try {
    const request = event.data;
    if (request.type === 'start-match-session') {
      sessionQuery = request.query;
      sessionLocalConfiguration = request.localMatchConfiguration;
      workerScope.postMessage({
        type: 'match-session-ready',
      } satisfies FingerprintWorkerResponse);
      return;
    }
    if (request.type === 'match-reference') {
      if (!sessionQuery || !sessionLocalConfiguration) {
        workerScope.postMessage({
          type: 'match-reference-error',
          requestId: request.requestId,
          message: 'Fingerprint matching session was not initialized.',
        } satisfies FingerprintWorkerResponse);
        return;
      }
      try {
        const result = matchFingerprintSets(
          sessionQuery,
          request.reference,
          sessionLocalConfiguration,
        );
        workerScope.postMessage({
          type: 'matched-reference',
          requestId: request.requestId,
          result,
        } satisfies FingerprintWorkerResponse);
      } catch (error) {
        workerScope.postMessage({
          type: 'match-reference-error',
          requestId: request.requestId,
          message:
            error instanceof Error
              ? error.message
              : 'Fingerprint matching failed for this reference.',
        } satisfies FingerprintWorkerResponse);
      }
      return;
    }
    if (request.type === 'match') {
      workerScope.postMessage({
        type: 'matched',
        result: matchFingerprintSets(
          request.query,
          request.reference,
          request.localMatchConfiguration,
        ),
      } satisfies FingerprintWorkerResponse);
      return;
    }

    const startedAt = performance.now();
    const sendProgress = (
      progress: Extract<FingerprintWorkerResponse, { type: 'progress' }>['progress'],
    ) => workerScope.postMessage({ type: 'progress', progress } satisfies FingerprintWorkerResponse);
    const sendFingerprintProgress = (
      progress: Extract<FingerprintWorkerResponse, { type: 'progress' }>['progress'],
    ) => {
      if (request.type === 'analyze' && progress.stage === 'complete') return;
      if (request.type === 'analyze' && progress.stage === 'peak-detection') {
        sendProgress({ ...progress, progress: 48 });
        return;
      }
      sendProgress(progress);
    };
    sendProgress({ stage: 'resampling', progress: 2 });
    const samples = resampleToMono(
      request.channels,
      request.sampleRate,
      ANALYSIS_SAMPLE_RATE,
    );
    const stft = computeStft(samples, ANALYSIS_SAMPLE_RATE, {
      onFrameProgress: (completed, total) => {
        sendProgress({
          stage: 'stft',
          progress: 5 + Math.round((completed / total) * 40),
        });
      },
    });
    const features =
      request.type === 'analyze'
        ? extractAudioFeaturesFromStft(
            stft,
            {
              fileName: request.fileName,
              durationSeconds: request.durationSeconds,
              originalSampleRate: request.sampleRate,
              analysisSampleRate: ANALYSIS_SAMPLE_RATE,
              channelCount: request.channels.length,
              sampleCount: samples.length,
            },
            startedAt,
          )
        : null;
    const result = extractFingerprintsFromSpectrogram(
      {
        stftConfiguration: stft.configuration,
        frequencyBins: stft.frequencyBins,
        frameTimestamps: stft.frameTimestamps,
        spectrogram: stft.spectrogram,
      },
      {
        fileName: request.fileName,
        durationSeconds: request.durationSeconds,
        originalSampleRate: request.sampleRate,
        analysisSampleRate: ANALYSIS_SAMPLE_RATE,
        channelCount: request.channels.length,
      },
      request.configuration,
      sendFingerprintProgress,
    );
    result.metadata.processingDurationMs = Math.max(0, performance.now() - startedAt);

    if (request.type === 'analyze' && features) {
      sendProgress({ stage: 'complete', progress: 100 });
      workerScope.postMessage(
        {
          type: 'analyzed',
          result: {
            fingerprints: result,
            features,
            waveformPeaks: request.waveformPeaks,
          },
        } satisfies FingerprintWorkerResponse,
        [
          features.frequencyBins.buffer,
          features.frameTimestamps.buffer,
          features.spectrogram.buffer,
          features.chroma.buffer,
          features.onsetStrength.buffer,
          features.onsetTimestamps.buffer,
          request.waveformPeaks.buffer,
        ],
      );
      return;
    }

    workerScope.postMessage({
      type: 'extracted',
      result,
    } satisfies FingerprintWorkerResponse);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Audio fingerprint processing failed.';
    workerScope.postMessage({ type: 'error', message } satisfies FingerprintWorkerResponse);
  }
});
