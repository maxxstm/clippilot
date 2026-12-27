/** Dieselbe Regel wie auf dem Server (_shared/social/account.ts, D-072): zeigt vorher, auf welchem Konto gepostet wird. */
export type AccountLike = { id: string; platform: string; status: string; language: string | null };

/** Konto für ein Video in dieser Sprache; undefined = nicht eindeutig oder nicht verbunden, dann wählt der Nutzer. */
export function defaultAccount<T extends AccountLike>(
  accounts: T[],
  platform: string,
  language: string | null,
): T | undefined {
  const own = accounts.filter((a) => a.platform === platform);
  const speaking = language ? own.filter((a) => a.language === language) : [];
  const pick = speaking.length === 1 ? speaking[0] : own.length === 1 && !own[0]?.language ? own[0] : undefined;
  return pick?.status === 'connected' ? pick : undefined;
}
