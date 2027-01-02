/**
 * Soundeffekte der App (D-142): werden im Code berechnet, ohne Aufnahmen und ohne fremde Dateien. Damit gehören sie
 * uns und dürfen in monetarisierten Videos laufen. Gleicher Name, gleicher Klang: das Rauschen hat einen festen Startwert.
 */
import { encodeWav } from './wav';

export const SOUNDS = ['whoosh', 'pop', 'ding', 'riser', 'boom'] as const;
export type SoundName = (typeof SOUNDS)[number];

export const SFX_RATE = 44100;

const LENGTH: Record<SoundName, number> = { whoosh: 0.5, pop: 0.12, ding: 0.9, riser: 1.5, boom: 0.8 };
const TAU = Math.PI * 2;

/** Mulberry32: kleiner Zufallsgenerator mit festem Startwert. */
function noise(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return (((x ^ (x >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** Bandpass mit wandernder Mitte (State-Variable-Filter). */
function bandpass(q: number) {
  let low = 0;
  let band = 0;
  return (input: number, hz: number) => {
    const f = 2 * Math.sin((Math.PI * Math.min(hz, SFX_RATE / 6)) / SFX_RATE);
    low += f * band;
    band += f * (input - low - band / q);
    return band;
  };
}

/** Ton, dessen Höhe sich ändern darf: die Phase läuft mit. */
function sine() {
  let phase = 0;
  return (hz: number) => {
    phase += (TAU * hz) / SFX_RATE;
    return Math.sin(phase);
  };
}

/** `time` in Sekunden, `p` von 0 bis 1 über die ganze Länge. */
type Voice = (time: number, p: number) => number;

const VOICES: Record<SoundName, () => Voice> = {
  whoosh: () => {
    const random = noise(1);
    const filter = bandpass(1.4);
    return (_, p) => filter(random(), 300 + 3500 * Math.sin(Math.PI * p)) * Math.sin(Math.PI * p) ** 2;
  },
  pop: () => {
    const tone = sine();
    return (time, p) => tone(900 - 600 * p) * Math.exp(-time * 35);
  },
  ding: () => {
    const [a, b, c] = [sine(), sine(), sine()];
    return (time) =>
      a(1320) * Math.exp(-time * 5) + 0.5 * b(2640) * Math.exp(-time * 8) + 0.25 * c(3960) * Math.exp(-time * 12);
  },
  riser: () => {
    const random = noise(2);
    const filter = bandpass(3);
    const tone = sine();
    return (_, p) => (filter(random(), 200 + 5000 * p * p) + 0.4 * tone(150 + 750 * p * p)) * p * p;
  },
  boom: () => {
    const random = noise(3);
    const tone = sine();
    return (time, p) => tone(110 - 75 * p) * Math.exp(-time * 4) + 0.3 * random() * Math.exp(-time * 60);
  },
};

/** Mono-PCM, auf gleiche Spitze gebracht und am Rand ausgeblendet (kein Knacken). */
export function renderSound(name: SoundName): Float32Array {
  const total = Math.round(LENGTH[name] * SFX_RATE);
  const voice = VOICES[name]();
  const out = new Float32Array(total);
  let peak = 0;
  for (let i = 0; i < total; i++) {
    out[i] = voice(i / SFX_RATE, i / total);
    peak = Math.max(peak, Math.abs(out[i] as number));
  }
  const fade = Math.round(0.004 * SFX_RATE);
  for (let i = 0; i < total; i++) {
    const edge = Math.min(1, i / fade, (total - 1 - i) / fade);
    out[i] = ((out[i] as number) / (peak || 1)) * 0.8 * edge;
  }
  return out;
}

export function soundFile(name: SoundName, label: string): { file: File; duration: number } {
  const samples = renderSound(name);
  const file = new File([encodeWav(samples, SFX_RATE) as BlobPart], `${label}.wav`, { type: 'audio/wav' });
  return { file, duration: samples.length / SFX_RATE };
}
