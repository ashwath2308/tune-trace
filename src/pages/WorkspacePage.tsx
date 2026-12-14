import { useEffect } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  LoaderCircle,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { ComparisonSummaryMessage } from '../components/comparison/ComparisonSummaryMessage';
import { MatchClassificationBadge } from '../components/comparison/MatchClassificationBadge';
import { rankReferenceComparisons } from '../lib/reference-library/compare-fingerprint-to-library';
import {
  COMPARISON_DISCLAIMER,
  formatCoveragePercentage,
  groupRankedComparisons,
  summarizeComparisonSession,
} from '../lib/reference-library/match-classification';
import { Badge } from '../components/ui/Badge';
import { GlassCard } from '../components/ui/GlassCard';
import { GlowButton } from '../components/ui/GlowButton';
import { WaveformVisualizer } from '../components/visuals/WaveformVisualizer';
import { UploadedAudioSpectrum } from '../components/visuals/UploadedAudioSpectrum';
import { AudioUploadCard } from '../components/workspace/AudioUploadCard';
import { AnalysisControls } from '../components/workspace/AnalysisControls';
import { FingerprintStatusPanel } from '../components/workspace/FingerprintStatusPanel';
import { MathPanel } from '../components/workspace/MathPanel';
import { useAudioFeatures } from '../context/AudioFeatureContext';
import { useAudioPlayer } from '../hooks/useAudioPlayer';

export function WorkspacePage() {
  const {
    track,
    isDecoding,
    uploadError,
    loadFile,
    removeTrack,
    clearUploadError,
    extractionStatus,
    extractionProgress,
    extractionError,
    fingerprintTracks,
    referenceComparison,
    features,
    startExtraction,
    cancelExtraction,
    cancelFingerprintExtraction,
    removeFingerprintTrack,
    compareFingerprintsToLibrary,
    cancelReferenceComparison,
  } = useAudioFeatures();
  const {
    audioRef,
    isPlaying,
    currentTime,
    analyserNode,
    setIsPlaying,
    setCurrentTime,
    togglePlayback,
    seek,
    stopAndDispose,
  } = useAudioPlayer(track);

  useEffect(() => {
    return () => stopAndDispose();
  }, [stopAndDispose]);

  const handleRemoveTrack = () => {
    stopAndDispose();
    removeTrack();
  };
  const currentFingerprintTrack = track
    ? [...fingerprintTracks]
        .reverse()
        .find((fingerprintTrack) => fingerprintTrack.sourceTrackId === track.id)
    : undefined;
  const currentComparison =
    referenceComparison?.query?.fingerprintTrackId === currentFingerprintTrack?.id
      ? referenceComparison
      : null;
  const currentGroups = groupRankedComparisons(
    rankReferenceComparisons(currentComparison?.results ?? []),
  );
  const currentSummary = currentComparison
    ? summarizeComparisonSession(currentComparison)
    : null;

  return (
    <div className="mx-auto max-w-[1440px]">
      {/* Hidden audio element bound to Web Audio AnalyserNode */}
      <audio
        key={track?.id ?? 'empty'}
        ref={audioRef}
        src={track?.objectUrl}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      {/* Responsive Workspace Grid: Center Main Content + Right Mathematics Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Main Content */}
        <div className="space-y-6 xl:col-span-8">
          {/* Greeting Header */}
          <div className="flex flex-col justify-between gap-3 border-b border-[#4B4F55] pb-5 sm:flex-row sm:items-end">
            <div>
              <Badge tone="violet" className="mb-3">
                <Sparkles className="h-3 w-3 text-[#C98552]" />
                AI Audio Analysis Studio
              </Badge>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8F2E9] sm:text-3xl">
                Ready to analyse your music?
              </h1>
              <p className="mt-1.5 text-sm text-[#B3B6BA] sm:text-base">
                Upload your track and let TuneTrace explore its musical characteristics.
              </p>
            </div>
          </div>

          {/* Audio Upload Card */}
          <AudioUploadCard
            track={track}
            isPlaying={isPlaying}
            currentTime={currentTime}
            isDecoding={isDecoding}
            errorMsg={uploadError}
            onFileSelected={(file) => void loadFile(file)}
            onClearError={clearUploadError}
            onTogglePlay={() => void togglePlayback()}
            onRemoveTrack={handleRemoveTrack}
          />

          {/* Existing Landing Page Animation Reused as Primary Workspace Visual */}
          <WaveformVisualizer
            speedMultiplier={extractionStatus === 'running' ? 1.45 : 1}
            followAudio={track !== null}
            isAudioPlaying={isPlaying}
            analyserNode={analyserNode}
          />

          {/* Separate Actual Uploaded Audio Waveform & Frequency Spectrum */}
          {track && (
            <UploadedAudioSpectrum
              fileName={track.metadata.fileName}
              duration={track.metadata.duration}
              currentTime={currentTime}
              peaks={track.peaks}
              isPlaying={isPlaying}
              analyserNode={analyserNode}
              onSeek={seek}
            />
          )}

          {/* Analysis Controls */}
          <AnalysisControls
            hasAudio={track !== null}
            status={extractionStatus}
            progress={extractionProgress?.progress ?? 0}
            progressStage={extractionProgress?.stage}
            error={extractionError}
            hasFeatures={Boolean(features)}
            onStart={() => void startExtraction()}
            onCancel={cancelExtraction}
            onRetry={() => void startExtraction()}
          />

          <FingerprintStatusPanel
            tracks={fingerprintTracks}
            onCancel={cancelFingerprintExtraction}
            onRemove={removeFingerprintTrack}
          />

          {track && currentFingerprintTrack && (
            <GlassCard accent="cyan" className="p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#B3B6BA]">
                    Local Reference Comparison
                  </p>
                  <h2 className="mt-1 font-display text-lg font-semibold text-[#F8F2E9]">
                    Compare against your library
                  </h2>
                  <p className="mt-1 text-sm text-[#B3B6BA]">
                    Compare this query track with completed references stored in this browser.
                    Audio and fingerprints stay local.
                  </p>
                  <p className="mt-2 font-mono text-xs text-[#B3B6BA]">
                    {currentFingerprintTrack.processingStatus === 'completed'
                      ? `${currentFingerprintTrack.fingerprintCount?.toLocaleString() ?? 0} query fingerprints ready`
                      : currentFingerprintTrack.processingStatus === 'running'
                        ? 'Waiting for fingerprint extraction to finish'
                        : `Fingerprint extraction ${currentFingerprintTrack.processingStatus}`}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {currentComparison?.status === 'running' ? (
                    <GlowButton
                      variant="secondary"
                      size="sm"
                      onClick={cancelReferenceComparison}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel comparison
                    </GlowButton>
                  ) : (
                    <GlowButton
                      size="sm"
                      disabled={currentFingerprintTrack.processingStatus !== 'completed'}
                      onClick={() =>
                        void compareFingerprintsToLibrary(currentFingerprintTrack.id)
                      }
                    >
                      <Database className="h-3.5 w-3.5" />
                      Compare with library
                    </GlowButton>
                  )}
                  {currentComparison &&
                    currentComparison.status !== 'running' &&
                    currentComparison.query && (
                      <GlowButton to="/result" variant="ghost" size="sm">
                        View comparison results
                      </GlowButton>
                    )}
                </div>
              </div>

              {currentComparison?.status === 'running' && (
                <div className="mt-4 flex items-center gap-2 text-xs text-[#B3B6BA]" aria-live="polite">
                  <LoaderCircle className="h-4 w-4 animate-spin text-[#C98552]" />
                  <span>
                    Checked {currentComparison.checkedReferenceCount} of{' '}
                    {currentComparison.eligibleReferenceCount} eligible references
                    {currentComparison.currentReferenceTitle
                      ? ` · Comparing ${currentComparison.currentReferenceTitle}`
                      : ''}
                  </span>
                </div>
              )}
              {currentComparison?.status === 'completed' && (
                <p className="mt-4 flex items-center gap-2 text-xs text-[#EBC6A5]" role="status">
                  <CheckCircle2 className="h-4 w-4" />
                  Checked {currentComparison.checkedReferenceCount} of{' '}
                  {currentComparison.eligibleReferenceCount} eligible references.
                </p>
              )}
              {currentComparison && (
                <div className="mt-4 space-y-3 empty:hidden">
                  <ComparisonSummaryMessage session={currentComparison} />
                  {currentSummary === 'empty-library' && (
                    <p className="text-sm text-[#F8F2E9]" role="status">
                      Your reference library is empty, so nothing was compared. Add reference
                      tracks under Build Library, then compare again.
                    </p>
                  )}
                  {currentGroups.length > 0 && (
                    <ul className="space-y-2" aria-label="Reference classifications">
                      {currentGroups.flatMap(({ items }) =>
                        items.map(({ comparison, classification, coverage }) => (
                          <li
                            key={comparison.reference.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#4B4F55] bg-[#181A1C]/70 px-3 py-2"
                          >
                            <span className="min-w-0 truncate text-sm text-[#F8F2E9]">
                              {comparison.reference.title}
                            </span>
                            <span className="flex items-center gap-2 font-mono text-xs text-[#B3B6BA]">
                              {coverage
                                ? formatCoveragePercentage(coverage.percentage)
                                : 'No percentage'}
                              <MatchClassificationBadge classification={classification} />
                            </span>
                          </li>
                        )),
                      )}
                    </ul>
                  )}
                  {currentGroups.length > 0 && (
                    <p className="text-xs leading-relaxed text-[#B3B6BA]">
                      {COMPARISON_DISCLAIMER}
                    </p>
                  )}
                </div>
              )}
              {currentComparison?.status === 'cancelled' && (
                <p className="mt-4 text-xs text-[#EBC6A5]" role="status">
                  Comparison cancelled after checking {currentComparison.checkedReferenceCount}{' '}
                  references. Partial results are available.
                </p>
              )}
              {currentComparison?.error && (
                <p className="mt-4 flex items-start gap-2 text-xs text-rose-100" role="alert">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {currentComparison.error}
                </p>
              )}
              {currentComparison?.skippedReferenceCount ? (
                <p className="mt-2 text-xs text-[#B3B6BA]">
                  {currentComparison.skippedReferenceCount} library track(s) were not eligible
                  because processing is incomplete or failed.
                </p>
              ) : null}
            </GlassCard>
          )}
        </div>

        {/* Right Mathematics Panel (Right on xl desktop, below on tablet/mobile) */}
        <aside className="xl:col-span-4">
          <div className="xl:sticky xl:top-20">
            <MathPanel />
          </div>
        </aside>
      </div>
    </div>
  );
}
