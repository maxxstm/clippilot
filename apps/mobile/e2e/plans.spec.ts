import { expect, test, type Page } from '@playwright/test';

/** Abo-Seite beim Öffnen (D-079). Anmeldung und Datenbank sind nachgestellt, wie in today.spec.ts. */
test.use({ storageState: { cookies: [], origins: [] } });

const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const BRAND = '22222222-2222-4222-8222-222222222222';
type Entry = { plan: string; billing: string };

async function openApp(
  page: Page,
  { plan = 'free', entry = null as Entry | null, failSave = false, failRead = false, path = '/' } = {},
) {
  const db = { entry };
  await page.addInitScript(
    ({ key, user }) => {
      const session = {
        access_token: 'test',
        refresh_token: 'test',
        token_type: 'bearer',
        expires_in: 86_400,
        expires_at: Math.floor(Date.now() / 1000) + 86_400,
        user: { id: user, aud: 'authenticated', email: 'test@example.com', app_metadata: {}, user_metadata: {} },
      };
      localStorage.setItem(key, JSON.stringify(session));
    },
    { key: `sb-${new URL(SUPABASE).hostname.split('.')[0]}-auth-token`, user: USER },
  );
  await page.route(`${SUPABASE}/**`, (route) => {
    const req = route.request();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const table = new URL(req.url()).pathname.split('/').pop() ?? '';
    if (table === 'plan_waitlist' && req.method() !== 'GET') {
      if (failSave) return route.fulfill({ status: 500, headers, json: { message: 'kaputt' } });
      const body = req.method() === 'POST' ? (req.postDataJSON() as Entry) : null;
      db.entry = body && { plan: body.plan, billing: body.billing };
      return route.fulfill({ status: 201, headers });
    }
    if (table === 'plan_waitlist' && failRead)
      return route.fulfill({ status: 404, headers, json: { code: 'PGRST205' } });
    const rows: Record<string, unknown[]> = {
      profiles: [{ user_id: USER, active_brand_id: BRAND, plan, onboarding_completed_at: '2026-01-01T00:00:00Z' }],
      brands: [{ id: BRAND, user_id: USER, name: 'KI für Gründer', posting_frequency_per_week: 5, is_demo: false }],
      plan_waitlist: db.entry ? [db.entry] : [],
    };
    return route.fulfill({ status: 200, headers, json: rows[table] ?? [] });
  });
  await page.goto(path);
  return db;
}

/** Die Startanimation liegt erst über der Seite und verschwindet dann. Sofort auf „weg“ zu prüfen wäre zu früh. */
async function introGone(page: Page) {
  await expect(page.getByTestId('intro')).toBeVisible();
  await expect(page.getByTestId('intro')).toHaveCount(0, { timeout: 15_000 });
}
const paywall = (page: Page) => page.getByTestId('paywall');
const tab = (page: Page) => page.getByRole('tab', { name: 'Heute' });

test('Abos kommen beim Öffnen, „Weiter mit Gratis“ führt in die App, am selben Tag kommen sie nicht wieder', async ({
  page,
}) => {
  await openApp(page);
  await introGone(page);
  await expect(paywall(page)).toBeVisible();
  await expect(page.getByTestId('plan-creator')).toBeChecked();
  await expect(page.getByTestId('plan-autopilot')).toContainText('Alles aus Creator');
  // Groß der Monatspreis, darunter der Jahresbetrag
  await expect(page.getByTestId('plan-autopilot')).toContainText('26,67');
  await expect(page.getByTestId('plan-autopilot')).toContainText('319,99');
  await expect(page.getByTestId('plan-creator')).toContainText('10,00');
  await page.getByRole('tab', { name: 'Monatlich' }).click();
  await expect(page.getByTestId('plan-autopilot')).toContainText('39,99');
  await expect(page.getByTestId('plan-creator')).toContainText('14,99');
  await expect(page.getByTestId('plan-autopilot')).not.toContainText('319,99');
  await page.getByRole('tab', { name: /Jährlich/ }).click();
  await page.getByRole('button', { name: 'Weiter mit Gratis' }).click();
  await expect(tab(page)).toBeVisible();

  await page.reload();
  await expect(tab(page)).toBeVisible();
  await expect(paywall(page)).toHaveCount(0);

  // Am nächsten Tag wieder
  await page.evaluate(() => localStorage.setItem('clippilot.paywall', '2020-01-01'));
  await page.reload();
  await expect(paywall(page)).toBeVisible();
});

test('Antwortet die Warteliste nicht, geht es ohne Abos direkt in die App', async ({ page }) => {
  await openApp(page, { failRead: true });
  await expect(tab(page)).toBeVisible();
  await expect(paywall(page)).toHaveCount(0);
});

test('Vormerken, wechseln und löschen; vorgemerkt kommt die Seite nicht mehr von selbst', async ({ page }) => {
  const db = await openApp(page);
  await introGone(page);
  await page.getByRole('button', { name: 'Creator vormerken' }).click();
  await expect(page.getByText('Creator ist vorgemerkt.')).toBeVisible();
  expect(db.entry).toEqual({ plan: 'creator', billing: 'yearly' });
  await page.getByRole('button', { name: 'Weiter zur App' }).click();
  await expect(tab(page)).toBeVisible();

  await page.evaluate(() => localStorage.setItem('clippilot.paywall', '2020-01-01'));
  await page.reload();
  await expect(tab(page)).toBeVisible();
  await expect(paywall(page)).toHaveCount(0);

  await page.getByRole('tab', { name: 'Profil' }).click();
  await page.getByTestId('menu-plans').click();
  await page.getByTestId('plan-autopilot').click();
  await page.getByRole('button', { name: 'Zu Autopilot wechseln' }).click();
  await expect(page.getByText('Autopilot ist vorgemerkt.')).toBeVisible();
  expect(db.entry?.plan).toBe('autopilot');
  await page.getByRole('button', { name: 'Vormerkung löschen' }).click();
  await expect(page.getByRole('button', { name: 'Autopilot vormerken' })).toBeVisible();
  expect(db.entry).toBeNull();
  await page.getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByTestId('menu-plans')).toBeVisible();
});

test('Zahlende und Unterseiten bleiben verschont', async ({ page }) => {
  await openApp(page, { plan: 'pro' });
  await introGone(page);
  await expect(tab(page)).toBeVisible();
  await expect(paywall(page)).toHaveCount(0);
});

test('Direkter Aufruf einer Unterseite zeigt keine Abos', async ({ page }) => {
  await openApp(page, { path: '/settings' });
  await expect(page.getByTestId('menu-plans')).toBeVisible();
  await expect(paywall(page)).toHaveCount(0);
});

test('Scheitert das Vormerken, steht der Grund da und der Weg in die App bleibt offen', async ({ page }) => {
  await openApp(page, { failSave: true });
  await introGone(page);
  await page.getByTestId('paywall-join').click();
  await expect(page.getByRole('alert')).toContainText('nicht geklappt');
  await page.getByTestId('paywall-close').click();
  await expect(tab(page)).toBeVisible();
});

for (const [width, height] of [
  [360, 640],
  [390, 844],
  [1280, 800],
] as const) {
  test(`Knöpfe immer sichtbar, nichts läuft über auf ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page);
    await introGone(page);
    await expect(page.getByTestId('paywall-join')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('paywall-close')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (process.env.SHOTS) {
      await page.screenshot({ path: `${process.env.SHOTS}/${width}-oben.png` });
      await page.mouse.move(width / 2, 300);
      await page.mouse.wheel(0, 3000);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${process.env.SHOTS}/${width}-unten.png` });
    }
  });
}
