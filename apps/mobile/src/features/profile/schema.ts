import { z } from 'zod';

import type { Tables, TablesUpdate } from '@/lib/database.types';

export const PLATFORMS = ['instagram', 'tiktok', 'youtube', 'snapchat', 'facebook', 'linkedin', 'x'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const TONE_PRESETS = ['casual', 'professional', 'humorous', 'inspiring', 'educational'] as const;
export type TonePreset = (typeof TONE_PRESETS)[number];

export const CONTENT_LANGUAGES = ['de', 'en'] as const;

/** Fehlercodes sind i18n-Schlüssel unter profile.errors.* */
export type ProfileErrorKey =
  | 'nicheRequired'
  | 'audienceRequired'
  | 'platformsRequired'
  | 'ageRange'
  | 'ageInvalid'
  | 'frequencyInvalid'
  | 'tooLong';

/** Formularzustand: alles als Strings/Arrays, wie es aus den Eingabefeldern kommt. */
export type ProfileFormValues = {
  displayName: string;
  niche: string;
  audienceDescription: string;
  ageMin: string;
  ageMax: string;
  interests: string;
  painPoints: string;
  tone: string;
  platforms: Platform[];
  frequency: string;
  language: (typeof CONTENT_LANGUAGES)[number];
};

export const emptyProfileForm: ProfileFormValues = {
  displayName: '',
  niche: '',
  audienceDescription: '',
  ageMin: '',
  ageMax: '',
  interests: '',
  painPoints: '',
  tone: '',
  platforms: [],
  frequency: '3',
  language: 'de',
};

/** "a, b ,, c" → ["a","b","c"], ohne Duplikate, max. 20 Einträge à 60 Zeichen. */
export function splitList(input: string): string[] {
  const items = input
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.slice(0, 60));
  return [...new Set(items)].slice(0, 20);
}

const optionalInt = (min: number, max: number, message: ProfileErrorKey) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === '') return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) {
        ctx.addIssue({ code: 'custom', message });
        return z.NEVER;
      }
      return n;
    });

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'tooLong' satisfies ProfileErrorKey);

export const profileFormSchema = z
  .object({
    displayName: text(80),
    niche: text(120).min(1, 'nicheRequired' satisfies ProfileErrorKey),
    audienceDescription: text(1000).min(3, 'audienceRequired' satisfies ProfileErrorKey),
    ageMin: optionalInt(13, 100, 'ageInvalid'),
    ageMax: optionalInt(13, 100, 'ageInvalid'),
    interests: z.string().transform(splitList),
    painPoints: z.string().transform(splitList),
    tone: text(120),
    platforms: z.array(z.enum(PLATFORMS)).min(1, 'platformsRequired' satisfies ProfileErrorKey),
    frequency: optionalInt(1, 21, 'frequencyInvalid'),
    language: z.enum(CONTENT_LANGUAGES),
  })
  .superRefine((v, ctx) => {
    if (v.ageMin !== null && v.ageMax !== null && v.ageMin > v.ageMax) {
      ctx.addIssue({
        code: 'custom',
        path: ['ageMax'],
        message: 'ageRange' satisfies ProfileErrorKey,
      });
    }
  });

export type ProfileFormOutput = z.output<typeof profileFormSchema>;
export type FieldErrors = Partial<Record<keyof ProfileFormValues, ProfileErrorKey>>;

/** Validiert nur die angegebenen Felder (für Onboarding-Schritte) oder alle. */
export function validateProfile(
  values: ProfileFormValues,
  fields?: (keyof ProfileFormValues)[],
): { ok: true; data: ProfileFormOutput } | { ok: false; errors: FieldErrors } {
  const result = profileFormSchema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof ProfileFormValues | undefined;
    if (!field || (fields && !fields.includes(field)) || errors[field]) continue;
    errors[field] = issue.message as ProfileErrorKey;
  }
  if (Object.keys(errors).length === 0) {
    // Fehler betreffen nur Felder außerhalb des aktuellen Schritts
    return { ok: true, data: result.data as unknown as ProfileFormOutput };
  }
  return { ok: false, errors };
}

export type ProfileRow = Tables<'profiles'>;
export type BrandRow = Tables<'brands'>;

/** Formular → Marke (D-039). Ohne eigenen Namen heißt die Marke wie ihre Nische. */
export function toBrandValues(data: ProfileFormOutput): TablesUpdate<'brands'> & { name: string; niche: string } {
  return {
    name: data.displayName || data.niche,
    niche: data.niche,
    audience_description: data.audienceDescription,
    audience_age_min: data.ageMin,
    audience_age_max: data.ageMax,
    audience_interests: data.interests,
    audience_pain_points: data.painPoints,
    tone: data.tone || null,
    platforms: data.platforms,
    posting_frequency_per_week: Math.min(21, Math.max(1, data.frequency ?? 3)),
    language: data.language,
  };
}

export function fromBrandRow(row: BrandRow | null | undefined): ProfileFormValues {
  if (!row) return emptyProfileForm;
  return {
    displayName: row.name === row.niche ? '' : row.name,
    niche: row.niche,
    audienceDescription: row.audience_description,
    ageMin: row.audience_age_min?.toString() ?? '',
    ageMax: row.audience_age_max?.toString() ?? '',
    interests: row.audience_interests.join(', '),
    painPoints: row.audience_pain_points.join(', '),
    tone: row.tone ?? '',
    platforms: row.platforms.filter((p): p is Platform => (PLATFORMS as readonly string[]).includes(p)),
    frequency: row.posting_frequency_per_week.toString(),
    language: row.language === 'en' ? 'en' : 'de',
  };
}

/** Onboarding ist fertig, sobald es abgeschlossen ist und eine aktive Marke existiert. */
export function isOnboarded(row: ProfileRow | null | undefined): boolean {
  // Ohne Nische (alle gelöscht) bleibt die App offen und zeigt im Heute-Tab „Nische anlegen“
  return Boolean(row?.onboarding_completed_at);
}
