export type Range = { start: number; end: number };

/**
 * Findet die Abschnitte mit Sprache. Pausen ab `minPause` fallen weg, ein kurzer Rest Luft bleibt,
 * damit Wörter nicht abgehackt klingen. Die Schwelle richtet sich nach der Lautstärke der Aufnahme.
 */
export function speechRanges(
  samples: Float32Array,
  sampleRate: number,
  { minPause = 0.45, pad = 0.12 }: { minPause?: number; pad?: number } = {},
): Range[] {
  const total = samples.length / sampleRate;
  const step = Math.round(sampleRate * 0.02);
  const levels: number[] = [];
  for (let i = 0; i < samples.length; i += step) {
    let sum = 0;
    const end = Math.min(samples.length, i + step);
    for (let j = i; j < end; j++) sum += (samples[j] as number) ** 2;
    levels.push(Math.sqrt(sum / Math.max(1, end - i)));
  }
  const sorted = [...levels].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  // Fast stumme Aufnahme: nichts schneiden
  if (loud < 0.004) return [{ start: 0, end: total }];
  const quiet = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
  const threshold = Math.max(0.003, Math.min(loud * 0.12, quiet * 4 + 0.002));

  const ranges: Range[] = [];
  levels.forEach((level, i) => {
    if (level < threshold) return;
    const start = Math.max(0, i * 0.02 - pad);
    const end = Math.min(total, (i + 1) * 0.02 + pad);
    const last = ranges.at(-1);
    if (last && start - last.end < minPause - 2 * pad) last.end = end;
    else ranges.push({ start, end });
  });
  return ranges;
}
