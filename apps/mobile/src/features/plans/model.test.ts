import { TRIALS as SERVER } from '../../../../../supabase/functions/_shared/billing/catalog';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  canWithdraw,
  formatPrice,
  isPaywallDue,
  localDay,
  perMonth,
  perVideo,
  yearlySaving,
  TRIALS,
  PAID_PLANS,
  LOYALTY,
  loyaltyCoins,
} from './model';

describe('Preise', () => {
  it('rechnet das Jahresabo auf den Monat um', () => {
    expect(perMonth('creator', 'monthly')).toBe(1499);
    expect(perMonth('creator', 'yearly')).toBe(1000);
    expect(perMonth('autopilot', 'yearly')).toBe(2667);
  });
  it('nennt Ersparnis und Videopreis nie zu günstig', () => {
    expect(yearlySaving()).toBe(33);
    expect(perVideo('monthly')).toBe(134);
    expect(perVideo('yearly')).toBe(89);
  });
  it('schreibt Beträge in der Sprache der App', () => {
    expect(formatPrice(1499, 'de').replace(/\s/g, ' ')).toBe('14,99 €');
    expect(formatPrice(1499, 'en')).toBe('€14.99');
  });
});

describe('Paywall beim Öffnen', () => {
  const base = { lastShown: null, today: '2026-12-28', plan: 'free', joined: false };
  it('kommt höchstens einmal am Tag', () => {
    expect(isPaywallDue(base)).toBe(true);
    expect(isPaywallDue({ ...base, lastShown: '2026-12-27' })).toBe(true);
    expect(isPaywallDue({ ...base, lastShown: '2026-12-28' })).toBe(false);
  });
  it('stört weder Zahlende noch Leute auf der Warteliste', () => {
    expect(isPaywallDue({ ...base, plan: 'pro' })).toBe(false);
    expect(isPaywallDue({ ...base, plan: undefined })).toBe(false);
    expect(isPaywallDue({ ...base, joined: true })).toBe(false);
  });
  it('zählt den Kalendertag auf dem Gerät', () => {
    expect(localDay(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });
});

describe('Widerruf', () => {
  const paid = '2026-12-01T10:00:00Z';
  it('geht 14 volle Tage nach dem Kauf', () => {
    expect(canWithdraw(paid, 'paid', new Date('2026-12-15T22:00:00Z'))).toBe(true);
    expect(canWithdraw(paid, 'paid', new Date('2026-12-16T11:00:00Z'))).toBe(false);
  });
  it('auch nach einer Kündigung, aber nur einmal und nie ohne Zahlung', () => {
    const now = new Date('2026-12-02T10:00:00Z');
    expect(canWithdraw(paid, 'ended', now)).toBe(true);
    expect(canWithdraw(paid, 'withdrawn', now)).toBe(false);
    expect(canWithdraw(null, 'pending', now)).toBe(false);
  });
});

describe('Testzeitraum', () => {
  it('zeigt dasselbe, was die Kasse abbucht', () => {
    for (const plan of PAID_PLANS) expect(TRIALS[plan]).toEqual({ days: SERVER[plan].days, cents: SERVER[plan].fee });
  });
});

describe('Treue-Münzen', () => {
  it('zeigt dieselbe Staffel, die die Datenbank gutschreibt', () => {
    const sql = readFileSync(
      new URL('../../../../../supabase/migrations/20270102120000_loyalty_coins.sql', import.meta.url),
      'utf8',
    );
    expect(JSON.parse(/loyalty_coins jsonb not null default '([^']+)'/.exec(sql)![1]!)).toEqual(LOYALTY);
  });
  it('wächst jeden Monat, am Anfang am stärksten, und bleibt dann oben', () => {
    for (const plan of PAID_PLANS) {
      const rises = LOYALTY[plan].slice(1).map((n, i) => n - LOYALTY[plan][i]!);
      expect(Math.min(...rises)).toBeGreaterThan(0);
      expect(Math.min(rises[0]!, rises[1]!)).toBeGreaterThan(Math.max(...rises.slice(2)));
    }
    expect(loyaltyCoins('creator', 1)).toBe(60);
    expect(loyaltyCoins('creator', 40)).toBe(200);
  });
});
