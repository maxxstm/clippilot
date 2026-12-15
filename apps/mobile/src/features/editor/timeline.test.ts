import { describe, expect, it } from 'vitest';

import {
  addClip,
  addSubtitle,
  emptyTimeline,
  locate,
  moveClip,
  parseTimeline,
  subtitleAt,
  totalDuration,
  trimClip,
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
    const t = addSubtitle(addSubtitle(base()));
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
