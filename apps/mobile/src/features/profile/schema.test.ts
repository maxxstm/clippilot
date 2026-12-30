import { describe, expect, it } from 'vitest';

import {
  emptyProfileForm,
  fromBrandRow,
  isOnboarded,
  joinList,
  PROFILE_LIMITS,
  shortNicheName,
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

describe('splitList / joinList mit eingefügten Aufzählungen', () => {
  const pasted = '- Tool-Overload: jede Woche neue Tools, unklar, was sich lohnt\n- Wenig Zeit neben Uni oder Job';
  const items = ['Tool-Overload: jede Woche neue Tools, unklar, was sich lohnt', 'Wenig Zeit neben Uni oder Job'];
  it('nimmt pro Zeile einen Eintrag und behält Kommas', () => {
    expect(splitList(pasted)).toEqual(items);
    expect(splitList('1. Value\n2. Vlog, Alltag')).toEqual(['Value', 'Vlog, Alltag']);
  });
  it('übersteht Speichern und erneutes Laden', () => {
    for (const list of [items, [items[0]!], ['a', 'b'], ['a'], [], ['- x', 'y']]) {
      expect(splitList(joinList(list))).toEqual(list);
    }
  });
});

describe('Zeichenlimits', () => {
  const at = (over: number) => ({
    ...valid,
    niche: 'n'.repeat(PROFILE_LIMITS.niche + over),
    audienceDescription: 'a'.repeat(PROFILE_LIMITS.audienceDescription + over),
    tone: 't'.repeat(PROFILE_LIMITS.tone + over),
    painPoints: 'p'.repeat(PROFILE_LIMITS.listItemLength + over),
  });
  it('erlaubt Texte bis genau zum Limit und meldet längere', () => {
    expect(validateProfile(at(0)).ok).toBe(true);
    expect(validateProfile(at(1))).toEqual({
      ok: false,
      errors: { niche: 'tooLong', audienceDescription: 'tooLong', tone: 'tooLong', painPoints: 'listTooLong' },
    });
  });
  it('leitet aus langen Nischen einen kurzen Namen ab', () => {
    expect(shortNicheName('AI für Developer und Student-Founder. Ich zeige meine Journey.')).toBe(
      'AI für Developer und Student-Founder',
    );
    const long = shortNicheName('wort '.repeat(40));
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith('wort')).toBe(true);
    expect(shortNicheName('x'.repeat(200))).toHaveLength(60);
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
    trend_tags: [],
    icon: null,
    avatar: null,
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
    goal: 'followers',
    content_pillars: ['Tipps'],
    camera_style: 'both',
    audience_groups: [],
    audience_region: null,
    extra_notes: '',
    created_at: '',
    is_demo: false,
    updated_at: '',
  };
  const profile: ProfileRow = {
    user_id: 'u1',
    display_name: null,
    language: 'de',
    example_platform: null,
    plan: 'free',
    active_brand_id: null,
    main_account_id: null,
    demo_return_brand_id: null,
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
      goal: 'followers',
      contentPillars: 'Tipps',
      cameraStyle: 'both',
      audienceRegion: '',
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
