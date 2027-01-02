/**
 * Was verkauft wird, in Cent inklusive Mehrwertsteuer. Dieselben Preise zeigt die App
 * (features/plans/model.ts); ein Test hält beide gleich. Der Server nimmt nie einen Preis vom Client an.
 */
export const PLAN_PRICES = {
  creator: { monthly: 1499, yearly: 11999 },
  autopilot: { monthly: 3999, yearly: 31999 },
} as const;
export type PlanKey = keyof typeof PLAN_PRICES;
export type BillingKey = 'monthly' | 'yearly';

/**
 * Testzeitraum beim ersten Abo (D-107): so viele Tage bis zur ersten Abbuchung, `fee` wird sofort fällig (0 = gratis).
 */
export const TRIALS = { creator: { days: 14, fee: 0 }, autopilot: { days: 30, fee: 999 } } as const;

/** Der einmalige Preis eines bezahlten Testzeitraums; null = gratis. */
export function trialFeeFor(plan: PlanKey): Offer | null {
  const { days, fee } = TRIALS[plan];
  if (!fee) return null;
  const name = plan === 'creator' ? 'Creator' : 'Autopilot';
  return {
    product: `clippilot_trial_${plan}`,
    name: `Max Media AI ${name}: ${days} Tage testen`,
    lookupKey: `clippilot_trial_${plan}_${fee}`,
    amount: fee,
  };
}

/** Münzpakete: Anzahl → Preis */
export const COIN_PRICES = { 50: 499, 150: 1299, 400: 2999 } as const;
export type CoinPack = keyof typeof COIN_PRICES;

/** KI-Dienst aus der Cloud, privat genutzt; für Managed Payments zugelassen */
export const TAX_CODE = 'txcd_10105001';

export type Item = { plan: PlanKey; billing: BillingKey } | { coins: CoinPack };
export type Offer = { product: string; name: string; lookupKey: string; amount: number; interval?: 'month' | 'year' };

export function offerFor(item: Item): Offer {
  if ('coins' in item) {
    const amount = COIN_PRICES[item.coins];
    const product = `clippilot_coins_${item.coins}`;
    return { product, name: `Max Media AI ${item.coins} Münzen`, lookupKey: `${product}_${amount}`, amount };
  }
  const amount = PLAN_PRICES[item.plan][item.billing];
  return {
    product: `clippilot_${item.plan}`,
    name: item.plan === 'creator' ? 'Max Media AI Creator' : 'Max Media AI Autopilot',
    // Der Betrag steckt im Schlüssel: Neue Preise bekommen einen neuen Eintrag, laufende Abos behalten ihren
    lookupKey: `clippilot_${item.plan}_${item.billing}_${amount}`,
    amount,
    interval: item.billing === 'monthly' ? 'month' : 'year',
  };
}

/** Welches Abo hinter einem Stripe-Preis steckt; null = gehört nicht zu Max Media AI. */
export function planFromLookupKey(key: string | null | undefined): { plan: PlanKey; billing: BillingKey } | null {
  const m = /^clippilot_(creator|autopilot)_(monthly|yearly)_\d+$/.exec(key ?? '');
  return m ? { plan: m[1] as PlanKey, billing: m[2] as BillingKey } : null;
}
