/**
 * Ändert das Tempo einer Tonspur, ohne die Tonhöhe zu verschieben (WSOLA): kurze Fenster werden so
 * aneinandergelegt, dass die Wellenformen zueinander passen. Alle Kanäle nutzen dieselben Schnittstellen.
 */
export function stretch(channels: Float32Array[], speed: number, sampleRate: number): Float32Array[] {
  const input = channels[0];
  if (!input || speed === 1) return channels;
  const win = Math.round(sampleRate * 0.04) & ~1;
  const hop = win / 2;
  const seek = Math.round(sampleRate * 0.01);
  const outLen = Math.floor(input.length / speed);
  const out = channels.map(() => new Float32Array(outLen + win));
  const fade = Float32Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win));
  let previous = 0;
  for (let n = 0; n * hop < outLen; n++) {
    let from = Math.round(n * hop * speed);
    if (n > 0) {
      // Natürliche Fortsetzung des letzten Fensters suchen
      const natural = previous + hop;
      let best = -Infinity;
      let bestAt = from;
      for (let d = -seek; d <= seek; d += 4) {
        const at = from + d;
        if (at < 0 || at + hop >= input.length || natural + hop >= input.length) continue;
        let score = 0;
        for (let i = 0; i < hop; i += 8) score += (input[at + i] as number) * (input[natural + i] as number);
        if (score > best) {
          best = score;
          bestAt = at;
        }
      }
      from = bestAt;
    }
    channels.forEach((channel, c) => {
      const target = out[c] as Float32Array;
      for (let i = 0; i < win; i++) {
        const sample = channel[from + i];
        if (sample === undefined) break;
        // Das erste Fenster hat keinen Vorgänger zum Überblenden
        const gain = n === 0 && i < hop ? 1 : (fade[i] as number);
        target[n * hop + i] = (target[n * hop + i] as number) + sample * gain;
      }
    });
    previous = from;
  }
  return out.map((x) => x.subarray(0, outLen));
}
