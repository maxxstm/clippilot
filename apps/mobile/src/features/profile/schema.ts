import { z } from 'zod';

import type { Tables, TablesUpdate } from '@/lib/database.types';

export const PLATFORMS = ['instagram', 'tiktok', 'youtube', 'snapchat', 'facebook', 'linkedin', 'x'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const TONE_PRESETS = ['casual', 'professional', 'humorous', 'inspiring', 'educational'] as const;
export type TonePreset = (typeof TONE_PRESETS)[number];

export const CONTENT_LANGUAGES = ['de', 'en'] as const;
export type ContentLanguage = (typeof CONTENT_LANGUAGES)[number];

export const GOALS = ['followers', 'customers', 'sales', 'authority'] as const;
export type Goal = (typeof GOALS)[number];
export const CAMERA_STYLES = ['face', 'faceless', 'both'] as const;
export type CameraStyle = (typeof CAMERA_STYLES)[number];
export const REGIONS = ['dach', 'international', 'both'] as const;
export type Region = (typeof REGIONS)[number];

/** Zeichenlimits (D-053); die Datenbank prüft dieselben Werte in public.brands. */
export const PROFILE_LIMITS = {
  displayName: 80,
  niche: 500,
  audienceDescription: 4000,
  tone: 500,
  extraNotes: 4000,
  /** Interessen und Schmerzpunkte: Einträge × Zeichen pro Eintrag */
  listItems: 30,
  listItemLength: 300,
} as const;

/** Fehlercodes sind i18n-Schlüssel unter profile.errors.* */
export type ProfileErrorKey =
  | 'nicheRequired'
  | 'audienceRequired'
  | 'platformsRequired'
  | 'ageRange'
  | 'ageInvalid'
  | 'frequencyInvalid'
  | 'tooLong'
  | 'listTooLong';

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
  /** Geführtes Setup (D-054); '' = keine Angabe */
  goal: Goal | '';
  contentPillars: string;
  cameraStyle: CameraStyle | '';
  audienceGroups: string;
  audienceRegion: Region | '';
  extraNotes: string;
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
  goal: '',
  contentPillars: '',
  cameraStyle: '',
  audienceGroups: '',
  audienceRegion: '',
  extraNotes: '',
};

const BULLET = /^\s*(?:[-–•*]|\d{1,2}[.)])\s+/;

/**
 * "a, b ,, c" → ["a","b","c"], ohne Duplikate. Zeilenumbrüche trennen ebenfalls. Bei Aufzählungen
 * ("- …", "1. …") zählt jede Zeile als ein Eintrag, Kommas innerhalb der Zeile bleiben dann erhalten.
 */
export function splitList(input: string): string[] {
  const lines = input.split('\n');
  const bulleted = lines.some((l) => BULLET.test(l));
  const items = (bulleted ? lines.map((l) => l.replace(BULLET, '')) : input.split(/[,\n]/))
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(items)];
}

/** Gegenstück zu splitList: Einträge mit Komma werden als Aufzählung dargestellt, damit sie erhalten bleiben. */
export function joinList(items: string[]): string {
  return items.some((i) => i.includes(',') || BULLET.test(i))
    ? items.map((i) => `- ${i}`).join('\n')
    : items.join(', ');
}

/** Kurzer Anzeigename aus einer langen Nischen-Beschreibung (erster Satz, max. 60 Zeichen an der Wortgrenze). */
export function shortNicheName(niche: string, max = 60): string {
  const first =
    niche
      .trim()
      .split(/[.!?](?:\s|$)|\n/)[0]
      ?.trim() || niche.trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:–-]+$/, '');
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

const list = z
  .string()
  .transform(splitList)
  .refine(
    (items) =>
      items.length <= PROFILE_LIMITS.listItems && items.every((i) => i.length <= PROFILE_LIMITS.listItemLength),
    'listTooLong' satisfies ProfileErrorKey,
  );

export const profileFormSchema = z
  .object({
    displayName: text(PROFILE_LIMITS.displayName),
    niche: text(PROFILE_LIMITS.niche).min(1, 'nicheRequired' satisfies ProfileErrorKey),
    audienceDescription: text(PROFILE_LIMITS.audienceDescription),
    ageMin: optionalInt(13, 100, 'ageInvalid'),
    ageMax: optionalInt(13, 100, 'ageInvalid'),
    interests: list,
    painPoints: list,
    tone: text(PROFILE_LIMITS.tone),
    platforms: z.array(z.enum(PLATFORMS)).min(1, 'platformsRequired' satisfies ProfileErrorKey),
    frequency: optionalInt(1, 21, 'frequencyInvalid'),
    language: z.enum(CONTENT_LANGUAGES),
    goal: z.enum(['', ...GOALS]),
    contentPillars: list,
    cameraStyle: z.enum(['', ...CAMERA_STYLES]),
    audienceGroups: list,
    audienceRegion: z.enum(['', ...REGIONS]),
    extraNotes: text(PROFILE_LIMITS.extraNotes),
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
  // Zielgruppe: angetippte Gruppen oder eine eigene Beschreibung reichen
  const audienceMissing = values.audienceDescription.trim().length < 3 && !splitList(values.audienceGroups).length;
  if (result.success && !audienceMissing) return { ok: true, data: result.data };
  const errors: FieldErrors = {};
  if (audienceMissing && (!fields || fields.includes('audienceDescription'))) {
    errors.audienceDescription = 'audienceRequired';
  }
  for (const issue of result.error?.issues ?? []) {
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
    name: data.displayName || shortNicheName(data.niche),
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
    goal: data.goal || null,
    content_pillars: data.contentPillars,
    camera_style: data.cameraStyle || null,
    audience_groups: data.audienceGroups,
    audience_region: data.audienceRegion || null,
    extra_notes: data.extraNotes,
  };
}

export function fromBrandRow(row: BrandRow | null | undefined): ProfileFormValues {
  if (!row) return emptyProfileForm;
  return {
    displayName: row.name === shortNicheName(row.niche) ? '' : row.name,
    niche: row.niche,
    audienceDescription: row.audience_description,
    ageMin: row.audience_age_min?.toString() ?? '',
    ageMax: row.audience_age_max?.toString() ?? '',
    interests: joinList(row.audience_interests),
    painPoints: joinList(row.audience_pain_points),
    tone: row.tone ?? '',
    platforms: row.platforms.filter((p): p is Platform => (PLATFORMS as readonly string[]).includes(p)),
    frequency: row.posting_frequency_per_week.toString(),
    language: row.language === 'en' ? 'en' : 'de',
    goal: GOALS.find((g) => g === row.goal) ?? '',
    contentPillars: joinList(row.content_pillars),
    cameraStyle: CAMERA_STYLES.find((c) => c === row.camera_style) ?? '',
    audienceGroups: joinList(row.audience_groups),
    audienceRegion: REGIONS.find((r) => r === row.audience_region) ?? '',
    extraNotes: row.extra_notes,
  };
}

/** Onboarding ist fertig, sobald es abgeschlossen ist und eine aktive Marke existiert. */
export function isOnboarded(row: ProfileRow | null | undefined): boolean {
  // Ohne Nische (alle gelöscht) bleibt die App offen und zeigt im Heute-Tab „Nische anlegen“
  return Boolean(row?.onboarding_completed_at);
}
