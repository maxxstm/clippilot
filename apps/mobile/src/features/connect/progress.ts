import type { ConnectStep, ConnectTarget } from './steps';

/**
 * Merkt sich die Stelle im Assistenten. Beim Wechsel zur Seite des Anbieters beendet Android die App oft im
 * Hintergrund; ohne das finge man danach von vorn an. Nur die Stelle, keine Schlüssel.
 */
export type WizardPlace = { step: ConnectStep; item: number };

const key = (target: ConnectTarget) => `clippilot.connect.${target}`;
const store = () => (typeof localStorage === 'undefined' ? null : localStorage);

export function loadPlace(target: ConnectTarget): WizardPlace | null {
  try {
    const place = JSON.parse(store()?.getItem(key(target)) ?? 'null') as WizardPlace | null;
    return place && typeof place.step === 'string' && Number.isInteger(place.item) ? place : null;
  } catch {
    return null;
  }
}

export function savePlace(target: ConnectTarget, place: WizardPlace | null) {
  try {
    if (place) store()?.setItem(key(target), JSON.stringify(place));
    else store()?.removeItem(key(target));
  } catch {
    // Speicher gesperrt (z. B. privater Modus): dann eben ohne Merken
  }
}
