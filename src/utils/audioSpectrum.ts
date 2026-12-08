export function downsampleFrequencyBins(
  frequencyData: Uint8Array,
  barCount = 28
): number[] {
  if (barCount <= 0) return [];
  if (frequencyData.length === 0) {
    return Array.from({ length: barCount }, () => 0.08);
  }

  // Focus on vocal-relevant lower-to-mid frequency bins (~70% of FFT spectrum)
  const usableLength = Math.max(barCount, Math.floor(frequencyData.length * 0.72));
  const step = Math.max(1, Math.floor(usableLength / barCount));
  const bars: number[] = [];

  for (let i = 0; i < barCount; i++) {
    const start = i * step;
    const end = Math.min(frequencyData.length, start + step);
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += frequencyData[j];
      count++;
    }
    const avg = count > 0 ? sum / count / 255 : 0;
    // Slight perceptual boost for vocal clarity while clamping cleanly
    const boosted = Math.min(1, Math.max(0.08, Math.pow(avg, 0.85)));
    bars.push(Number(boosted.toFixed(3)));
  }

  return bars;
}

export function blendSpectrumBars(
  previous: number[],
  next: number[],
  attack = 0.55,
  release = 0.25
): number[] {
  if (previous.length !== next.length) return next;
  return next.map((target, idx) => {
    const prev = previous[idx] ?? 0.08;
    const factor = target >= prev ? attack : release;
    const blended = prev + (target - prev) * factor;
    return Number(Math.min(1, Math.max(0.08, blended)).toFixed(3));
  });
}
