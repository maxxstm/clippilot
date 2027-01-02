/** Drehbuch eines Produktfilms (D-144): welche Einstellung wann, geschnitten im Takt der Musik. */

export type Scene =
  | { kind: 'intro'; start: number; end: number }
  | { kind: 'screen'; index: number; start: number; end: number }
  | { kind: 'outro'; start: number; end: number };

export const MAX_SCREENS = 8;
const LENGTHS = { intro: 2, screen: 2.6, outro: 3 };

export type Beat = { length: number; offset: number };

/** Ohne erkannten Takt: halbe Sekunden (120 Schläge je Minute). */
export const STEADY: Beat = { length: 0.5, offset: 0 };

/** Jeder Schnitt liegt auf einem Schlag; jede Einstellung bekommt ungefähr ihre Wunschlänge. */
export function planScenes(screens: number, beat: Beat = STEADY): Scene[] {
  const count = Math.min(screens, MAX_SCREENS);
  let at = 0;
  let beats = 0;
  const next = (wanted: number) => {
    const start = at;
    const n = Math.max(1, Math.round(wanted / beat.length));
    beats += n;
    at = beat.offset + beats * beat.length;
    return { start, end: at };
  };
  return [
    { kind: 'intro', ...next(LENGTHS.intro) },
    ...Array.from({ length: count }, (_, index) => ({ kind: 'screen' as const, index, ...next(LENGTHS.screen) })),
    { kind: 'outro', ...next(LENGTHS.outro) },
  ];
}

export function sceneAt(scenes: Scene[], time: number): Scene | undefined {
  return scenes.find((s) => time < s.end) ?? scenes.at(-1);
}

/** Effekte zu den Schnitten: ein Wusch kurz vor jedem Wechsel, ein Aufbau in den Abspann. */
export type Cue = { sound: 'whoosh' | 'riser' | 'boom'; at: number };

export function soundCues(scenes: Scene[]): Cue[] {
  return scenes.slice(1).flatMap((s): Cue[] =>
    s.kind === 'outro'
      ? [
          { sound: 'riser' as const, at: Math.max(0, s.start - 1.5) },
          { sound: 'boom' as const, at: s.start },
        ]
      : [{ sound: 'whoosh' as const, at: Math.max(0, s.start - 0.2) }],
  );
}

/**
 * Takt eines Stücks: Lautstärkesprünge je 10 ms, dann der Abstand zwischen 70 und 160 Schlägen je Minute, bei dem
 * sie sich am besten wiederholen, und die Verschiebung des ersten Schlags.
 */
export function findBeat(samples: Float32Array, rate: number): Beat {
  const hop = Math.round(rate / 100);
  const energy: number[] = [];
  for (let i = 0; i + hop <= samples.length && energy.length < 6000; i += hop) {
    let sum = 0;
    for (let j = i; j < i + hop; j++) sum += (samples[j] as number) ** 2;
    energy.push(Math.sqrt(sum / hop));
  }
  const onset = energy.map((e, i) => Math.max(0, e - (energy[i - 1] ?? e)));
  const score = (lag: number) => {
    let sum = 0;
    for (let i = lag; i < onset.length; i++) sum += (onset[i] as number) * (onset[i - lag] as number);
    return sum / Math.max(1, onset.length - lag);
  };
  let lag = 0;
  let best = 0;
  // 37–86 Schritte zu 10 ms = rund 160 bis 70 Schläge je Minute
  for (let l = 37; l <= 86; l++) {
    const s = score(l) + 0.5 * score(l * 2);
    if (s > best) [best, lag] = [s, l];
  }
  if (!lag) return STEADY;
  let offset = 0;
  let peak = -1;
  for (let o = 0; o < lag; o++) {
    let sum = 0;
    for (let i = o; i < onset.length; i += lag) sum += onset[i] as number;
    if (sum > peak) [peak, offset] = [sum, o];
  }
  return { length: lag / 100, offset: offset / 100 };
}
