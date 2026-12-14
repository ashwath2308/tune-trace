import { useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  FileAudio,
  FolderOpen,
  Pause,
  Play,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { GlowButton } from '../ui/GlowButton';
import type { UploadedAudioTrack } from '../../types/audio.types';
import {
  MAX_AUDIO_DURATION_SECONDS,
  MAX_AUDIO_FILE_SIZE_MB,
} from '../../lib/audio-validation';

interface AudioUploadCardProps {
  track: UploadedAudioTrack | null;
  isPlaying: boolean;
  currentTime: number;
  isDecoding: boolean;
  errorMsg: string | null;
  onFileSelected: (file: File) => void;
  onClearError: () => void;
  onTogglePlay: () => void;
  onRemoveTrack: () => void;
}

function formatDuration(sec: number): string {
  return `${sec.toFixed(1)}s`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatMaximumDuration(): string {
  if (MAX_AUDIO_DURATION_SECONDS % 60 === 0) {
    return `${MAX_AUDIO_DURATION_SECONDS / 60} minutes`;
  }
  return `${MAX_AUDIO_DURATION_SECONDS} seconds`;
}

export function AudioUploadCard({
  track,
  isPlaying,
  currentTime,
  isDecoding,
  errorMsg,
  onFileSelected,
  onClearError,
  onTogglePlay,
  onRemoveTrack,
}: AudioUploadCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const processFile = async (file: File) => {
    onClearError();
    onFileSelected(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  return (
    <GlassCard accent="violet" className="p-5 sm:p-7">
      <input
        ref={inputRef}
        type="file"
        accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void processFile(file);
          e.target.value = '';
        }}
      />

      {!track ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-9 text-center transition-colors ${
            isDragging
              ? 'border-white bg-[#8B5CF6]/20'
              : 'border-[#DDD6FE]/30 bg-[#0B0615]/80 hover:border-[#DDD6FE]/50'
          }`}
        >
          <div className="mb-4 flex h-13 w-13 items-center justify-center rounded-2xl border border-[#DDD6FE]/35 bg-gradient-to-br from-[#8B5CF6]/25 to-[#6D28D9]/20 text-white shadow-[0_0_24px_-6px_rgba(196,181,253,0.45)]">
            <UploadCloud className="h-6 w-6" />
          </div>

          <h2 className="font-display text-lg font-semibold text-white">
            {isDecoding ? 'Decoding audio in browser...' : 'Drop your audio track here'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-[#DDD6FE]/85">
            Supports <span className="font-medium text-white">MP3</span> and{' '}
            <span className="font-medium text-white">WAV</span> files up to{' '}
            <span className="font-medium text-white">{formatMaximumDuration()}</span> and{' '}
            <span className="font-medium text-white">{MAX_AUDIO_FILE_SIZE_MB} MB</span> maximum.
            Processed locally on your device.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <GlowButton
              size="md"
              onClick={() => inputRef.current?.click()}
              disabled={isDecoding}
            >
              <FolderOpen className="h-4 w-4" />
              Browse Files
            </GlowButton>
          </div>
        </div>
      ) : (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DDD6FE]/25 bg-[#0B0615]/85 p-5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#DDD6FE]/35 bg-[#8B5CF6]/20 text-white">
              <FileAudio className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold text-white">
                {track.metadata.fileName}
              </p>
              <p className="mt-0.5 font-mono text-xs text-[#DDD6FE]/85">
                Duration: {formatDuration(track.metadata.duration)} (max {formatMaximumDuration()}) ·{' '}
                {formatBytes(track.metadata.fileSizeBytes)} ·{' '}
                {(track.metadata.sampleRate / 1000).toFixed(1)} kHz ·{' '}
                {track.metadata.numberOfChannels === 1
                  ? 'Mono'
                  : `${track.metadata.numberOfChannels} channels`} ·{' '}
                {isPlaying ? 'Playing' : 'Paused'} · Elapsed {currentTime.toFixed(1)}s
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <GlowButton size="sm" onClick={onTogglePlay}>
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </GlowButton>
            <GlowButton variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
              Replace
            </GlowButton>
            <GlowButton variant="ghost" size="sm" onClick={onRemoveTrack}>
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </GlowButton>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-950/35 px-4 py-3 text-xs text-rose-100 sm:text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <span>{errorMsg}</span>
        </div>
      )}
    </GlassCard>
  );
}
