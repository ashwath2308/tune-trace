import { useState } from 'react';
import {
  Activity,
  AudioWaveform,
  Fingerprint,
  FolderPlus,
  Info,
  Lock,
  Music2,
  Sliders,
  UploadCloud,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { GlassCard } from '../components/ui/GlassCard';
import { GlowButton } from '../components/ui/GlowButton';

interface LayerOption {
  id: string;
  label: string;
  description: string;
  icon: typeof Fingerprint;
}

const layerOptions: LayerOption[] = [
  {
    id: 'fingerprint',
    label: 'Audio Fingerprinting',
    description: 'Spectral landmark & sample overlap check',
    icon: Fingerprint,
  },
  {
    id: 'melody',
    label: 'Melody Analysis',
    description: 'Pitch contour & interval pattern trace',
    icon: Music2,
  },
  {
    id: 'rhythm',
    label: 'Rhythm Analysis',
    description: 'Transient groove & onset timing structure',
    icon: AudioWaveform,
  },
  {
    id: 'texture',
    label: 'Sound Texture Analysis',
    description: 'Timbre envelope & harmonic balance',
    icon: Sliders,
  },
];

export function CheckPage() {
  const [selectedLayers, setSelectedLayers] = useState<Record<string, boolean>>({
    fingerprint: true,
    melody: true,
    rhythm: true,
    texture: true,
  });

  const toggleLayer = (id: string) => {
    setSelectedLayers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="mx-auto max-w-6xl">
      {/* Page Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#DDD6FE]/14 pb-6 sm:flex-row sm:items-end">
        <div>
          <Badge tone="violet" className="mb-3">
            <Activity className="h-3 w-3 text-[#67E8F9]" />
            New Check Workspace
          </Badge>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Prepare a track for inspection
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#DDD6FE]/90">
            Configure your pre-release inspection dimensions and local reference scope. Audio stays
            strictly inside your browser.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-xl border border-[#DDD6FE]/25 bg-[#1A1030]/80 px-3.5 py-2 font-mono text-xs text-white sm:self-auto">
          <Lock className="h-3.5 w-3.5 text-[#67E8F9]" />
          Local Session · UI Foundation
        </div>
      </div>

      {/* Milestone Scope Notice */}
      <div className="mb-8 flex items-start gap-3 rounded-2xl border border-[#DDD6FE]/25 bg-[#1A1030]/75 px-4 py-3.5 text-xs leading-relaxed text-[#EDE9FE] sm:text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#DDD6FE]" />
        <p>
          <span className="font-semibold text-white">Local comparison:</span> Upload and fingerprint
          a query track in the Workspace, then compare it against completed references in this
          browser’s library. The inspection-layer toggles on this page remain visual controls.
        </p>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/*         Source Audio Input */}
        <div className="lg:col-span-7">
          <GlassCard accent="violet" className="flex h-full flex-col justify-between p-6 sm:p-8">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-wider text-[#DDD6FE]">
                  01 // Source Audio Input
                </span>
                <span className="font-mono text-[11px] text-[#DDD6FE]/80">
                  WAV · MP3
                </span>
              </div>

              <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#DDD6FE]/35 bg-[#0B0615]/85 p-8 text-center shadow-[inset_0_0_40px_rgba(109,40,217,0.16)]">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#DDD6FE]/35 bg-[#8B5CF6]/20 text-white">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Upload audio in the workspace
                </h2>
                <p className="mt-2 max-w-md text-sm text-[#DDD6FE]/85">
                  The Upload Studio supports local MP3/WAV decoding and waveform inspection. The
                  mathematical feature extraction is available from the Workspace.
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <GlowButton to="/workspace" size="sm">
                    Open Upload Studio
                  </GlowButton>
                  <GlowButton to="/result" variant="ghost" size="sm">
                    Preview Result Layout
                  </GlowButton>
                </div>
              </div>
            </div>

            {/* Track Metadata Empty Foundation */}
            <div className="mt-6 grid grid-cols-1 gap-3 border-t border-[#DDD6FE]/14 pt-5 sm:grid-cols-3">
              <div className="rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/75 px-3.5 py-2.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#DDD6FE]/75">
                  Selected File
                </p>
                <p className="mt-1 font-mono text-xs text-white">None loaded</p>
              </div>
              <div className="rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/75 px-3.5 py-2.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#DDD6FE]/75">
                  Sample Format
                </p>
                <p className="mt-1 font-mono text-xs text-white">—</p>
              </div>
              <div className="rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/75 px-3.5 py-2.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#DDD6FE]/75">
                  Reference Target
                </p>
                <p className="mt-1 font-mono text-xs text-white">Current browser library</p>
              </div>
            </div>
          </GlassCard>
        </div>

        {/* Inspection Dimensions & Reference Scope */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          <GlassCard className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[#DDD6FE]">
                02 // Inspection Dimensions
              </span>
              <span className="font-mono text-[11px] text-white">
                {Object.values(selectedLayers).filter(Boolean).length} / 4 active
              </span>
            </div>

            <div className="space-y-3">
              {layerOptions.map((layer) => {
                const Icon = layer.icon;
                const enabled = selectedLayers[layer.id];
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => toggleLayer(layer.id)}
                    aria-pressed={enabled}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                      enabled
                        ? 'border-[#DDD6FE]/40 bg-[#8B5CF6]/18 text-white'
                        : 'border-[#DDD6FE]/14 bg-[#0B0615]/70 text-[#DDD6FE]/80 hover:border-[#DDD6FE]/30'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                          enabled
                            ? 'border-[#DDD6FE]/40 bg-[#8B5CF6]/25 text-white'
                            : 'border-[#DDD6FE]/15 bg-[#130B23] text-[#DDD6FE]/65'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-medium text-white">{layer.label}</p>
                        <p className="text-xs text-[#DDD6FE]/80">{layer.description}</p>
                      </div>
                    </div>

                    <span
                      className={`h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors ${
                        enabled ? 'bg-gradient-to-r from-[#7C3AED] to-[#C4B5FD]' : 'bg-[#1A1030]'
                      }`}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                          enabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassCard>

          <GlassCard accent="violet" className="p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="font-mono text-xs uppercase tracking-wider text-[#DDD6FE]">
                  03 // Local Reference Scope
                </span>
                <h3 className="mt-1.5 font-display text-base font-semibold text-white">
                  Local reference library
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#DDD6FE]/85">
                  Add music you own, have permission to use, or are licensed to store. Comparisons
                  use only completed fingerprints saved in this browser.
                </p>
              </div>
              <FolderPlus className="h-5 w-5 shrink-0 text-[#DDD6FE]" />
            </div>

            <div className="mt-5">
              <GlowButton to="/build-library" variant="secondary" size="sm" className="w-full">
                Go to Build Library
              </GlowButton>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
