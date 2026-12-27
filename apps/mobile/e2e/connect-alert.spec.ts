import { expect, test, type Page } from '@playwright/test';

/** Dringender Hinweis ohne verbundenes Konto (D-081). Läuft ohne lokalen Stack, Anmeldung und Datenbank sind nachgestellt. */
const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const BRAND = '22222222-2222-4222-8222-222222222222';
const YOUTUBE = {
  id: '44444444-4444-4444-8444-444444444444',
  platform: 'youtube',
  display_name: 'Test',
  status: 'connected',
  created_at: '2026-01-01T00:00:00Z',
  language: null,
};

async function openApp(page: Page, accounts: unknown[] | 'error') {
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
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const table = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    if (table === 'social_accounts' && accounts === 'error')
      return route.fulfill({ status: 500, headers, json: { message: 'kaputt' } });
    const rows: Record<string, unknown> = {
      profiles: [{ user_id: USER, active_brand_id: BRAND, onboarding_completed_at: '2026-01-01T00:00:00Z' }],
      brands: [{ id: BRAND, user_id: USER, name: 'KI für Gründer', posting_frequency_per_week: 5, is_demo: false }],
      social_accounts: accounts,
    };
    return route.fulfill({ status: 200, headers, json: rows[table] ?? [] });
  });
  await page.goto('/settings');
  await expect(page.getByTestId('menu-connections')).toBeVisible();
  await expect(page.getByTestId('intro')).toHaveCount(0);
}

test('Ohne Konto schwebt der Hinweis über der Navigation und führt zum Verbinden', async ({ page }) => {
  await openApp(page, []);
  const alert = page.getByTestId('connect-alert');
  await expect(alert).toBeVisible();
  const [box, nav] = [await alert.boundingBox(), await page.getByRole('tablist').boundingBox()];
  if (!box || !nav) throw new Error('Hinweis oder Navigation fehlt');
  const width = page.viewportSize()?.width ?? 0;
  if (width < 900) {
    expect(box.y + box.height).toBeLessThanOrEqual(nav.y);
    expect(box.width).toBe(Math.min(width - 32, 640));
  }

  await page.getByRole('button', { name: /^Noch kein Konto verbunden/ }).click();
  await expect(page).toHaveURL(/\/connections$/);
});

test('Das X blendet den Hinweis bis zum nächsten Öffnen aus', async ({ page }) => {
  await openApp(page, []);
  await page.getByRole('button', { name: 'Hinweis ausblenden' }).click();
  await expect(page.getByTestId('connect-alert')).toHaveCount(0);
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole('tab', { name: 'Planer' }).click();
  await expect(page).toHaveURL(/\/plan$/);
  await expect(page.getByTestId('connect-alert')).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('connect-alert')).toBeVisible();
});

test('Mit verbundenem Konto oder ohne Antwort kommt kein Hinweis', async ({ page }) => {
  await openApp(page, [YOUTUBE]);
  await expect(page.getByTestId('connect-alert')).toHaveCount(0);
  await page.unrouteAll();
  await openApp(page, 'error');
  await expect(page.getByTestId('connect-alert')).toHaveCount(0);
});
