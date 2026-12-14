# Real-audio fingerprint validation fixtures

This directory is intentionally supplied by the project owner. Do not commit commercial, copyrighted, or otherwise unlicensed recordings.

Provide these two files for the complete real-audio validation suite:

1. `reference.wav` — a self-owned or licensed music recording, **30–60 seconds**, uncompressed little-endian **16-bit PCM WAV**, mono or stereo, 22,050 / 44,100 / 48,000 Hz recommended, with no clipping and enough audible musical detail. It must be at least 23 seconds long because the excerpt test uses seconds 8–23.
2. `unrelated.wav` — a genuinely different self-owned or licensed music recording, also **30–60 seconds** and the same PCM16 WAV requirements. It should not be a cover, remix, alternate mix, shared-loop production, or excerpt of `reference.wav`.

Keep each fixture reasonably small (preferably below 10 MB). The WAV adapter in `wav-fixture-loader.mjs` intentionally accepts only ordinary PCM16 RIFF/WAVE files; it does not decode MP3, floating-point WAV, 24-bit WAV, RF64, or compressed audio. The tests do not use browser `AudioContext` or `AudioBuffer`; they decode these local WAV fixtures with the test-only adapter and pass the resulting channels through TuneTrace's existing resampler, STFT, fingerprint extractor, and matcher.

## Validation matrix

| Scenario | Query used | Expected validation outcome |
|---|---|---|
| Identical audio | A second extraction of `reference.wav` | Supported match with multiple distinct hashes |
| Gain variation | `reference.wav` scaled to 0.5x in memory | Investigate whether evidence remains supported |
| Time shift | `reference.wav` with 1 second of leading silence in memory | Supported match; estimated query-minus-reference offset near +1 second |
| Cropped excerpt | Seconds 8–23 of `reference.wav` | Supported match; offset near -8 seconds and a non-trivial matched segment |
| Unrelated recordings | `unrelated.wav` against `reference.wav` | Must not produce supported evidence |
| Silence | Generated zero samples with the reference duration | No fingerprints and inconclusive result |
| Very short recording | First 0.2 seconds of `reference.wav` | Must not produce supported evidence |

These are expectations only. The automated test output records actual observations as JSON lines prefixed with `[real-audio-validation]`; it includes filenames, source durations/sample rates, fingerprint counts, shared hashes, matched pairs, distinct hashes, offset, longest matched segment duration, outcome, and per-stage/total processing time. No observations are asserted here before fixtures have been supplied.

Run the real-audio suite with:

```sh
npm test -- --run src/lib/audio-fingerprinting/__tests__/fingerprinting-real-audio.test.mjs --reporter=verbose
```

Without `reference.wav`, the reference-based real-audio comparisons are explicitly reported as skipped. Without `unrelated.wav`, only the unrelated-recording comparison is skipped. The WAV adapter tests use constructed byte streams and are **not** audio-engine validation.
