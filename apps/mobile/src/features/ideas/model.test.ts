import { describe, expect, it } from 'vitest';

import { berlinDate } from './date';
import { captionWithHashtags, isAiBusy, isDemo, parseShotList } from './model';

describe('ideas model', () => {
  it('parst shot_list robust', () => {
    expect(parseShotList([{ shot: 'A', description: 'a', durationSeconds: 3 }, { foo: 1 }])).toEqual([
      { shot: 'A', description: 'a', durationSeconds: 3 },
    ]);
    expect(parseShotList(null)).toEqual([]);
  });

  it('Caption mit Hashtags', () => {
    expect(captionWithHashtags({ caption: 'Hallo', hashtags: ['#a', '#b'] })).toBe('Hallo\n\n#a #b');
    expect(captionWithHashtags({ caption: 'Hallo', hashtags: [] })).toBe('Hallo');
  });

  it('erkennt Demo-Ideen', () => {
    expect(isDemo([{ generator: 'demo' }, { generator: 'demo-fallback' }])).toBe(true);
    expect(isDemo([{ generator: 'gemini:x' }])).toBe(false);
    expect(isDemo([])).toBe(false);
    expect(isAiBusy([{ generator: 'demo-fallback' }])).toBe(true);
    expect(isAiBusy([{ generator: 'demo' }])).toBe(false);
    expect(isAiBusy([])).toBe(false);
  });

  it('Datum in Berliner Zeit', () => {
    expect(berlinDate(new Date('2026-12-15T23:30:00Z'))).toBe('2026-12-16');
  });
});
