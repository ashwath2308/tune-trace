import {
  MATCH_CLASSIFICATION_TEXT,
  type MatchClassification,
} from '../../lib/reference-library/match-classification';

const BADGE_STYLES: Record<MatchClassification, string> = {
  'strong-overlap': 'border-[#B85C3E] bg-[#C98552]/10 text-[#EBC6A5]',
  'partial-match': 'border-[#B85C3E] bg-[#C98552]/10 text-[#EBC6A5]',
  'low-coverage-match': 'border-[#B85C3E] bg-[#C98552]/10 text-[#EBC6A5]',
  'no-significant-match': 'border-[#4B4F55] bg-[#34373B]/65 text-[#B3B6BA]',
  inconclusive: 'border-[#B85C3E] bg-[#C98552]/10 text-[#F8F2E9]',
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
