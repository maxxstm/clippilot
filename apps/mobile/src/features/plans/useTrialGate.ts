import { useState } from 'react';

import { STORE_APP } from '@/lib/storeApp';

import { useBilling, useContracts } from './billing';

/** Seiten, die auch ohne Abo erreichbar bleiben müssen */
const OPEN_PATHS = ['/contract', '/delete-account', '/auth'];

/**
 * Ohne Abo keine Nutzung (D-107). Gilt erst, wenn verkauft wird und die Grenzen eingeschaltet sind,
 * nie für Admins und nicht in der Store-Ausgabe (dort fehlt der Kauf noch).
 */
export function useTrialGate(pathname: string) {
  // Zurück aus der Kasse: Die Bestätigung braucht ein paar Sekunden
  const [returning] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location?.search).has('done'),
  );
  const billing = useBilling(returning ? (o) => Boolean(o?.subscription) : undefined);
  const contracts = useContracts();
  const data = billing.data;
  const locked = Boolean(data?.enforced && data.canBuy && !data.subscription) && !STORE_APP;
  return {
    visible: locked && !OPEN_PATHS.some((p) => pathname.startsWith(p)),
    isPending: billing.isLoading || (locked && contracts.isLoading),
    /** Noch nie ein Abo gehabt */
    trial: !contracts.data?.some((c) => c.kind === 'subscription'),
  };
}
