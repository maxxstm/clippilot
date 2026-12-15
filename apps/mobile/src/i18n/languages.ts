export const SUPPORTED_LANGUAGES = ['de', 'en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'de';

/** Deutsch ist Standard. Englisch nur, wenn das Gerät ausdrücklich Englisch nutzt. */
export function pickLanguage(deviceLanguageCodes: (string | null | undefined)[]): Language {
  const first = deviceLanguageCodes.find(Boolean)?.toLowerCase();
  return first === 'en' ? 'en' : DEFAULT_LANGUAGE;
}
