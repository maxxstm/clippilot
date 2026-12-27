import { useQueryClient } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';

import { resetDemo } from './backend';
import { isDemoOn, setDemoOn, subscribeDemo } from './state';

export function useDemo(): boolean {
  return useSyncExternalStore(subscribeDemo, isDemoOn, () => false);
}

/** Gehört zum Gerät und nicht zu den Inhalten, bleibt beim Umschalten also stehen */
const DEVICE_KEYS = ['start', 'paywall-shown', 'first-idea', 'device', 'reminders'];

/** Schaltet die ganze App zwischen echten Daten und Demo um, ohne die Seite zu verlassen. */
export function useDemoSwitch() {
  const on = useDemo();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    const next = !on;
    setBusy(true);
    try {
      await qc.cancelQueries();
      if (next) resetDemo();
      setDemoOn(next);
      // Zuerst Profil und Nischen, denn alles andere hängt an der aktiven Nische
      const first = { predicate: (q: { queryKey: readonly unknown[] }) => isBase(q.queryKey) };
      await qc.refetchQueries(first, { throwOnError: true });
      qc.removeQueries({
        type: 'inactive',
        predicate: (q) => !isBase(q.queryKey) && !DEVICE_KEYS.includes(String(q.queryKey[0])),
      });
      await qc.invalidateQueries({ predicate: (q) => !isBase(q.queryKey) });
    } catch {
      // Ohne Netz kommen die echten Daten nicht: beim alten Stand bleiben
      setDemoOn(on);
      void qc.invalidateQueries();
    } finally {
      setBusy(false);
    }
  };
  return { on, busy, toggle: () => void toggle() };
}

const isBase = (key: readonly unknown[]) => key[0] === 'profile' || key[0] === 'brands';
