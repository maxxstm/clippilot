import { describe, expect, it } from 'vitest';

import {
  duckAt,
  DUCKED,
  freeSlots,
  placeBroll,
  planSlots,
  punchIn,
  PUNCH,
  speechSpans,
  withoutAutoBroll,
} from './autocut';
import {
  addBroll,
  addClip,
  emptyTimeline,
  removeClip,
  shiftBroll,
  sourcesOf,
  totalDuration,
  trimClip,
} from './timeline';

const base = () =>
  addClip(addClip(emptyTimeline(), { id: 'a', name: 'a.mp4', size: 1, duration: 20 }), {
    id: 'b',
    name: 'b.mp4',
    size: 1,
    duration: 10,
  });
const source = (src: string, duration = 8) => ({ src, name: `${src}.mp4`, size: 2, duration });
let n = 0;
const id = () => `n${n++}`;

describe('Autocut', () => {
  it('lässt Hook und Ende frei und beginnt am Satzanfang', () => {
    const slots = planSlots(30, [
      { start: 3.4, end: 5, text: 'erster Satz' },
      { start: 12, end: 14, text: 'zweiter' },
    ]);
    expect(slots[0]).toMatchObject({ start: 3.4, end: 5.9, text: 'erster Satz' });
    for (const s of slots) expect(s.end).toBeLessThanOrEqual(28.5);
    for (let i = 1; i < slots.length; i++) expect(slots[i]!.start).toBeGreaterThan(slots[i - 1]!.end);
    expect(planSlots(6, [])).toEqual([]);
  });

  it('verteilt Quellen auf die Stellen und lässt selbst Gesetztes in Ruhe', () => {
    let t = addBroll(base(), { ...source('mine'), id: 'x' }, 3);
    const slots = freeSlots(t, planSlots(totalDuration(t), []));
    expect(slots.every((s) => s.start >= 5.5)).toBe(true);
    t = placeBroll(t, slots, [source('p1'), source('p2', 2.5)], id);
    expect(t.broll.map((b) => [b.src, b.auto, b.from])).toEqual([
      ['mine', false, 0],
      ['p1', true, 0.5],
      ['p2', true, 0],
    ]);
    expect(withoutAutoBroll(t).broll.map((b) => b.src)).toEqual(['mine']);
    expect(sourcesOf(t).map((s) => s.id)).toEqual(['a', 'b', 'mine', 'p1', 'p2']);
  });

  it('B-Roll wandert beim Schneiden mit und verschwindet mit ihrer Stelle', () => {
    const t = addBroll(base(), { ...source('mine'), id: 'x' }, 22);
    expect(trimClip(t, 'a', 'start', 5).broll[0]).toMatchObject({ start: 17, end: 19.5 });
    expect(removeClip(t, 'b').broll).toEqual([]);
  });

  it('B-Roll wird nie länger als ihre Datei', () => {
    const t = addBroll(base(), { ...source('mine', 3), id: 'x' }, 5);
    expect(shiftBroll(t, 'x', 'end', 10).broll[0]).toMatchObject({ start: 5, end: 8 });
  });

  it('zoomt jeden zweiten Schnitt nur einmal', () => {
    const t = punchIn(punchIn(base()));
    expect(t.clips.map((c) => c.zoom)).toEqual([1, PUNCH]);
    const one = addClip(emptyTimeline(), { id: 'a', name: 'a', size: 1, duration: 5 });
    expect(punchIn(one)).toBe(one);
  });

  it('macht die Musik nur beim Sprechen leiser', () => {
    const subtitles = [
      { start: 1, end: 2, text: 'a' },
      { start: 2.3, end: 3, text: 'b' },
      { start: 6, end: 7, text: 'c' },
    ];
    expect(speechSpans(subtitles)).toEqual([
      { start: 1, end: 3 },
      { start: 6, end: 7 },
    ]);
    const t = { ...base(), subtitles };
    expect([duckAt(t, 2.1), duckAt(t, 4)]).toEqual([DUCKED, 1]);
  });
});
