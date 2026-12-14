export function extractPeaks(
  audioBuffer: AudioBuffer,
  bucketCount = 96,
): number[] {
  const safeBucketCount = Math.max(1, Math.min(bucketCount, audioBuffer.length));
  const peaks: number[] = [];

  for (let bucket = 0; bucket < safeBucketCount; bucket += 1) {
    const start = Math.floor((bucket * audioBuffer.length) / safeBucketCount);
    const end = Math.floor(((bucket + 1) * audioBuffer.length) / safeBucketCount);
    let maxAbsolute = 0;

    for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
      const channelData = audioBuffer.getChannelData(channel);
      for (let index = start; index < end; index += 1) {
        const absolute = Math.abs(channelData[index] ?? 0);
        if (absolute > maxAbsolute) maxAbsolute = absolute;
      }
    }

    peaks.push(maxAbsolute);
  }

  return peaks;
}

export function isSilentAudio(audioBuffer: AudioBuffer): boolean {
  const sampleCount = Math.min(audioBuffer.length, 100_000);
  const stride = Math.max(1, Math.floor(audioBuffer.length / sampleCount));
  let sumSquares = 0;
  let checkedSamples = 0;

  for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
    const channelData = audioBuffer.getChannelData(channel);
    for (let index = 0; index < audioBuffer.length; index += stride) {
      const sample = channelData[index] ?? 0;
      sumSquares += sample * sample;
      checkedSamples += 1;
    }
  }

  if (checkedSamples === 0) return true;
  const rms = Math.sqrt(sumSquares / checkedSamples);
  return rms < 0.0001;
}
