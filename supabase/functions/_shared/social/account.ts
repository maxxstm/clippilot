/** Welches Konto bekommt einen Beitrag? Nie geraten, nie „das zuletzt verbundene“ (D-072). */
export type AccountRow = { id: string; brand_id: string | null; status: string };
export type AccountChoice<T> = { account: T } | { error: 'not_connected' | 'account_not_assigned' };

/** accounts: alle Konten der Plattform, auch abgelaufene. Sonst fiele die Wahl still auf ein anderes Konto. */
export function chooseAccount<T extends AccountRow>(
  accounts: T[],
  want: { accountId?: string; brandId: string | null },
): AccountChoice<T> {
  const usable = (a: T | undefined): AccountChoice<T> =>
    a?.status === 'connected' ? { account: a } : { error: 'not_connected' };
  if (want.accountId) return usable(accounts.find((a) => a.id === want.accountId));
  const assigned = want.brandId ? accounts.find((a) => a.brand_id === want.brandId) : undefined;
  if (assigned) return usable(assigned);
  const [only, ...others] = accounts;
  if (!only) return { error: 'not_connected' };
  return others.length || only.brand_id ? { error: 'account_not_assigned' } : usable(only);
}
