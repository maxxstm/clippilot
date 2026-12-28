import { describe, expect, it } from 'vitest';

import { outsideSafe, wordAt } from './compose';
import { readSeconds, scrollRate, spokenText } from './teleprompter';
import { commit, redo, startHistory, undo } from './history';
import { speechRanges } from './silence';
import { stretch } from './stretch';

const RATE = 16000;
const tone = (seconds: number, level: number, hz = 220) =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => level * Math.sin((2 * Math.PI * hz * i) / RATE));
const join = (...parts: Float32Array[]) => Float32Array.from(parts.flatMap((p) => [...p]));

describe('Pausen finden', () => {
  it('schneidet lange Pausen heraus und lässt kurze stehen', () => {
    const ranges = speechRanges(join(tone(1, 0.3), tone(1, 0), tone(1, 0.3), tone(0.2, 0), tone(1, 0.3)), RATE);
    expect(ranges).toHaveLength(2);
    expect(ranges[0]?.end).toBeCloseTo(1.12, 1);
    expect(ranges[1]?.start).toBeCloseTo(1.88, 1);
    expect(ranges[1]?.end).toBeCloseTo(4.2, 1);
  });

  it('lässt stumme Aufnahmen ganz', () => {
    expect(speechRanges(tone(2, 0), RATE)).toEqual([{ start: 0, end: 2 }]);
  });
});

describe('Tempo ohne Tonhöhe', () => {
  const crossings = (x: Float32Array) =>
    x.reduce((n, v, i) => (i && v >= 0 !== (x[i - 1] as number) >= 0 ? n + 1 : n), 0);

  it.each([0.5, 1.5, 2])('%s-fach: neue Länge, gleiche Tonhöhe', (speed) => {
    const out = stretch([tone(2, 0.5)], speed, RATE)[0] as Float32Array;
    expect(out.length).toBe(Math.floor((2 * RATE) / speed));
    const hz = crossings(out.subarray(1600, out.length - 1600)) / 2 / ((out.length - 3200) / RATE);
    expect(hz).toBeGreaterThan(210);
    expect(hz).toBeLessThan(230);
  });
});

describe('Rückgängig', () => {
  it('fasst eine Geste zu einem Schritt zusammen', () => {
    let h = startHistory(0);
    h = commit(h, 1, 'ziehen');
    h = commit(h, 2, 'ziehen');
    h = commit(h, 3);
    expect(undo(h).present).toBe(2);
    expect(undo(undo(h)).present).toBe(0);
    expect(redo(undo(h)).present).toBe(3);
  });
});

it('hebt das gesprochene Wort hervor', () => {
  expect(wordAt('eins zwei drei', 0)).toBe(0);
  expect(wordAt('eins zwei drei', 0.5)).toBe(1);
  expect(wordAt('eins zwei drei', 1)).toBe(2);
});

describe('Teleprompter', () => {
  it('lässt Abschnittsnamen und Regie weg', () => {
    expect(spokenText('Hook: Kennst du das?\n\n[Zeig aufs Handy]\nCTA: Folge mir.')).toBe(
      'Kennst du das?\n\nFolge mir.',
    );
  });

  it('läuft in der Lesezeit durch den ganzen Text', () => {
    const text = 'wort '.repeat(140);
    expect(readSeconds(text, 'normal')).toBe(60);
    expect(scrollRate(600, text, 'normal')).toBe(10);
    expect(scrollRate(600, '', 'normal')).toBe(0);
  });
});

it('merkt, wenn ein Text unter den Knöpfen der Plattform läge', () => {
  expect(outsideSafe({ x: 200, y: 900, w: 600, h: 120 })).toBe(false);
  expect(outsideSafe({ x: 200, y: 1700, w: 600, h: 120 })).toBe(true);
  expect(outsideSafe({ x: 500, y: 900, w: 560, h: 120 })).toBe(true);
});
