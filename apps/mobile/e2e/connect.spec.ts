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
    if (body.action === 'token') {
      if (body.token?.includes('falsch'))
        return r.fulfill({ status: 422, json: { error: 'invalid_key' }, headers: cors });
      // Zwei Konten am selben Schlüssel: erst fragen, dann verbinden
      if (body.token?.includes('zwei') && !body.accountId)
        return r.fulfill({
          json: { choices: ['geld.de', 'money.en'].map((username, i) => ({ id: `${i + 1}`, username })) },
          headers: cors,
        });
      b.accounts.push('instagram');
    }
    if (body.action === 'start')
      return r.fulfill({
        json: { url: `${body.returnTo}/connect/${body.platform}?code=vom-anbieter&state=signiert-${body.platform}` },
        headers: cors,
      });
    if (body.action === 'finish') {
      if (body.state === 'signiert-fremd') return r.fulfill({ status: 422, json: { error: 'expired' }, headers: cors });
      b.accounts.push((body.state as string).replace('signiert-', ''));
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
  // Zurück von der fremden Seite, App neu geladen: es geht an derselben Stelle weiter
  await page.getByRole('button', { name: 'Gemacht' }).click();
  await expect(page.getByText('/functions/v1/social-connect')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'TikTok einrichten' })).toBeVisible();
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

  expect(b.calls.filter((c) => c.action === 'finish')).toEqual([
    { action: 'finish', code: 'vom-anbieter', state: 'signiert-tiktok' },
  ]);

  // Anmelde-Link aus einem anderen Konto: nichts wird verbunden (D-100)
  await page.goto('/connect/youtube?code=x&state=signiert-fremd');
  await expect(page.getByRole('alert')).toBeVisible();
  expect(b.accounts).toEqual(['tiktok']);

  // Rücksprung mit Fehler: konkrete Hilfe und neuer Versuch
  await page.goto('/connect/youtube?result=no_channel');
  await expect(page.getByRole('alert')).toContainText('Kanal');
  await page.getByRole('button', { name: 'Nochmal versuchen' }).click();
  await expect(page.getByRole('heading', { name: 'Zugang bei Google anlegen' })).toBeVisible();
});

test('Apify: Token prüfen und speichern', async ({ page, request }) => {
  const b: Backend = { admin: true, secrets: [], accounts: [], calls: [] };
  await mockBackend(page, b);
  await loginWithCode(page, request, `e2e-connect-apify-${Date.now()}@example.com`);
  await completeOnboarding(page);

  await page.goto('/connections');
  await page.getByTestId('connect-apify').click();
  await expect(page.getByRole('heading', { name: 'Apify verbinden' })).toBeVisible();
  await page.getByRole('button', { name: 'Gemacht' }).click();
  await expect(page.getByRole('button', { name: 'Token-Seite öffnen' })).toBeVisible();
  await page.getByRole('button', { name: 'Gemacht' }).click();
  await page.getByLabel('Dein Schlüssel').fill('richtig');
  await page.getByRole('button', { name: 'Prüfen und speichern' }).click();
  await expect(page).toHaveURL(/\/trends$/);
  expect(b.secrets).toEqual(['apify_token']);
  expect(b.calls).toContainEqual({ action: 'verify', service: 'apify', id: 'richtig' });
});

test('Instagram: ein einziger Schlüssel aus dem Meta-Dashboard genügt', async ({ page, request }) => {
  const b: Backend = { admin: true, secrets: [], accounts: [], calls: [] };
  await mockBackend(page, b);
  await loginWithCode(page, request, `e2e-connect-ig-${Date.now()}@example.com`);
  await completeOnboarding(page);

  await page.goto('/connect/instagram');
  await page.getByText('Creator oder Business').click();
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await finishGuide(page); // Bei Meta anmelden
  // Vom letzten Versuch gibt es schon eine App: direkt zum nächsten Teil
  await page.getByRole('button', { name: 'Ich habe dort schon eine App' }).click();
  await expect(page.getByRole('heading', { name: 'Schlüssel für dein Instagram holen' })).toBeVisible();
  await page.getByRole('button', { name: 'Ich finde das nicht' }).click();
  await expect(page.getByText(/hinter den drei Strichen/)).toBeVisible();
  await page.getByRole('button', { name: 'Gemacht' }).click();
  await expect(page.getByLabel('Suche nach dem Knopf Add account')).toBeVisible();
  await finishGuide(page);

  // Verwechslungen fallen sofort auf, ohne dass etwas verschickt wird
  const field = page.getByLabel('Schlüssel von Meta');
  const save = page.getByTestId('instagram-connect');
  await field.fill('1234567890123456');
  await expect(page.getByRole('alert')).toContainText('Das ist die App-ID');
  await field.fill('0123456789abcdef0123456789abcdef');
  await expect(page.getByRole('alert')).toContainText('App-Geheimcode');
  await expect(save).toBeDisabled();
  expect(b.calls).toEqual([]);

  // Meta lehnt ab: verständlicher Grund, das Feld bleibt offen
  await field.fill(`EAAfalsch${'x'.repeat(120)}`);
  await save.click();
  await expect(page.getByRole('alert')).toContainText('Meta erkennt diesen Schlüssel nicht');

  const token = `EAAzwei${'x'.repeat(150)}`;
  await field.fill(token);
  await save.click();
  await expect(page.getByText('Welches willst du verbinden?')).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByRole('radio', { name: 'money.en' }).click();
  await save.click();
  await expect(page.getByRole('heading', { name: /Instagram ist verbunden/ })).toBeVisible();
  expect(b.calls.at(-1)).toEqual({ action: 'token', platform: 'instagram', token, accountId: '2' });
  expect(b.secrets).toEqual([]);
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

  // Trennen fragt nach
  await page.getByTestId('connect-youtube').click();
  await page.getByRole('button', { name: 'Trennen' }).click();
  await expect(page.getByText('@max trennen?')).toBeVisible();
  await page.getByRole('button', { name: 'Trennen' }).click();
  await expect.poll(() => b.calls.at(-1)).toEqual({ action: 'disconnect', accountId: 'youtube' });
});

test('Falscher Stripe-Schlüssel: die App sagt, welcher gebraucht wird', async ({ page, request }) => {
  await mockBackend(page, { admin: true, secrets: [], accounts: [], calls: [] });
  await page.route('**/rest/v1/rpc/set_app_secret', (r) =>
    r.fulfill({
      status: r.request().method() === 'OPTIONS' ? 200 : 400,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      json: { code: '22023', message: 'stripe_test_only' },
    }),
  );
  await loginWithCode(page, request, `e2e-stripe-key-${Date.now()}@example.com`);
  await completeOnboarding(page);

  await page.goto('/keys');
  const row = page.getByTestId('secret-stripe_secret_key');
  await row.getByText('Stripe geheimer Testschlüssel').click();
  await row.getByLabel('Schlüssel einfügen').fill('pk_test_falsch');
  await row.getByRole('button', { name: 'Speichern' }).click();
  await expect(row.getByText('beginnt mit sk_test_ (nicht')).toBeVisible();
});
