/** Demo-Modus an oder aus (D-080). Das Gerät merkt sich die Wahl; ohne localStorage gilt sie bis zum Schließen. */
const KEY = 'clippilot.demo';

function read(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

let on = read();
const listeners = new Set<() => void>();

export const isDemoOn = () => on;

export function setDemoOn(next: boolean) {
  if (next === on) return;
  on = next;
  try {
    if (next) localStorage.setItem(KEY, 'on');
    else localStorage.removeItem(KEY);
  } catch {
    // Privates Fenster: Wahl gilt bis zum Neuladen
  }
  listeners.forEach((l) => l());
}

export function subscribeDemo(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
