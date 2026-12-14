/// <reference lib="webworker" />

import {
  ANALYSIS_SAMPLE_RATE,
  type AudioFeatureMetadata,
  type FeatureWorkerRequest,
  type FeatureWorkerResponse,
} from './feature-types';
import { extractFeaturesFromSamples, resampleToMono } from './feature-processing';

const workerScope = self as DedicatedWorkerGlobalScope;

workerScope.addEventListener('message', (event: MessageEvent<FeatureWorkerRequest>) => {
  try {
    const request = event.data;
    const startedAt = performance.now();
    const sendProgress = (progress: Extract<FeatureWorkerResponse, { type: 'progress' }>['progress']) => {
      workerScope.postMessage({ type: 'progress', progress } satisfies FeatureWorkerResponse);
    };
    sendProgress({ stage: 'resampling', progress: 2 });
    const samples = resampleToMono(request.channels, request.sampleRate, ANALYSIS_SAMPLE_RATE);
    const metadata: AudioFeatureMetadata = {
      fileName: request.fileName,
      durationSeconds: request.durationSeconds,
      originalSampleRate: request.sampleRate,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: request.channels.length,
      sampleCount: samples.length,
    };
    const result = extractFeaturesFromSamples(samples, metadata, sendProgress);
    result.processingDurationMs = Math.max(0, performance.now() - startedAt);
    const transferables = [
      result.frequencyBins.buffer,
      result.frameTimestamps.buffer,
      result.spectrogram.buffer,
      result.chroma.buffer,
      result.onsetStrength.buffer,
      result.onsetTimestamps.buffer,
    ];
    workerScope.postMessage(
      { type: 'result', result } satisfies FeatureWorkerResponse,
      transferables,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Audio feature extraction failed.';
    workerScope.postMessage({ type: 'error', message } satisfies FeatureWorkerResponse);
  }
});
