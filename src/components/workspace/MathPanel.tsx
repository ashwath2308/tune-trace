import { useState } from 'react';
import { ChevronDown, Sigma } from 'lucide-react';
import katex from 'katex';
import { GlassCard } from '../ui/GlassCard';

interface MathItem {
  id: string;
  title: string;
  formula?: string;
  summary: string;
  details: string;
  implemented: boolean;
}

const mathItems: MathItem[] = [
  {
    id: 'stft',
    title: 'Short-Time Fourier Transform',
    formula: String.raw`X(m,k)=\sum_{n=0}^{L-1}x[n+mH]w[n]e^{-j2\pi kn/L}`,
    summary:
      'Transforms successive Hann-windowed audio frames into magnitude spectra at 22,050 Hz.',
    details:
      'TuneTrace uses a 2,048-sample FFT window and a 512-sample hop. The displayed spectrogram stores the magnitude for each frame and frequency bin; timestamps identify each frame center.',
    implemented: true,
  },
  {
    id: 'chroma',
    title: 'Chroma Feature Extraction',
    formula: String.raw`C_p(m)=\frac{\sum_{k:\,pc(k)=p}|X(m,k)|^2}{\sum_q\sum_{k:\,pc(k)=q}|X(m,k)|^2}`,
    summary:
      'Maps each positive-frequency bin to its nearest MIDI pitch class, sums energy into 12 classes, and normalizes each frame.',
    details:
      'Pitch classes are ordered C, C-sharp, D, D-sharp, E, F, F-sharp, G, G-sharp, A, A-sharp, and B. Silent or near-silent frames return twelve zeros. Chroma represents pitch-class energy, not note transcription.',
    implemented: true,
  },
  {
    id: 'spectral-flux',
    title: 'Spectral Flux Onset Strength',
    formula: String.raw`\operatorname{SF}(m)=\sum_k\max(0,\ |X(m,k)|-|X(m-1,k)|)`,
    summary:
      'Sums positive magnitude increases between adjacent STFT frames, then normalizes the sequence by its maximum.',
    details:
      'Local peaks above a configurable relative threshold are retained with minimum spacing. These are estimated spectral attacks, not confirmed musical beats or tempo.',
    implemented: true,
  },
  {
    id: 'cosine',
    title: 'Cosine Similarity · Mean Chroma',
    formula: String.raw`\operatorname{cos}(A,B)=\frac{\sum_{p=0}^{11}A_pB_p}{\sqrt{\sum_p A_p^2}\sqrt{\sum_p B_p^2}}`,
    summary:
      'Compares the two tracks’ aggregate 12-class chroma distributions. The result is a dimensionless similarity value, not a percentage or probability.',
    details:
      'A_p and B_p are the sums of normalized per-frame chroma energy for pitch class p across the query and reference. The result is unavailable if either vector has zero norm (for example, silence). It ignores the order of pitch classes over time. Chroma uses the existing 22,050 Hz analysis rate, 2,048-sample Hann FFT, and 512-sample hop.',
    implemented: true,
  },
  {
    id: 'dtw',
    title: 'Dynamic Time Warping · Chroma',
    formula: String.raw`D(i,j)=\lVert C_i^{(q)}-C_j^{(r)}\rVert_2+\min\{D(i-1,j),D(i,j-1),D(i-1,j-1)\}`,
    summary:
      'Aligns the query and reference 12-class chroma sequences with a monotonic dynamic-programming path; reports accumulated Euclidean cost per path step.',
    details:
      'C_i^(q) and C_j^(r) are normalized 12-value chroma frames from the query and reference. D(i,j) is the lowest cumulative path cost to those frames; the displayed distance is the endpoint cost divided by the selected path length. Frames are averaged to roughly 0.25-second steps, then further averaged with a common stride if needed to cap either sequence at 512 frames. This is a feature distance, not a calibrated similarity score.',
    implemented: true,
  },
  {
    id: 'crosscorr',
    title: 'Normalized Cross-Correlation · Spectral Flux',
    formula: String.raw`R_{xy}(\ell)=\frac{\sum_{i\in I_\ell}(x_i-\bar{x})(y_{i+\ell}-\bar{y})}{\sqrt{\sum_{i\in I_\ell}(x_i-\bar{x})^2\sum_{i\in I_\ell}(y_{i+\ell}-\bar{y})^2}}`,
    summary:
      'Finds the maximum normalized correlation over time shifts between the two tracks’ spectral-flux onset-strength sequences.',
    details:
      'x and y are the query and reference normalized onset-strength sequences; I_ℓ is their overlapping frame range at lag ℓ, and x̄/ȳ are each complete sequence’s means. Only lags where the overlap covers at least half of the shorter sequence are considered, because very short overlaps correlate strongly by chance. The result includes the coefficient, overlap, and lag in seconds; positive lag means the reference event occurs later than the query event. Sequences use the existing STFT frame hop and the same bounded averaging used for DTW. Zero-variance or silent sequences have no defined coefficient.',
    implemented: true,
  },
];

interface MathPanelProps {
  defaultOpenAll?: boolean;
}

export function MathPanel({ defaultOpenAll = false }: MathPanelProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    if (!defaultOpenAll) return {};
    return Object.fromEntries(mathItems.map((item) => [item.id, true]));
  });

  const toggleItem = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <GlassCard accent="violet" className="p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between border-b border-[#DDD6FE]/14 pb-3.5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DDD6FE]/30 bg-[#8B5CF6]/20 text-white">
            <Sigma className="h-3.5 w-3.5" />
          </span>
          <h2 className="font-display text-base font-semibold text-white">Feature Mathematics</h2>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#C4B5FD]">
          6 Implemented
        </span>
      </div>

      <div className="space-y-3.5">
        {mathItems.map((item) => {
          const isOpen = !!expanded[item.id];
          return (
            <div
              key={item.id}
              className="rounded-xl border border-[#DDD6FE]/16 bg-[#0B0615]/80 p-3.5 transition-colors hover:border-[#DDD6FE]/30"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-white">{item.title}</h3>
                <span
                  className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
                    item.implemented
                      ? 'border-[#67E8F9]/30 text-[#67E8F9]'
                      : 'border-[#DDD6FE]/15 text-[#A89BBF]'
                  }`}
                >
                  {item.implemented ? 'Implemented' : 'Planned'}
                </span>
              </div>

              {item.formula && (
                <div className="my-2.5 rounded-lg border border-[#8B5CF6]/25 bg-[#130B23]/90 px-3 py-2.5">
                  <div
                    className="overflow-x-auto text-center text-sm text-white sm:text-base"
                    dangerouslySetInnerHTML={{
                      __html: katex.renderToString(item.formula, {
                        throwOnError: false,
                        displayMode: false,
                        strict: false,
                      }),
                    }}
                  />
                </div>
              )}

              <p className="text-xs leading-relaxed text-[#DDD6FE]/85">{item.summary}</p>

              <button
                type="button"
                onClick={() => toggleItem(item.id)}
                aria-expanded={isOpen}
                className="mt-2.5 inline-flex items-center gap-1 font-mono text-[11px] text-[#C4B5FD] transition-colors hover:text-white cursor-pointer"
              >
                <span>{isOpen ? 'Hide details' : 'Expand details'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isOpen && (
                <p className="mt-2 border-t border-[#DDD6FE]/10 pt-2 text-xs leading-relaxed text-[#A89BBF]">
                  {item.details}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
}
