import { describe, expect, it } from 'vitest';

import {
  addClip,
  addAudio,
  addSubtitle,
  addText,
  duplicateClip,
  emptyTimeline,
  keepRanges,
  locate,
  moveClip,
  parseTimeline,
  removeClip,
  shiftSpan,
  sourcesOf,
  splitAt,
  subtitleAt,
  totalDuration,
  trimClip,
  updateClip,
  validateTimeline,
  wrapLines,
} from './timeline';
import { encodeWav, toBase64 } from './wav';

const base = () =>
  addClip(addClip(emptyTimeline(), { id: 'a', name: 'a.mp4', size: 1, duration: 10 }), {
    id: 'b',
    name: 'b.mp4',
    size: 1,
    duration: 5,
  });

describe('Timeline', () => {
  it('summiert die Länge und trimmt innerhalb der Quelle', () => {
    let t = base();
    expect(totalDuration(t)).toBe(15);
    t = trimClip(t, 'a', 'start', 2);
    t = trimClip(t, 'a', 'end', 99);
    expect(t.clips[0]).toMatchObject({ start: 2, end: 10 });
    t = trimClip(t, 'a', 'end', 1);
    expect(t.clips[0]?.end).toBe(2.5);
    expect(totalDuration(t)).toBe(5.5);
  });

  it('ordnet Clips um und bleibt an den Rändern stabil', () => {
    const t = moveClip(base(), 'b', -1);
    expect(t.clips.map((c) => c.id)).toEqual(['b', 'a']);
    expect(moveClip(t, 'b', -1)).toBe(t);
  });

  it('findet Quelle und Zeit für eine Stelle im fertigen Video', () => {
    const t = trimClip(base(), 'a', 'start', 4);
    expect(locate(t, 0)).toEqual({ index: 0, sourceTime: 4 });
    expect(locate(t, 7)).toEqual({ index: 1, sourceTime: 1 });
    expect(locate(t, 11)).toEqual({ index: 1, sourceTime: 5 });
    expect(locate(t, 12)).toBeNull();
  });

  it('prüft Länge und leere Timeline', () => {
    expect(validateTimeline(emptyTimeline())).toBe('no_clips');
    expect(validateTimeline(base())).toBeNull();
    expect(validateTimeline(addClip(emptyTimeline(), { id: 'x', name: 'x', size: 1, duration: 120 }))).toBe('too_long');
  });

  it('liest kaputte Daten als leere Timeline', () => {
    expect(parseTimeline({ clips: 'x' })).toEqual(emptyTimeline());
    expect(parseTimeline(null)).toEqual(emptyTimeline());
  });

  it('Untertitel: anhängen und zur Zeit finden', () => {
    const first = addSubtitle(base(), 0);
    const { timeline: t, index } = addSubtitle(first.timeline, 2);
    expect(index).toBe(1);
    expect(t.subtitles).toEqual([
      { start: 0, end: 2, text: '' },
      { start: 2, end: 4, text: '' },
    ]);
    expect(subtitleAt([{ start: 1, end: 2, text: 'Hallo' }], 1.5)?.text).toBe('Hallo');
    expect(subtitleAt([{ start: 1, end: 2, text: 'Hallo' }], 2)).toBeUndefined();
  });

  it('bricht Untertitel um und kürzt zu lange Texte', () => {
    const measure = (s: string) => s.length;
    expect(wrapLines('eins zwei drei vier', 9, measure)).toEqual(['eins zwei', 'drei vier']);
    expect(wrapLines('a b c d e f', 1, measure, 2)).toEqual(['a', 'b …']);
  });
});

describe('WAV', () => {
  it('schreibt einen gültigen Header', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1]), 16000);
    expect(new TextDecoder().decode(wav.slice(0, 4))).toBe('RIFF');
    expect(new DataView(wav.buffer).getUint32(24, true)).toBe(16000);
    expect(wav.length).toBe(44 + 6);
    expect(toBase64(new Uint8Array([72, 105]))).toBe('SGk=');
  });
});

describe('Studio-Werkzeuge', () => {
  let n = 0;
  const newId = () => `neu-${n++}`;

  it('teilt unter dem Abspielkopf, ohne die Quelle doppelt zu brauchen', () => {
    const t = splitAt(base(), 4, 'a2');
    expect(t.clips.map((c) => [c.id, c.start, c.end])).toEqual([
      ['a', 0, 4],
      ['a2', 4, 10],
      ['b', 0, 5],
    ]);
    expect(totalDuration(t)).toBe(15);
    expect(sourcesOf(duplicateClip(t, 'a2', 'a3')).map((s) => s.id)).toEqual(['a', 'b']);
    // Zu nah am Rand: bleibt, wie es ist
    const same = base();
    expect(splitAt(same, 0.2, 'x')).toBe(same);
  });

  it('Tempo ändert die Länge und nimmt Untertitel mit', () => {
    const t = { ...base(), subtitles: [{ start: 4, end: 6, text: 'Hi' }] };
    const fast = updateClip(t, 'a', { speed: 2 });
    expect(totalDuration(fast)).toBe(10);
    expect(fast.subtitles[0]?.start).toBeCloseTo(2, 1);
    expect(fast.subtitles[0]?.end).toBeCloseTo(3, 1);
    expect(locate(fast, 2)).toEqual({ index: 0, sourceTime: 4 });
  });

  it('Untertitel verschwinden mit ihrem Clip, eigene Texte bleiben', () => {
    const t = {
      ...addText(base(), 't', 1),
      subtitles: [
        { start: 1, end: 2, text: 'weg' },
        { start: 11, end: 12, text: 'bleibt' },
      ],
    };
    const cut = removeClip(t, 'a');
    expect(cut.subtitles).toEqual([{ start: 1, end: 2, text: 'bleibt' }]);
    expect(cut.texts).toHaveLength(1);
    expect(cut.texts[0]?.end).toBeLessThanOrEqual(5);
  });

  it('behält nur die gesprochenen Abschnitte', () => {
    const t = keepRanges(
      base(),
      [
        { start: 1, end: 3 },
        { start: 8, end: 11 },
      ],
      newId,
    );
    expect(t.clips.map((c) => [c.src, c.start, c.end])).toEqual([
      ['a', 1, 3],
      ['a', 8, 10],
      ['b', 0, 1],
    ]);
    expect(new Set(t.clips.map((c) => c.id)).size).toBe(3);
  });

  it('verschiebt Blöcke nur innerhalb des Videos', () => {
    const span = { start: 2, end: 4 };
    expect(shiftSpan(span, 'move', 99, 10)).toEqual({ start: 8, end: 10 });
    expect(shiftSpan(span, 'move', -99, 10)).toEqual({ start: 0, end: 2 });
    expect(shiftSpan(span, 'start', 99, 10).start).toBe(3.7);
  });

  it('neue Musik ersetzt die alte, Aufnahmen bleiben', () => {
    const item = { name: 'x', size: 1, duration: 9 };
    let t = addAudio(base(), { ...item, id: 'm1', kind: 'music' });
    t = addAudio(t, { ...item, id: 'v1', kind: 'voice', at: 3 });
    t = addAudio(t, { ...item, id: 'm2', kind: 'music' });
    expect(t.audio.map((a) => a.id)).toEqual(['v1', 'm2']);
  });

  it('liest Projekte von vor dem Umbau', () => {
    const old = { clips: [{ id: 'a', name: 'a.mp4', size: 1, duration: 4, start: 1, end: 3 }], subtitles: [] };
    expect(parseTimeline(old).clips[0]).toMatchObject({ speed: 1, zoom: 1, filter: 'none', start: 1, end: 3 });
  });
});
