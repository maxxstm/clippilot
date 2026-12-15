import { describe, expect, it } from 'vitest';

import { de } from './de';
import { en } from './en';
import { pickLanguage } from './languages';

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : keys(v as object, `${prefix}${k}.`),
  );
}

describe('i18n', () => {
  it('Englisch hat exakt dieselben Schlüssel wie Deutsch', () => {
    expect(keys(en).sort()).toEqual(keys(de).sort());
  });

  it('keine leeren Texte', () => {
    for (const k of keys(de)) {
      const value = k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], de);
      expect(String(value).trim().length, k).toBeGreaterThan(0);
    }
  });

  it('Deutsch ist Standard, Englisch nur bei englischem Gerät', () => {
    expect(pickLanguage([])).toBe('de');
    expect(pickLanguage(['fr'])).toBe('de');
    expect(pickLanguage(['de'])).toBe('de');
    expect(pickLanguage(['en'])).toBe('en');
    expect(pickLanguage([null, 'en'])).toBe('en');
  });
});
