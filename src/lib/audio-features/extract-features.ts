import {
  type AudioFeatureResult,
  type FeatureExtractionOptions,
  type FeatureWorkerRequest,
  type FeatureWorkerResponse,
} from './feature-types';

function abortError(): DOMException {
  return new DOMException('Feature extraction was cancelled.', 'AbortError');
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

export function extractAudioFeatures(
  audioBuffer: AudioBuffer,
  options: FeatureExtractionOptions = {},
): Promise<AudioFeatureResult> {
  validateAudioBuffer(audioBuffer);
  if (options.signal?.aborted) return Promise.reject(abortError());

  const channels = Array.from({ length: audioBuffer.numberOfChannels }, (_, index) =>
    audioBuffer.getChannelData(index).slice(),
  );
  const request: FeatureWorkerRequest = {
    channels,
    sampleRate: audioBuffer.sampleRate,
    durationSeconds: audioBuffer.duration,
    fileName: options.fileName,
  };
  const transferables = channels.map((channel) => channel.buffer);

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./feature-worker.ts', import.meta.url), {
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
    worker.addEventListener('message', (event: MessageEvent<FeatureWorkerResponse>) => {
      const response = event.data;
      if (response.type === 'progress') {
        options.onProgress?.(response.progress);
      } else if (response.type === 'result') {
        finish(() => resolve(response.result));
      } else {
        finish(() => reject(new Error(response.message)));
      }
    });
    worker.addEventListener('error', (event) => {
      finish(() => reject(new Error(event.message || 'Audio feature worker failed.')));
    });

    try {
      worker.postMessage(request, transferables);
    } catch (error) {
      finish(() => reject(error));
    }
  });
}
