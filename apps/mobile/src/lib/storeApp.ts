import { Platform } from 'react-native';

/**
 * Läuft die App als Store-Ausgabe (D-086)? Entweder als native App oder als Android-App aus dem Play Store, die die
 * Web-App in Chrome anzeigt (Trusted Web Activity). Dort verbieten Google und Apple den Verkauf am Store vorbei,
 * deshalb zeigt die App dann keine Abos und Preise.
 */
const KEY = 'clippilot.store';

function detect(): boolean {
  if (Platform.OS !== 'web') return true;
  if (typeof window === 'undefined') return false;
  // Die Android-Hülle startet mit ?store=android; Chrome nennt sie außerdem als Herkunft
  const launched =
    new URLSearchParams(window.location.search).has('store') ||
    document.referrer.startsWith('android-app://app.clippilot');
  try {
    if (launched) sessionStorage.setItem(KEY, '1');
    return launched || sessionStorage.getItem(KEY) === '1';
  } catch {
    return launched;
  }
}

/** Einmal beim Start bestimmt, bevor der Router die Adresse umschreibt */
export const STORE_APP = detect();
