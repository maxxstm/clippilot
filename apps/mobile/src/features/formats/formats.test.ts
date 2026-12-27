import { describe, expect, it } from 'vitest';

import { emptyProfileForm, splitList, validateProfile } from '@/features/profile/schema';
import { GROUPS, PILLARS, TONES, topicOf } from '@/features/profile/setupOptions';
import { de } from '@/i18n/de';
import { en } from '@/i18n/en';

import { parseFormat, presetValues } from './formats';

describe('Vorlagen', () => {
  it.each([
    ['follow_the_money', 'de', de],
    ['follow_the_money', 'en', en],
    ['ai_hack', 'de', de],
    ['ai_hack', 'en', en],
  ] as const)('%s füllt alle Pflichtfelder gültig aus (%s)', (format, language, texts) => {
    const values = { ...emptyProfileForm, ...presetValues(format, texts.formats.presets, language) };
    expect(validateProfile(values).ok).toBe(true);
    expect(values.language).toBe(language);
    // Vorausgewähltes muss zu den Chips im Setup passen, sonst stünde es doppelt da
    for (const g of splitList(values.audienceGroups)) expect(GROUPS.map((k) => texts.setup.groups[k])).toContain(g);
    expect(TONES.map((k) => texts.setup.tones[k])).toContain(values.tone);
    expect(PILLARS.map((k) => texts.setup.pillars[k])).toContain(splitList(values.contentPillars)[0]);
  });

  it('„Preise“ zählt als Finanzen, nicht als Reisen', () => {
    expect(topicOf(de.formats.presets.follow_the_money.niche)).toBe('finance');
    expect(topicOf(de.formats.presets.ai_hack.niche)).toBe('ai');
    expect(topicOf('Günstig verreisen')).toBe('travel');
    expect(topicOf('Reisen mit Kindern')).toBe('travel');
  });

  it('individuell füllt nichts aus', () => {
    expect(presetValues('custom', de.formats.presets, 'de')).toBeUndefined();
  });

  it('nimmt nur bekannte Vorlagen an', () => {
    expect(parseFormat('custom')).toBe('custom');
    expect(parseFormat('quatsch')).toBeNull();
    expect(parseFormat(undefined)).toBeNull();
  });
});
