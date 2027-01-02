/// <reference types="node" />
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

/** Kaufen, Verwalten, Kündigen und Widerrufen (D-084). Datenbank, Function und Stripe sind nachgestellt. */
const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const BRAND = '22222222-2222-4222-8222-222222222222';
const SUB = '33333333-3333-4333-8333-333333333333';
const PACK = '44444444-4444-4444-8444-444444444444';
const PROJECT = '55555555-5555-4555-8555-555555555555';
const in20Days = new Date(Date.now() + 20 * 86_400_000).toISOString();
const yesterday = new Date(Date.now() - 86_400_000).toISOString();

type Row = Record<string, unknown>;
const contract = (values: Row = {}): Row => ({
  id: SUB,
  kind: 'subscription',
  plan: 'autopilot',
  billing: 'monthly',
  coins: null,
  amount_cents: 3999,
  status: 'paid',
  paid_at: yesterday,
  current_period_end: in20Days,
  cancel_at_period_end: false,
  ...values,
});
const free: Row = {
  plan: 'free',
  enforced: false,
  canBuy: true,
  test: true,
  coins: 0,
  usage: {},
  subscription: null,
};
const paid: Row = {
  ...free,
  plan: 'autopilot',
  enforced: true,
  coins: 130,
  usage: {
    export: { used: 12, limit: 60, period: 'month', resetsAt: in20Days },
    post: { used: 9, limit: null, period: null, resetsAt: null },
    preset_video: { used: 21, limit: 30, period: 'month', resetsAt: in20Days },
  },
  subscription: { id: SUB, plan: 'autopilot', billing: 'monthly', amount: 3999, periodEnd: in20Days, cancels: false },
};

type State = { overview: Row; contracts: Row[]; answers: Record<string, [number, Row]>; sent: Row[]; project: Row };
async function openApp(page: Page, path: string, state: Partial<State> = {}, signedIn = true) {
  const s: State = { overview: free, contracts: [], answers: {}, sent: [], project: {}, ...state };
  if (signedIn)
    await page.addInitScript(
      ({ key, user }) => {
        const session = {
          access_token: 'test',
          refresh_token: 'test',
          token_type: 'bearer',
          expires_in: 86_400,
          expires_at: Math.floor(Date.now() / 1000) + 86_400,
          user: { id: user, aud: 'authenticated', email: 'kim@example.com', app_metadata: {}, user_metadata: {} },
        };
        localStorage.setItem(key, JSON.stringify(session));
      },
      { key: `sb-${new URL(SUPABASE).hostname.split('.')[0]}-auth-token`, user: USER },
    );
  await page.route('https://checkout.stripe.test/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Kasse von Stripe</h1>' }),
  );
  await page.route(`${SUPABASE}/**`, (route) => {
    const req = route.request();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const name = new URL(req.url()).pathname.split('/').pop() ?? '';
    if (name === 'billing_overview') return route.fulfill({ status: 200, headers, json: s.overview });
    if (name === 'start_export') {
      const { p_coins } = req.postDataJSON() as { p_coins: boolean };
      s.sent.push({ export: p_coins });
      const refused = {
        allowed: false,
        reason: 'limit',
        limit: 60,
        resetsAt: in20Days,
        coinPrice: 1,
        coins: s.overview.coins,
      };
      return route.fulfill({ status: 200, headers, json: p_coins ? { allowed: true } : refused });
    }
    if (name === 'projects') {
      if (req.method() !== 'GET') Object.assign(s.project, req.postDataJSON() as Row);
      const row = {
        id: PROJECT,
        user_id: USER,
        brand_id: BRAND,
        title: '',
        caption: '',
        status: 'draft',
        asset_ids: [],
        output_path: null,
        timeline_json: null,
        created_at: yesterday,
        ...s.project,
      };
      const single = req.headers().accept?.includes('pgrst.object');
      return route.fulfill({ status: 200, headers, json: single ? row : [row] });
    }
    if (name === 'billing') {
      const body = req.postDataJSON() as Row;
      s.sent.push(body);
      const [status, json] = s.answers[String(body.action)] ?? [200, { url: 'https://checkout.stripe.test/kasse' }];
      return route.fulfill({ status, headers, json });
    }
    const rows: Record<string, unknown[]> = {
      profiles: [
        {
          user_id: USER,
          active_brand_id: BRAND,
          plan: s.overview.plan,
          onboarding_completed_at: '2026-01-01T00:00:00Z',
        },
      ],
      brands: [{ id: BRAND, user_id: USER, name: 'KI für Gründer', posting_frequency_per_week: 5, is_demo: false }],
      contracts: s.contracts,
    };
    return route.fulfill({ status: 200, headers, json: rows[name] ?? [] });
  });
  await page.goto(path);
  return s;
}
const shot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

test('Abo kaufen geht mit einem Tipp zur Kasse', async ({ page }) => {
  const s = await openApp(page, '/plans');
  // Vorausgewählt ist das Creator-Jahresabo (D-107)
  await expect(page.getByTestId('paywall-footer')).toContainText('119,99 € im Jahr inkl. MwSt.');
  await page.getByTestId('plan-autopilot').click();
  await expect(page.getByTestId('paywall-footer')).toContainText('319,99 € im Jahr inkl. MwSt.');
  await expect(page.getByTestId('paywall-footer')).toContainText('kein echtes Geld');
  await expect(page.getByText('14 Tage Geld zurück')).toBeVisible();
  await page.getByTestId('plan-creator').click();
  await expect(page.getByTestId('plan-creator')).toContainText('30 Videos im Monat exportieren');
  await expect(page.getByTestId('paywall-footer')).toContainText('119,99');
  await shot(page, 'abo-seite');
  await page.getByRole('button', { name: 'Creator wählen' }).click();
  await expect(page.getByText('Kasse von Stripe')).toBeVisible();
  expect(s.sent).toEqual([
    {
      action: 'checkout',
      item: { plan: 'creator', billing: 'yearly' },
      returnTo: expect.stringMatching(/^http/),
    },
  ]);
});

test('Ohne Freigabe bleibt es bei der Vormerkung', async ({ page }) => {
  await openApp(page, '/plans', { overview: { ...free, canBuy: false } });
  await expect(page.getByTestId('paywall-join')).toBeVisible();
  await expect(page.getByTestId('paywall-buy')).toHaveCount(0);
});

test('Scheitert die Kasse, steht der Grund da', async ({ page }) => {
  await openApp(page, '/plans', { answers: { checkout: [502, { error: 'stripe_failed' }] } });
  await page.getByTestId('paywall-buy').click();
  await expect(page.getByRole('alert')).toContainText('Stripe antwortet gerade nicht');
});

test('Zurück von der Kasse wartet die Seite auf die Zahlung', async ({ page }) => {
  const s = await openApp(page, `/subscription?done=${SUB}`);
  await expect(page.getByText('Wir warten noch auf die Bestätigung')).toBeVisible();
  s.overview = paid;
  s.contracts = [contract()];
  await expect(page.getByText('Danke! Deine Zahlung ist da')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('my-plan')).toContainText('Autopilot');
});

test('Mein Abo zeigt Verbrauch und Münzen, Münzen lassen sich nachkaufen', async ({ page }) => {
  const s = await openApp(page, '/settings', { overview: paid, contracts: [contract()] });
  await page.getByTestId('menu-plans').click();
  await expect(page.getByTestId('usage')).toContainText('12 von 60');
  await expect(page.getByTestId('usage')).toContainText('unbegrenzt');
  await expect(page.getByText('Du hast 130 Münzen')).toBeVisible();
  await shot(page, 'mein-abo');
  await page.getByTestId('coins-150').click();
  await expect(page.getByTestId('checkout')).toContainText('12,99');
  await expect(page.getByTestId('checkout-go')).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Sofort loslegen' }).click();
  await shot(page, 'muenzen');
  await page.getByTestId('checkout-go').click();
  await expect(page.getByText('Kasse von Stripe')).toBeVisible();
  expect(s.sent[0]).toMatchObject({ item: { coins: 150 } });
});

test('Kündigen: Angaben, bestätigen, Beleg', async ({ page }) => {
  const s = await openApp(page, '/subscription', {
    overview: paid,
    contracts: [contract()],
    answers: { cancel: [200, { id: 'v-1', receivedAt: '2026-12-27T21:00:00Z', endsAt: '2027-01-26T12:00:00Z' }] },
  });
  await page.getByTestId('cancel-contract').click();
  await expect(page.getByRole('radio', { name: 'Max Media AI Autopilot' })).toBeChecked();
  await page.getByTestId('contract-next').click();
  await expect(page.getByText('Bitte ausfüllen.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Vor- und Nachname' }).fill('Kim Beispiel');
  await shot(page, 'kuendigen');
  await page.getByTestId('contract-next').click();
  await expect(page.getByRole('button', { name: 'Jetzt kündigen' })).toBeVisible();
  expect(s.sent).toHaveLength(0);
  await page.getByRole('button', { name: 'Jetzt kündigen' }).click();
  await expect(page.getByText('Dein Abo endet am 26. Januar 2027')).toBeVisible();
  await expect(page.getByTestId('receipt')).toContainText('v-1');
  await shot(page, 'kuendigung-beleg');
  expect(s.sent[0]).toEqual({ action: 'cancel', contractId: SUB, name: 'Kim Beispiel', email: 'kim@example.com' });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Bestätigung speichern' }).click();
  expect((await download).suggestedFilename()).toBe('clippilot.txt');
});

test('Widerrufen: nur Käufe der letzten 14 Tage stehen zur Wahl', async ({ page }) => {
  const s = await openApp(page, '/contract?kind=withdraw', {
    overview: paid,
    contracts: [
      contract({ paid_at: '2026-01-01T00:00:00Z' }),
      contract({ id: PACK, kind: 'coins', plan: null, billing: null, coins: 150, amount_cents: 1299 }),
    ],
    answers: { withdraw: [200, { id: 'v-2', receivedAt: '2026-12-27T21:00:00Z', refundCents: 866 }] },
  });
  await expect(page.getByRole('radio')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Vor- und Nachname' }).fill('Kim Beispiel');
  await page.getByTestId('contract-next').click();
  await shot(page, 'widerruf');
  await page.getByRole('button', { name: 'Widerruf bestätigen' }).click();
  await expect(page.getByText(/Du bekommst 8,66/)).toBeVisible();
  expect(s.sent[0]).toMatchObject({ action: 'withdraw', contractId: PACK });
});

test('Kündigen geht auch ohne Anmeldung', async ({ page }) => {
  const s = await openApp(
    page,
    '/contract?kind=cancel',
    { answers: { notice: [200, { id: 'v-3', receivedAt: '2026-12-27T21:00:00Z', manual: true }] } },
    false,
  );
  await page.getByRole('textbox', { name: 'Welcher Vertrag?' }).fill('Creator-Abo');
  await page.getByRole('textbox', { name: 'Vor- und Nachname' }).fill('Kim Beispiel');
  await page.getByRole('textbox', { name: 'E-Mail' }).fill('kim@example.com');
  await page.getByTestId('contract-next').click();
  await page.getByTestId('contract-confirm').click();
  await expect(page.getByText('bearbeiten sie von Hand')).toBeVisible();
  expect(s.sent[0]).toMatchObject({ action: 'notice', kind: 'cancel', contractRef: 'Creator-Abo' });
});

for (const coins of [130, 0])
  test(`Export-Kontingent leer mit ${coins} Münzen: der Weg weiter steht da`, async ({ page }) => {
    const s = await openApp(page, `/project/${PROJECT}`, { overview: { ...paid, coins } });
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('add-clips').click();
    await (await chooser).setFiles([path.join(__dirname, 'fixtures', 'portrait.mp4')]);
    await expect(page.getByTestId('clip-0')).toBeVisible();
    await page.getByTestId('export').click();
    await expect(page.getByTestId('limit-reached')).toContainText('alle 60 Exporte');
    await shot(page, `limit-${coins}`);
    if (!coins) {
      await page.getByTestId('limit-more').click();
      return expect(page.getByTestId('my-plan')).toBeVisible();
    }
    await page.getByRole('button', { name: 'Mit 1 Münze exportieren' }).click();
    await expect(page.getByTestId('limit-reached')).toHaveCount(0);
    expect(s.sent).toEqual([{ export: false }, { export: true }]);
  });

test('ohne Anmeldung führt ein Link zur Kündigung', async ({ page }) => {
  await openApp(page, '/', {}, false);
  await page.getByTestId('legal-cancel').click();
  await expect(page).toHaveURL(/\/contract\?kind=cancel/);
});
