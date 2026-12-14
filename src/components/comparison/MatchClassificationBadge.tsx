import {
  MATCH_CLASSIFICATION_TEXT,
  type MatchClassification,
} from '../../lib/reference-library/match-classification';

const BADGE_STYLES: Record<MatchClassification, string> = {
  'strong-overlap': 'border-amber-300/35 bg-amber-400/10 text-amber-100',
  'partial-match': 'border-cyan-200/35 bg-cyan-400/10 text-cyan-100',
  'low-coverage-match': 'border-emerald-300/35 bg-emerald-400/10 text-emerald-100',
  'no-significant-match': 'border-[#DDD6FE]/25 bg-[#1A1030]/65 text-[#DDD6FE]',
  inconclusive: 'border-violet-300/35 bg-violet-400/10 text-violet-100',
  'processing-error': 'border-rose-300/35 bg-rose-400/10 text-rose-100',
};

export function MatchClassificationBadge({
  classification,
}: {
  classification: MatchClassification;
}) {
  return (
    <span
      className={`rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-wider ${BADGE_STYLES[classification]}`}
    >
      {MATCH_CLASSIFICATION_TEXT[classification].status}
    </span>
  );
}
