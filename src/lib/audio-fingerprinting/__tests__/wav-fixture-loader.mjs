import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const fixturesDirectory = fileURLToPath(new URL('./fixtures/', import.meta.url));

export function getWavFixturePath(filename) {
  if (basename(filename) !== filename || !filename.endsWith('.wav')) {
    throw new TypeError('WAV fixture names must be plain .wav filenames.');
  }
  return join(fixturesDirectory, filename);
}

function readFourCc(bytes, offset) {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

export function decodePcm16Wav(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 12) {
    throw new TypeError('WAV input must contain a complete RIFF/WAVE header.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (readFourCc(bytes, 0) !== 'RIFF' || readFourCc(bytes, 8) !== 'WAVE') {
    throw new TypeError('Only little-endian RIFF/WAVE files are supported.');
  }

  const riffEnd = 8 + view.getUint32(4, true);
  if (riffEnd < 12 || riffEnd > bytes.byteLength) {
    throw new RangeError('WAV RIFF size is invalid or truncated.');
  }

  let format = null;
  let dataOffset = -1;
  let dataLength = 0;
  let offset = 12;

  while (offset < riffEnd) {
    if (offset + 8 > riffEnd) {
      throw new RangeError('WAV chunk header is truncated.');
    }

    const chunkName = readFourCc(bytes, offset);
    const chunkLength = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkLength;
    if (chunkEnd > riffEnd) {
      throw new RangeError(`WAV ${chunkName} chunk is truncated.`);
    }

    if (chunkName === 'fmt ') {
      if (chunkLength < 16) throw new RangeError('WAV format chunk is too short.');
      format = {
        encoding: view.getUint16(chunkStart, true),
        channelCount: view.getUint16(chunkStart + 2, true),
        sampleRate: view.getUint32(chunkStart + 4, true),
        blockAlign: view.getUint16(chunkStart + 12, true),
        bitsPerSample: view.getUint16(chunkStart + 14, true),
      };
    } else if (chunkName === 'data' && dataOffset < 0) {
      dataOffset = chunkStart;
      dataLength = chunkLength;
    }

    offset = chunkEnd + (chunkLength % 2);
    if (offset > riffEnd) throw new RangeError('WAV chunk padding is truncated.');
  }

  if (!format || dataOffset < 0) {
    throw new TypeError('WAV must contain format and audio-data chunks.');
  }
  if (format.encoding !== 1 || format.bitsPerSample !== 16) {
    throw new TypeError('Only uncompressed 16-bit PCM WAV fixtures are supported.');
  }
  if (
    !Number.isInteger(format.channelCount) ||
    format.channelCount < 1 ||
    format.channelCount > 2 ||
    !Number.isInteger(format.sampleRate) ||
    format.sampleRate < 1 ||
    format.blockAlign !== format.channelCount * 2
  ) {
    throw new TypeError('WAV channel, sample-rate, or block-alignment metadata is invalid.');
  }

  const frameCount = dataLength / format.blockAlign;
  if (!Number.isInteger(frameCount) || frameCount < 1) {
    throw new RangeError('WAV audio data must contain at least one complete sample frame.');
  }

  const channels = Array.from(
    { length: format.channelCount },
    () => new Float32Array(frameCount),
  );
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < format.channelCount; channel += 1) {
      const sampleOffset = dataOffset + frame * format.blockAlign + channel * 2;
      channels[channel][frame] = view.getInt16(sampleOffset, true) / 32_768;
    }
  }

  return {
    sampleRate: format.sampleRate,
    channels,
    frameCount,
    durationSeconds: frameCount / format.sampleRate,
  };
}

export async function loadPcm16WavFixture(filename) {
  return decodePcm16Wav(await readFile(getWavFixturePath(filename)));
}
