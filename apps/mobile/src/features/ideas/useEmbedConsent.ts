import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * Zustimmung zum Laden der Player von Instagram und YouTube (D-097). Die Player übertragen Daten an die Plattform und
 * können Cookies setzen, deshalb laden sie erst nach einem Tipp. Das Gerät merkt sich die Wahl.
 */
export const EMBED_CONSENT_KEY = 'clippilot.external-media';

let allowed = false;
let loaded = false;
const listeners = new Set<() => void>();

const emit = (value: boolean) => {
  allowed = value;
  listeners.forEach((listener) => listener());
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!loaded) {
    loaded = true;
    AsyncStorage.getItem(EMBED_CONSENT_KEY)
      .then((value) => emit(value === 'on'))
      .catch(() => undefined);
  }
  return () => void listeners.delete(listener);
}

export function setEmbedConsent(value: boolean) {
  loaded = true;
  emit(value);
  // Ohne Speicher (z. B. privates Fenster) gilt die Wahl bis zum Neuladen
  AsyncStorage.setItem(EMBED_CONSENT_KEY, value ? 'on' : 'off').catch(() => undefined);
}

export const useEmbedConsent = () =>
  useSyncExternalStore(
    subscribe,
    () => allowed,
    () => false,
  );
