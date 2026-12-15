import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { de } from './de';
import { en } from './en';
import { DEFAULT_LANGUAGE, pickLanguage } from './languages';

export const resources = {
  de: { translation: de },
  en: { translation: en },
} as const;

function deviceLanguages(): (string | null)[] {
  try {
    return getLocales().map((l) => l.languageCode);
  } catch {
    return [];
  }
}

const i18next = createInstance();
void i18next.use(initReactI18next).init({
  resources,
  lng: pickLanguage(deviceLanguages()),
  fallbackLng: DEFAULT_LANGUAGE,
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18next;
