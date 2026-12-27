import { describe, expect, it } from 'vitest';

import { emptyProfileForm, splitList, validateProfile } from '@/features/profile/schema';
import { GROUPS, PILLARS, TONES, topicOf } from '@/features/profile/setupOptions';
import { de } from '@/i18n/de';
import { en } from '@/i18n/en';

import { parseFormat, presetValues } from './formats';

describe('Vorlagen', () => {
  it.each([
    ['de', de],
    ['en', en],
  ] as const)('Follow the Money füllt alle Pflichtfelder gültig aus (%s)', (language, texts) => {
    const values = { ...emptyProfileForm, ...presetValues('follow_the_money', texts.formats.preset, language) };
    expect(validateProfile(values).ok).toBe(true);
    expect(values.language).toBe(language);
    // Vorausgewähltes muss zu den Chips im Setup passen, sonst stünde es doppelt da
    for (const g of splitList(values.audienceGroups)) expect(GROUPS.map((k) => texts.setup.groups[k])).toContain(g);
    expect(TONES.map((k) => texts.setup.tones[k])).toContain(values.tone);
    expect(PILLARS.map((k) => texts.setup.pillars[k])).toContain(splitList(values.contentPillars)[0]);
  });

  it('„Preise“ zählt als Finanzen, nicht als Reisen', () => {
    expect(topicOf(de.formats.preset.niche)).toBe('finance');
    expect(topicOf('Günstig verreisen')).toBe('travel');
    expect(topicOf('Reisen mit Kindern')).toBe('travel');
  });

  it('individuell füllt nichts aus', () => {
    expect(presetValues('custom', de.formats.preset, 'de')).toEqual({});
  });

  it('nimmt nur wählbare Vorlagen an', () => {
    expect(parseFormat('custom')).toBe('custom');
    expect(parseFormat('second')).toBeNull();
    expect(parseFormat('quatsch')).toBeNull();
    expect(parseFormat(undefined)).toBeNull();
  });
});
