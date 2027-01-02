import { writeFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

/** Produktfilm aus Screenshots (D-144) im Demo-Modus, ohne lokalen Stack. */
const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const BRAND = '22222222-2222-4222-8222-222222222222';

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

test('Aus Screenshots wird ein Film im Studio, mit Musik und Effekten', async ({ page }) => {
  test.setTimeout(240_000);
  await startDemo(page);
  const shots: Buffer[] = [];
  shots.push(await page.screenshot({ fullPage: true }));
  await page.getByRole('tab', { name: 'Heute' }).click();
  await expect(page.getByTestId('open-idea').first()).toBeVisible();
  shots.push(await page.screenshot());
  await page.getByRole('tab', { name: 'Studio' }).click();

  await page.getByTestId('new-film').click();
  await page.getByLabel('Name deines Produkts').fill('ClipPilot');
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('film-add').click();
  await (await chooser).setFiles(shots.map((buffer, i) => ({ name: `bild-${i}.png`, mimeType: 'image/png', buffer })));
  await page.getByLabel('Text zu Bild 1 (freiwillig)').fill('Jeden Tag drei Ideen');
  await page.getByLabel('Schluss-Satz').fill('Jetzt kostenlos testen');
  await page.screenshot({ path: test.info().outputPath('formular.png') });
  await page.getByTestId('film-create').click();

  await expect(page.getByTestId('studio')).toBeVisible({ timeout: 180_000 });
  await expect(page.getByTestId('track-music')).toBeVisible();
  await expect(page.getByTestId('track-sfx')).toHaveCount(4);
  await page.screenshot({ path: test.info().outputPath('studio.png') });

  await page.getByTestId('export').click();
  await expect(page.getByText('Fertig! Dein Video ist bereit.')).toBeVisible({ timeout: 180_000 });
  const base64 = await page.locator('video[controls]').evaluate(async (el: HTMLVideoElement) => {
    const blob = await (await fetch(el.src)).blob();
    return new Promise<string>((done) => {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result).split(',')[1] ?? '');
      reader.readAsDataURL(blob);
    });
  });
  writeFileSync(test.info().outputPath('film.mp4'), Buffer.from(base64, 'base64'));
});
