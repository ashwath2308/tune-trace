import {
  resolveFingerprintConfiguration,
} from './fingerprint-config';
import { resolveFingerprintLocalMatchConfiguration } from './fingerprint-match-config';
import type {
  FingerprintConfiguration,
  FingerprintAudioAnalysis,
  FingerprintLocalMatchConfiguration,
  FingerprintMatchResult,
  FingerprintOperationOptions,
  FingerprintSet,
  FingerprintWorkerMessage,
  FingerprintWorkerResponse,
} from './fingerprint-types';

function abortError(): DOMException {
  return new DOMException('Fingerprint processing was cancelled.', 'AbortError');
}

function validateAudioBuffer(audioBuffer: AudioBuffer): void {
  if (
    !Number.isFinite(audioBuffer.sampleRate) ||
    audioBuffer.sampleRate <= 0 ||
    !Number.isInteger(audioBuffer.numberOfChannels) ||
    audioBuffer.numberOfChannels < 1 ||
    !Number.isInteger(audioBuffer.length) ||
    audioBuffer.length < 1 ||
    !Number.isFinite(audioBuffer.duration) ||
    audioBuffer.duration <= 0
  ) {
    throw new TypeError('Audio buffer must contain at least one valid channel and sample.');
  }
}

function runWorker<T>(
  request: FingerprintWorkerMessage,
  getResult: (response: FingerprintWorkerResponse) => T | undefined,
  options: FingerprintOperationOptions = {},
): Promise<T> {
  if (options.signal?.aborted) return Promise.reject(abortError());

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./fingerprint-worker.ts', import.meta.url), {
      type: 'module',
    });
    let settled = false;
    const cleanup = () => {
      options.signal?.removeEventListener('abort', handleAbort);
      worker.terminate();
    };
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };
    const handleAbort = () => finish(() => reject(abortError()));

    options.signal?.addEventListener('abort', handleAbort, { once: true });
    worker.addEventListener('message', (event: MessageEvent<FingerprintWorkerResponse>) => {
      const response = event.data;
      if (response.type === 'progress') {
        try {
          options.onProgress?.(response.progress);
        } catch (error) {
          finish(() => reject(error));
        }
      } else if (response.type === 'error') {
        finish(() => reject(new Error(response.message)));
      } else {
        const result = getResult(response);
        if (result !== undefined) finish(() => resolve(result));
        else {
          finish(() =>
            reject(new Error(`Fingerprint worker returned an unexpected ${response.type} response.`)),
          );
        }
      }
    });
    worker.addEventListener('error', (event) => {
      finish(() => reject(new Error(event.message || 'Fingerprint worker failed.')));
    });
    worker.addEventListener('messageerror', () => {
      finish(() => reject(new Error('Fingerprint worker response could not be decoded.')));
    });

    try {
      if (request.type === 'extract' || request.type === 'analyze') {
        const transferables: Transferable[] = request.channels.map(
          (channel) => channel.buffer,
        );
        if (request.type === 'analyze') {
          transferables.push(request.waveformPeaks.buffer);
        }
        worker.postMessage(request, transferables);
      } else {
        worker.postMessage(request);
      }
    } catch (error) {
      finish(() => reject(error));
    }
  });
}

export function extractAudioFingerprints(
  audioBuffer: AudioBuffer,
  options: FingerprintOperationOptions & {
    fileName?: string;
    configuration?: Partial<FingerprintConfiguration>;
  } = {},
): Promise<FingerprintSet> {
  validateAudioBuffer(audioBuffer);
  if (options.signal?.aborted) return Promise.reject(abortError());

  const channels = Array.from({ length: audioBuffer.numberOfChannels }, (_, index) =>
    audioBuffer.getChannelData(index).slice(),
  );
  return runWorker<FingerprintSet>(
    {
      type: 'extract',
      channels,
      sampleRate: audioBuffer.sampleRate,
      durationSeconds: audioBuffer.duration,
      fileName: options.fileName,
      configuration: resolveFingerprintConfiguration(options.configuration),
    },
    (response) => (response.type === 'extracted' ? response.result : undefined),
    options,
  );
}

export function analyzeAudioWithFingerprints(
  audioBuffer: AudioBuffer,
  waveformPeaks: Float32Array,
  options: FingerprintOperationOptions & {
    fileName?: string;
    configuration?: Partial<FingerprintConfiguration>;
  } = {},
): Promise<FingerprintAudioAnalysis> {
  validateAudioBuffer(audioBuffer);
  if (waveformPeaks.length === 0 || !Array.from(waveformPeaks).every(Number.isFinite)) {
    throw new TypeError('Waveform analysis must contain finite peak values.');
  }
  if (options.signal?.aborted) return Promise.reject(abortError());

  const channels = Array.from({ length: audioBuffer.numberOfChannels }, (_, index) =>
    audioBuffer.getChannelData(index).slice(),
  );
  return runWorker<FingerprintAudioAnalysis>(
    {
      type: 'analyze',
      channels,
      sampleRate: audioBuffer.sampleRate,
      durationSeconds: audioBuffer.duration,
      fileName: options.fileName,
      configuration: resolveFingerprintConfiguration(options.configuration),
      waveformPeaks: waveformPeaks.slice(),
    },
    (response) => (response.type === 'analyzed' ? response.result : undefined),
    options,
  );
}

export function matchAudioFingerprints(
  query: FingerprintSet,
  reference: FingerprintSet,
  options: FingerprintOperationOptions & {
    localMatchConfiguration?: Partial<FingerprintLocalMatchConfiguration>;
  } = {},
): Promise<FingerprintMatchResult> {
  return runWorker<FingerprintMatchResult>(
    {
      type: 'match',
      query,
      reference,
      localMatchConfiguration: resolveFingerprintLocalMatchConfiguration(
        options.localMatchConfiguration,
      ),
    },
    (response) => (response.type === 'matched' ? response.result : undefined),
    options,
  );
}

export interface FingerprintMatchSession {
  match(reference: FingerprintSet): Promise<FingerprintMatchResult>;
  dispose(): void;
}

export function createFingerprintMatchSession(
  query: FingerprintSet,
  options: FingerprintOperationOptions & {
    localMatchConfiguration?: Partial<FingerprintLocalMatchConfiguration>;
  } = {},
): FingerprintMatchSession {
  const localMatchConfiguration = resolveFingerprintLocalMatchConfiguration(
    options.localMatchConfiguration,
  );
  let worker: Worker | null = null;
  let disposed = false;
  let nextRequestId = 0;
  let rejectInitialization: ((error: Error) => void) | null = null;
  let pendingMatch: {
    requestId: number;
    resolve: (result: FingerprintMatchResult) => void;
    reject: (error: Error) => void;
  } | null = null;

  const handleAbort = () => {
    disposed = true;
    const activeWorker = worker;
    worker = null;
    activeWorker?.terminate();
    const error = abortError();
    rejectInitialization?.(error);
    rejectInitialization = null;
    pendingMatch?.reject(error);
    pendingMatch = null;
  };
  options.signal?.addEventListener('abort', handleAbort, { once: true });

  const startWorker = async (): Promise<void> => {
    if (options.signal?.aborted || disposed) throw abortError();
    let activeWorker: Worker;
    try {
      activeWorker = new Worker(new URL('./fingerprint-worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch (error) {
      throw error instanceof Error ? error : new Error('Fingerprint worker failed to start.');
    }
    worker = activeWorker;

    await new Promise<void>((resolve, reject) => {
      const fail = (error: Error) => {
        if (worker === activeWorker) {
          worker = null;
          activeWorker.terminate();
          pendingMatch?.reject(error);
          pendingMatch = null;
        }
        rejectInitialization = null;
        reject(error);
      };
      rejectInitialization = (error) => fail(error);

      activeWorker.addEventListener(
        'message',
        (event: MessageEvent<FingerprintWorkerResponse>) => {
          const response = event.data;
          if (response.type === 'match-session-ready') {
            rejectInitialization = null;
            resolve();
          } else if (
            response.type === 'matched-reference' &&
            pendingMatch?.requestId === response.requestId
          ) {
            const pending = pendingMatch;
            pendingMatch = null;
            pending.resolve(response.result);
          } else if (
            response.type === 'match-reference-error' &&
            pendingMatch?.requestId === response.requestId
          ) {
            const pending = pendingMatch;
            pendingMatch = null;
            pending.reject(new Error(response.message));
          } else if (response.type === 'error') {
            fail(new Error(response.message));
          } else if (response.type !== 'progress') {
            fail(
              new Error(
                `Fingerprint worker returned an unexpected ${response.type} response.`,
              ),
            );
          }
        },
      );
      activeWorker.addEventListener('error', (event) => {
        fail(new Error(event.message || 'Fingerprint worker failed.'));
      });
      activeWorker.addEventListener('messageerror', () => {
        fail(new Error('Fingerprint worker response could not be decoded.'));
      });

      try {
        activeWorker.postMessage({
          type: 'start-match-session',
          query,
          localMatchConfiguration,
        });
      } catch (error) {
        fail(
          error instanceof Error
            ? error
            : new Error('Fingerprint matching session could not be started.'),
        );
      }
    });
  };

  return {
    async match(reference) {
      if (options.signal?.aborted || disposed) throw abortError();
      if (pendingMatch) {
        throw new Error('Fingerprint match sessions process one reference at a time.');
      }
      while (!worker) await startWorker();
      if (options.signal?.aborted || disposed) throw abortError();
      if (!worker) throw new Error('Fingerprint matching worker is unavailable.');

      const activeWorker = worker;
      const requestId = nextRequestId;
      nextRequestId += 1;
      return new Promise<FingerprintMatchResult>((resolve, reject) => {
        pendingMatch = { requestId, resolve, reject };
        try {
          activeWorker.postMessage({
            type: 'match-reference',
            requestId,
            reference,
          });
        } catch (error) {
          const message =
            error instanceof Error
              ? error
              : new Error('Fingerprint reference could not be sent to the worker.');
          pendingMatch = null;
          worker = null;
          activeWorker.terminate();
          reject(message);
        }
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      options.signal?.removeEventListener('abort', handleAbort);
      const activeWorker = worker;
      worker = null;
      activeWorker?.terminate();
      const error = abortError();
      rejectInitialization?.(error);
      rejectInitialization = null;
      pendingMatch?.reject(error);
      pendingMatch = null;
    },
  };
}
