import { expect, test, type Page } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT } from './helpers';

/** Geführtes Verbinden (D-055). Anbieter und Server-Funktionen sind simuliert, der Rest läuft echt. */
test.skip(!MAILPIT, 'Lokaler Supabase-Stack (Auth) nötig');

type Backend = { admin: boolean; secrets: string[]; accounts: string[]; calls: Record<string, string>[] };

async function mockBackend(page: Page, b: Backend) {
  const list = (body: unknown) => ({ json: body, headers: { 'access-control-allow-origin': '*' } });
  await page.route('**/rest/v1/app_admins*', (r) => r.fulfill(list(b.admin ? [{ user_id: 'me' }] : [])));
  await page.route('**/rest/v1/app_secrets*', (r) =>
    r.fulfill(list(b.secrets.map((name) => ({ name, hint: '1234', updated_at: '2026-12-26T10:00:00Z' })))),
  );
  await page.route('**/rest/v1/social_accounts*', (r) =>
    r.fulfill(
      list(b.accounts.map((platform) => ({ id: platform, platform, display_name: '@max', status: 'connected' }))),
    ),
  );
  await page.route('**/rest/v1/rpc/set_app_secret', async (r) => {
    if (r.request().method() === 'POST') b.secrets.push(r.request().postDataJSON().secret_name);
    await r.fulfill({
      status: 204,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    });
  });
  await page.route('**/functions/v1/social-connect', async (r) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    const body = r.request().postDataJSON() as Record<string, string>;
    b.calls.push(body);
    if (body.action === 'verify' && body.secret === 'falsch')
      return r.fulfill({ status: 422, json: { error: 'invalid_key' }, headers: cors });
    if (body.action === 'start') {
      b.accounts.push(body.platform as string);
      return r.fulfill({ json: { url: `${body.returnTo}/connect/${body.platform}?result=connected` }, headers: cors });
    }
    return r.fulfill({ json: { ok: true }, headers: cors });
  });
}

/** Eine Anleitung zeigt immer nur die aktuelle Anweisung. */
async function finishGuide(page: Page) {
  const done = page.getByRole('button', { name: 'Erledigt, weiter' });
  while (!(await done.isVisible())) await page.getByRole('button', { name: 'Gemacht' }).click();
  await done.click();
}

test('Betreiber richtet TikTok Schritt für Schritt ein und verbindet das Konto', async ({ page, request }) => {
  const b: Backend = { admin: true, secrets: [], accounts: [], calls: [] };
  await mockBackend(page, b);
  await loginWithCode(page, request, `e2e-connect-${Date.now()}@example.com`);
  await completeOnboarding(page);

  await page.goto('/connections');
  await expect(page.getByRole('button', { name: 'Mit Instagram starten' })).toBeVisible();
  await page.getByTestId('connect-tiktok').click();

  await expect(page.getByRole('heading', { name: 'Zugang bei TikTok anlegen' })).toBeVisible();
  await finishGuide(page);
  await expect(page.getByText('/functions/v1/social-connect')).toBeVisible();
  await finishGuide(page);

  // Falsches Secret: verständlicher Fehler, nichts gespeichert
  await page.getByLabel('Client key').fill('mein-key');
  await page.getByLabel('Client secret').fill('falsch');
  await page.getByRole('button', { name: 'Prüfen und weiter' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(b.secrets).toEqual([]);
  await page.getByLabel('Client secret').fill('richtig');
  await page.getByRole('button', { name: 'Prüfen und weiter' }).click();

  await page.getByRole('button', { name: 'Weiter zu TikTok' }).click();
  await expect(page.getByRole('heading', { name: /TikTok ist verbunden/ })).toBeVisible();
  expect(b.secrets).toEqual(['tiktok_client_key', 'tiktok_client_secret']);
  await page.getByRole('button', { name: 'Weiter mit Instagram' }).click();
  await expect(page).toHaveURL(/\/connect\/instagram$/);

  // Rücksprung mit Fehler: konkrete Hilfe und neuer Versuch
  await page.goto('/connect/youtube?result=no_channel');
  await expect(page.getByRole('alert')).toContainText('Kanal');
  await page.getByRole('button', { name: 'Nochmal versuchen' }).click();
  await expect(page.getByRole('heading', { name: 'Zugang bei Google anlegen' })).toBeVisible();
});

test('normale Nutzer melden sich nur an, ohne technische Einrichtung', async ({ page, request }) => {
  const b: Backend = { admin: false, secrets: [], accounts: [], calls: [] };
  await mockBackend(page, b);
  await loginWithCode(page, request, `e2e-connect-user-${Date.now()}@example.com`);
  await completeOnboarding(page);

  await page.goto('/connect/youtube');
  await page.getByRole('button', { name: 'Weiter zu YouTube' }).click();
  await expect(page.getByRole('heading', { name: /YouTube ist verbunden/ })).toBeVisible();
  await page.goto('/connections');
  await expect(page.getByTestId('connect-youtube')).toContainText('@max');
  await expect(page.getByTestId('connect-gemini')).toBeHidden();
});
