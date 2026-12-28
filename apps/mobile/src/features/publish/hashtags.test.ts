import { describe, expect, it } from 'vitest';

import { countHashtags, limitHashtags } from './hashtags';

describe('Hashtag-Grenze', () => {
  it('zählt nur echte Hashtags, keine Anker in Links', () => {
    expect(countHashtags('#a Text #über_uns https://x.de/#teil Nr.#3')).toBe(2);
  });
  it('lässt kurze Listen unverändert', () => {
    const text = 'Hallo\n\n#a #b #c #d #e';
    expect(limitHashtags(text)).toBe(text);
  });
  it('behält die ersten fünf und räumt Lücken auf', () => {
    expect(limitHashtags('Hallo #a\n\n#b #c #d #e #f #g\n#h')).toBe('Hallo #a\n\n#b #c #d #e');
  });
});
