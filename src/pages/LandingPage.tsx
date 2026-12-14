import {
  Activity,
  ArrowRight,
  AudioWaveform,
  Cpu,
  Fingerprint,
  HardDrive,
  Lock,
  Music2,
  RefreshCw,
  ShieldCheck,
  Sliders,
  UploadCloud,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { GlassCard } from '../components/ui/GlassCard';
import { GlowButton } from '../components/ui/GlowButton';
import { SectionHeader } from '../components/ui/SectionHeader';
import { WaveformVisualizer } from '../components/visuals/WaveformVisualizer';

const steps = [
  {
    number: '01',
    title: '01 — Upload Your Tone',
    description:
      'Load your unreleased stem, mixdown, or demo directly into the browser workspace with zero server transfer.',
    icon: UploadCloud,
  },
  {
    number: '02',
    title: '02 — Analyze Similarity',
    description:
      'Inspect structural overlaps across melody, rhythm, fingerprint frames, and harmonic texture against your local catalog.',
    icon: Activity,
  },
  {
    number: '03',
    title: '03 — Rewrite and Recheck',
    description:
      'Review flagged timeline windows, refine chord voicings or phrasing in your DAW, and recheck iterations locally.',
    icon: RefreshCw,
  },
];

const features = [
  {
    title: 'Audio Fingerprinting',
    subtitle: 'Acoustic Anchor Mapping',
    description:
      'Designed to isolate spectral landmarks and time-frequency peaks so direct sample overlaps and exact master matches stand out cleanly.',
    icon: Fingerprint,
  },
  {
    title: 'Melody Analysis',
    subtitle: 'Pitch Contour & Intervals',
    description:
      'Structured to trace lead motifs, interval sequences, and transposition-invariant melodic phrases across key changes.',
    icon: Music2,
  },
  {
    title: 'Rhythm Analysis',
    subtitle: 'Groove & Transient Cadence',
    description:
      'Built to evaluate onset density, syncopation ratios, and percussive phrasing independent of tempo or arrangement.',
    icon: AudioWaveform,
  },
  {
    title: 'Sound Texture Analysis',
    subtitle: 'Timbre & Harmonic Profile',
    description:
      'Prepared to compare spectral brightness, synth layering, and tonal warmth so production aesthetics are clearly understood.',
    icon: Sliders,
  },
];

export function LandingPage() {
  return (
    <div className="pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-20 sm:pt-20 sm:pb-28">

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <Badge tone="violet" className="mb-6">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C98552]" />
              AI Music Intelligence · Browser-Native
            </Badge>

            <h1 className="font-display text-4xl font-bold tracking-tight text-[#F8F2E9] sm:text-5xl lg:text-6xl">
              Check your tone{' '}
              <span className="text-[#C98552]">
                before you release it.
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#F8F2E9] sm:text-lg">
              Discover possible similarities in your music. Understand matching patterns, explore
              flagged segments, and refine your composition — privately in your browser.
            </p>

            <div className="mt-9 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
              <GlowButton to="/check" size="lg" className="w-full sm:w-auto">
                Start Analysis
                <ArrowRight className="h-4 w-4" />
              </GlowButton>
              <GlowButton
                href="#how-it-works"
                variant="secondary"
                size="lg"
                className="w-full sm:w-auto"
              >
                Explore How It Works
              </GlowButton>
            </div>
          </div>

          {/* AI Audio Visualization */}
          <div className="mx-auto mt-14 max-w-5xl sm:mt-16">
            <WaveformVisualizer />
          </div>
        </div>
      </section>

      {/* Gentle Transition & How It Works */}
      <section
        id="how-it-works"
        className="relative scroll-mt-20 bg-gradient-to-b from-transparent via-[#181A1C]/60 to-transparent py-20 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Workflow"
            title="Built for pre-release clarity"
            description="A structured three-stage inspection loop crafted for producers, songwriters, and mastering engineers."
          />

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <GlassCard
                  key={step.number}
                  hoverable
                  className="flex flex-col justify-between p-6 sm:p-7"
                >
                  <div>
                    <div className="mb-6 flex items-center justify-between">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#4B4F55] bg-[#C98552]/15 text-[#F8F2E9]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="font-mono text-xs tracking-widest text-[#B3B6BA]">
                        STEP {step.number}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#F8F2E9]">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#B3B6BA]">
                      {step.description}
                    </p>
                  </div>

                  <div className="mt-6 h-px w-full bg-[#C98552]/30" />
                </GlassCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* Feature Section */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Inspection Layers"
            title="Four dimensions of musical similarity"
            description="Examine your track across complementary acoustic and compositional dimensions rather than relying on a single opaque metric."
          />

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              const isPrecisionAccent = index === 1;
              return (
                <GlassCard
                  key={feature.title}
                  hoverable
                  accent="violet"
                  className="group relative overflow-hidden p-6 sm:p-8"
                >

                  <div className="relative flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#4B4F55] bg-[#C98552]/15 text-[#F8F2E9]">
                      <Icon className="h-5 w-5" />
                    </div>

                    <div>
                      <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#B3B6BA]">
                        {isPrecisionAccent && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#C98552]" />
                        )}
                        {feature.subtitle}
                      </p>
                      <h3 className="mt-1 font-display text-xl font-semibold text-[#F8F2E9]">
                        {feature.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#B3B6BA]">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                </GlassCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* Privacy Section */}
      <section className="bg-gradient-to-b from-transparent via-[#181A1C]/45 to-transparent py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <GlassCard accent="violet" className="relative overflow-hidden p-8 sm:p-12">

            <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <Badge tone="violet" className="mb-4">
                  <Lock className="h-3 w-3 text-[#C98552]" />
                  Zero-Upload Architecture
                </Badge>

                <h2 className="font-display text-2xl font-bold tracking-tight text-[#F8F2E9] sm:text-4xl">
                  Your audio never leaves your device.
                </h2>

                <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#F8F2E9] sm:text-base">
                  Unreleased demos, stems, and pre-master exports stay strictly inside your local
                  browser sandbox. TUNE TRACE is architected so audio inspection and personal
                  reference indexing run client-side without transmitting files to external servers.
                </p>

                <div className="mt-7 flex flex-wrap gap-3">
                  <GlowButton to="/check" size="md">
                    Open Workspace
                    <ArrowRight className="h-4 w-4" />
                  </GlowButton>
                  <GlowButton to="/build-library" variant="secondary" size="md">
                    Explore Reference Library
                  </GlowButton>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
                <div className="flex items-start gap-3.5 rounded-xl border border-[#4B4F55] bg-[#181A1C]/80 p-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#B3B6BA]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#F8F2E9]">No Cloud Ingestion</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#B3B6BA]">
                      Tracks are never uploaded, stored on remote servers, or used to train external
                      models.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-xl border border-[#4B4F55] bg-[#181A1C]/80 p-4">
                  <Cpu className="mt-0.5 h-5 w-5 shrink-0 text-[#F8F2E9]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#F8F2E9]">In-Browser Processing</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#B3B6BA]">
                      Designed around Web Audio and local IndexedDB storage for full creative custody.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-xl border border-[#4B4F55] bg-[#181A1C]/80 p-4 sm:col-span-2 lg:col-span-1">
                  <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-[#C98552]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#F8F2E9]">Device-Scoped History</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#B3B6BA]">
                      Reference catalogs and check logs remain under your local browser profile.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </GlassCard>
        </div>
      </section>
    </div>
  );
}
