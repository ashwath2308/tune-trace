import {
  summarizeComparisonSession,
  type ComparisonSummary,
} from '../../lib/reference-library/match-classification';
import { MATCH_CLASSIFICATION_THRESHOLDS } from '../../lib/reference-library/match-classification-config';
import type { ReferenceComparisonSession } from '../../lib/reference-library/reference-comparison-types';

const SUMMARY_MESSAGES: Partial<Record<ComparisonSummary, string>> = {
  'no-significant-match': `No match. The fingerprint match is below ${MATCH_CLASSIFICATION_THRESHOLDS.partialMatchMinimumPercentage}% for every song in your selected reference library.`,
  'low-coverage-only':
    'No reference reached the partial-match threshold, but at least one has a supported match with low coverage. Review its matching segment.',
  'no-match-with-unresolved':
    'No supported fingerprint match was detected, but some references were inconclusive or could not be processed.',
};

/** Overall outcome for a completed comparison that found no partial or strong match. */
export function ComparisonSummaryMessage({
  session,
}: {
  session: ReferenceComparisonSession;
}) {
  const message = SUMMARY_MESSAGES[summarizeComparisonSession(session)];
  if (!message) return null;

  return (
    <div
      className="rounded-xl border border-[#DDD6FE]/20 bg-[#1A1030]/65 px-4 py-3 text-sm text-[#EDE9FE]"
      role="status"
    >
      <p className="font-semibold text-white">{message}</p>
      <p className="mt-1 text-xs leading-relaxed text-[#DDD6FE]/85">
        This result is limited to the reference songs currently available in your library. It does
        not establish that the uploaded composition is original.
      </p>
    </div>
  );
}
