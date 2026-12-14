import { useCallback, useRef, useState } from 'react';
import { decodeAudioFile } from '../lib/audio-decoder';
import { AudioValidationError } from '../lib/audio-validation';
import type { UploadedAudioTrack } from '../types/audio.types';

export function useAudioUpload() {
  const [track, setTrack] = useState<UploadedAudioTrack | null>(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const loadFile = useCallback(async (file: File) => {
    const requestId = ++requestIdRef.current;
    setErrorMsg(null);
    setIsDecoding(true);

    try {
      const decodedTrack = await decodeAudioFile(file);
      if (requestId !== requestIdRef.current) {
        URL.revokeObjectURL(decodedTrack.objectUrl);
        return;
      }

      setTrack((currentTrack) => {
        if (currentTrack) URL.revokeObjectURL(currentTrack.objectUrl);
        return decodedTrack;
      });
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setErrorMsg(
        error instanceof AudioValidationError
          ? error.message
          : 'Unable to read this audio file. Please try another MP3 or WAV.',
      );
    } finally {
      if (requestId === requestIdRef.current) setIsDecoding(false);
    }
  }, []);

  const removeTrack = useCallback(() => {
    requestIdRef.current += 1;
    setTrack((currentTrack) => {
      if (currentTrack) URL.revokeObjectURL(currentTrack.objectUrl);
      return null;
    });
    setIsDecoding(false);
    setErrorMsg(null);
  }, []);

  return {
    track,
    isDecoding,
    errorMsg,
    loadFile,
    removeTrack,
    clearError: () => setErrorMsg(null),
  };
}
