import { describe, expect, it } from 'vitest';

import {
  emptyProfileForm,
  fromBrandRow,
  isOnboarded,
  splitList,
  toBrandValues,
  validateProfile,
  type ProfileFormValues,
  type BrandRow,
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
    expect(toBrandValues(r.data)).toMatchObject({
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

describe('fromBrandRow / toBrandValues / isOnboarded', () => {
  const brand: BrandRow = {
    id: 'b1',
    user_id: 'u1',
    name: 'Kochen',
    niche: 'Kochen',
    audience_description: 'Studis',
    audience_age_min: 18,
    audience_age_max: null,
    audience_interests: ['Pasta'],
    audience_pain_points: [],
    tone: null,
    platforms: ['youtube', 'unbekannt'],
    posting_frequency_per_week: 3,
    language: 'de',
    style_notes: null,
    created_at: '',
    is_demo: false,
    updated_at: '',
  };
  const profile: ProfileRow = {
    user_id: 'u1',
    demo_return_brand_id: null,
    display_name: null,
    language: 'de',
    plan: 'free',
    active_brand_id: null,
    onboarding_completed_at: null,
    created_at: '',
    updated_at: '',
  };

  it('mappt Marke auf Formularwerte und filtert unbekannte Plattformen', () => {
    expect(fromBrandRow(brand)).toMatchObject({
      displayName: '',
      niche: 'Kochen',
      ageMin: '18',
      ageMax: '',
      platforms: ['youtube'],
      frequency: '3',
    });
    expect(fromBrandRow(null)).toEqual(emptyProfileForm);
  });

  it('benennt Marke ohne Namen nach der Nische', () => {
    const r = validateProfile({
      ...emptyProfileForm,
      niche: 'Kochen',
      audienceDescription: 'Studis',
      platforms: ['tiktok'],
    });
    if (!r.ok) throw new Error('ungültig');
    expect(toBrandValues(r.data)).toMatchObject({ name: 'Kochen', niche: 'Kochen', posting_frequency_per_week: 3 });
  });

  it('braucht nur abgeschlossenes Onboarding (alle Nischen gelöscht → App bleibt offen)', () => {
    expect(isOnboarded(profile)).toBe(false);
    expect(isOnboarded({ ...profile, onboarding_completed_at: '2026-12-15T00:00:00Z' })).toBe(true);
    expect(isOnboarded({ ...profile, onboarding_completed_at: '2026-12-15T00:00:00Z', active_brand_id: 'b1' })).toBe(
      true,
    );
    expect(isOnboarded(undefined)).toBe(false);
  });
});
