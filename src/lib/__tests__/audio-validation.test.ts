import { describe, expect, it } from 'vitest';
import {
  AudioValidationError,
  MAX_AUDIO_FILE_SIZE_BYTES,
  validateNonEmptyFile,
} from '../audio-validation';

describe('audio upload limits', () => {
  it('allows files at the configured maximum size', () => {
    const file = new File([new Uint8Array(MAX_AUDIO_FILE_SIZE_BYTES)], 'at-limit.wav');
    expect(() => validateNonEmptyFile(file)).not.toThrow();
  });

  it('rejects files larger than the configured maximum before decoding', () => {
    const file = new File([new Uint8Array(MAX_AUDIO_FILE_SIZE_BYTES + 1)], 'too-large.wav');

    try {
      validateNonEmptyFile(file);
      throw new Error('Expected file-size validation to reject the file.');
    } catch (error) {
      expect(error).toBeInstanceOf(AudioValidationError);
      expect(error).toMatchObject({ code: 'size' });
    }
  });
});
