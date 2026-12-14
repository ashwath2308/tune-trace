import type {
  FingerprintRecord,
  FingerprintSet,
} from '../audio-fingerprinting/fingerprint-types';
import { fingerprintConfigurationsEqual } from '../audio-fingerprinting/fingerprint-config';
import type {
  MathematicalAudioSignature,
  MathematicalSignatureDetails,
  StoredMathematicalComparisonFeatures,
} from './mathematical-signature-types';
import {
  createMathematicalComparisonFeatures,
  MATHEMATICAL_COMPARISON_VERSION,
  type MathematicalComparisonFeatures,
} from '../audio-features/mathematical-comparison';
import { FEATURE_EXTRACTION_VERSION } from '../audio-features/feature-types';
import type {
  NewReferenceLibraryTrack,
  ReferenceLibraryTrack,
  ReferenceLibraryTrackSummary,
  ReferenceLibraryProcessingStatus,
  StoredFingerprintColumns,
  StoredReferenceLibraryTrack,
} from './reference-library-types';

const DATABASE_NAME = 'tunetrace-reference-library';
const DATABASE_VERSION = 2;
const TRACKS_STORE = 'tracks';
const COMPARISON_FEATURES_STORE = 'comparison-features';
const ACTIVE_DIGEST_INDEX = 'activeSourceDigest';
const PROCESSING_LEASE_DURATION_MS = 60_000;

let databasePromise: Promise<IDBDatabase> | null = null;

export class DuplicateReferenceTrackError extends Error {
  constructor() {
    super('This exact audio file is already being processed or is in the library.');
    this.name = 'DuplicateReferenceTrackError';
  }
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(
      new Error('IndexedDB is unavailable. The reference library requires browser storage.'),
    );
  }

  if (!databasePromise) {
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      let settled = false;
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(TRACKS_STORE)) {
          const store = database.createObjectStore(TRACKS_STORE, { keyPath: 'id' });
          store.createIndex(ACTIVE_DIGEST_INDEX, 'activeSourceDigest', { unique: true });
        }
        if (!database.objectStoreNames.contains(COMPARISON_FEATURES_STORE)) {
          database.createObjectStore(COMPARISON_FEATURES_STORE, { keyPath: 'trackId' });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        if (settled) {
          database.close();
          return;
        }
        database.onversionchange = () => {
          database.close();
          databasePromise = null;
        };
        settled = true;
        resolve(database);
      };
      request.onerror = () => {
        if (settled) return;
        settled = true;
        reject(
          request.error ??
            new Error('The local reference-library database could not be opened.'),
        );
      };
      request.onblocked = () => {
        if (settled) return;
        settled = true;
        reject(
          new Error('The reference-library database is blocked by another open browser tab.'),
        );
      };
    });
    databasePromise = opening.catch((error: unknown) => {
      databasePromise = null;
      throw error;
    });
  }

  const openedDatabase = databasePromise;
  if (!openedDatabase) {
    return Promise.reject(new Error('The local reference-library database did not initialize.'));
  }
  return openedDatabase;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('A reference-library storage request failed.'));
  });
}

function transactionResult(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error ??
          new Error('The reference-library storage transaction was aborted.'),
      );
    transaction.onerror = () =>
      reject(
        transaction.error ??
          new Error('The reference-library storage transaction failed.'),
      );
  });
}

function describeStorageError(operation: string, error: unknown): Error {
  if (error instanceof DuplicateReferenceTrackError) return error;
  if (error instanceof Error && error.name === 'ConstraintError') {
    return new DuplicateReferenceTrackError();
  }
  const detail = error instanceof Error ? error.message : String(error);
  return new Error(`Unable to ${operation} in the local reference library: ${detail}`);
}

function toSummary(
  record: StoredReferenceLibraryTrack,
): ReferenceLibraryTrackSummary {
  const {
    id,
    title,
    artistName,
    originalFilename,
    durationSeconds,
    sampleRate,
    fingerprintCount,
    fingerprintAlgorithmVersion,
    fingerprintHashFormat,
    dateAdded,
    processingStatus,
    errorDetails,
  } = record;
  return {
    id,
    title,
    artistName,
    originalFilename,
    durationSeconds,
    sampleRate,
    fingerprintCount,
    fingerprintAlgorithmVersion,
    fingerprintHashFormat,
    dateAdded,
    processingStatus,
    errorDetails,
  };
}

function encodeFingerprintSet(fingerprints: FingerprintSet): StoredFingerprintColumns {
  const peakIndices = new Map(fingerprints.peaks.map((peak, index) => [peak, index]));
  const recordAnchorPeakIndices = new Uint32Array(fingerprints.records.length);
  const recordTargetPeakIndices = new Uint32Array(fingerprints.records.length);
  const recordDeltaFrames = new Uint16Array(fingerprints.records.length);
  const hashes = new Uint32Array(fingerprints.records.length);

  fingerprints.records.forEach((record, index) => {
    const anchorIndex = peakIndices.get(record.anchor);
    const targetIndex = peakIndices.get(record.target);
    if (anchorIndex === undefined || targetIndex === undefined) {
      throw new Error('Fingerprint records do not reference the source peak list.');
    }
    if (
      !Number.isInteger(record.deltaFrames) ||
      record.deltaFrames < 0 ||
      record.deltaFrames > 65_535 ||
      !Number.isInteger(record.hash) ||
      record.hash < 0 ||
      record.hash > 0xffff_ffff
    ) {
      throw new Error('Fingerprint record values are outside the stored format limits.');
    }
    recordAnchorPeakIndices[index] = anchorIndex;
    recordTargetPeakIndices[index] = targetIndex;
    recordDeltaFrames[index] = record.deltaFrames;
    hashes[index] = record.hash;
  });

  const peakFrequencyBins = new Uint16Array(fingerprints.peaks.length);
  const peakFrequencyHz = new Float32Array(fingerprints.peaks.length);
  const peakFrameIndices = new Uint32Array(fingerprints.peaks.length);
  const peakTimes = new Float32Array(fingerprints.peaks.length);
  const peakMagnitudes = new Float32Array(fingerprints.peaks.length);
  const peakNormalizedStrengths = new Float32Array(fingerprints.peaks.length);

  fingerprints.peaks.forEach((peak, index) => {
    if (
      !Number.isInteger(peak.frequencyBin) ||
      peak.frequencyBin < 0 ||
      peak.frequencyBin > 65_535 ||
      !Number.isInteger(peak.frameIndex) ||
      peak.frameIndex < 0
    ) {
      throw new Error('Fingerprint peak values are outside the stored format limits.');
    }
    peakFrequencyBins[index] = peak.frequencyBin;
    peakFrequencyHz[index] = peak.frequencyHz;
    peakFrameIndices[index] = peak.frameIndex;
    peakTimes[index] = peak.timeSeconds;
    peakMagnitudes[index] = peak.magnitude;
    peakNormalizedStrengths[index] = peak.normalizedStrength;
  });

  return {
    configuration: fingerprints.configuration,
    metadata: fingerprints.metadata,
    warnings: fingerprints.warnings,
    peakFrequencyBins,
    peakFrequencyHz,
    peakFrameIndices,
    peakTimes,
    peakMagnitudes,
    peakNormalizedStrengths,
    recordAnchorPeakIndices,
    recordTargetPeakIndices,
    recordDeltaFrames,
    hashes,
  };
}

function decodeFingerprintSet(
  record: StoredReferenceLibraryTrack,
): FingerprintSet | null {
  const columns = record.fingerprintColumns;
  if (!columns) {
    if (record.processingStatus === 'completed') {
      throw new Error(`Completed library track "${record.title}" has no fingerprint data.`);
    }
    return null;
  }

  const peakCount = columns.peakFrequencyBins.length;
  const peakColumns = [
    columns.peakFrequencyHz,
    columns.peakFrameIndices,
    columns.peakTimes,
    columns.peakMagnitudes,
    columns.peakNormalizedStrengths,
  ];
  if (peakColumns.some((column) => column.length !== peakCount)) {
    throw new Error(`Library track "${record.title}" has inconsistent peak data.`);
  }

  const recordCount = columns.hashes.length;
  const recordColumns = [
    columns.recordAnchorPeakIndices,
    columns.recordTargetPeakIndices,
    columns.recordDeltaFrames,
  ];
  if (recordColumns.some((column) => column.length !== recordCount)) {
    throw new Error(`Library track "${record.title}" has inconsistent fingerprint data.`);
  }

  const peaks = Array.from({ length: peakCount }, (_, index) => ({
    frequencyBin: columns.peakFrequencyBins[index]!,
    frequencyHz: columns.peakFrequencyHz[index]!,
    frameIndex: columns.peakFrameIndices[index]!,
    timeSeconds: columns.peakTimes[index]!,
    magnitude: columns.peakMagnitudes[index]!,
    normalizedStrength: columns.peakNormalizedStrengths[index]!,
  }));
  const records: FingerprintRecord[] = Array.from(
    { length: recordCount },
    (_, index) => {
      const anchorIndex = columns.recordAnchorPeakIndices[index]!;
      const targetIndex = columns.recordTargetPeakIndices[index]!;
      const anchor = peaks[anchorIndex];
      const target = peaks[targetIndex];
      if (!anchor || !target) {
        throw new Error(`Library track "${record.title}" references a missing peak.`);
      }
      return {
        anchor,
        target,
        deltaFrames: columns.recordDeltaFrames[index]!,
        hash: columns.hashes[index]!,
      };
    },
  );

  if (!record.fingerprintAlgorithmVersion || !record.fingerprintHashFormat) {
    throw new Error(`Library track "${record.title}" is missing fingerprint format metadata.`);
  }

  return {
    algorithmVersion: record.fingerprintAlgorithmVersion,
    hashFormat: record.fingerprintHashFormat,
    configuration: columns.configuration,
    metadata: columns.metadata,
    peaks,
    records,
    warnings: columns.warnings,
  };
}

function validateSignatureShape(
  trackId: string,
  signature: MathematicalAudioSignature,
): void {
  const { features } = signature;
  const { stftConfiguration } = features;
  const frameCount = features.frameTimestamps.length;
  if (
    signature.trackId !== trackId ||
    signature.analysisVersion.length === 0 ||
    !Number.isFinite(signature.processedAt) ||
    !Number.isFinite(signature.samplingRateHz) ||
    !Number.isInteger(signature.fftSize) ||
    !Number.isInteger(signature.hopSize) ||
    signature.windowFunction !== 'hann' ||
    signature.samplingRateHz !== stftConfiguration.sampleRate ||
    features.metadata.analysisSampleRate !== signature.samplingRateHz ||
    signature.fftSize !== stftConfiguration.fftSize ||
    signature.hopSize !== stftConfiguration.hopSize ||
    features.featureExtractionVersion !== signature.analysisVersion ||
    !(signature.waveformPeakEnvelope instanceof Float32Array) ||
    !(features.frequencyBins instanceof Float32Array) ||
    !(features.frameTimestamps instanceof Float32Array) ||
    !(features.spectrogram instanceof Float32Array) ||
    !(features.chroma instanceof Float32Array) ||
    !(features.onsetStrength instanceof Float32Array) ||
    !(features.onsetTimestamps instanceof Float32Array) ||
    features.frequencyBins.length !== stftConfiguration.binCount ||
    features.spectrogram.length !== frameCount * stftConfiguration.binCount ||
    features.chroma.length !== frameCount * 12 ||
    features.onsetStrength.length !== frameCount ||
    signature.waveformPeakEnvelope.length === 0
  ) {
    throw new Error(`Mathematical signature for track "${trackId}" is incomplete or inconsistent.`);
  }
}

function validateSignatureAgainstFingerprints(
  trackId: string,
  fingerprints: FingerprintSet,
  signature: MathematicalAudioSignature,
): void {
  validateSignatureShape(trackId, signature);
  if (
    signature.fingerprintCount !== fingerprints.records.length ||
    signature.fingerprintPeakCount !== fingerprints.peaks.length ||
    signature.fingerprintAlgorithmVersion !== fingerprints.algorithmVersion ||
    signature.fingerprintHashFormat !== fingerprints.hashFormat ||
    !fingerprintConfigurationsEqual(
      signature.fingerprintConfiguration,
      fingerprints.configuration,
    ) ||
    signature.features.metadata.durationSeconds !== fingerprints.metadata.durationSeconds ||
    signature.samplingRateHz !== fingerprints.metadata.stftConfiguration.sampleRate ||
    signature.fftSize !== fingerprints.metadata.stftConfiguration.fftSize ||
    signature.hopSize !== fingerprints.metadata.stftConfiguration.hopSize
  ) {
    throw new Error(`Mathematical signature for track "${trackId}" does not match its fingerprints.`);
  }
}

function encodeComparisonFeatures(
  trackId: string,
  signature: MathematicalAudioSignature,
): StoredMathematicalComparisonFeatures {
  return {
    trackId,
    comparisonVersion: MATHEMATICAL_COMPARISON_VERSION,
    ...createMathematicalComparisonFeatures(signature.features),
  };
}

function isValidStoredComparisonFeatures(
  trackId: string,
  stored: StoredMathematicalComparisonFeatures,
): boolean {
  return (
    stored.trackId === trackId &&
    stored.comparisonVersion === MATHEMATICAL_COMPARISON_VERSION &&
    typeof stored.analysisVersion === 'string' &&
    stored.analysisVersion.length > 0 &&
    Number.isFinite(stored.sampleRateHz) &&
    Number.isInteger(stored.fftSize) &&
    stored.fftSize > 1 &&
    Number.isInteger(stored.hopSize) &&
    stored.hopSize > 0 &&
    Number.isInteger(stored.frameStride) &&
    stored.frameStride > 0 &&
    Number.isFinite(stored.framePeriodSeconds) &&
    stored.framePeriodSeconds > 0 &&
    Number.isFinite(stored.durationSeconds) &&
    stored.durationSeconds > 0 &&
    Number.isInteger(stored.frameCount) &&
    stored.frameCount > 0 &&
    stored.chroma instanceof Float32Array &&
    stored.chroma.length === stored.frameCount * 12 &&
    stored.onsetStrength instanceof Float32Array &&
    stored.onsetStrength.length === stored.frameCount &&
    stored.chroma.every((value) => Number.isFinite(value) && value >= 0) &&
    stored.onsetStrength.every((value) => Number.isFinite(value) && value >= 0)
  );
}

function decodeComparisonFeatures(
  stored: StoredMathematicalComparisonFeatures,
): MathematicalComparisonFeatures {
  const { trackId: _trackId, comparisonVersion: _comparisonVersion, ...features } = stored;
  return features;
}

function createMathematicalSignatureDetails(
  record: StoredReferenceLibraryTrack,
): MathematicalSignatureDetails {
  const signature = record.mathematicalSignature ?? null;
  const columns = record.fingerprintColumns;
  if (columns) {
    const peakCount = columns.peakFrequencyBins.length;
    if (
      columns.peakFrequencyHz.length !== peakCount ||
      columns.peakFrameIndices.length !== peakCount ||
      columns.peakTimes.length !== peakCount ||
      columns.peakMagnitudes.length !== peakCount ||
      columns.peakNormalizedStrengths.length !== peakCount ||
      columns.recordAnchorPeakIndices.length !== columns.hashes.length ||
      columns.recordTargetPeakIndices.length !== columns.hashes.length ||
      columns.recordDeltaFrames.length !== columns.hashes.length
    ) {
      throw new Error(`Library track "${record.title}" has inconsistent fingerprint preview data.`);
    }
  }
  if (signature) {
    validateSignatureShape(record.id, signature);
    if (
      signature.fingerprintCount !== record.fingerprintCount ||
      signature.fingerprintAlgorithmVersion !== record.fingerprintAlgorithmVersion ||
      signature.fingerprintHashFormat !== record.fingerprintHashFormat ||
      !columns ||
      columns.hashes.length !== signature.fingerprintCount ||
      columns.peakFrequencyBins.length !== signature.fingerprintPeakCount ||
      !fingerprintConfigurationsEqual(
        signature.fingerprintConfiguration,
        columns.configuration,
      )
    ) {
      throw new Error(`Mathematical signature for track "${record.id}" does not match its library metadata.`);
    }
  }

  const peakCount = columns?.peakFrequencyBins.length ?? 0;
  const previewSize = Math.min(256, peakCount);
  const spectralPeakPreview = Array.from({ length: previewSize }, (_, index) => {
    const peakIndex =
      previewSize <= 1
        ? 0
        : Math.round((index * (peakCount - 1)) / (previewSize - 1));
    return {
      frequencyBin: columns!.peakFrequencyBins[peakIndex]!,
      frequencyHz: columns!.peakFrequencyHz[peakIndex]!,
      frameIndex: columns!.peakFrameIndices[peakIndex]!,
      timeSeconds: columns!.peakTimes[peakIndex]!,
      magnitude: columns!.peakMagnitudes[peakIndex]!,
      normalizedStrength: columns!.peakNormalizedStrengths[peakIndex]!,
    };
  });

  return {
    signature,
    fingerprintPeakCount: peakCount,
    fingerprintConfiguration: columns?.configuration ?? null,
    spectralPeakPreview,
    fingerprintHashPreview: columns?.hashes.slice(0, 16) ?? new Uint32Array(),
  };
}

export async function computeReferenceFileDigest(file: File): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('This browser does not support local duplicate-file detection.');
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export async function getDuplicateReferenceTrack(
  sourceDigest: string,
): Promise<ReferenceLibraryTrackSummary | null> {
  try {
    const database = await openDatabase();
    const transaction = database.transaction(TRACKS_STORE, 'readonly');
    const result = await Promise.all([
      requestResult(
        transaction
          .objectStore(TRACKS_STORE)
          .index(ACTIVE_DIGEST_INDEX)
          .get(sourceDigest) as IDBRequest<StoredReferenceLibraryTrack | undefined>,
      ),
      transactionResult(transaction),
    ]);
    return result[0] ? toSummary(result[0]) : null;
  } catch (error) {
    throw describeStorageError('check for duplicate audio', error);
  }
}

export async function addProcessingReferenceTrack(
  input: NewReferenceLibraryTrack,
): Promise<void> {
  const { sourceDigest, ...trackDetails } = input;
  const record: StoredReferenceLibraryTrack = {
    ...trackDetails,
    activeSourceDigest: sourceDigest,
    processingLeaseExpiresAt: Date.now() + PROCESSING_LEASE_DURATION_MS,
    fingerprintCount: 0,
    fingerprintAlgorithmVersion: null,
    fingerprintHashFormat: null,
    processingStatus: 'processing',
    errorDetails: null,
  };

  try {
    const database = await openDatabase();
    const transaction = database.transaction(TRACKS_STORE, 'readwrite');
    const store = transaction.objectStore(TRACKS_STORE);
    await Promise.all([
      requestResult(store.add(record)),
      transactionResult(transaction),
    ]);
  } catch (error) {
    throw describeStorageError('begin processing this track', error);
  }
}

export async function completeReferenceTrack(
  id: string,
  fingerprints: FingerprintSet,
  mathematicalSignature: MathematicalAudioSignature,
): Promise<void> {
  validateSignatureAgainstFingerprints(id, fingerprints, mathematicalSignature);
  const fingerprintColumns = encodeFingerprintSet(fingerprints);
  const comparisonFeatures = encodeComparisonFeatures(id, mathematicalSignature);
  try {
    const database = await openDatabase();
    const transaction = database.transaction(
      [TRACKS_STORE, COMPARISON_FEATURES_STORE],
      'readwrite',
    );
    const store = transaction.objectStore(TRACKS_STORE);
    const comparisonStore = transaction.objectStore(COMPARISON_FEATURES_STORE);
    let operationError: Error | null = null;
    const request = store.get(id) as IDBRequest<StoredReferenceLibraryTrack | undefined>;
    request.onsuccess = () => {
      const record = request.result;
      if (!record || record.processingStatus !== 'processing') {
        operationError = new Error(
          `Track "${id}" is missing or is no longer being processed.`,
        );
        transaction.abort();
        return;
      }
      record.processingStatus = 'completed';
      record.fingerprintCount = fingerprints.records.length;
      record.fingerprintAlgorithmVersion = fingerprints.algorithmVersion;
      record.fingerprintHashFormat = fingerprints.hashFormat;
      record.fingerprintColumns = fingerprintColumns;
      record.mathematicalSignature = mathematicalSignature;
      record.errorDetails = null;
      delete record.processingLeaseExpiresAt;
      store.put(record);
      comparisonStore.put(comparisonFeatures);
    };

    try {
      await transactionResult(transaction);
    } catch (error) {
      throw operationError ?? error;
    }
  } catch (error) {
    throw describeStorageError('save fingerprints and the mathematical signature', error);
  }
}

export async function saveReferenceTrackMathematicalSignature(
  id: string,
  sourceDigest: string,
  fingerprints: FingerprintSet,
  mathematicalSignature: MathematicalAudioSignature,
): Promise<void> {
  validateSignatureAgainstFingerprints(id, fingerprints, mathematicalSignature);
  const comparisonFeatures = encodeComparisonFeatures(id, mathematicalSignature);
  try {
    const database = await openDatabase();
    const transaction = database.transaction(
      [TRACKS_STORE, COMPARISON_FEATURES_STORE],
      'readwrite',
    );
    const store = transaction.objectStore(TRACKS_STORE);
    const comparisonStore = transaction.objectStore(COMPARISON_FEATURES_STORE);
    let operationError: Error | null = null;
    const request = store.get(id) as IDBRequest<StoredReferenceLibraryTrack | undefined>;
    request.onsuccess = () => {
      const record = request.result;
      if (!record || record.processingStatus !== 'completed') {
        operationError = new Error(`Completed library track "${id}" was not found.`);
        transaction.abort();
        return;
      }
      if (!record.activeSourceDigest || record.activeSourceDigest !== sourceDigest) {
        operationError = new Error(
          'The selected audio does not match the original file for this library track.',
        );
        transaction.abort();
        return;
      }
      const storedHashes = record.fingerprintColumns?.hashes;
      if (
        !storedHashes ||
        storedHashes.length !== fingerprints.records.length ||
        fingerprints.records.some((fingerprint, index) => storedHashes[index] !== fingerprint.hash) ||
        record.fingerprintAlgorithmVersion !== fingerprints.algorithmVersion ||
        record.fingerprintHashFormat !== fingerprints.hashFormat ||
        !record.fingerprintColumns ||
        !fingerprintConfigurationsEqual(
          record.fingerprintColumns.configuration,
          fingerprints.configuration,
        )
      ) {
        operationError = new Error(
          'The selected audio generated fingerprints that do not match the saved track.',
        );
        transaction.abort();
        return;
      }
      record.mathematicalSignature = mathematicalSignature;
      store.put(record);
      comparisonStore.put(comparisonFeatures);
    };

    try {
      await transactionResult(transaction);
    } catch (error) {
      throw operationError ?? error;
    }
  } catch (error) {
    throw describeStorageError('save the mathematical signature', error);
  }
}

export async function updateReferenceTrackStatus(
  id: string,
  status: Extract<ReferenceLibraryProcessingStatus, 'failed' | 'cancelled'>,
  errorDetails: string | null,
): Promise<void> {
  try {
    const database = await openDatabase();
    const transaction = database.transaction(
      [TRACKS_STORE, COMPARISON_FEATURES_STORE],
      'readwrite',
    );
    const store = transaction.objectStore(TRACKS_STORE);
    const comparisonStore = transaction.objectStore(COMPARISON_FEATURES_STORE);
    let operationError: Error | null = null;
    const request = store.get(id) as IDBRequest<StoredReferenceLibraryTrack | undefined>;
    request.onsuccess = () => {
      const record = request.result;
      if (!record) {
        operationError = new Error(`Track "${id}" was not found in the library.`);
        transaction.abort();
        return;
      }
      record.processingStatus = status;
      record.fingerprintCount = 0;
      record.fingerprintAlgorithmVersion = null;
      record.fingerprintHashFormat = null;
      record.errorDetails = errorDetails;
      delete record.activeSourceDigest;
      delete record.processingLeaseExpiresAt;
      delete record.fingerprintColumns;
      delete record.mathematicalSignature;
      store.put(record);
      comparisonStore.delete(id);
    };

    try {
      await transactionResult(transaction);
    } catch (error) {
      throw operationError ?? error;
    }
  } catch (error) {
    throw describeStorageError('update track processing status', error);
  }
}

export async function recoverInterruptedReferenceTracks(): Promise<number> {
  try {
    const database = await openDatabase();
    const transaction = database.transaction(
      [TRACKS_STORE, COMPARISON_FEATURES_STORE],
      'readwrite',
    );
    const store = transaction.objectStore(TRACKS_STORE);
    const comparisonStore = transaction.objectStore(COMPARISON_FEATURES_STORE);
    let recoveredCount = 0;
    const request = store.getAll() as IDBRequest<StoredReferenceLibraryTrack[]>;
    request.onsuccess = () => {
      for (const record of request.result) {
        if (
          record.processingStatus !== 'processing' ||
          (record.processingLeaseExpiresAt ?? 0) > Date.now()
        ) {
          continue;
        }
        record.processingStatus = 'failed';
        record.fingerprintCount = 0;
        record.errorDetails =
          'Fingerprint processing was interrupted before the track was saved.';
        delete record.activeSourceDigest;
        delete record.processingLeaseExpiresAt;
        delete record.fingerprintColumns;
        delete record.mathematicalSignature;
        store.put(record);
        comparisonStore.delete(record.id);
        recoveredCount += 1;
      }
    };
    await transactionResult(transaction);
    return recoveredCount;
  } catch (error) {
    throw describeStorageError('recover interrupted track processing', error);
  }
}

export async function renewReferenceTrackProcessingLease(id: string): Promise<void> {
  try {
    const database = await openDatabase();
    const transaction = database.transaction(TRACKS_STORE, 'readwrite');
    const store = transaction.objectStore(TRACKS_STORE);
    let operationError: Error | null = null;
    const request = store.get(id) as IDBRequest<StoredReferenceLibraryTrack | undefined>;
    request.onsuccess = () => {
      const record = request.result;
      if (!record || record.processingStatus !== 'processing') {
        operationError = new Error(`Track "${id}" is no longer processing.`);
        transaction.abort();
        return;
      }
      record.processingLeaseExpiresAt = Date.now() + PROCESSING_LEASE_DURATION_MS;
      store.put(record);
    };

    try {
      await transactionResult(transaction);
    } catch (error) {
      throw operationError ?? error;
    }
  } catch (error) {
    throw describeStorageError('renew the active processing lease', error);
  }
}

export async function getReferenceLibraryTracks(): Promise<
  ReferenceLibraryTrackSummary[]
> {
  try {
    const database = await openDatabase();
    const transaction = database.transaction(TRACKS_STORE, 'readonly');
    const result = await Promise.all([
      requestResult(
        transaction.objectStore(TRACKS_STORE).getAll() as IDBRequest<
          StoredReferenceLibraryTrack[]
        >,
      ),
      transactionResult(transaction),
    ]);
    return result[0]
      .map(toSummary)
      .sort((left, right) => right.dateAdded - left.dateAdded);
  } catch (error) {
    throw describeStorageError('retrieve tracks', error);
  }
}

export async function getReferenceLibraryTrack(
  id: string,
): Promise<ReferenceLibraryTrack | null> {
  try {
    const database = await openDatabase();
    const transaction = database.transaction(TRACKS_STORE, 'readonly');
    const result = await Promise.all([
      requestResult(
        transaction
          .objectStore(TRACKS_STORE)
          .get(id) as IDBRequest<StoredReferenceLibraryTrack | undefined>,
      ),
      transactionResult(transaction),
    ]);
    const record = result[0];
    if (!record) return null;
    return {
      ...toSummary(record),
      fingerprints: decodeFingerprintSet(record),
    };
  } catch (error) {
    throw describeStorageError('retrieve a track and its fingerprints', error);
  }
}

export async function getReferenceLibraryMathematicalSignature(
  id: string,
): Promise<MathematicalSignatureDetails | null> {
  try {
    const database = await openDatabase();
    const transaction = database.transaction(TRACKS_STORE, 'readonly');
    const result = await Promise.all([
      requestResult(
        transaction
          .objectStore(TRACKS_STORE)
          .get(id) as IDBRequest<StoredReferenceLibraryTrack | undefined>,
      ),
      transactionResult(transaction),
    ]);
    const record = result[0];
    return record ? createMathematicalSignatureDetails(record) : null;
  } catch (error) {
    throw describeStorageError('retrieve a mathematical signature', error);
  }
}

export async function getReferenceLibraryMathematicalComparisonFeatures(
  id: string,
): Promise<MathematicalComparisonFeatures | null> {
  try {
    const database = await openDatabase();
    const comparisonTransaction = database.transaction(
      COMPARISON_FEATURES_STORE,
      'readonly',
    );
    const cachedResult = await Promise.all([
      requestResult(
        comparisonTransaction
          .objectStore(COMPARISON_FEATURES_STORE)
          .get(id) as IDBRequest<StoredMathematicalComparisonFeatures | undefined>,
      ),
      transactionResult(comparisonTransaction),
    ]);
    const cached = cachedResult[0];
    if (
      cached &&
      isValidStoredComparisonFeatures(id, cached) &&
      cached.analysisVersion === FEATURE_EXTRACTION_VERSION
    ) {
      return decodeComparisonFeatures(cached);
    }

    const trackTransaction = database.transaction(TRACKS_STORE, 'readonly');
    const trackResult = await Promise.all([
      requestResult(
        trackTransaction
          .objectStore(TRACKS_STORE)
          .get(id) as IDBRequest<StoredReferenceLibraryTrack | undefined>,
      ),
      transactionResult(trackTransaction),
    ]);
    const record = trackResult[0];
    if (!record) return null;
    if (record.processingStatus !== 'completed' || !record.mathematicalSignature) {
      return null;
    }

    const signature = record.mathematicalSignature;
    validateSignatureShape(id, signature);
    if (signature.analysisVersion !== FEATURE_EXTRACTION_VERSION) {
      throw new Error(
        `Mathematical signature for track "${id}" uses an outdated feature-analysis version; reprocess its original audio.`,
      );
    }
    const refreshed = encodeComparisonFeatures(id, signature);
    const writeTransaction = database.transaction(
      COMPARISON_FEATURES_STORE,
      'readwrite',
    );
    await Promise.all([
      requestResult(writeTransaction.objectStore(COMPARISON_FEATURES_STORE).put(refreshed)),
      transactionResult(writeTransaction),
    ]);
    return decodeComparisonFeatures(refreshed);
  } catch (error) {
    throw describeStorageError('retrieve mathematical comparison features', error);
  }
}

export async function deleteReferenceLibraryTrack(id: string): Promise<void> {
  try {
    const database = await openDatabase();
    const transaction = database.transaction(
      [TRACKS_STORE, COMPARISON_FEATURES_STORE],
      'readwrite',
    );
    await Promise.all([
      requestResult(transaction.objectStore(TRACKS_STORE).delete(id)),
      requestResult(transaction.objectStore(COMPARISON_FEATURES_STORE).delete(id)),
      transactionResult(transaction),
    ]);
  } catch (error) {
    throw describeStorageError('delete the track', error);
  }
}
