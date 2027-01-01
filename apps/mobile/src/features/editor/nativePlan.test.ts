import { describe, expect, it } from 'vitest';

import { nativeFile } from './nativeFiles';
import { nativePlan, playable } from './nativePlan';
import { addAudio, addClip, emptyTimeline } from './timeline';

const timeline = addAudio(
  addClip({ ...emptyTimeline(), cover: 'data:x' }, { id: 'a', name: 'a.mov', size: 1, duration: 2 }),
  { id: 'm', kind: 'music', name: 'm', size: 1, duration: 9 },
);

describe('nativePlan', () => {
  it('gibt Schnitt und Dateiadressen weiter, ohne Titelbild', () => {
    const files = new Map([['a', nativeFile('file:///a.mov', 'a.mov', 1, 'video/quicktime')]]);
    const plan = JSON.parse(nativePlan(timeline, files));
    expect(plan.sources).toEqual({ a: 'file:///a.mov' });
    expect(plan.timeline.cover).toBeUndefined();
    expect(plan.timeline.clips[0].end).toBe(2);
  });

  it('spielt ohne fehlende Tonspur und gar nicht ohne Clip', () => {
    const files = new Map([['a', nativeFile('file:///a.mov', 'a.mov', 1, 'video/quicktime')]]);
    expect(playable(timeline, files).audio).toEqual([]);
    expect(playable(timeline, files).clips).toHaveLength(1);
    expect(playable(timeline, new Map()).clips).toEqual([]);
  });
});
