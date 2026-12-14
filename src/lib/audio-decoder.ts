import type { AudioMetadata, UploadedAudioTrack } from '../types/audio.types';
import {
  AudioValidationError,
  isCandidateMp3OrWav,
  MAX_AUDIO_DURATION_SECONDS,
  validateNonEmptyFile,
} from './audio-validation';
import { extractPeaks, isSilentAudio } from './waveform-utils';

let fallbackTrackId = 0;

function createAudioTrackId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `audio-${Date.now()}-${++fallbackTrackId}`
  );
}

export function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

export async function decodeAudioFile(file: File): Promise<UploadedAudioTrack> {
  validateNonEmptyFile(file);

  if (!isCandidateMp3OrWav(file)) {
    throw new AudioValidationError(
      'unsupported',
      'Unsupported format. Please upload an MP3 or WAV audio file.',
    );
  }

  const AudioContextCtor = getAudioContextConstructor();
  if (!AudioContextCtor) {
    throw new AudioValidationError(
      'decode',
      'Web Audio is not available in this browser.',
    );
  }

  let context: AudioContext | null = null;

  try {
    context = new AudioContextCtor();
    const arrayBuffer = await file.arrayBuffer();

    let decoded: AudioBuffer;
    try {
      decoded = await context.decodeAudioData(arrayBuffer);
    } catch {
      throw new AudioValidationError(
        'decode',
        'Unable to decode this file. It may be corrupted or may not contain valid MP3/WAV audio.',
      );
    }

    if (!Number.isFinite(decoded.duration) || decoded.duration <= 0) {
      throw new AudioValidationError(
        'decode',
        'This audio has no readable duration.',
      );
    }

    if (decoded.duration > MAX_AUDIO_DURATION_SECONDS) {
      const durationLimit =
        MAX_AUDIO_DURATION_SECONDS % 60 === 0
          ? `${MAX_AUDIO_DURATION_SECONDS / 60}-minute`
          : `${MAX_AUDIO_DURATION_SECONDS}-second`;
      throw new AudioValidationError(
        'duration',
        `Audio exceeds the ${durationLimit} maximum duration (detected ${decoded.duration.toFixed(1)}s).`,
      );
    }

    if (isSilentAudio(decoded)) {
      throw new AudioValidationError(
        'silent',
        'This audio appears to be silent. Please upload a track containing audible audio.',
      );
    }

    const metadata: AudioMetadata = {
      fileName: file.name,
      fileSizeBytes: file.size,
      duration: decoded.duration,
      sampleRate: decoded.sampleRate,
      numberOfChannels: decoded.numberOfChannels,
      mimeType: file.type,
    };

    return {
      id: createAudioTrackId(),
      objectUrl: URL.createObjectURL(file),
      metadata,
      audioBuffer: decoded,
      peaks: extractPeaks(decoded, 96),
      isSilent: false,
    };
  } finally {
    if (context) {
      await context.close().catch(() => undefined);
    }
  }
}
