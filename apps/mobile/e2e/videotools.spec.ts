import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

/** Soundeffekte (D-142) und Vorbild Shot für Shot (D-143) im Demo-Modus, ohne lokalen Stack. */
const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const BRAND = '22222222-2222-4222-8222-222222222222';
const fixture = (name: string) => path.join(__dirname, 'fixtures', name);

async function startDemo(page: Page) {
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
    const rows: Record<string, unknown> = {
      profiles: [
        { user_id: USER, active_brand_id: BRAND, onboarding_completed_at: '2026-01-01T00:00:00Z', plan: 'free' },
      ],
      brands: [{ id: BRAND, user_id: USER, name: 'Mein Profil', niche: 'Test', is_demo: false }],
    };
    return route.fulfill({ status: 200, headers, json: rows[table] ?? [] });
  });
  await page.goto('/settings');
  await page.getByTestId('demo-toggle').click();
  await expect(page.getByText('KI für Gründer').first()).toBeVisible();
}

test('Soundeffekte landen unter dem Abspielkopf und kommen ins fertige Video', async ({ page }) => {
  test.setTimeout(150_000);
  await startDemo(page);
  await page.getByRole('tab', { name: 'Studio' }).click();
  await page.getByTestId('new-video').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('add-clips').click();
  await (await chooser).setFiles(['landscape.mp4', 'portrait.mp4'].map(fixture));
  await expect(page.getByTestId('clip-1')).toBeVisible();

  await page.getByTestId('tool-sfx').click();
  await page.getByTestId('sfx-whoosh').click();
  await page.getByTestId('sfx-ding').click();
  await expect(page.getByTestId('track-sfx')).toHaveCount(2);
  await page.screenshot({ path: test.info().outputPath('sfx.png') });
  await page.getByTestId('panel-done').click();

  await page.getByTestId('export').click();
  await expect(page.getByText('Fertig! Dein Video ist bereit.')).toBeVisible({ timeout: 120_000 });
});

test('Ein Vorbild wird Shot für Shot gezeigt', async ({ page }) => {
  await startDemo(page);
  await page.getByRole('tab', { name: 'Heute' }).click();
  await page.getByTestId('open-idea').first().click();
  await page.getByTestId('idea-breakdown').click();
  await page.getByLabel('YouTube-Link einfügen').fill('https://youtube.com/shorts/dQw4w9WgXcQ');
  await page.getByTestId('breakdown-run').click();
  await expect(page.getByTestId('breakdown-result')).toBeVisible();
  await page.getByTestId('breakdown-result').scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('breakdown.png') });
});
