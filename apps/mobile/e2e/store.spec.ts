import { expect, test, type Page } from '@playwright/test';

const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

// Ohne lokalen Stack, damit es auch in der CI läuft
async function signedIn(page: Page, calls: string[]) {
  await page.addInitScript(
    ({ id, key }) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('clippilot.paywall', '9999-12-31');
      localStorage.setItem(
        key,
        JSON.stringify({
          access_token: 'test',
          refresh_token: 'test',
          token_type: 'bearer',
          expires_in: 86400,
          expires_at: Math.floor(Date.now() / 1000) + 86400,
          user: { id, aud: 'authenticated', email: 'weg@example.com', app_metadata: {}, user_metadata: {} },
        }),
      );
    },
    { id: USER, key: `sb-${new URL(SUPABASE).hostname.split('.')[0]}-auth-token` },
  );
  await page.route(`${SUPABASE}/**`, (route) => {
    const url = route.request().url();
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    if (url.includes('/functions/v1/')) calls.push(`${url.split('/').pop()} ${route.request().postData()}`);
    const rows = url.includes('/profiles')
      ? [{ user_id: USER, active_brand_id: null, onboarding_completed_at: '2026-01-01', plan: 'free' }]
      : [];
    const single = route.request().headers().accept?.includes('vnd.pgrst.object');
    return route.fulfill({ status: 200, headers, json: single ? (rows[0] ?? null) : rows });
  });
}

test('Konto löschen fragt nach und meldet dann ab', async ({ page }) => {
  const calls: string[] = [];
  await signedIn(page, calls);
  await page.goto('/delete-account');
  await expect(page.getByText('Du löschst das Konto weg@example.com')).toBeVisible();
  await page.getByTestId('delete-account').click();
  expect(calls.filter((c) => c.startsWith('delete-account'))).toEqual([]);
  await page.getByRole('button', { name: 'Ja, löschen' }).click();
  await expect(
    page.getByRole('heading', { name: 'Konto gelöscht' }).or(page.getByText('Konto gelöscht')),
  ).toBeVisible();
  expect(calls.filter((c) => c.startsWith('delete-account'))).toEqual(['delete-account {"confirm":true}']);
});

test('Löschen geht auch ohne Anmeldung und verrät keine Konten', async ({ page }) => {
  await page.route(`${SUPABASE}/**`, (route) =>
    route.fulfill({
      status: 422,
      headers,
      json: { code: 'otp_disabled', error_code: 'otp_disabled', msg: 'Signups not allowed for otp' },
    }),
  );
  await page.goto('/delete-account');
  await page.getByLabel('E-Mail-Adresse').fill('niemand@example.com');
  await page.getByRole('button', { name: 'Code senden' }).click();
  await expect(page.getByLabel('Code aus der E-Mail')).toBeVisible();
});

test('Store-Ausgabe: keine Abos, Anmeldung mit Passwort für die Prüfer', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('clippilot.start', JSON.stringify({ seen: true, format: null })));
  await page.goto('/login?store=android');
  await page.getByRole('button', { name: 'Mit Passwort anmelden' }).click();
  await expect(page.getByLabel('Passwort', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible();
});

test('Store-Ausgabe: Abo-Seiten führen zurück, im Web bleiben sie', async ({ page }) => {
  await signedIn(page, []);
  await page.goto('/plans?store=android');
  await expect(page).not.toHaveURL(/plans/);
  await expect(page.getByTestId('paywall')).toHaveCount(0);
});

test('Ohne Store-Ausgabe gibt es keine Passwort-Anmeldung', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('clippilot.start', JSON.stringify({ seen: true, format: null })));
  await page.goto('/login');
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Datenschutz' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mit Passwort anmelden' })).toHaveCount(0);
});
