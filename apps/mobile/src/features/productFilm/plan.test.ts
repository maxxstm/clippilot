import { describe, expect, it } from 'vitest';

import { findBeat, planScenes, sceneAt, soundCues, STEADY } from './plan';

describe('Drehbuch', () => {
  it('schneidet lückenlos und auf dem Schlag', () => {
    const beat = { length: 0.47, offset: 0.12 };
    const scenes = planScenes(3, beat);
    expect(scenes.map((s) => s.kind)).toEqual(['intro', 'screen', 'screen', 'screen', 'outro']);
    scenes.forEach((s, i) => {
      expect(s.start).toBe(i ? scenes[i - 1]?.end : 0);
      const onBeat = (s.end - beat.offset) / beat.length;
      expect(onBeat).toBeCloseTo(Math.round(onBeat));
    });
  });

  it('bleibt mit höchstens acht Bildern unter 30 Sekunden', () => {
    const scenes = planScenes(20, STEADY);
    expect(scenes).toHaveLength(10);
    expect(scenes.at(-1)?.end).toBeLessThan(30);
    expect(sceneAt(scenes, 999)?.kind).toBe('outro');
  });

  it('setzt Effekte an die Schnitte', () => {
    expect(soundCues(planScenes(2)).map((c) => c.sound)).toEqual(['whoosh', 'whoosh', 'riser', 'boom']);
  });
});

describe('findBeat', () => {
  it('erkennt Schläge mit 100 je Minute und ihren Beginn', () => {
    const rate = 8000;
    const samples = new Float32Array(rate * 20);
    for (let t = 0.25; t < 20; t += 0.6)
      for (let i = 0; i < 400; i++) samples[Math.round(t * rate) + i] = Math.sin(i) * Math.exp(-i / 100);
    const beat = findBeat(samples, rate);
    expect(beat.length).toBeCloseTo(0.6, 1);
    expect(beat.offset).toBeCloseTo(0.25, 1);
  });

  it('nimmt bei Stille den ruhigen Standardtakt', () => {
    expect(findBeat(new Float32Array(8000), 8000)).toEqual(STEADY);
  });
});
