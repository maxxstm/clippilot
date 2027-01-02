import { describe, expect, it } from 'vitest';

import {
  addAudio,
  addClip,
  emptyTimeline,
  parseTimeline,
  totalDuration,
  versionSchema,
  type Timeline,
} from './timeline';
import {
  buildVersion,
  fromProposal,
  keepVersions,
  outputsOf,
  playRanges,
  versionPaths,
  withoutStale,
  withPaths,
} from './versions';

/** Zwei Clips à 10 s, der zweite doppelt so schnell (5 s), fünf Zeilen à 3 s */
function cut(): Timeline {
  let t = addClip(emptyTimeline(), { id: 'a', name: 'a.mp4', size: 1, duration: 10 });
  t = addClip(t, { id: 'b', name: 'b.mp4', size: 1, duration: 10 });
  t = { ...t, clips: t.clips.map((c) => (c.id === 'b' ? { ...c, speed: 2 } : c)) };
  const subtitles = [0, 1, 2, 3, 4].map((i) => ({ start: i * 3, end: i * 3 + 3, text: `Zeile ${i}` }));
  return { ...t, subtitles };
}
const version = (patch: object = {}) => versionSchema.parse(patch);

describe('playRanges', () => {
  it('spielt Abschnitte in gegebener Reihenfolge, auch über Clipgrenzen und mit Tempo', () => {
    const out = playRanges(cut(), [
      { start: 9, end: 12 },
      { start: 0, end: 3 },
    ]);
    expect(totalDuration(out)).toBe(6);
    expect(out.clips.map((c) => [c.src, c.start, c.end])).toEqual([
      ['a', 9, 10],
      ['b', 0, 4],
      ['a', 0, 3],
    ]);
    expect(out.subtitles).toEqual([
      { start: 0, end: 3, text: 'Zeile 3' },
      { start: 3, end: 6, text: 'Zeile 0' },
    ]);
    expect(new Set(out.clips.map((c) => c.id)).size).toBe(3);
  });

  it('schneidet Aufnahmen und B-Roll mit, Musik läuft durch', () => {
    let t = addAudio(cut(), { id: 'v', kind: 'voice', name: 'v', size: 1, duration: 12, at: 1 });
    t = addAudio(t, { id: 'm', kind: 'music', name: 'm', size: 1, duration: 60 });
    t.broll = [{ id: 'x', src: 'x', name: 'x', size: 1, duration: 8, start: 4, end: 7, from: 1, auto: false }];
    const out = playRanges(t, [{ start: 5, end: 9 }]);
    expect(out.broll).toMatchObject([{ src: 'x', start: 0, end: 2, from: 2 }]);
    expect(out.audio).toMatchObject([
      { kind: 'voice', src: 'v', at: 0, from: 4, duration: 8 },
      { kind: 'music', id: 'm', at: 0 },
    ]);
  });
});

describe('buildVersion', () => {
  it('setzt den Hook, ersetzt Text am Anfang und hält Texte aus den Randbereichen', () => {
    const t = cut();
    const text = { x: 0.5, size: 96, style: 'outline' as const };
    t.texts = [
      { ...text, id: 'alt', text: 'Alter Hook', start: 0, end: 3, y: 0.2 },
      { ...text, id: 'unten', text: 'Link', start: 8, end: 10, y: 0.98 },
    ];
    t.captionY = 0.95;
    const out = buildVersion(t, 'tiktok', version({ hook: 'Neu' }));
    expect(out.texts.map((x) => x.text)).toEqual(['Link', 'Neu']);
    expect(out.texts[0]?.y).toBeLessThan(0.77);
    expect(out.captionY).toBeLessThan(0.77);
    expect(out.clips).toBe(t.clips);
  });

  it('stellt die starke Stelle voran und kürzt, beides abschaltbar', () => {
    const v = version({ opening: { start: 6, end: 9 }, keep: [{ start: 0, end: 10 }] });
    expect(totalDuration(buildVersion(cut(), 'tiktok', v))).toBe(13);
    expect(totalDuration(buildVersion(cut(), 'tiktok', { ...v, useOpening: false }))).toBe(10);
    expect(totalDuration(buildVersion(cut(), 'tiktok', { ...v, shorten: false }))).toBe(18);
    expect(totalDuration(buildVersion(cut(), 'tiktok', { ...v, stale: true }))).toBe(15);
  });
});

describe('fromProposal', () => {
  const ask = (p: object) => fromProposal(cut(), { hook: 'H', opening: null, drop: [], caption: 'C', ...p });
  it('rechnet Zeilen in Abschnitte um', () => {
    expect(ask({ drop: [1, 2] }).keep).toEqual([
      { start: 0, end: 3 },
      { start: 9, end: 15 },
    ]);
    expect(ask({ opening: { from: 2, to: 2 } }).opening).toEqual({ start: 6, end: 9 });
  });
  it('verwirft zu starke Kürzung, zu lange und gleich am Anfang liegende Einstiege', () => {
    expect(ask({ drop: [0, 1, 2] }).keep).toEqual([]);
    expect(ask({ opening: { from: 1, to: 3 } }).opening).toBeNull();
    expect(ask({ opening: { from: 0, to: 0 } }).opening).toBeNull();
  });
});

describe('Fertige Fassungen', () => {
  it('erstellt gleiche Fassungen nur einmal und ohne Fassung den Schnitt selbst', () => {
    const t = cut();
    expect(outputsOf(t)).toEqual([{ platforms: [], timeline: t }]);
    const off = version({ on: false });
    expect(outputsOf({ ...t, versions: { instagram: off } })).toHaveLength(1);
    const same = version({ hook: '' });
    const two = { ...t, versions: { instagram: same, tiktok: same, youtube: version({ hook: 'Anders' }) } };
    expect(outputsOf(two).map((o) => o.platforms)).toEqual([['instagram', 'tiktok'], ['youtube']]);
  });

  it('merkt sich Dateien und übersteht Speichern und Laden', () => {
    const t = {
      ...cut(),
      versions: { instagram: version({ path: 'alt' }), tiktok: version({ on: false, path: 'alt' }) },
    };
    const done = withPaths(t, [{ platforms: ['instagram'], path: 'u/p/1.mp4', seconds: 12 }]);
    expect(versionPaths(done)).toEqual(['u/p/1.mp4']);
    expect(parseTimeline(JSON.parse(JSON.stringify(done))).versions?.instagram).toMatchObject({
      path: 'u/p/1.mp4',
      seconds: 12,
    });
  });

  it('erstellt für den Hook-Test ein zweites Video, nur mit zwei verschiedenen Einstiegen', () => {
    const withTest = (hook: string, on = true) => ({
      ...cut(),
      versions: { instagram: version({ hook: 'Eins', test: { on, hook } }) },
    });
    const outputs = outputsOf(withTest('Zwei'));
    expect(outputs.map((o) => [!!o.test, o.timeline.texts[0]?.text])).toEqual([
      [false, 'Eins'],
      [true, 'Zwei'],
    ]);
    for (const t of [withTest('Eins '), withTest(''), withTest('Zwei', false)]) expect(outputsOf(t)).toHaveLength(1);
    const done = withPaths(withTest('Zwei'), [
      { platforms: ['instagram'], path: '1.mp4', seconds: 5 },
      { platforms: [], test: true, path: '2.mp4', seconds: 5 },
    ]);
    expect(versionPaths(done)).toEqual(['1.mp4', '2.mp4']);
    expect(versionPaths(withPaths(done, []))).toEqual([]);
  });

  it('merkt, wenn der Schnitt nicht mehr passt', () => {
    const t = { ...cut(), versions: { tiktok: version({ hook: 'H', keep: [{ start: 0, end: 10 }] }) } };
    const filtered = { ...t, clips: t.clips.map((c) => ({ ...c, filter: 'warm' as const })) };
    expect(keepVersions(t, filtered).versions?.tiktok?.stale).toBe(false);
    const shorter = keepVersions(t, { ...t, clips: t.clips.slice(0, 1) });
    expect(shorter.versions?.tiktok).toMatchObject({ stale: true, hook: 'H' });
    expect(withoutStale(shorter.versions ?? {}).tiktok).toMatchObject({ stale: false, keep: [], hook: 'H' });
  });
});
