import {
  fingerprintConfigurationsEqual,
  validateFingerprintConfiguration,
} from './fingerprint-config';
import { resolveFingerprintLocalMatchConfiguration } from './fingerprint-match-config';
import type {
  FingerprintMatchResult,
  FingerprintOffsetCluster,
  FingerprintRecord,
  FingerprintSet,
  FingerprintLocalMatchConfiguration,
  MatchedTimeSegment,
} from './fingerprint-types';

interface OffsetVote {
  queryIndex: number;
  referenceIndex: number;
  hash: number;
  queryTime: number;
  referenceTime: number;
  offset: number;
  weight: number;
}

interface ClusterCandidate extends FingerprintOffsetCluster {
  queryIndices: Set<number>;
  referenceIndices: Set<number>;
  centerBin: number;
}

interface LocalWindowCandidate {
  startIndex: number;
  endIndex: number;
  distinctHashes: number;
  distinctQueryFingerprints: number;
  distinctReferenceFingerprints: number;
  weightedEvidence: number;
  spanSeconds: number;
}

interface OffsetCenterCandidate {
  centerBin: number;
  distinctHashes: number;
  pairCount: number;
  weightedEvidence: number;
}

function indexRecordsByHash(records: FingerprintRecord[]): Map<number, number[]> {
  const index = new Map<number, number[]>();
  for (let recordIndex = 0; recordIndex < records.length; recordIndex += 1) {
    const hash = records[recordIndex]!.hash;
    if (!Number.isInteger(hash) || hash < 0 || hash > 0xffff_ffff) continue;
    const recordIndices = index.get(hash);
    if (recordIndices) recordIndices.push(recordIndex);
    else index.set(hash, [recordIndex]);
  }
  return index;
}

function getValidFingerprintTimes(records: FingerprintRecord[]): number[] {
  return records
    .filter(
      (record) =>
        Number.isInteger(record.hash) &&
        record.hash >= 0 &&
        record.hash <= 0xffff_ffff &&
        Number.isFinite(record.anchor.timeSeconds),
    )
    .map((record) => record.anchor.timeSeconds)
    .sort((left, right) => left - right);
}

function findTimeBoundary(
  sortedTimes: number[],
  target: number,
  inclusive: boolean,
): number {
  let low = 0;
  let high = sortedTimes.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (
      inclusive
        ? sortedTimes[middle]! <= target
        : sortedTimes[middle]! < target
    ) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

function selectPairings(
  queryIndices: number[],
  referenceIndices: number[],
  maximumPairings: number,
): Array<[number, number]> {
  const totalPairings = queryIndices.length * referenceIndices.length;
  if (totalPairings <= maximumPairings) {
    const all: Array<[number, number]> = [];
    for (const queryIndex of queryIndices) {
      for (const referenceIndex of referenceIndices) {
        all.push([queryIndex, referenceIndex]);
      }
    }
    return all;
  }

  const selected: Array<[number, number]> = [];
  const seen = new Set<number>();
  const addPair = (queryPosition: number, referencePosition: number) => {
    const key = queryPosition * referenceIndices.length + referencePosition;
    if (seen.has(key) || selected.length >= maximumPairings) return;
    seen.add(key);
    selected.push([
      queryIndices[queryPosition]!,
      referenceIndices[referencePosition]!,
    ]);
  };

  const diagonalCount = Math.min(
    Math.min(queryIndices.length, referenceIndices.length),
    Math.floor(maximumPairings / 2),
  );
  for (let position = 0; position < diagonalCount; position += 1) {
    addPair(position, position);
  }

  const remaining = maximumPairings - selected.length;
  for (let sample = 0; sample < remaining; sample += 1) {
    const flatIndex =
      remaining === 1
        ? 0
        : Math.floor((sample * (totalPairings - 1)) / (remaining - 1));
    addPair(
      Math.floor(flatIndex / referenceIndices.length),
      flatIndex % referenceIndices.length,
    );
  }

  return selected;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1]! + sorted[middle]!) / 2
    : sorted[middle]!;
}

function incrementCount(counts: Map<number, number>, key: number, amount: 1 | -1): void {
  const nextCount = (counts.get(key) ?? 0) + amount;
  if (nextCount === 0) counts.delete(key);
  else counts.set(key, nextCount);
}

function segmentMeetsSupportRequirements(
  segment: MatchedTimeSegment,
  configuration: FingerprintSet['configuration'],
): boolean {
  return (
    segment.distinctHashes >= configuration.minimumDistinctHashesForEvidence &&
    segment.matchedFingerprintPairs >= configuration.minimumMatchedPairsForEvidence &&
    segment.distinctQueryFingerprints >= configuration.minimumMatchedPairsForEvidence &&
    segment.distinctReferenceFingerprints >= configuration.minimumMatchedPairsForEvidence &&
    segment.queryEndSeconds - segment.queryStartSeconds >=
      configuration.minimumEvidenceSpanSeconds
  );
}

function createMatchedSegment(
  votes: OffsetVote[],
  fingerprintConfiguration: FingerprintSet['configuration'],
  sortedQueryFingerprintTimes: number[],
): MatchedTimeSegment {
  let queryStartSeconds = Number.POSITIVE_INFINITY;
  let queryEndSeconds = Number.NEGATIVE_INFINITY;
  let referenceStartSeconds = Number.POSITIVE_INFINITY;
  let referenceEndSeconds = Number.NEGATIVE_INFINITY;
  const distinctHashes = new Set<number>();
  const queryIndices = new Set<number>();
  const referenceIndices = new Set<number>();
  let weightedEvidence = 0;

  for (const vote of votes) {
    queryStartSeconds = Math.min(queryStartSeconds, vote.queryTime);
    queryEndSeconds = Math.max(queryEndSeconds, vote.queryTime);
    referenceStartSeconds = Math.min(referenceStartSeconds, vote.referenceTime);
    referenceEndSeconds = Math.max(referenceEndSeconds, vote.referenceTime);
    distinctHashes.add(vote.hash);
    queryIndices.add(vote.queryIndex);
    referenceIndices.add(vote.referenceIndex);
    weightedEvidence += vote.weight;
  }

  const totalQueryFingerprints =
    findTimeBoundary(sortedQueryFingerprintTimes, queryEndSeconds, true) -
    findTimeBoundary(sortedQueryFingerprintTimes, queryStartSeconds, false);

  const segment: MatchedTimeSegment = {
    queryStartSeconds,
    queryEndSeconds,
    referenceStartSeconds,
    referenceEndSeconds,
    estimatedOffsetSeconds: median(votes.map((vote) => vote.offset)),
    matchedFingerprintPairs: votes.length,
    distinctHashes: distinctHashes.size,
    distinctQueryFingerprints: queryIndices.size,
    totalQueryFingerprints,
    distinctReferenceFingerprints: referenceIndices.size,
    weightedEvidence,
    meetsSupportRequirements: false,
  };
  segment.meetsSupportRequirements = segmentMeetsSupportRequirements(
    segment,
    fingerprintConfiguration,
  );
  return segment;
}

function compareLocalSegments(
  left: MatchedTimeSegment,
  right: MatchedTimeSegment,
): number {
  return (
    right.distinctHashes - left.distinctHashes ||
    right.matchedFingerprintPairs - left.matchedFingerprintPairs ||
    right.distinctQueryFingerprints - left.distinctQueryFingerprints ||
    right.distinctReferenceFingerprints - left.distinctReferenceFingerprints ||
    right.weightedEvidence - left.weightedEvidence ||
    (right.queryEndSeconds - right.queryStartSeconds) -
      (left.queryEndSeconds - left.queryStartSeconds) ||
    left.queryStartSeconds - right.queryStartSeconds
  );
}

function findBestLocalWindow(
  group: OffsetVote[],
  configuration: FingerprintLocalMatchConfiguration,
  fingerprintConfiguration: FingerprintSet['configuration'],
  sortedQueryFingerprintTimes: number[],
): MatchedTimeSegment {
  const sortedVotes = [...group].sort(
    (left, right) =>
      left.queryTime - right.queryTime ||
      left.referenceTime - right.referenceTime,
  );
  const firstTime = sortedVotes[0]!.queryTime;
  const lastTime = sortedVotes[sortedVotes.length - 1]!.queryTime;
  const stepSeconds =
    configuration.windowDurationSeconds * (1 - configuration.overlapRatio);
  const eventStarts: number[] = [];
  for (const vote of sortedVotes) {
    if (eventStarts[eventStarts.length - 1] !== vote.queryTime) {
      eventStarts.push(vote.queryTime);
    }
  }
  const gridWindowCount = Math.floor((lastTime - firstTime) / stepSeconds);
  let orderedStarts = eventStarts;

  if (gridWindowCount <= 100_000) {
    const starts: number[] = [];
    let eventIndex = 0;
    let gridIndex = 0;
    while (eventIndex < eventStarts.length || gridIndex <= gridWindowCount) {
      const eventStart = eventStarts[eventIndex] ?? Number.POSITIVE_INFINITY;
      const gridStart =
        gridIndex <= gridWindowCount
          ? firstTime + gridIndex * stepSeconds
          : Number.POSITIVE_INFINITY;
      if (eventStart < gridStart) {
        starts.push(eventStart);
        eventIndex += 1;
      } else if (gridStart < eventStart) {
        starts.push(gridStart);
        gridIndex += 1;
      } else {
        starts.push(eventStart);
        eventIndex += 1;
        gridIndex += 1;
      }
    }
    orderedStarts = starts;
  }

  const hashCounts = new Map<number, number>();
  const queryCounts = new Map<number, number>();
  const referenceCounts = new Map<number, number>();
  let weightedEvidence = 0;
  let leftIndex = 0;
  let rightIndex = 0;
  let best: LocalWindowCandidate | null = null;

  const updateVote = (vote: OffsetVote, amount: 1 | -1) => {
    incrementCount(hashCounts, vote.hash, amount);
    incrementCount(queryCounts, vote.queryIndex, amount);
    incrementCount(referenceCounts, vote.referenceIndex, amount);
    weightedEvidence += amount * vote.weight;
  };

  for (const windowStart of orderedStarts) {
    const windowEnd = windowStart + configuration.windowDurationSeconds;
    while (
      leftIndex < rightIndex &&
      sortedVotes[leftIndex]!.queryTime < windowStart
    ) {
      updateVote(sortedVotes[leftIndex]!, -1);
      leftIndex += 1;
    }
    while (
      rightIndex < sortedVotes.length &&
      sortedVotes[rightIndex]!.queryTime <= windowEnd
    ) {
      updateVote(sortedVotes[rightIndex]!, 1);
      rightIndex += 1;
    }
    if (leftIndex === rightIndex) continue;

    const candidate: LocalWindowCandidate = {
      startIndex: leftIndex,
      endIndex: rightIndex,
      distinctHashes: hashCounts.size,
      distinctQueryFingerprints: queryCounts.size,
      distinctReferenceFingerprints: referenceCounts.size,
      weightedEvidence,
      spanSeconds:
        sortedVotes[rightIndex - 1]!.queryTime -
        sortedVotes[leftIndex]!.queryTime,
    };
    let isBetter = best === null;
    if (best) {
      const candidatePairCount = candidate.endIndex - candidate.startIndex;
      const bestPairCount = best.endIndex - best.startIndex;
      if (candidate.distinctHashes !== best.distinctHashes) {
        isBetter = candidate.distinctHashes > best.distinctHashes;
      } else if (candidatePairCount !== bestPairCount) {
        isBetter = candidatePairCount > bestPairCount;
      } else if (candidate.weightedEvidence !== best.weightedEvidence) {
        isBetter = candidate.weightedEvidence > best.weightedEvidence;
      } else {
        isBetter = candidate.spanSeconds > best.spanSeconds;
      }
    }
    if (isBetter) {
      best = candidate;
    }
  }

  return createMatchedSegment(
    sortedVotes.slice(best!.startIndex, best!.endIndex),
    fingerprintConfiguration,
    sortedQueryFingerprintTimes,
  );
}

function createLocalSegments(
  votes: OffsetVote[],
  maximumSegmentGapSeconds: number,
  localConfiguration: FingerprintLocalMatchConfiguration,
  fingerprintConfiguration: FingerprintSet['configuration'],
  sortedQueryFingerprintTimes: number[],
): MatchedTimeSegment[] {
  const sortedVotes = [...votes].sort(
    (left, right) =>
      left.queryTime - right.queryTime ||
      left.referenceTime - right.referenceTime,
  );
  const bestSegments: MatchedTimeSegment[] = [];
  let currentGroup: OffsetVote[] = [];

  const considerCurrentGroup = () => {
    if (currentGroup.length === 0) return;
    const segment = findBestLocalWindow(
      currentGroup,
      localConfiguration,
      fingerprintConfiguration,
      sortedQueryFingerprintTimes,
    );
    bestSegments.push(segment);
    bestSegments.sort(compareLocalSegments);
    if (bestSegments.length > localConfiguration.maximumSegments) {
      bestSegments.pop();
    }
    currentGroup = [];
  };

  for (const vote of sortedVotes) {
    const previousVote = currentGroup[currentGroup.length - 1];
    if (
      previousVote &&
      (vote.queryTime - previousVote.queryTime > maximumSegmentGapSeconds ||
        Math.abs(vote.referenceTime - previousVote.referenceTime) >
          maximumSegmentGapSeconds)
    ) {
      considerCurrentGroup();
    }
    currentGroup.push(vote);
  }
  considerCurrentGroup();
  return bestSegments;
}

function makeCluster(
  centerBin: number,
  votes: OffsetVote[],
  referenceRecordCount: number,
  maximumSegmentGapSeconds: number,
  localConfiguration: FingerprintLocalMatchConfiguration,
  fingerprintConfiguration: FingerprintSet['configuration'],
  sortedQueryFingerprintTimes: number[],
): ClusterCandidate {
  const uniqueVotes = new Map<number, OffsetVote>();
  for (const vote of votes) {
    const pairKey = vote.queryIndex * referenceRecordCount + vote.referenceIndex;
    if (!uniqueVotes.has(pairKey)) uniqueVotes.set(pairKey, vote);
  }
  const clusterVotes = [...uniqueVotes.values()];
  const distinctHashes = new Set(clusterVotes.map((vote) => vote.hash));
  const queryIndices = new Set(clusterVotes.map((vote) => vote.queryIndex));
  const referenceIndices = new Set(clusterVotes.map((vote) => vote.referenceIndex));

  return {
    centerBin,
    estimatedOffsetSeconds: median(clusterVotes.map((vote) => vote.offset)),
    matchedFingerprintPairs: clusterVotes.length,
    distinctHashes: distinctHashes.size,
    distinctQueryFingerprints: queryIndices.size,
    distinctReferenceFingerprints: referenceIndices.size,
    weightedEvidence: clusterVotes.reduce((sum, vote) => sum + vote.weight, 0),
    matchedSegments: createLocalSegments(
      clusterVotes,
      maximumSegmentGapSeconds,
      localConfiguration,
      fingerprintConfiguration,
      sortedQueryFingerprintTimes,
    ),
    queryIndices,
    referenceIndices,
  };
}

function compareClusters(
  left: ClusterCandidate,
  right: ClusterCandidate,
): number {
  const leftStrongest = left.matchedSegments[0];
  const rightStrongest = right.matchedSegments[0];
  if (leftStrongest && rightStrongest) {
    const localDifference = compareLocalSegments(leftStrongest, rightStrongest);
    if (localDifference !== 0) return localDifference;
  } else if (leftStrongest) {
    return -1;
  } else if (rightStrongest) {
    return 1;
  }

  return (
    right.distinctHashes - left.distinctHashes ||
    right.matchedFingerprintPairs - left.matchedFingerprintPairs ||
    right.weightedEvidence - left.weightedEvidence ||
    left.centerBin - right.centerBin
  );
}

function findOffsetBinRange(
  sortedBins: number[],
  centerBin: number,
  toleranceBins: number,
): [number, number] {
  const minimumBin = centerBin - toleranceBins;
  const maximumBin = centerBin + toleranceBins;
  let low = 0;
  let high = sortedBins.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (sortedBins[middle]! < minimumBin) low = middle + 1;
    else high = middle;
  }
  const start = low;
  high = sortedBins.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (sortedBins[middle]! <= maximumBin) low = middle + 1;
    else high = middle;
  }
  return [start, low];
}

function selectOffsetCenters(
  histogram: Map<number, OffsetVote[]>,
  sortedBins: number[],
  toleranceBins: number,
  maximumCenters: number,
): number[] {
  const candidates: OffsetCenterCandidate[] = [];
  for (const centerBin of sortedBins) {
    const hashes = new Set<number>();
    let pairCount = 0;
    let weightedEvidence = 0;
    const [start, end] = findOffsetBinRange(
      sortedBins,
      centerBin,
      toleranceBins,
    );
    for (let binIndex = start; binIndex < end; binIndex += 1) {
      for (const vote of histogram.get(sortedBins[binIndex]!)!) {
        hashes.add(vote.hash);
        pairCount += 1;
        weightedEvidence += vote.weight;
      }
    }
    candidates.push({
      centerBin,
      distinctHashes: hashes.size,
      pairCount,
      weightedEvidence,
    });
  }

  candidates.sort(
    (left, right) =>
      right.distinctHashes - left.distinctHashes ||
      right.pairCount - left.pairCount ||
      right.weightedEvidence - left.weightedEvidence ||
      left.centerBin - right.centerBin,
  );
  const selected: number[] = [];
  for (const candidate of candidates) {
    if (
      selected.every(
        (centerBin) => Math.abs(centerBin - candidate.centerBin) > toleranceBins * 2,
      )
    ) {
      selected.push(candidate.centerBin);
      if (selected.length >= maximumCenters) break;
    }
  }
  return selected;
}

function overlapFraction(
  leftStart: number,
  leftEnd: number,
  rightStart: number,
  rightEnd: number,
  zeroLengthToleranceSeconds: number,
): number {
  const shorterDuration = Math.min(leftEnd - leftStart, rightEnd - rightStart);
  if (shorterDuration <= 0) {
    return Math.abs(leftStart - rightStart) <= zeroLengthToleranceSeconds ? 1 : 0;
  }
  const overlap = Math.max(
    0,
    Math.min(leftEnd, rightEnd) - Math.max(leftStart, rightStart),
  );
  return overlap / shorterDuration;
}

function deduplicateLocalSegments(
  segments: MatchedTimeSegment[],
  offsetToleranceSeconds: number,
): MatchedTimeSegment[] {
  const uniqueSegments: MatchedTimeSegment[] = [];
  for (const candidate of segments) {
    const duplicate = uniqueSegments.some(
      (selected) =>
        Math.abs(
          selected.estimatedOffsetSeconds - candidate.estimatedOffsetSeconds,
        ) <= offsetToleranceSeconds &&
        overlapFraction(
          selected.queryStartSeconds,
          selected.queryEndSeconds,
          candidate.queryStartSeconds,
          candidate.queryEndSeconds,
          offsetToleranceSeconds,
        ) >= 0.5 &&
        overlapFraction(
          selected.referenceStartSeconds,
          selected.referenceEndSeconds,
          candidate.referenceStartSeconds,
          candidate.referenceEndSeconds,
          offsetToleranceSeconds,
        ) >= 0.5,
    );
    if (!duplicate) uniqueSegments.push(candidate);
  }
  return uniqueSegments;
}

function createInconclusiveResult(
  query: FingerprintSet,
  reference: FingerprintSet,
  reason: string,
  warning?: string,
): FingerprintMatchResult {
  return {
    outcome: 'inconclusive',
    queryFingerprintCount: query.records.length,
    referenceFingerprintCount: reference.records.length,
    matchingHashCount: 0,
    candidatePairsEvaluated: 0,
    strongestOffsetCluster: null,
    offsetClusters: [],
    strongestLocalSegment: null,
    estimatedTimeOffsetSeconds: null,
    matchedSegments: [],
    evidence: {
      level: 'insufficient',
      distinctHashes: 0,
      matchedFingerprintPairs: 0,
      distinctQueryFingerprints: 0,
      distinctReferenceFingerprints: 0,
      queryCoverage: 0,
      referenceCoverage: 0,
      reason,
    },
    processingDurationMs: 0,
    algorithmVersion: query.algorithmVersion,
    warnings: warning ? [warning] : [],
  };
}

export function matchFingerprintSets(
  query: FingerprintSet,
  reference: FingerprintSet,
  localConfigurationOverrides: Partial<FingerprintLocalMatchConfiguration> = {},
): FingerprintMatchResult {
  const startedAt = performance.now();
  const localConfiguration = resolveFingerprintLocalMatchConfiguration(
    localConfigurationOverrides,
  );
  validateFingerprintConfiguration(query.configuration);
  validateFingerprintConfiguration(reference.configuration);
  if (
    query.algorithmVersion !== reference.algorithmVersion ||
    query.hashFormat !== reference.hashFormat ||
    !fingerprintConfigurationsEqual(query.configuration, reference.configuration) ||
    query.metadata.stftConfiguration.sampleRate !==
      reference.metadata.stftConfiguration.sampleRate ||
    query.metadata.stftConfiguration.fftSize !==
      reference.metadata.stftConfiguration.fftSize ||
    query.metadata.stftConfiguration.hopSize !==
      reference.metadata.stftConfiguration.hopSize ||
    query.metadata.stftConfiguration.binCount !==
      reference.metadata.stftConfiguration.binCount
  ) {
    const result = createInconclusiveResult(
      query,
      reference,
      'Query and reference fingerprints use incompatible algorithm versions or configurations.',
      'Regenerate both fingerprint sets with the same version and configuration before comparing.',
    );
    result.processingDurationMs = Math.max(0, performance.now() - startedAt);
    return result;
  }

  const configuration = query.configuration;
  if (
    query.records.length === 0 ||
    reference.records.length === 0
  ) {
    const reason =
      query.records.length === 0
        ? 'The query contains too few usable spectral peaks to form fingerprints.'
        : 'The reference contains too few usable spectral peaks to form fingerprints.';
    const result = createInconclusiveResult(query, reference, reason);
    result.processingDurationMs = Math.max(0, performance.now() - startedAt);
    return result;
  }

  const queryIndex = indexRecordsByHash(query.records);
  const referenceIndex = indexRecordsByHash(reference.records);
  const sortedQueryFingerprintTimes = getValidFingerprintTimes(query.records);
  const sharedHashes = [...queryIndex.keys()].filter((hash) => referenceIndex.has(hash));
  const warnings: string[] = [];
  const histogram = new Map<number, OffsetVote[]>();
  const offsetBinSeconds =
    (query.metadata.stftConfiguration.hopSize /
      query.metadata.stftConfiguration.sampleRate) *
    configuration.offsetBinFrames;
  let candidatePairsEvaluated = 0;
  let omittedCommonHashWarning = false;

  for (const hash of sharedHashes) {
    const remainingPairingBudget =
      configuration.maximumCandidatePairings - candidatePairsEvaluated;
    if (remainingPairingBudget <= 0) {
      warnings.push(
        `Candidate pairing count reached the configured limit of ${configuration.maximumCandidatePairings}.`,
      );
      break;
    }
    const queryIndices = queryIndex.get(hash)!;
    const referenceIndices = referenceIndex.get(hash)!;
    const possiblePairs = queryIndices.length * referenceIndices.length;
    const pairings = selectPairings(
      queryIndices,
      referenceIndices,
      Math.min(configuration.maximumPairingsPerHash, remainingPairingBudget),
    );
    if (pairings.length < possiblePairs) {
      omittedCommonHashWarning = true;
    }

    const commonHashWeight = 1 / Math.sqrt(possiblePairs);
    for (const [queryRecordIndex, referenceRecordIndex] of pairings) {
      const queryRecord = query.records[queryRecordIndex]!;
      const referenceRecord = reference.records[referenceRecordIndex]!;
      const queryTime = queryRecord.anchor.timeSeconds;
      const referenceTime = referenceRecord.anchor.timeSeconds;
      if (!Number.isFinite(queryTime) || !Number.isFinite(referenceTime)) continue;

      const offset = queryTime - referenceTime;
      const offsetBin = Math.round(offset / offsetBinSeconds);
      const vote: OffsetVote = {
        queryIndex: queryRecordIndex,
        referenceIndex: referenceRecordIndex,
        hash,
        queryTime,
        referenceTime,
        offset,
        weight: commonHashWeight,
      };
      const votes = histogram.get(offsetBin);
      if (votes) votes.push(vote);
      else histogram.set(offsetBin, [vote]);
      candidatePairsEvaluated += 1;
    }
  }

  if (omittedCommonHashWarning) {
    warnings.push('Pairings for one or more common hashes were sampled to limit computation.');
  }

  const toleranceBins = Math.max(
    1,
    Math.ceil(
      configuration.offsetClusterToleranceFrames /
        configuration.offsetBinFrames,
    ),
  );
  const clusterCandidates: ClusterCandidate[] = [];
  const maximumCandidateCenters = Math.min(
    256,
    configuration.maximumOffsetClusters * 8,
  );
  const sortedOffsetBins = [...histogram.keys()].sort((left, right) => left - right);
  const promisingOffsetCenters = selectOffsetCenters(
    histogram,
    sortedOffsetBins,
    toleranceBins,
    maximumCandidateCenters,
  );
  if (
    promisingOffsetCenters.length >= maximumCandidateCenters &&
    promisingOffsetCenters.length < histogram.size
  ) {
    warnings.push(
      `Offset analysis retained ${promisingOffsetCenters.length} separated centers from ${histogram.size} histogram bins to bound comparison work.`,
    );
  }
  for (const centerBin of promisingOffsetCenters) {
    const clusterVotes: OffsetVote[] = [];
    const [start, end] = findOffsetBinRange(
      sortedOffsetBins,
      centerBin,
      toleranceBins,
    );
    for (let binIndex = start; binIndex < end; binIndex += 1) {
      clusterVotes.push(...histogram.get(sortedOffsetBins[binIndex]!)!);
    }
    if (clusterVotes.length > 0) {
      clusterCandidates.push(
        makeCluster(
          centerBin,
          clusterVotes,
          reference.records.length,
          configuration.maximumSegmentGapSeconds,
          localConfiguration,
          configuration,
          sortedQueryFingerprintTimes,
        ),
      );
    }
  }

  clusterCandidates.sort(compareClusters);
  const selectedClusters: ClusterCandidate[] = [];
  for (const candidate of clusterCandidates) {
    if (
      selectedClusters.every(
        (selected) =>
          Math.abs(selected.centerBin - candidate.centerBin) >
          toleranceBins * 2,
      )
    ) {
      selectedClusters.push(candidate);
      if (selectedClusters.length >= configuration.maximumOffsetClusters) break;
    }
  }

  const strongest = selectedClusters[0] ?? null;
  const allLocalSegments = deduplicateLocalSegments(
    selectedClusters
      .flatMap((cluster) => cluster.matchedSegments)
      .sort(compareLocalSegments),
    offsetBinSeconds * toleranceBins * 2,
  );
  const strongestLocalSegment = allLocalSegments[0] ?? null;
  const supportedLocalSegments = allLocalSegments.filter(
    (segment) => segment.meetsSupportRequirements,
  );
  const evidenceSegment = strongestLocalSegment;
  const matchedSegments = strongestLocalSegment
    ? [
        strongestLocalSegment,
        ...supportedLocalSegments.filter(
          (segment) => segment !== strongestLocalSegment,
        ),
      ].slice(0, localConfiguration.maximumSegments)
    : [];
  const matchingFingerprintPairs =
    evidenceSegment?.matchedFingerprintPairs ?? 0;
  const distinctHashes = evidenceSegment?.distinctHashes ?? 0;
  const distinctQueryFingerprints =
    evidenceSegment?.distinctQueryFingerprints ?? 0;
  const distinctReferenceFingerprints =
    evidenceSegment?.distinctReferenceFingerprints ?? 0;
  const queryCoverage =
    evidenceSegment && query.records.length > 0
      ? evidenceSegment.distinctQueryFingerprints / query.records.length
      : 0;
  const referenceCoverage =
    evidenceSegment && reference.records.length > 0
      ? evidenceSegment.distinctReferenceFingerprints / reference.records.length
      : 0;
  const evidenceSupported = supportedLocalSegments.length > 0;
  const enoughFingerprintInput =
    query.records.length >= configuration.minimumFingerprintsForEvidence &&
    reference.records.length >= configuration.minimumFingerprintsForEvidence;
  const outcome = evidenceSupported
    ? 'supported-match'
    : enoughFingerprintInput
      ? 'no-alignment'
      : 'inconclusive';
  const reason = evidenceSupported
    ? null
    : !enoughFingerprintInput
      ? 'One or both recordings have too few fingerprints to evaluate reliably.'
      : strongestLocalSegment === null
        ? 'No shared fingerprints were found.'
        : `The strongest local region did not meet the minimum evidence requirements (${configuration.minimumDistinctHashesForEvidence} distinct hashes, ${configuration.minimumMatchedPairsForEvidence} matched query/reference pairs, and ${configuration.minimumEvidenceSpanSeconds}s span).`;

  const publicClusters = selectedClusters.map(
    ({ queryIndices: _queryIndices, referenceIndices: _referenceIndices, ...cluster }) =>
      cluster,
  );
  return {
    outcome,
    queryFingerprintCount: query.records.length,
    referenceFingerprintCount: reference.records.length,
    matchingHashCount: sharedHashes.length,
    candidatePairsEvaluated,
    strongestOffsetCluster: publicClusters[0] ?? null,
    offsetClusters: publicClusters,
    strongestLocalSegment,
    estimatedTimeOffsetSeconds:
      strongestLocalSegment?.estimatedOffsetSeconds ?? null,
    matchedSegments,
    evidence: {
      level: evidenceSupported
        ? 'supported'
        : strongest
          ? 'limited'
          : 'insufficient',
      distinctHashes,
      matchedFingerprintPairs: matchingFingerprintPairs,
      distinctQueryFingerprints,
      distinctReferenceFingerprints,
      queryCoverage,
      referenceCoverage,
      reason,
    },
    processingDurationMs: Math.max(0, performance.now() - startedAt),
    algorithmVersion: query.algorithmVersion,
    warnings,
  };
}
