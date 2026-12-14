import { useState } from 'react';
import { HardDrive, Lock, Settings as SettingsIcon, Sliders } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { GlassCard } from '../components/ui/GlassCard';
import {
  MAX_AUDIO_DURATION_SECONDS,
  MAX_AUDIO_FILE_SIZE_MB,
} from '../lib/audio-validation';

export function SettingsPage() {
  const [autoPlayPreview, setAutoPlayPreview] = useState(true);
  const [strictLocalMode, setStrictLocalMode] = useState(true);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-[#DDD6FE]/14 pb-5">
        <Badge tone="violet" className="mb-3">
          <SettingsIcon className="h-3 w-3 text-[#67E8F9]" />
          Preferences
        </Badge>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Workspace Settings
        </h1>
        <p className="mt-2 text-sm text-[#DDD6FE]/85">
          Manage local browser preferences and inspection constraints for TuneTrace.
        </p>
      </div>

      <GlassCard className="divide-y divide-[#DDD6FE]/12">
        <div className="flex items-center justify-between gap-4 p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <Sliders className="mt-0.5 h-5 w-5 shrink-0 text-[#C4B5FD]" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Responsive Signal Animation
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#DDD6FE]/80">
                Allow the central Harmonic Manifold animation to subtly respond during audio
                playback and pipeline checks.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={autoPlayPreview}
            onClick={() => setAutoPlayPreview((prev) => !prev)}
            className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors cursor-pointer ${
              autoPlayPreview ? 'bg-gradient-to-r from-[#7C3AED] to-[#C4B5FD]' : 'bg-[#130B23]'
            }`}
          >
            <span
              className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                autoPlayPreview ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#67E8F9]" />
            <div>
              <h2 className="text-sm font-semibold text-white">Client-Side Only Processing</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#DDD6FE]/80">
                Audio files are decoded strictly inside the browser Web Audio sandbox with zero
                network transmission.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={strictLocalMode}
            onClick={() => setStrictLocalMode(true)}
            className="h-6 w-11 shrink-0 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#C4B5FD] p-0.5 cursor-pointer"
          >
            <span className="block h-5 w-5 translate-x-5 rounded-full bg-white" />
          </button>
        </div>

        <div className="flex items-start gap-3.5 p-5 sm:p-6">
          <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-[#DDD6FE]" />
          <div>
            <h2 className="text-sm font-semibold text-white">Audio Upload Limits</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#DDD6FE]/80">
              MP3 and WAV uploads are capped at{' '}
              <span className="font-mono text-white">
                {MAX_AUDIO_DURATION_SECONDS / 60} minutes
              </span>{' '}
              and <span className="font-mono text-white">{MAX_AUDIO_FILE_SIZE_MB} MB</span> per
              file.
            </p>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
