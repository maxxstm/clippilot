import { describe, expect, it } from 'vitest';

import { isReelUrl, normalizeHandle, toModelUrl } from './nicheInput';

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

describe('toModelUrl', () => {
  it('akzeptiert @creator, Profil- und Reel-Links', () => {
    expect(toModelUrl('@anna.fit')).toBe('https://www.instagram.com/anna.fit/');
    expect(toModelUrl('https://www.instagram.com/anna.fit/?hl=de')).toBe('https://www.instagram.com/anna.fit/');
    expect(toModelUrl('https://www.instagram.com/reel/C9abc123/?igsh=1')).toBe(
      'https://www.instagram.com/reel/C9abc123/',
    );
    expect(toModelUrl('https://www.instagram.com/explore/tags/fitness/')).toBeNull();
    expect(toModelUrl('zwei wörter')).toBeNull();
  });
});
