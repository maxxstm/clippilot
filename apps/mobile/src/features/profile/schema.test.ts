import { describe, expect, it } from 'vitest';

import {
  emptyProfileForm,
  fromProfileRow,
  isOnboarded,
  splitList,
  toProfileUpdate,
  validateProfile,
  type ProfileFormValues,
  type ProfileRow,
} from './schema';

const valid: ProfileFormValues = {
  ...emptyProfileForm,
  displayName: 'Lisa',
  niche: 'Fitness für Berufstätige',
  audienceDescription: 'Angestellte 25–40 mit wenig Zeit',
  ageMin: '25',
  ageMax: '40',
  interests: 'Ernährung, Laufen, laufen, ',
  painPoints: 'keine Zeit',
  tone: 'Locker',
  platforms: ['instagram', 'tiktok'],
  frequency: '4',
};

describe('splitList', () => {
  it('trennt, trimmt und entfernt Duplikate und Leeres', () => {
    expect(splitList(' a, b ,, a\nc ')).toEqual(['a', 'b', 'c']);
  });
});

describe('validateProfile', () => {
  it('wandelt gültige Eingaben in DB-Werte um', () => {
    const r = validateProfile(valid);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.ageMin).toBe(25);
    expect(r.data.interests).toEqual(['Ernährung', 'Laufen', 'laufen']);
    expect(toProfileUpdate(r.data)).toMatchObject({
      niche: 'Fitness für Berufstätige',
      audience_age_min: 25,
      audience_age_max: 40,
      platforms: ['instagram', 'tiktok'],
      posting_frequency_per_week: 4,
      language: 'de',
    });
  });

  it('meldet Pflichtfelder mit i18n-Schlüsseln', () => {
    const r = validateProfile(emptyProfileForm);
    expect(r).toEqual({
      ok: false,
      errors: {
        niche: 'nicheRequired',
        audienceDescription: 'audienceRequired',
        platforms: 'platformsRequired',
      },
    });
  });

  it('prüft Altersbereich', () => {
    const r = validateProfile({ ...valid, ageMin: '50', ageMax: '20' });
    expect(r).toEqual({ ok: false, errors: { ageMax: 'ageRange' } });
    expect(validateProfile({ ...valid, ageMin: '5' })).toEqual({
      ok: false,
      errors: { ageMin: 'ageInvalid' },
    });
  });

  it('validiert schrittweise nur die angegebenen Felder', () => {
    const step1 = { ...emptyProfileForm, niche: 'Kochen' };
    expect(validateProfile(step1, ['displayName', 'niche']).ok).toBe(true);
    expect(validateProfile(step1, ['audienceDescription']).ok).toBe(false);
  });
});

describe('fromProfileRow / isOnboarded', () => {
  const row: ProfileRow = {
    user_id: 'u1',
    display_name: null,
    niche: 'Kochen',
    audience_description: 'Studis',
    audience_age_min: 18,
    audience_age_max: null,
    audience_interests: ['Pasta'],
    audience_pain_points: [],
    tone: null,
    platforms: ['youtube', 'unbekannt'],
    posting_frequency_per_week: null,
    language: 'de',
    onboarding_completed_at: null,
    created_at: '',
    updated_at: '',
  };

  it('mappt DB-Zeile auf Formularwerte und filtert unbekannte Plattformen', () => {
    expect(fromProfileRow(row)).toMatchObject({
      niche: 'Kochen',
      ageMin: '18',
      ageMax: '',
      platforms: ['youtube'],
    });
    expect(fromProfileRow(null)).toEqual(emptyProfileForm);
  });

  it('erkennt abgeschlossenes Onboarding', () => {
    expect(isOnboarded(row)).toBe(false);
    expect(isOnboarded({ ...row, onboarding_completed_at: '2026-12-15T00:00:00Z' })).toBe(true);
    expect(isOnboarded(undefined)).toBe(false);
  });
});
