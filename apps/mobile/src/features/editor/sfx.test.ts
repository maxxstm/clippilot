import { describe, expect, it } from 'vitest';

import { SFX_RATE, SOUNDS, renderSound, soundFile } from './sfx';
import { addAudio, emptyTimeline } from './timeline';

describe('Soundeffekte', () => {
  it.each(SOUNDS)('%s: hörbar, ohne Übersteuern, ohne Knacken und immer gleich', (name) => {
    const samples = renderSound(name);
    const peak = samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
    expect(peak).toBeGreaterThan(0.4);
    expect(peak).toBeLessThanOrEqual(0.81);
    expect(samples[0]).toBeCloseTo(0);
    expect(samples[samples.length - 1]).toBeCloseTo(0);
    expect(renderSound(name)).toEqual(samples);
  });

  it('liefert eine WAV-Datei mit passender Länge', () => {
    const { file, duration } = soundFile('pop', 'Plopp');
    expect(file.name).toBe('Plopp.wav');
    expect(file.size).toBe(44 + Math.round(duration * SFX_RATE) * 2);
  });

  it('liegt mehrfach in der Zeitleiste und ersetzt die Musik nicht', () => {
    const base = { name: 'x', size: 1, duration: 0.5 };
    let t = addAudio(emptyTimeline(), { ...base, id: 'm', kind: 'music' });
    t = addAudio(t, { ...base, id: 'a', kind: 'sfx', at: 1 });
    t = addAudio(t, { ...base, id: 'b', kind: 'sfx', at: 2 });
    expect(t.audio.map((a) => a.id)).toEqual(['m', 'a', 'b']);
    expect(t.audio[1]?.volume).toBe(0.7);
  });
});
