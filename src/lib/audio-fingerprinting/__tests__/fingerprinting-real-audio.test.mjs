import { existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { beforeAll, describe, expect, it } from 'vitest';
import { ANALYSIS_SAMPLE_RATE } from '../../audio-features/feature-types.ts';
import { computeStft } from '../../audio-features/stft.ts';
import { resampleToMono } from '../../audio-features/feature-processing.ts';
import { DEFAULT_FINGERPRINT_CONFIGURATION } from '../fingerprint-config.ts';
import { extractFingerprintsFromSpectrogram } from '../fingerprint-extraction.ts';
import { matchFingerprintSets } from '../fingerprint-matching.ts';
import {
  decodePcm16Wav,
  getWavFixturePath,
  loadPcm16WavFixture,
} from './wav-fixture-loader.mjs';

const referenceFilename = 'reference.wav';
const unrelatedFilename = 'unrelated.wav';
const hasReferenceFixture = existsSync(getWavFixturePath(referenceFilename));
const hasUnrelatedFixture = existsSync(getWavFixturePath(unrelatedFilename));

function makeWavBytes({
  sampleRate = 22_050,
  channels = [[0, 0.5, -0.5, 0.999]],
} = {}) {
  const channelCount = channels.length;
  const frameCount = channels[0].length;
  const blockAlign = channelCount * 2;
  const dataLength = frameCount * blockAlign;
  const bytes = new Uint8Array(44 + dataLength);
  const view = new DataView(bytes.buffer);
  const writeFourCc = (offset, value) => {
    for (let index = 0; index < 4; index += 1) {
      bytes[offset + index] = value.charCodeAt(index);
    }
  };

  writeFourCc(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  writeFourCc(8, 'WAVE');
  writeFourCc(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeFourCc(36, 'data');
  view.setUint32(40, dataLength, true);

  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channels[channel][frame]));
      view.setInt16(
        44 + frame * blockAlign + channel * 2,
        Math.round(sample * (sample < 0 ? 32_768 : 32_767)),
        true,
      );
    }
  }
  return bytes;
}

function makeAudio({ filename, sampleRate, channels }) {
  const frameCount = channels[0].length;
  return {
    filename,
    sampleRate,
    channels,
    frameCount,
    durationSeconds: frameCount / sampleRate,
  };
}

function applyGain(audio, gain) {
  return makeAudio({
    filename: `${audio.filename}#gain-${gain}x`,
    sampleRate: audio.sampleRate,
    channels: audio.channels.map((channel) =>
      Float32Array.from(channel, (sample) => sample * gain),
    ),
  });
}

function prependSilence(audio, silenceSeconds) {
  const leadingFrames = Math.round(silenceSeconds * audio.sampleRate);
  return makeAudio({
    filename: `${audio.filename}#leading-silence-${silenceSeconds}s`,
    sampleRate: audio.sampleRate,
    channels: audio.channels.map((channel) => {
      const shifted = new Float32Array(leadingFrames + channel.length);
      shifted.set(channel, leadingFrames);
      return shifted;
    }),
  });
}

function cropAudio(audio, startSeconds, endSeconds, filename) {
  const startFrame = Math.round(startSeconds * audio.sampleRate);
  const endFrame = Math.round(endSeconds * audio.sampleRate);
  if (startFrame < 0 || endFrame > audio.frameCount || endFrame <= startFrame) {
    throw new RangeError('Requested real-audio excerpt is outside the supplied fixture.');
  }
  return makeAudio({
    filename,
    sampleRate: audio.sampleRate,
    channels: audio.channels.map((channel) => channel.slice(startFrame, endFrame)),
  });
}

function extractFingerprintSet(audio) {
  const startedAt = performance.now();
  const samples = resampleToMono(audio.channels, audio.sampleRate, ANALYSIS_SAMPLE_RATE);
  const stft = computeStft(samples, ANALYSIS_SAMPLE_RATE);
  const fingerprintSet = extractFingerprintsFromSpectrogram(
    {
      stftConfiguration: stft.configuration,
      frequencyBins: stft.frequencyBins,
      frameTimestamps: stft.frameTimestamps,
      spectrogram: stft.spectrogram,
    },
    {
      fileName: audio.filename,
      durationSeconds: audio.durationSeconds,
      originalSampleRate: audio.sampleRate,
      analysisSampleRate: ANALYSIS_SAMPLE_RATE,
      channelCount: audio.channels.length,
    },
  );
  fingerprintSet.metadata.processingDurationMs = Math.max(0, performance.now() - startedAt);
  return fingerprintSet;
}

function recordObservation({
  scenario,
  referenceAudio,
  queryAudio,
  referenceFingerprints,
  queryFingerprints,
}) {
  const match = matchFingerprintSets(queryFingerprints, referenceFingerprints);
  const matchedSegmentDurationSeconds = Math.max(
    0,
    ...match.matchedSegments.map(
      (segment) => segment.queryEndSeconds - segment.queryStartSeconds,
    ),
  );
  const processingMs = {
    referenceExtraction: referenceFingerprints.metadata.processingDurationMs,
    queryExtraction: queryFingerprints.metadata.processingDurationMs,
    matching: match.processingDurationMs,
  };
  const observation = {
    scenario,
    referenceFilename: referenceAudio.filename,
    queryFilename: queryAudio.filename,
    referenceDurationSeconds: referenceAudio.durationSeconds,
    queryDurationSeconds: queryAudio.durationSeconds,
    referenceSampleRate: referenceAudio.sampleRate,
    querySampleRate: queryAudio.sampleRate,
    referenceFingerprintCount: match.referenceFingerprintCount,
    queryFingerprintCount: match.queryFingerprintCount,
    sharedHashCount: match.matchingHashCount,
    matchedFingerprintPairs: match.evidence.matchedFingerprintPairs,
    distinctMatchedHashes: match.evidence.distinctHashes,
    estimatedTimeOffsetSeconds: match.estimatedTimeOffsetSeconds,
    matchedSegmentDurationSeconds,
    outcome: match.outcome,
    evidenceLevel: match.evidence.level,
    processingMs,
    totalProcessingMs:
      processingMs.referenceExtraction +
      processingMs.queryExtraction +
      processingMs.matching,
  };
  console.info(`[real-audio-validation] ${JSON.stringify(observation)}`);
  return match;
}

describe('PCM16 WAV fixture adapter (synthetic byte streams; not music validation)', () => {
  it('decodes interleaved mono and stereo samples into normalized float channels', () => {
    const mono = decodePcm16Wav(makeWavBytes());
    const stereo = decodePcm16Wav(
      makeWavBytes({
        channels: [
          [0.5, -0.5],
          [-0.25, 0.25],
        ],
      }),
    );

    expect(mono.sampleRate).toBe(22_050);
    expect(mono.durationSeconds).toBeCloseTo(4 / 22_050);
    expect(mono.channels).toHaveLength(1);
    expect(mono.channels[0][2]).toBe(-0.5);
    expect(stereo.channels).toHaveLength(2);
    expect(stereo.channels[0][0]).toBeCloseTo(0.5, 4);
    expect(stereo.channels[1][0]).toBeCloseTo(-0.25, 4);
  });

  it('rejects compressed or non-16-bit WAV data instead of mis-decoding it', () => {
    const bytes = makeWavBytes();
    new DataView(bytes.buffer).setUint16(20, 3, true);
    expect(() => decodePcm16Wav(bytes)).toThrow(/16-bit PCM/);
  });

  it('rejects truncated or non-RIFF input', () => {
    expect(() => decodePcm16Wav(new Uint8Array([1, 2, 3]))).toThrow();
    expect(() => decodePcm16Wav(new Uint8Array(44))).toThrow(/RIFF\/WAVE/);
  });
});

describe('real-audio fingerprint validation (locally supplied PCM16 WAV fixtures)', () => {
  let referenceAudio;
  let referenceFingerprints;
  let unrelatedAudio;
  let unrelatedFingerprints;

  beforeAll(async () => {
    if (hasReferenceFixture) {
      referenceAudio = await loadPcm16WavFixture(referenceFilename);
      referenceAudio.filename = referenceFilename;
      referenceFingerprints = extractFingerprintSet(referenceAudio);
    }
    if (hasUnrelatedFixture) {
      unrelatedAudio = await loadPcm16WavFixture(unrelatedFilename);
      unrelatedAudio.filename = unrelatedFilename;
      unrelatedFingerprints = extractFingerprintSet(unrelatedAudio);
    }
  });

  it.skipIf(!hasReferenceFixture)('compares identical real audio', () => {
    const queryAudio = { ...referenceAudio, filename: 'reference.wav#identical-copy' };
    const queryFingerprints = extractFingerprintSet(queryAudio);
    const match = recordObservation({
      scenario: 'identical audio',
      referenceAudio,
      queryAudio,
      referenceFingerprints,
      queryFingerprints,
    });

    expect(match.outcome).toBe('supported-match');
    expect(match.evidence.distinctHashes).toBeGreaterThanOrEqual(
      DEFAULT_FINGERPRINT_CONFIGURATION.minimumDistinctHashesForEvidence,
    );
  });

  it.skipIf(!hasReferenceFixture)('measures robustness to a 0.5x gain adjustment', () => {
    const queryAudio = applyGain(referenceAudio, 0.5);
    const queryFingerprints = extractFingerprintSet(queryAudio);
    const match = recordObservation({
      scenario: 'gain variation (0.5x)',
      referenceAudio,
      queryAudio,
      referenceFingerprints,
      queryFingerprints,
    });

    expect(match.outcome).toBe('supported-match');
  });

  it.skipIf(!hasReferenceFixture)('finds the offset after one second of leading silence', () => {
    const silenceSeconds = 1;
    const queryAudio = prependSilence(referenceAudio, silenceSeconds);
    const queryFingerprints = extractFingerprintSet(queryAudio);
    const match = recordObservation({
      scenario: 'one second leading silence',
      referenceAudio,
      queryAudio,
      referenceFingerprints,
      queryFingerprints,
    });

    expect(match.outcome).toBe('supported-match');
    expect(match.estimatedTimeOffsetSeconds).not.toBeNull();
    expect(Math.abs(match.estimatedTimeOffsetSeconds - silenceSeconds)).toBeLessThanOrEqual(0.15);
  });

  it.skipIf(!hasReferenceFixture)('finds a matching segment in a real-audio excerpt', () => {
    const excerptStartSeconds = 8;
    const excerptEndSeconds = 23;
    const queryAudio = cropAudio(
      referenceAudio,
      excerptStartSeconds,
      excerptEndSeconds,
      `reference.wav#crop-${excerptStartSeconds}-${excerptEndSeconds}s`,
    );
    const queryFingerprints = extractFingerprintSet(queryAudio);
    const match = recordObservation({
      scenario: 'cropped excerpt',
      referenceAudio,
      queryAudio,
      referenceFingerprints,
      queryFingerprints,
    });

    expect(match.outcome).toBe('supported-match');
    expect(match.estimatedTimeOffsetSeconds).not.toBeNull();
    expect(
      Math.abs(match.estimatedTimeOffsetSeconds + excerptStartSeconds),
    ).toBeLessThanOrEqual(0.15);
    expect(match.matchedSegments.some(
      (segment) => segment.queryEndSeconds - segment.queryStartSeconds >=
        DEFAULT_FINGERPRINT_CONFIGURATION.minimumEvidenceSpanSeconds,
    )).toBe(true);
  });

  it.skipIf(!hasReferenceFixture || !hasUnrelatedFixture)(
    'does not report supported evidence for unrelated real recordings',
    () => {
      const queryAudio = unrelatedAudio;
      const match = recordObservation({
        scenario: 'unrelated recordings',
        referenceAudio,
        queryAudio,
        referenceFingerprints,
        queryFingerprints: unrelatedFingerprints,
      });

      expect(match.outcome).not.toBe('supported-match');
      expect(match.evidence.level).not.toBe('supported');
    },
  );

  it.skipIf(!hasReferenceFixture)('handles silence and a very short real excerpt without a supported match', () => {
    const silenceAudio = makeAudio({
      filename: 'generated-silence-from-reference',
      sampleRate: referenceAudio.sampleRate,
      channels: referenceAudio.channels.map(
        (channel) => new Float32Array(channel.length),
      ),
    });
    const silenceFingerprints = extractFingerprintSet(silenceAudio);
    const silenceMatch = recordObservation({
      scenario: 'silence against real recording',
      referenceAudio,
      queryAudio: silenceAudio,
      referenceFingerprints,
      queryFingerprints: silenceFingerprints,
    });

    const shortAudio = cropAudio(
      referenceAudio,
      0,
      0.2,
      'reference.wav#short-excerpt-0.2s',
    );
    const shortFingerprints = extractFingerprintSet(shortAudio);
    const shortMatch = recordObservation({
      scenario: 'very short real excerpt',
      referenceAudio,
      queryAudio: shortAudio,
      referenceFingerprints,
      queryFingerprints: shortFingerprints,
    });

    expect(silenceFingerprints.records).toHaveLength(0);
    expect(silenceMatch.outcome).toBe('inconclusive');
    expect(shortMatch.outcome).not.toBe('supported-match');
    expect(shortMatch.evidence.level).not.toBe('supported');
  });
});
