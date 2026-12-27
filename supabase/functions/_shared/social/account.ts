/** Welches Konto bekommt einen Beitrag? Nie geraten, nie „das zuletzt verbundene“ (D-072). */
export type AccountRow = { id: string; language: string | null; status: string };
export type AccountChoice<T> = { account: T } | { error: 'not_connected' | 'account_not_assigned' };

/**
 * accounts: alle Konten der Plattform, auch abgelaufene. Sonst fiele die Wahl still auf ein anderes Konto.
 * Reihenfolge: ausdrücklich gewählt, sonst das einzige in der Sprache des Videos, sonst das einzige ohne Sprache.
 */
export function chooseAccount<T extends AccountRow>(
  accounts: T[],
  want: { accountId?: string; language: string | null },
): AccountChoice<T> {
  const usable = (a: T | undefined): AccountChoice<T> =>
    a?.status === 'connected' ? { account: a } : { error: 'not_connected' };
  if (want.accountId) return usable(accounts.find((a) => a.id === want.accountId));
  if (!accounts.length) return { error: 'not_connected' };
  const speaking = want.language ? accounts.filter((a) => a.language === want.language) : [];
  if (speaking.length === 1) return usable(speaking[0]);
  if (accounts.length === 1 && !accounts[0]?.language) return usable(accounts[0]);
  return { error: 'account_not_assigned' };
}
