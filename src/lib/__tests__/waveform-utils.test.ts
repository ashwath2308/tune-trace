import { describe, expect, it } from 'vitest';
import { extractPeaks } from '../waveform-utils';

describe('waveform peak envelope', () => {
  it('includes the trailing PCM samples when dividing an uneven sample count into buckets', () => {
    const channel = Float32Array.from([0.1, 0.2, 0.3, 0.4, 1]);
    const audioBuffer = {
      length: channel.length,
      numberOfChannels: 1,
      getChannelData: () => channel,
    } as unknown as AudioBuffer;

    const peaks = extractPeaks(audioBuffer, 2);
    expect(peaks[0]).toBeCloseTo(0.2);
    expect(peaks[1]).toBe(1);
  });
});
