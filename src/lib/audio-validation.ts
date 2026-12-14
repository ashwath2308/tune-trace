export const MAX_AUDIO_DURATION_SECONDS = 5 * 60;
export const MAX_AUDIO_FILE_SIZE_MB = 10;
export const MAX_AUDIO_FILE_SIZE_BYTES = MAX_AUDIO_FILE_SIZE_MB * 1024 * 1024;

export type AudioValidationErrorCode =
  | 'empty'
  | 'size'
  | 'unsupported'
  | 'decode'
  | 'duration'
  | 'silent';

export class AudioValidationError extends Error {
  constructor(
    public readonly code: AudioValidationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AudioValidationError';
  }
}

export function isCandidateMp3OrWav(file: File): boolean {
  const name = file.name.toLowerCase();
  const extensionSupported =
    name.endsWith('.mp3') ||
    name.endsWith('.wav');

  const mimeSupported =
    file.type === 'audio/mpeg' ||
    file.type === 'audio/mp3' ||
    file.type === 'audio/wav' ||
    file.type === 'audio/wave' ||
    file.type === 'audio/x-wav';

  return extensionSupported || mimeSupported;
}

export function validateNonEmptyFile(file: File): void {
  if (file.size === 0) {
    throw new AudioValidationError(
      'empty',
      'This file is empty. Please choose a valid MP3 or WAV recording.',
    );
  }

  if (file.size > MAX_AUDIO_FILE_SIZE_BYTES) {
    throw new AudioValidationError(
      'size',
      `Audio exceeds the ${MAX_AUDIO_FILE_SIZE_MB} MB maximum file size.`,
    );
  }
}
