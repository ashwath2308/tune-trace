import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANALYSIS_SAMPLE_RATE } from '../../audio-features/feature-types';
import { resolveFingerprintConfiguration } from '../fingerprint-config';
import {
  analyzeAudioWithFingerprints,
  createFingerprintMatchSession,
  extractAudioFingerprints,
  matchAudioFingerprints,
} from '../fingerprint-client';
import type {
  FingerprintAudioAnalysis,
  FingerprintMatchResult,
  FingerprintSet,
  FingerprintWorkerMessage,
  FingerprintWorkerResponse,
} from '../fingerprint-types';

type WorkerListener = (event: MessageEvent | ErrorEvent) => void;

class TestWorker {
  static instances: TestWorker[] = [];

  readonly terminate = vi.fn();
  request: FingerprintWorkerMessage | null = null;
  transferables: Transferable[] = [];
  private readonly listeners = new Map<string, WorkerListener[]>();

  constructor(
    readonly script: string | URL,
    readonly options?: WorkerOptions,
  ) {
    TestWorker.instances.push(this);
  }

  addEventListener(type: string, listener: WorkerListener): void {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: WorkerListener): void {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((registered) => registered !== listener),
    );
  }

  postMessage(
    request: FingerprintWorkerMessage,
    transferables: Transferable[] = [],
  ): void {
    this.request = request;
    this.transferables = transferables;
  }

  emitMessage(response: FingerprintWorkerResponse): void {
    for (const listener of this.listeners.get('message') ?? []) {
      listener({ data: response } as MessageEvent);
    }
  }

  emitError(message: string): void {
    for (const listener of this.listeners.get('error') ?? []) {
      listener({ message } as ErrorEvent);
    }
  }
}

function createAudioBuffer(): AudioBuffer {
  const channel = Float32Array.from([0.1, -0.1, 0.2, -0.2]);
  return {
    sampleRate: ANALYSIS_SAMPLE_RATE,
    numberOfChannels: 1,
    length: channel.length,
    duration: channel.length / ANALYSIS_SAMPLE_RATE,
    getChannelData: () => channel,
  } as unknown as AudioBuffer;
}

function createFingerprintSet(): FingerprintSet {
  const stftConfiguration = {
    sampleRate: ANALYSIS_SAMPLE_RATE,
    fftSize: 2_048,
    hopSize: 512,
    binCount: 1_025,
  };
  return {
    algorithmVersion: '1.2.0',
    hashFormat: 'packed-u32-11-11-10-v1',
    configuration: resolveFingerprintConfiguration(),
    metadata: {
      durationSeconds: 1,
      originalSampleRate: ANALYSIS_SAMPLE_RATE,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: 1,
      stftConfiguration,
      frameCount: 1,
      peakCount: 0,
      fingerprintCount: 0,
      processingDurationMs: 1,
    },
    peaks: [],
    records: [],
    warnings: [],
  };
}

function createFingerprintAudioAnalysis(): FingerprintAudioAnalysis {
  return {
    fingerprints: createFingerprintSet(),
    waveformPeaks: Float32Array.from([0.25, 0.75]),
    features: {
      metadata: {
        durationSeconds: 1,
        originalSampleRate: ANALYSIS_SAMPLE_RATE,
        analysisSampleRate: ANALYSIS_SAMPLE_RATE,
        channelCount: 1,
        sampleCount: ANALYSIS_SAMPLE_RATE,
      },
      stftConfiguration: {
        sampleRate: ANALYSIS_SAMPLE_RATE,
        fftSize: 2,
        hopSize: 1,
        binCount: 2,
      },
      frequencyBins: Float32Array.from([0, ANALYSIS_SAMPLE_RATE / 2]),
      frameTimestamps: Float32Array.from([0.5]),
      spectrogram: Float32Array.from([0, 1]),
      chroma: new Float32Array(12),
      onsetStrength: new Float32Array(1),
      onsetTimestamps: new Float32Array(),
      rhythmicFeatures: {
        onsetCount: 0,
        onsetDensityPerMinute: 0,
        medianInterOnsetIntervalSeconds: null,
      },
      processingDurationMs: 1,
      featureExtractionVersion: '1.0.0',
    },
  };
}

function createMatchResult(): FingerprintMatchResult {
  return {
    outcome: 'no-alignment',
    queryFingerprintCount: 30,
    referenceFingerprintCount: 30,
    matchingHashCount: 0,
    candidatePairsEvaluated: 0,
    strongestOffsetCluster: null,
    offsetClusters: [],
    strongestLocalSegment: null,
    estimatedTimeOffsetSeconds: null,
    matchedSegments: [],
    evidence: {
      level: 'insufficient',
      distinctHashes: 0,
      matchedFingerprintPairs: 0,
      distinctQueryFingerprints: 0,
      distinctReferenceFingerprints: 0,
      queryCoverage: 0,
      referenceCoverage: 0,
      reason: 'No shared fingerprints were found.',
    },
    processingDurationMs: 1,
    algorithmVersion: '1.2.0',
    warnings: [],
  };
}

describe('fingerprint worker client', () => {
  beforeEach(() => {
    TestWorker.instances = [];
    vi.stubGlobal('Worker', TestWorker);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('copies and transfers decoded channels, reports progress, and returns worker output', async () => {
    const audioBuffer = createAudioBuffer();
    const progress = vi.fn();
    const result = createFingerprintSet();
    const extraction = extractAudioFingerprints(audioBuffer, { onProgress: progress });
    const worker = TestWorker.instances[0]!;
    const request = worker.request;

    expect(request?.type).toBe('extract');
    if (request?.type !== 'extract') throw new Error('Expected an extraction request.');
    expect(request.channels[0]!.buffer).not.toBe(audioBuffer.getChannelData(0).buffer);
    expect(worker.transferables).toEqual([request.channels[0]!.buffer]);

    const workerProgress = { stage: 'stft', progress: 50 } as const;
    worker.emitMessage({ type: 'progress', progress: workerProgress });
    worker.emitMessage({ type: 'extracted', result });

    await expect(extraction).resolves.toBe(result);
    expect(progress).toHaveBeenCalledWith(workerProgress);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('surfaces worker-reported and worker runtime errors', async () => {
    const workerFailure = extractAudioFingerprints(createAudioBuffer());
    TestWorker.instances[0]!.emitMessage({ type: 'error', message: 'DSP failed.' });
    await expect(workerFailure).rejects.toThrow('DSP failed.');

    const runtimeFailure = extractAudioFingerprints(createAudioBuffer());
    TestWorker.instances[1]!.emitError('Worker crashed.');
    await expect(runtimeFailure).rejects.toThrow('Worker crashed.');
    expect(TestWorker.instances.every((worker) => worker.terminate.mock.calls.length === 1)).toBe(true);
  });

  it('surfaces worker failures from combined signature analysis', async () => {
    const extraction = analyzeAudioWithFingerprints(
      createAudioBuffer(),
      Float32Array.from([0.2, 0.4]),
    );
    const worker = TestWorker.instances[0]!;
    worker.emitMessage({ type: 'error', message: 'Combined analysis failed.' });

    await expect(extraction).rejects.toThrow('Combined analysis failed.');
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('terminates an active worker when extraction is cancelled', async () => {
    const controller = new AbortController();
    const extraction = extractAudioFingerprints(createAudioBuffer(), {
      signal: controller.signal,
    });
    const worker = TestWorker.instances[0]!;

    controller.abort();

    await expect(extraction).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('terminates combined signature analysis when cancelled', async () => {
    const controller = new AbortController();
    const extraction = analyzeAudioWithFingerprints(
      createAudioBuffer(),
      Float32Array.from([0.2, 0.4]),
      { signal: controller.signal },
    );
    const worker = TestWorker.instances[0]!;

    controller.abort();

    await expect(extraction).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('creates a fresh worker for each sequential track extraction', async () => {
    const first = extractAudioFingerprints(createAudioBuffer());
    const firstResult = createFingerprintSet();
    TestWorker.instances[0]!.emitMessage({ type: 'extracted', result: firstResult });
    await expect(first).resolves.toBe(firstResult);

    const second = extractAudioFingerprints(createAudioBuffer());
    const secondResult = createFingerprintSet();
    TestWorker.instances[1]!.emitMessage({ type: 'extracted', result: secondResult });
    await expect(second).resolves.toBe(secondResult);

    expect(TestWorker.instances).toHaveLength(2);
    expect(TestWorker.instances.every((worker) => worker.terminate.mock.calls.length === 1)).toBe(true);
  });

  it('requests shared fingerprint and feature analysis in one worker pass', async () => {
    const audioBuffer = createAudioBuffer();
    const waveformPeaks = Float32Array.from([0.25, 0.75]);
    const analysis = createFingerprintAudioAnalysis();
    const extraction = analyzeAudioWithFingerprints(audioBuffer, waveformPeaks);
    const worker = TestWorker.instances[0]!;
    const request = worker.request;

    expect(request?.type).toBe('analyze');
    if (request?.type !== 'analyze') throw new Error('Expected a combined analysis request.');
    expect(request.waveformPeaks).not.toBe(waveformPeaks);
    expect(worker.transferables).toContain(request.waveformPeaks.buffer);
    expect(worker.transferables).toContain(request.channels[0]!.buffer);

    worker.emitMessage({ type: 'analyzed', result: analysis });
    await expect(extraction).resolves.toBe(analysis);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('passes validated local-window configuration to the matching worker', async () => {
    const query = createFingerprintSet();
    const reference = createFingerprintSet();
    const result = createMatchResult();
    const comparison = matchAudioFingerprints(query, reference, {
      localMatchConfiguration: {
        windowDurationSeconds: 3,
        overlapRatio: 0.6,
        maximumSegments: 4,
      },
    });
    const worker = TestWorker.instances[0]!;

    expect(worker.request).toMatchObject({
      type: 'match',
      query,
      reference,
      localMatchConfiguration: {
        windowDurationSeconds: 3,
        overlapRatio: 0.6,
        maximumSegments: 4,
      },
    });
    worker.emitMessage({ type: 'matched', result });

    await expect(comparison).resolves.toBe(result);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('rejects invalid local-match configuration before creating a worker', () => {
    expect(() =>
      matchAudioFingerprints(createFingerprintSet(), createFingerprintSet(), {
        localMatchConfiguration: { overlapRatio: 1 },
      }),
    ).toThrow('overlapRatio must be greater than 0 and less than 1.');
    expect(TestWorker.instances).toHaveLength(0);
  });

  it('terminates local matching after cancellation and surfaces matcher worker errors', async () => {
    const controller = new AbortController();
    const comparison = matchAudioFingerprints(
      createFingerprintSet(),
      createFingerprintSet(),
      { signal: controller.signal },
    );
    const worker = TestWorker.instances[0]!;
    controller.abort();

    await expect(comparison).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminate).toHaveBeenCalledOnce();

    const failedComparison = matchAudioFingerprints(
      createFingerprintSet(),
      createFingerprintSet(),
    );
    const failedWorker = TestWorker.instances[1]!;
    failedWorker.emitError('Matching worker crashed.');
    await expect(failedComparison).rejects.toThrow('Matching worker crashed.');
    expect(failedWorker.terminate).toHaveBeenCalledOnce();
  });

  it('sends one query to a persistent worker and continues after a reference error', async () => {
    const query = createFingerprintSet();
    const firstReference = createFingerprintSet();
    const secondReference = createFingerprintSet();
    const session = createFingerprintMatchSession(query);
    const firstMatch = session.match(firstReference);
    const worker = TestWorker.instances[0]!;

    expect(worker.request).toMatchObject({
      type: 'start-match-session',
      query,
    });
    worker.emitMessage({ type: 'match-session-ready' });
    await Promise.resolve();
    await Promise.resolve();
    expect(worker.request).toMatchObject({
      type: 'match-reference',
      reference: firstReference,
    });
    worker.emitMessage({
      type: 'matched-reference',
      requestId: 0,
      result: createMatchResult(),
    });
    await expect(firstMatch).resolves.toEqual(createMatchResult());

    const failedMatch = session.match(secondReference);
    expect(TestWorker.instances).toHaveLength(1);
    expect(worker.request).toMatchObject({
      type: 'match-reference',
      reference: secondReference,
    });
    worker.emitMessage({
      type: 'match-reference-error',
      requestId: 1,
      message: 'Reference data is invalid.',
    });
    await expect(failedMatch).rejects.toThrow('Reference data is invalid.');
    expect(TestWorker.instances).toHaveLength(1);
    session.dispose();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('restarts a failed session worker for the next reference', async () => {
    const session = createFingerprintMatchSession(createFingerprintSet());
    const firstMatch = session.match(createFingerprintSet());
    const failedWorker = TestWorker.instances[0]!;
    failedWorker.emitMessage({ type: 'match-session-ready' });
    await Promise.resolve();
    await Promise.resolve();
    failedWorker.emitError('Matching worker crashed.');
    await expect(firstMatch).rejects.toThrow('Matching worker crashed.');

    const secondMatch = session.match(createFingerprintSet());
    const recoveredWorker = TestWorker.instances[1]!;
    expect(recoveredWorker.request?.type).toBe('start-match-session');
    recoveredWorker.emitMessage({ type: 'match-session-ready' });
    await Promise.resolve();
    await Promise.resolve();
    recoveredWorker.emitMessage({
      type: 'matched-reference',
      requestId: 1,
      result: createMatchResult(),
    });
    await expect(secondMatch).resolves.toEqual(createMatchResult());

    session.dispose();
    expect(failedWorker.terminate).toHaveBeenCalledOnce();
    expect(recoveredWorker.terminate).toHaveBeenCalledOnce();
  });

  it('terminates a persistent matching session when cancelled', async () => {
    const controller = new AbortController();
    const session = createFingerprintMatchSession(createFingerprintSet(), {
      signal: controller.signal,
    });
    const comparison = session.match(createFingerprintSet());
    const worker = TestWorker.instances[0]!;
    worker.emitMessage({ type: 'match-session-ready' });
    await Promise.resolve();
    await Promise.resolve();

    controller.abort();

    await expect(comparison).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminate).toHaveBeenCalledOnce();
    session.dispose();
  });

  it('rejects invalid decoded audio before creating a worker', async () => {
    const invalidBuffer = {
      sampleRate: ANALYSIS_SAMPLE_RATE,
      numberOfChannels: 1,
      length: 0,
      duration: 0,
      getChannelData: () => new Float32Array(),
    } as unknown as AudioBuffer;

    expect(() => extractAudioFingerprints(invalidBuffer)).toThrow(
      'Audio buffer must contain at least one valid channel and sample.',
    );
    expect(TestWorker.instances).toHaveLength(0);
  });
});
