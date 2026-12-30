import { expect, test, type Page } from '@playwright/test';

/** Ohne Abo keine Nutzung, sobald verkauft wird (D-107). Anmeldung und Datenbank sind nachgestellt. */
const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

async function stub(page: Page, signedIn: boolean) {
  const checkouts: unknown[] = [];
  if (signedIn)
    await page.addInitScript(
      ({ key, user }) =>
        localStorage.setItem(
          key,
          JSON.stringify({
            access_token: 'test',
            refresh_token: 'test',
            token_type: 'bearer',
            expires_in: 86_400,
            expires_at: Math.floor(Date.now() / 1000) + 86_400,
            user: { id: user, aud: 'authenticated', email: 'neu@example.com', app_metadata: {}, user_metadata: {} },
          }),
        ),
      { key: `sb-${new URL(SUPABASE).hostname.split('.')[0]}-auth-token`, user: USER },
    );
  await page.route(`${SUPABASE}/**`, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const name = new URL(req.url()).pathname.split('/').pop() ?? '';
    if (name === 'billing') {
      if (req.postDataJSON()?.action === 'status')
        return route.fulfill({ status: 200, headers, json: { required: true } });
      checkouts.push(req.postDataJSON());
      return route.fulfill({ status: 502, headers, json: { error: 'stripe_failed' } });
    }
    if (name === 'billing_overview')
      return route.fulfill({
        status: 200,
        headers,
        json: { plan: 'free', enforced: true, canBuy: true, test: true, coins: 0, usage: {}, subscription: null },
      });
    const rows = name === 'profiles' ? [{ user_id: USER, plan: 'free', onboarding_completed_at: null }] : [];
    const single = req.headers().accept?.includes('vnd.pgrst.object');
    return route.fulfill({ status: 200, headers, json: single ? (rows[0] ?? null) : rows });
  });
  return checkouts;
}

test('Nach der Zeitrechnung kommt die Abo-Wahl mit beiden Testzeiträumen, ohne Gratis-Weg', async ({ page }) => {
  await stub(page, false);
  await page.goto('/');
  await page.getByLabel('Alter in Jahren').fill('22');
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  if (process.env.SHOTS) await page.waitForTimeout(800);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/auswahl.png` });
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect(page.getByTestId('time-result')).toContainText('19,1');
  if (process.env.SHOTS) await page.waitForTimeout(2500);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/verlust.png` });
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect(page.getByTestId('time-gain')).toContainText('9,5');
  if (process.env.SHOTS) await page.waitForTimeout(2500);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/gewinn.png` });
  await page.getByRole('button', { name: 'Zeit zurückholen' }).click();

  await expect(page.getByTestId('trial-offer')).toContainText('9,5 Jahre zurück');
  await expect(page.getByTestId('plan-creator')).toBeChecked();
  await expect(page.getByTestId('trial-terms')).toContainText('Heute 0,00 €');
  await page.getByTestId('plan-autopilot').click();
  await expect(page.getByRole('button', { name: '30 Tage für 9,99 € testen' })).toBeVisible();
  await page.getByTestId('plan-creator').click();
  await expect(page.getByText('Weiter mit Gratis')).toHaveCount(0);
  // Beide Abos samt Leistungen ohne Scrollen, auch auf einem kleinen iPhone
  await page.setViewportSize({ width: 390, height: 664 });
  for (const id of ['creator', 'autopilot']) await expect(page.getByTestId(`plan-${id}`)).toBeInViewport({ ratio: 1 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/abo-390.png` });
  await page.getByRole('button', { name: '14 Tage gratis testen' }).click();
  await expect(page.getByRole('heading', { name: 'Was willst du starten?' })).toBeVisible();
});

test('Angemeldet ohne Abo führt nur die Kasse weiter', async ({ page }) => {
  const checkouts = await stub(page, true);
  await page.goto('/');
  await page.getByRole('button', { name: '14 Tage gratis testen' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(checkouts).toEqual([
    expect.objectContaining({ action: 'checkout', item: { plan: 'creator', billing: 'yearly' } }),
  ]);
});
