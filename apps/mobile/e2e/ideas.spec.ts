import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT } from './helpers';

/**
 * Tägliche Ideen gegen den lokalen Stack. Braucht zusätzlich die laufende Edge Function:
 * E2E_IDEAS_URL (z. B. http://127.0.0.1:54321/functions/v1/generate-daily-ideas) und E2E_CRON_SECRET (aus dem Vault).
 */
const IDEAS_URL = process.env.E2E_IDEAS_URL;
const CRON_SECRET = process.env.E2E_CRON_SECRET;

test.skip(!MAILPIT || !IDEAS_URL || !CRON_SECRET, 'Lokaler Stack mit Edge Function nötig');

test('Ideen anzeigen, annehmen, Details und Caption kopieren', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await loginWithCode(page, request, `e2e-ideas-${Date.now()}@example.com`);
  await completeOnboarding(page);

  // Generierung wie der tägliche Cron auslösen (idempotent), dann neu laden
  const res = await request.post(IDEAS_URL as string, { headers: { 'x-cron-secret': CRON_SECRET as string } });
  expect(res.ok()).toBe(true);
  await page.reload();

  await expect(page.getByText('Deine Ideen für heute')).toBeVisible();
  await expect(page.getByTestId('idea-card-1')).toBeVisible();
  await expect(page.getByTestId('idea-card-3')).toBeVisible();

  // Idee 1 annehmen
  const card1 = page.getByTestId('idea-card-1');
  await card1.getByRole('button', { name: 'Annehmen' }).click();
  await expect(card1.getByText('Angenommen')).toBeVisible();

  // Idee 2 verwerfen bleibt nach Reload erhalten
  const card2 = page.getByTestId('idea-card-2');
  await card2.getByRole('button', { name: 'Verwerfen' }).click();
  await expect(card2.getByText('Verworfen')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('idea-card-2').getByText('Verworfen')).toBeVisible();

  // Details von Idee 3
  await page
    .getByTestId('idea-card-3')
    .getByRole('button', { name: /Details ansehen/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Skript' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Shot-Liste' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Drehumgebung' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Auf (Instagram|TikTok|YouTube) öffnen/ }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Caption + Hashtags kopieren' }).click();
  await expect(page.getByRole('button', { name: 'Kopiert!' })).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain('#');
});
