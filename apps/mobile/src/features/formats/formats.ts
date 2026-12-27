import { joinList, type ProfileFormValues } from '@/features/profile/schema';
import type { de } from '@/i18n/de';

/** Womit ein Nutzer startet (D-073): zwei Vorlagen ohne Gesicht, die das Setup vorausfüllen, oder individuell. */
export const FORMATS = ['follow_the_money', 'ai_hack', 'custom'] as const;
export type FormatId = (typeof FORMATS)[number];

/** Unbekannte Werte (Adresszeile, alter Speicher) zählen als „nichts gewählt“. */
export function parseFormat(value: unknown): FormatId | null {
  return FORMATS.find((id) => id === value) ?? null;
}

/** Texte aller Vorlagen aus `formats.presets`. */
type Copy = {
  [Id in keyof (typeof de)['formats']['presets']]: Record<keyof (typeof de)['formats']['presets'][Id], string>;
};

/**
 * Setup-Antworten einer Vorlage; undefined bei „Individuell“. Sie legen Thema, Zielgruppe und Stil fest, das Setup
 * fragt nur noch Plattformen, Rhythmus und Sprache ab (D-076). Später ist im Profil alles änderbar.
 */
export function presetValues(
  format: FormatId | null,
  texts: Copy,
  language: string,
): Partial<ProfileFormValues> | undefined {
  if (!format || format === 'custom') return undefined;
  const copy = texts[format];
  return {
    displayName: copy.name,
    niche: copy.niche,
    goal: 'followers',
    ageMin: '18',
    ageMax: '44',
    audienceGroups: copy.groups,
    audienceRegion: 'both',
    painPoints: joinList(copy.pains.split('|')),
    contentPillars: copy.pillars,
    cameraStyle: 'faceless',
    tone: copy.tone,
    extraNotes: copy.notes,
    platforms: format === 'follow_the_money' ? ['instagram'] : ['instagram', 'tiktok', 'youtube'],
    frequency: '7',
    language: language.startsWith('en') ? 'en' : 'de',
  };
}
