import { joinList, type ProfileFormValues } from '@/features/profile/schema';
import type { de } from '@/i18n/de';

/**
 * Womit ein Nutzer startet (D-072): zwei Vorlagen, die das Setup vorausfüllen, oder individuell.
 * TODO(phase-5): Die zweite Vorlage legt Max noch fest. Bis dahin ist ihr Platz sichtbar, aber nicht wählbar.
 */
export const FORMATS = [
  { id: 'follow_the_money', ready: true },
  { id: 'second', ready: false },
  { id: 'custom', ready: true },
] as const;

export type FormatId = (typeof FORMATS)[number]['id'];

/** Unbekannte oder noch nicht wählbare Werte (Adresszeile, alter Speicher) zählen als „nichts gewählt“. */
export function parseFormat(value: unknown): FormatId | null {
  return FORMATS.find((f) => f.id === value && f.ready)?.id ?? null;
}

/** Texte der Vorlage aus `formats.preset`. */
type Copy = Record<keyof (typeof de)['formats']['preset'], string>;

/** Vorausgefüllte Setup-Antworten. Alles bleibt in den sechs Schritten änderbar. */
export function presetValues(format: FormatId | null, copy: Copy, language: string): Partial<ProfileFormValues> {
  if (format !== 'follow_the_money') return {};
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
    platforms: ['instagram'],
    frequency: '7',
    language: language.startsWith('en') ? 'en' : 'de',
  };
}
