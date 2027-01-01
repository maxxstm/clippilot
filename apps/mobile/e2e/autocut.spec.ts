import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

/** Autocut (D-141) im Demo-Modus: läuft ohne lokalen Stack, Schnitt, Vorschau und Export passieren im Browser. */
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

test('Ein Tipp auf Autocut schneidet, untertitelt, setzt B-Roll und Musik', async ({ page }) => {
  test.setTimeout(180_000);
  await startDemo(page);
  await page.getByRole('tab', { name: 'Studio' }).click();
  await page.getByTestId('new-video').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('add-clips').click();
  await (await chooser).setFiles(['landscape.mp4', 'portrait.mp4', 'landscape.mp4', 'portrait.mp4'].map(fixture));
  await expect(page.getByTestId('clip-3')).toBeVisible();

  // Autocut ist dunkelgrün hervorgehoben
  await expect(page.getByTestId('tool-auto')).toHaveCSS('background-color', 'rgb(15, 91, 58)');

  // Eigener Zusatzclip für die B-Roll
  await page.getByTestId('tool-broll').click();
  const pool = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Zusatzclips für Autocut' }).click();
  await (await pool).setFiles(fixture('portrait.mp4'));
  await expect(page.getByText('1 Zusatzclip bereit.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('broll-panel.png') });
  await page.getByTestId('panel-done').click();

  await page.getByTestId('tool-auto').click();
  await expect(page.getByTestId('track-broll')).toHaveCount(1, { timeout: 60_000 });
  await expect(page.getByTestId('track-music')).toBeVisible();
  await expect(page.getByTestId('track-caption').first()).toBeVisible();
  await expect(page.getByTestId('autocut-busy')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('autocut.png') });

  // Ein Schritt zurück nimmt alles zurück
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByTestId('track-broll')).toHaveCount(0);
  await expect(page.getByTestId('track-music')).toHaveCount(0);
  await page.getByRole('button', { name: 'Wiederholen' }).click();

  // Anderes Musikstück wählen
  await page.getByTestId('tool-music').click();
  await page.getByRole('radio', { name: 'Antrieb' }).click();
  await expect(page.getByTestId('track-music')).toContainText('Antrieb');
  await page.screenshot({ path: test.info().outputPath('music-panel.png') });
  await page.getByTestId('panel-done').click();

  await page.getByTestId('export').click();
  await expect(page.getByText('Fertig! Dein Video ist bereit.')).toBeVisible({ timeout: 150_000 });
  const base64 = await page.locator('video[controls]').evaluate(async (el: HTMLVideoElement) => {
    const blob = await (await fetch(el.src)).blob();
    return new Promise<string>((done) => {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result).split(',')[1] ?? '');
      reader.readAsDataURL(blob);
    });
  });
  writeFileSync(test.info().outputPath('render.mp4'), Buffer.from(base64, 'base64'));
  expect(base64.length).toBeGreaterThan(20_000);
});
