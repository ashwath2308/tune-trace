import { useCallback, useEffect, useRef, useState } from 'react';
import { getAudioContextConstructor } from '../lib/audio-decoder';
import type { UploadedAudioTrack } from '../types/audio.types';

export function useAudioPlayer(track: UploadedAudioTrack | null) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  const disposeContext = useCallback(() => {
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
      setAnalyserNode(null);
    }
  }, []);

  const ensureAnalyser = useCallback(() => {
    const audioElement = audioRef.current;
    if (!audioElement) return;

    if (!audioContextRef.current) {
      const AudioContextCtor = getAudioContextConstructor();
      if (!AudioContextCtor) return;

      const context = new AudioContextCtor();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      const source = context.createMediaElementSource(audioElement);
      source.connect(analyser);
      analyser.connect(context.destination);

      audioContextRef.current = context;
      setAnalyserNode(analyser);
    }

    if (audioContextRef.current.state === 'suspended') {
      void audioContextRef.current.resume();
    }
  }, []);

  useEffect(() => () => disposeContext(), [disposeContext]);

  useEffect(() => {
    disposeContext();
    setIsPlaying(false);
    setCurrentTime(0);
  }, [track?.id, disposeContext]);

  const togglePlayback = useCallback(async () => {
    const audioElement = audioRef.current;
    if (!audioElement || !track) return;

    if (!audioElement.paused) {
      audioElement.pause();
      setIsPlaying(false);
      return;
    }

    ensureAnalyser();
    try {
      await audioElement.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  }, [ensureAnalyser, track]);

  const seek = useCallback((time: number) => {
    const audioElement = audioRef.current;
    if (!audioElement || !track) return;

    const clamped = Math.max(
      0,
      Math.min(track.metadata.duration, time),
    );
    audioElement.currentTime = clamped;
    setCurrentTime(clamped);
  }, [track]);

  const pauseAndReset = useCallback(() => {
    const audioElement = audioRef.current;
    if (audioElement) {
      audioElement.pause();
      audioElement.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  const stopAndDispose = useCallback(() => {
    pauseAndReset();
    disposeContext();
  }, [disposeContext, pauseAndReset]);

  return {
    audioRef,
    isPlaying,
    currentTime,
    analyserNode,
    setIsPlaying,
    setCurrentTime,
    togglePlayback,
    seek,
    pauseAndReset,
    stopAndDispose,
  };
}
