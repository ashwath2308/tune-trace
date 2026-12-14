import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Database,
  FileAudio,
  FolderPlus,
  HardDrive,
  Layers,
  LoaderCircle,
  Lock,
  Search,
  Sigma,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { EmptyStatePanel } from '../components/ui/EmptyStatePanel';
import { GlassCard } from '../components/ui/GlassCard';
import { GlowButton } from '../components/ui/GlowButton';
import { MathematicalSignaturePanel } from '../components/library/MathematicalSignaturePanel';
import { decodeAudioFile } from '../lib/audio-decoder';
import { analyzeAudioWithFingerprints } from '../lib/audio-fingerprinting/fingerprint-client';
import {
  addProcessingReferenceTrack,
  completeReferenceTrack,
  computeReferenceFileDigest,
  deleteReferenceLibraryTrack,
  DuplicateReferenceTrackError,
  getDuplicateReferenceTrack,
  getReferenceLibraryTracks,
  renewReferenceTrackProcessingLease,
  recoverInterruptedReferenceTracks,
  updateReferenceTrackStatus,
} from '../lib/reference-library/reference-library-storage';
import type { MathematicalAudioSignature } from '../lib/reference-library/mathematical-signature-types';
import type {
  ReferenceLibraryTrackSummary,
} from '../lib/reference-library/reference-library-types';

type UploadJobStatus =
  | 'queued'
  | 'decoding'
  | 'checking'
  | 'analyzing'
  | 'saving'
  | 'completed'
  | 'duplicate'
  | 'failed'
  | 'cancelled';

interface SelectedFile {
  id: string;
  file: File;
  title: string;
}

interface UploadJob {
  id: string;
  fileName: string;
  title: string;
  status: UploadJobStatus;
  progress: number | null;
  fingerprintCount: number | null;
  duplicateTitle: string | null;
  error: string | null;
}

let fallbackId = 0;

function createId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `reference-${Date.now()}-${++fallbackId}`
  );
}

function titleFromFilename(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '') || fileName;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected library operation failed.';
}

function getJobStatusLabel(status: UploadJobStatus): string {
  switch (status) {
    case 'queued':
      return 'Waiting in batch';
    case 'decoding':
      return 'Validating and decoding locally';
    case 'checking':
      return 'Checking for an exact duplicate';
    case 'analyzing':
      return 'Generating mathematical signature and fingerprints in a worker';
    case 'saving':
      return 'Saving signature and fingerprints locally';
    case 'completed':
      return 'Added to reference library';
    case 'duplicate':
      return 'Duplicate skipped';
    case 'failed':
      return 'Processing failed';
    case 'cancelled':
      return 'Processing cancelled';
  }
}

function getLibraryStatusLabel(
  status: ReferenceLibraryTrackSummary['processingStatus'],
): string {
  if (status === 'completed') return 'Ready for future matching';
  if (status === 'processing') return 'Processing';
  if (status === 'cancelled') return 'Cancelled';
  return 'Processing failed';
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'Duration unavailable';
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return minutes > 0
    ? `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
    : `${seconds.toFixed(1)}s`;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString();
}

function getCompletedBatchCount(jobs: UploadJob[]): number {
  return jobs.filter(
    (job) =>
      job.status === 'completed' ||
      job.status === 'duplicate' ||
      job.status === 'failed' ||
      job.status === 'cancelled',
  ).length;
}

export function BuildLibraryPage() {
  const [libraryTracks, setLibraryTracks] = useState<ReferenceLibraryTrackSummary[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [artistName, setArtistName] = useState('');
  const [searchText, setSearchText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [deletingTrackId, setDeletingTrackId] = useState<string | null>(null);
  const [expandedSignatureTrackId, setExpandedSignatureTrackId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeControllerRef = useRef<AbortController | null>(null);
  const batchCancelledRef = useRef(false);
  const processingRef = useRef(false);
  const mountedRef = useRef(true);

  const refreshLibrary = useCallback(async () => {
    await recoverInterruptedReferenceTracks();
    const tracks = await getReferenceLibraryTracks();
    if (!mountedRef.current) return;
    setLibraryTracks(tracks);
    setLibraryError(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    batchCancelledRef.current = false;
    let active = true;

    const initializeLibrary = async () => {
      try {
        await refreshLibrary();
        if (active) {
          setLibraryError(null);
        }
      } catch (error) {
        if (active) setLibraryError(errorMessage(error));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void initializeLibrary();
    return () => {
      active = false;
      mountedRef.current = false;
      batchCancelledRef.current = true;
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
    };
  }, [refreshLibrary]);

  useEffect(() => {
    const refreshTimer = window.setInterval(() => {
      void refreshLibrary().catch((error: unknown) => {
        if (mountedRef.current) setLibraryError(errorMessage(error));
      });
    }, 30_000);
    return () => window.clearInterval(refreshTimer);
  }, [refreshLibrary]);

  const filteredTracks = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();
    if (!query) return libraryTracks;
    return libraryTracks.filter((track) =>
      [
        track.title,
        track.artistName ?? '',
        track.originalFilename,
        track.processingStatus,
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [libraryTracks, searchText]);

  const updateJob = useCallback((jobId: string, update: Partial<UploadJob>) => {
    if (!mountedRef.current) return;
    setJobs((currentJobs) =>
      currentJobs.map((job) => (job.id === jobId ? { ...job, ...update } : job)),
    );
  }, []);

  const handleFilesSelected = (files: FileList | null) => {
    if (!files) return;
    const selected = Array.from(files).map((file) => ({
      id: createId(),
      file,
      title: titleFromFilename(file.name),
    }));
    setSelectedFiles(selected);
    setJobs([]);
    setLibraryError(null);
  };

  const processBatch = async (
    batch: SelectedFile[],
    batchArtist: string | null,
  ) => {
    for (let index = 0; index < batch.length; index += 1) {
      const selected = batch[index]!;
      if (batchCancelledRef.current) {
        for (const remaining of batch.slice(index)) {
          updateJob(remaining.id, { status: 'cancelled', progress: null });
        }
        break;
      }

      updateJob(selected.id, {
        status: 'decoding',
        progress: null,
        error: null,
      });

      let decodedTrack: Awaited<ReturnType<typeof decodeAudioFile>> | null = null;
      let libraryTrackId: string | null = null;
      let libraryRecordCreated = false;
      let sourceDigest: string | null = null;
      let controller: AbortController | null = null;
      let leaseTimer: number | null = null;

      try {
        decodedTrack = await decodeAudioFile(selected.file);
        if (batchCancelledRef.current) {
          updateJob(selected.id, { status: 'cancelled' });
          continue;
        }

        updateJob(selected.id, { status: 'checking' });
        sourceDigest = await computeReferenceFileDigest(selected.file);
        const duplicate = await getDuplicateReferenceTrack(sourceDigest);
        if (duplicate) {
          updateJob(selected.id, {
            status: 'duplicate',
            duplicateTitle: duplicate.title,
            progress: null,
          });
          continue;
        }

        libraryTrackId = createId();
        await addProcessingReferenceTrack({
          id: libraryTrackId,
          title: selected.title.trim() || titleFromFilename(selected.file.name),
          artistName: batchArtist,
          originalFilename: selected.file.name,
          durationSeconds: decodedTrack.metadata.duration,
          sampleRate: decodedTrack.metadata.sampleRate,
          dateAdded: Date.now(),
          sourceDigest,
        });
        libraryRecordCreated = true;

        if (batchCancelledRef.current) {
          await updateReferenceTrackStatus(
            libraryTrackId,
            'cancelled',
            'Processing was cancelled before fingerprint extraction started.',
          );
          updateJob(selected.id, { status: 'cancelled' });
          continue;
        }

        controller = new AbortController();
        activeControllerRef.current = controller;
        leaseTimer = window.setInterval(() => {
          if (!libraryTrackId) return;
          void renewReferenceTrackProcessingLease(libraryTrackId).catch((error: unknown) => {
            if (mountedRef.current) setLibraryError(errorMessage(error));
            controller?.abort();
          });
        }, 15_000);
        updateJob(selected.id, {
          status: 'analyzing',
          progress: 0,
          duplicateTitle: null,
        });
        const analysis = await analyzeAudioWithFingerprints(
          decodedTrack.audioBuffer,
          Float32Array.from(decodedTrack.peaks),
          {
            signal: controller.signal,
            fileName: selected.file.name,
            onProgress: (progress) => {
              updateJob(selected.id, {
                status: 'analyzing',
                progress: progress.progress,
              });
            },
          },
        );
        if (controller.signal.aborted || batchCancelledRef.current) {
          throw new DOMException('Signature analysis was cancelled.', 'AbortError');
        }
        const fingerprints = analysis.fingerprints;
        if (fingerprints.records.length === 0) {
          throw new Error(
            'No fingerprints could be generated. This audio may be too short or unsuitable for fingerprint extraction.',
          );
        }

        const mathematicalSignature: MathematicalAudioSignature = {
          trackId: libraryTrackId,
          analysisVersion: analysis.features.featureExtractionVersion,
          processedAt: Date.now(),
          samplingRateHz: analysis.features.stftConfiguration.sampleRate,
          fftSize: analysis.features.stftConfiguration.fftSize,
          hopSize: analysis.features.stftConfiguration.hopSize,
          windowFunction: 'hann',
          waveformPeakEnvelope: analysis.waveformPeaks,
          features: analysis.features,
          fingerprintAlgorithmVersion: fingerprints.algorithmVersion,
          fingerprintHashFormat: fingerprints.hashFormat,
          fingerprintCount: fingerprints.records.length,
          fingerprintPeakCount: fingerprints.peaks.length,
          fingerprintConfiguration: fingerprints.configuration,
        };

        updateJob(selected.id, { status: 'saving', progress: 100 });
        await completeReferenceTrack(
          libraryTrackId,
          fingerprints,
          mathematicalSignature,
        );
        updateJob(selected.id, {
          status: 'completed',
          progress: 100,
          fingerprintCount: fingerprints.records.length,
        });
      } catch (error) {
        if (error instanceof DuplicateReferenceTrackError && sourceDigest) {
          try {
            const duplicate = await getDuplicateReferenceTrack(sourceDigest);
            if (duplicate) {
              updateJob(selected.id, {
                status: 'duplicate',
                duplicateTitle: duplicate.title,
                progress: null,
              });
              continue;
            }
          } catch (duplicateCheckError) {
            error = duplicateCheckError;
          }
        }

        const cancelled =
          controller?.signal.aborted === true ||
          (error instanceof DOMException && error.name === 'AbortError');
        let details = cancelled ? 'Processing was cancelled.' : errorMessage(error);
        if (libraryTrackId && libraryRecordCreated) {
          try {
            await updateReferenceTrackStatus(
              libraryTrackId,
              cancelled ? 'cancelled' : 'failed',
              details,
            );
          } catch (statusError) {
            details = `${details} Local status could not be updated: ${errorMessage(statusError)}`;
          }
        }
        updateJob(selected.id, {
          status: cancelled ? 'cancelled' : 'failed',
          progress: null,
          error: cancelled ? null : details,
        });
      } finally {
        if (leaseTimer !== null) window.clearInterval(leaseTimer);
        if (controller && activeControllerRef.current === controller) {
          activeControllerRef.current = null;
        }
        if (decodedTrack) URL.revokeObjectURL(decodedTrack.objectUrl);
      }
    }

    await refreshLibrary().catch((error: unknown) => {
      if (mountedRef.current) setLibraryError(errorMessage(error));
    });
  };

  const handleAddToLibrary = async () => {
    if (processingRef.current || selectedFiles.length === 0) return;
    const batch = selectedFiles;
    const batchArtist = artistName.trim() || null;
    processingRef.current = true;
    batchCancelledRef.current = false;
    setIsProcessing(true);
    setLibraryError(null);
    setSelectedFiles([]);
    setJobs(
      batch.map((selected) => ({
        id: selected.id,
        fileName: selected.file.name,
        title: selected.title.trim() || titleFromFilename(selected.file.name),
        status: 'queued',
        progress: null,
        fingerprintCount: null,
        duplicateTitle: null,
        error: null,
      })),
    );

    try {
      await processBatch(batch, batchArtist);
    } catch (error) {
      if (mountedRef.current) setLibraryError(errorMessage(error));
    } finally {
      processingRef.current = false;
      if (mountedRef.current) setIsProcessing(false);
    }
  };

  const handleCancelBatch = () => {
    batchCancelledRef.current = true;
    activeControllerRef.current?.abort();
  };

  const handleDeleteTrack = async (track: ReferenceLibraryTrackSummary) => {
    setDeletingTrackId(track.id);
    setLibraryError(null);
    try {
      await deleteReferenceLibraryTrack(track.id);
      setLibraryTracks((currentTracks) =>
        currentTracks.filter((currentTrack) => currentTrack.id !== track.id),
      );
    } catch (error) {
      setLibraryError(errorMessage(error));
    } finally {
      setDeletingTrackId(null);
    }
  };

  const completedBatchCount = getCompletedBatchCount(jobs);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#DDD6FE]/14 pb-6 sm:flex-row sm:items-end">
        <div>
          <Badge tone="violet" className="mb-3">
            <Database className="h-3 w-3 text-[#67E8F9]" />
            Reference Catalog
          </Badge>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Build Local Reference Library
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#DDD6FE]/90">
            Store fingerprints for music you own, have permission to use, or are licensed to store.
            Mathematical signatures and fingerprints stay in this browser on this device and are
            not synchronized.
          </p>
        </div>

        <GlowButton to="/check" size="sm">
          Go to New Check
          <ArrowRight className="h-3.5 w-3.5" />
        </GlowButton>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <GlassCard className="flex items-center gap-3.5 p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DDD6FE]/35 bg-[#8B5CF6]/20 text-white">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#DDD6FE]/80">
              Library Tracks
            </p>
            <p className="font-display text-lg font-semibold text-white">
              {libraryTracks.length} {libraryTracks.length === 1 ? 'Track' : 'Tracks'}
            </p>
          </div>
        </GlassCard>

        <GlassCard className="flex items-center gap-3.5 p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DDD6FE]/35 bg-[#8B5CF6]/20 text-white">
            <HardDrive className="h-4 w-4" />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#DDD6FE]/80">
              Storage Scope
            </p>
            <p className="font-display text-lg font-semibold text-white">This Browser Only</p>
          </div>
        </GlassCard>

        <GlassCard className="flex items-center gap-3.5 p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DDD6FE]/35 bg-[#1A1030] text-[#67E8F9]">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#DDD6FE]/80">
              Processing
            </p>
            <p className="font-display text-lg font-semibold text-white">Local · No Sync</p>
          </div>
        </GlassCard>
      </div>

      {libraryError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-950/35 px-4 py-3 text-sm text-rose-100"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <span>{libraryError}</span>
        </div>
      )}

      <GlassCard accent="violet" className="p-5 sm:p-7">
        <div className="mb-5">
          <h2 className="font-display text-lg font-semibold text-white">
            Add reference audio
          </h2>
          <p className="mt-1 text-sm text-[#DDD6FE]/85">
            Select one or more MP3 or WAV files. Each file is validated, decoded locally, and
            analyzed for a mathematical signature and fingerprints in one Web Worker pass.
            Original audio is not saved.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
          className="hidden"
          onChange={(event) => {
            handleFilesSelected(event.currentTarget.files);
            event.currentTarget.value = '';
          }}
        />

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <label className="block">
            <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#DDD6FE]/85">
              Artist name (optional, applies to this batch)
            </span>
            <input
              type="text"
              value={artistName}
              onChange={(event) => setArtistName(event.currentTarget.value)}
              className="w-full rounded-xl border border-[#DDD6FE]/20 bg-[#0B0615]/85 px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-[#A89BBF] focus:border-[#C4B5FD]/70 focus:ring-2 focus:ring-[#8B5CF6]/25"
              placeholder="Leave blank if unknown"
              disabled={isProcessing}
            />
          </label>

          <div className="flex items-end gap-3">
            <GlowButton
              variant="secondary"
              size="md"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
            >
              <FolderPlus className="h-4 w-4" />
              Select MP3/WAV files
            </GlowButton>
            {selectedFiles.length > 0 && (
              <span className="pb-2 font-mono text-xs text-[#DDD6FE]/80">
                {selectedFiles.length} selected
              </span>
            )}
          </div>
        </div>

        {selectedFiles.length > 0 && (
          <div className="mt-5 space-y-2">
            {selectedFiles.map((selected) => (
              <div
                key={selected.id}
                className="flex flex-col gap-2 rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/70 p-3 sm:flex-row sm:items-center"
              >
                <p className="flex min-w-0 items-center gap-2 text-xs text-[#DDD6FE]/80 sm:w-1/3">
                  <FileAudio className="h-4 w-4 shrink-0 text-[#67E8F9]" />
                  <span className="truncate">{selected.file.name}</span>
                </p>
                <label className="flex-1">
                  <span className="sr-only">Track title for {selected.file.name}</span>
                  <input
                    type="text"
                    value={selected.title}
                    onChange={(event) => {
                      const title = event.currentTarget.value;
                      setSelectedFiles((currentFiles) =>
                        currentFiles.map((currentFile) =>
                          currentFile.id === selected.id
                            ? { ...currentFile, title }
                            : currentFile,
                        ),
                      );
                    }}
                    className="w-full rounded-lg border border-[#DDD6FE]/15 bg-[#090510] px-3 py-2 text-sm text-white outline-none focus:border-[#C4B5FD]/70"
                    placeholder="Track title"
                    disabled={isProcessing}
                  />
                </label>
                <GlowButton
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${selected.file.name} from upload batch`}
                  onClick={() =>
                    setSelectedFiles((currentFiles) =>
                      currentFiles.filter((currentFile) => currentFile.id !== selected.id),
                    )
                  }
                  disabled={isProcessing}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Remove
                </GlowButton>
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <GlowButton
            size="md"
            onClick={() => void handleAddToLibrary()}
            disabled={selectedFiles.length === 0 || isProcessing}
          >
            <Database className="h-4 w-4" />
            Add {selectedFiles.length || ''} {selectedFiles.length === 1 ? 'track' : 'tracks'} to
            library
          </GlowButton>
          {isProcessing && (
            <GlowButton variant="secondary" size="md" onClick={handleCancelBatch}>
              <XCircle className="h-4 w-4" />
              Cancel batch
            </GlowButton>
          )}
          {isLoading && (
            <span className="inline-flex items-center gap-2 text-xs text-[#DDD6FE]/75">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Loading local library…
            </span>
          )}
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-[#A89BBF]">
          IndexedDB stores compact typed-array analysis data, fingerprints, and track metadata
          on this device only. It does not store the decoded PCM audio or original files. Large
          signatures can use substantial browser storage; quota errors are reported without
          removing other library entries.
        </p>
      </GlassCard>

      {jobs.length > 0 && (
        <GlassCard className="p-5 sm:p-6" aria-live="polite">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Upload processing
              </h2>
              <p className="mt-1 font-mono text-xs text-[#DDD6FE]/75">
                {completedBatchCount} of {jobs.length} finished
              </p>
            </div>
            {isProcessing && (
              <span className="inline-flex items-center gap-2 text-xs text-[#DDD6FE]/80">
                <LoaderCircle className="h-4 w-4 animate-spin text-[#67E8F9]" />
                Processing locally
              </span>
            )}
          </div>

          <ul className="space-y-3">
            {jobs.map((job) => (
              <li
                key={job.id}
                className="rounded-xl border border-[#DDD6FE]/15 bg-[#0B0615]/75 p-4"
              >
                <div className="flex items-start gap-3">
                  {job.status === 'completed' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  ) : job.status === 'failed' ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                  ) : job.status === 'analyzing' || job.status === 'decoding' ? (
                    <LoaderCircle className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#67E8F9]" />
                  ) : (
                    <FileAudio className="mt-0.5 h-4 w-4 shrink-0 text-[#A89BBF]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-semibold text-white">
                      {job.title}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#DDD6FE]/75">
                      {job.fileName} · {getJobStatusLabel(job.status)}
                    </p>
                    {job.status === 'analyzing' && job.progress !== null && (
                      <div
                        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#090510]"
                        role="progressbar"
                        aria-label={`Signature and fingerprint progress for ${job.fileName}`}
                        aria-valuenow={Math.round(job.progress)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] via-[#C4B5FD] to-[#67E8F9]"
                          style={{
                            width: `${Math.min(100, Math.max(0, job.progress))}%`,
                          }}
                        />
                      </div>
                    )}
                    {job.status === 'completed' && job.fingerprintCount !== null && (
                      <p className="mt-1 text-xs text-[#DDD6FE]">
                        {job.fingerprintCount.toLocaleString()} fingerprints and mathematical signature saved
                      </p>
                    )}
                    {job.status === 'duplicate' && (
                      <p className="mt-1 text-xs text-amber-200">
                        Exact duplicate skipped
                        {job.duplicateTitle ? `; already stored as “${job.duplicateTitle}”.` : '.'}
                      </p>
                    )}
                    {job.error && (
                      <p role="alert" className="mt-2 text-xs leading-relaxed text-rose-200">
                        {job.error}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      <section aria-labelledby="library-heading">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#DDD6FE]/80">
              Persistent reference tracks
            </p>
            <h2 id="library-heading" className="mt-1 font-display text-xl font-semibold text-white">
              Your Library
            </h2>
          </div>
          {libraryTracks.length > 0 && (
            <label className="relative block sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A89BBF]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchText}
                onChange={(event) => setSearchText(event.currentTarget.value)}
                aria-label="Search reference library"
                placeholder="Search title, artist, filename"
                className="w-full rounded-xl border border-[#DDD6FE]/20 bg-[#0B0615]/85 py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-[#A89BBF] focus:border-[#C4B5FD]/70"
              />
            </label>
          )}
        </div>

        {isLoading ? (
          <GlassCard className="flex items-center justify-center gap-2 p-8 text-sm text-[#DDD6FE]/80">
            <LoaderCircle className="h-4 w-4 animate-spin" />
            Loading library records…
          </GlassCard>
        ) : libraryTracks.length === 0 ? (
          <EmptyStatePanel
            icon={<FolderPlus className="h-6 w-6" />}
            eyebrow="Library Empty"
            title="Your local reference library is empty"
            description="Add licensed reference audio above. TuneTrace stores its mathematical signature and fingerprint data locally; it does not store the original audio."
            secondaryNote="Current browser and device only · No remote catalog connection"
          />
        ) : filteredTracks.length === 0 ? (
          <EmptyStatePanel
            icon={<Search className="h-6 w-6" />}
            eyebrow="No Search Results"
            title="No tracks match that search"
            description="Try another title, artist, filename, or processing status."
          />
        ) : (
          <ul className="space-y-3">
            {filteredTracks.map((track) => (
              <li key={track.id}>
                <GlassCard className="p-4 sm:p-5">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 items-start gap-3">
                      {track.processingStatus === 'completed' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                      ) : track.processingStatus === 'processing' ? (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-base font-semibold text-white">
                          {track.title}
                        </h3>
                        <p className="mt-0.5 text-sm text-[#DDD6FE]/80">
                          {track.artistName || 'Artist not provided'}
                        </p>
                        <p className="mt-1 truncate font-mono text-[11px] text-[#A89BBF]">
                          {track.originalFilename} · {formatDuration(track.durationSeconds)} ·{' '}
                          {(track.sampleRate / 1000).toFixed(1)} kHz · Added {formatDate(track.dateAdded)}
                        </p>
                        <p className="mt-1 text-xs text-[#DDD6FE]/85">
                          {getLibraryStatusLabel(track.processingStatus)} ·{' '}
                          {track.fingerprintCount.toLocaleString()} fingerprints
                          {track.fingerprintAlgorithmVersion &&
                            ` · Algorithm ${track.fingerprintAlgorithmVersion}`}
                        </p>
                        {track.errorDetails && (
                          <p role="alert" className="mt-2 text-xs text-rose-200">
                            {track.errorDetails}
                          </p>
                        )}
                        {track.processingStatus === 'completed' && (
                          <button
                            type="button"
                            aria-expanded={expandedSignatureTrackId === track.id}
                            aria-controls={`signature-${track.id}`}
                            onClick={() =>
                              setExpandedSignatureTrackId((currentTrackId) =>
                                currentTrackId === track.id ? null : track.id,
                              )
                            }
                            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#67E8F9]/25 bg-[#67E8F9]/5 px-3 py-2 text-xs font-medium text-[#CFFAFE] transition-colors hover:bg-[#67E8F9]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#67E8F9]/60"
                          >
                            <Sigma className="h-3.5 w-3.5" />
                            {expandedSignatureTrackId === track.id
                              ? 'Hide mathematical signature'
                              : 'View mathematical signature'}
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform ${
                                expandedSignatureTrackId === track.id ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                    <GlowButton
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${track.title} from library`}
                      onClick={() => void handleDeleteTrack(track)}
                      disabled={
                        deletingTrackId === track.id ||
                        track.processingStatus === 'processing'
                      }
                    >
                      {deletingTrackId === track.id ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Delete
                    </GlowButton>
                  </div>
                  {expandedSignatureTrackId === track.id && (
                    <div id={`signature-${track.id}`}>
                      <MathematicalSignaturePanel track={track} />
                    </div>
                  )}
                </GlassCard>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
