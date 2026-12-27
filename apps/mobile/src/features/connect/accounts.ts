/** Dieselbe Regel wie auf dem Server (_shared/social/account.ts, D-072): zeigt vorher, auf welchem Konto gepostet wird. */
export type AccountLike = { id: string; platform: string; status: string; brand_id: string | null };

export function chooseAccount<T extends AccountLike>(
  accounts: T[],
  platform: string,
  brandId: string | null,
): { account: T } | { error: 'not_connected' | 'account_not_assigned' } {
  const own = accounts.filter((a) => a.platform === platform);
  const assigned = brandId ? own.find((a) => a.brand_id === brandId) : undefined;
  const pick = assigned ?? (own.length === 1 && !own[0]?.brand_id ? own[0] : undefined);
  if (pick) return pick.status === 'connected' ? { account: pick } : { error: 'not_connected' };
  return { error: own.length ? 'account_not_assigned' : 'not_connected' };
}
