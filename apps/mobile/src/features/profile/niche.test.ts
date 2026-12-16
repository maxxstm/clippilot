import { describe, expect, it } from 'vitest';

import { isReelUrl, normalizeHandle } from './nicheInput';

describe('normalizeHandle', () => {
  it('entfernt @, Leerzeichen und Profil-URLs', () => {
    expect(normalizeHandle(' @max.fit ')).toBe('max.fit');
    expect(normalizeHandle('https://www.instagram.com/max.fit/')).toBe('max.fit');
    expect(normalizeHandle('https://www.tiktok.com/@maxfit?lang=de')).toBe('maxfit');
    expect(normalizeHandle('   ')).toBe('');
  });
});

describe('isReelUrl', () => {
  it('akzeptiert nur Instagram-Reels und -Posts', () => {
    expect(isReelUrl('https://www.instagram.com/reel/C9abc123/')).toBe(true);
    expect(isReelUrl('https://www.instagram.com/p/C9abc123/')).toBe(true);
    expect(isReelUrl('https://www.instagram.com/explore/tags/fitness/')).toBe(false);
    expect(isReelUrl('http://www.instagram.com/reel/C9abc123/')).toBe(false);
  });
});
