/**
 * Abos (D-079). Preise und Grenzen für die Anzeige, die Texte dazu in i18n unter `plans`. Der Server rechnet mit
 * `_shared/billing/catalog.ts` und der Spalte `plans.quotas`; Tests halten beides gleich.
 * Solange der Verkauf nicht offen ist, führen die Knöpfe auf die Warteliste (D-084).
 * TODO(phase-6): Kauf über die Stores in den nativen Apps.
 */
/** Reihenfolge der Karten; das erste ist vorausgewählt (Max, 30.12.) */
export const PAID_PLANS = ['creator', 'autopilot'] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];
export type PlanId = 'free' | PaidPlan;

export const BILLINGS = ['yearly', 'monthly'] as const;
export type Billing = (typeof BILLINGS)[number];

/** Preise in Cent, inklusive Mehrwertsteuer */
export const PRICES: Record<PaidPlan, Record<Billing, number>> = {
  creator: { monthly: 1499, yearly: 11999 },
  autopilot: { monthly: 3999, yearly: 31999 },
};

/** Testzeitraum beim ersten Abo (D-107): Tage bis zur ersten Abbuchung und was sofort fällig wird, in Cent */
export const TRIALS: Record<PaidPlan, { days: number; cents: number }> = {
  creator: { days: 14, cents: 0 },
  autopilot: { days: 30, cents: 999 },
};

/** Münzpakete, inklusive Mehrwertsteuer; die Kasse rechnet mit `_shared/billing/catalog.ts` */
export const COINS = [
  { coins: 50, cents: 499 },
  { coins: 150, cents: 1299 },
  { coins: 400, cents: 2999 },
] as const;

/** Treue-Münzen (D-145): Münzen im 1., 2., 3. … bezahlten Monat, der letzte Wert gilt danach weiter */
export const LOYALTY: Record<PaidPlan, readonly number[]> = {
  creator: [60, 100, 140, 145, 150, 155, 160, 165, 170, 175, 180, 185, 190, 195, 200],
  autopilot: [160, 260, 360, 370, 380, 390, 400, 410, 420, 430, 440, 450, 460, 470, 480],
};
/** Monate, die die Abo-Seite aus der Staffel zeigt; der letzte steht für „ab dann“ */
export const LOYALTY_MILESTONES = [1, 2, 3, 6, 12, 15] as const;

export function loyaltyCoins(plan: PaidPlan, month: number): number {
  const steps = LOYALTY[plan];
  return steps[Math.min(month, steps.length) - 1] ?? 0;
}

export const EXPORTS = { creator: 30, autopilot: 60 } as const;
export const AUTOPILOT_VIDEOS = 30;

/** Wert je Spalte der Gegenüberstellung: Text aus `plans.values`, true = Häkchen, false = nicht enthalten */
export const COMPARISON = [
  { key: 'ideas', free: 'ideasFree', creator: 'ideasPaid', autopilot: 'ideasPaid' },
  { key: 'viral', free: 'viralFree', creator: 'viralPaid', autopilot: 'viralPaid' },
  { key: 'exports', free: 'exportsFree', creator: 'exportsCreator', autopilot: 'exportsAutopilot' },
  { key: 'posting', free: 'tries', creator: true, autopilot: true },
  { key: 'videos', free: 'tries', creator: 'withCoins', autopilot: 'videosAutopilot' },
  { key: 'coins', free: false, creator: 'coinsCreator', autopilot: 'coinsAutopilot' },
] as const;

/** Was ein Abo auf den Monat gerechnet kostet, in Cent. */
export function perMonth(plan: PaidPlan, billing: Billing): number {
  return billing === 'monthly' ? PRICES[plan].monthly : Math.round(PRICES[plan].yearly / 12);
}

/** Preis eines fertigen Videos im Autopilot, in Cent (aufgerundet, damit wir nie zu wenig nennen). */
export function perVideo(billing: Billing): number {
  return Math.ceil(perMonth('autopilot', billing) / AUTOPILOT_VIDEOS);
}

/** Ersparnis des Jahresabos in ganzen Prozent, abgerundet und für alle Abos gültig. */
export function yearlySaving(): number {
  return Math.floor(Math.min(...PAID_PLANS.map((p) => 1 - PRICES[p].yearly / (PRICES[p].monthly * 12))) * 100);
}

export function formatPrice(cents: number, language: string): string {
  return new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

/** Kalendertag auf dem Gerät als JJJJ-MM-TT */
export function localDay(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Beim Öffnen höchstens einmal am Tag, nie für Zahlende oder wenn die Person schon auf der Liste steht. */
export function isPaywallDue({
  lastShown,
  today,
  plan,
  joined,
}: {
  lastShown: string | null;
  today: string;
  plan: string | undefined;
  joined: boolean;
}): boolean {
  return plan === 'free' && !joined && (lastShown === null || lastShown < today);
}

/** 14 Tage ab dem Tag nach dem Kauf; der Server lässt den letzten Tag ganz gelten. */
export function canWithdraw(paidAt: string | null, status: string, now: Date = new Date()): boolean {
  if (!paidAt || !['paid', 'ended'].includes(status)) return false;
  return now.getTime() <= new Date(paidAt).getTime() + 15 * 86_400_000;
}
