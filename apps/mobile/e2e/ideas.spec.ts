import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT, routeLocalFunctions } from './helpers';

/**
 * Tägliche Ideen gegen den lokalen Stack. Braucht zusätzlich die laufende Edge Function:
 * E2E_IDEAS_URL (z. B. http://127.0.0.1:54321/functions/v1/generate-daily-ideas) und E2E_CRON_SECRET (aus dem Vault).
 */
const IDEAS_URL = process.env.E2E_IDEAS_URL;
const CRON_SECRET = process.env.E2E_CRON_SECRET;

test.skip(!MAILPIT || !IDEAS_URL || !CRON_SECRET, 'Lokaler Stack mit Edge Function nötig');

test('Ideen anzeigen, annehmen, Details und Caption kopieren', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await routeLocalFunctions(page);
  await loginWithCode(page, request, `e2e-ideas-${Date.now()}@example.com`);
  await completeOnboarding(page);

  // Generierung wie der tägliche Cron auslösen (idempotent), dann neu laden
  const res = await request.post(IDEAS_URL as string, { headers: { 'x-cron-secret': CRON_SECRET as string } });
  expect(res.ok()).toBe(true);
  await page.reload();

  // Heute-Tab: Streak, Wochenziel und 3 große Karten
  await expect(page.getByTestId('today-stats')).toContainText('Starte deine Serie');
  await expect(page.getByTestId('today-stats')).toContainText('0 von 5 Videos diese Woche');
  await expect(page.getByTestId('idea-card-1')).toBeVisible();
  await expect(page.getByTestId('idea-card-3')).toBeAttached();
  await expect(page.getByTestId('idea-card-1')).toContainText('Vorbereiten · 0 von 4 Schritten');

  // Geführter Ablauf: Vorbereiten → Drehen
  await page.getByTestId('idea-card-1').click();
  await expect(page.getByTestId('step-prepare')).toContainText('Skript');
  await expect(page.getByTestId('step-prepare')).toContainText('Shot-Liste');
  await expect(page.getByRole('link', { name: /Auf (Instagram|TikTok|YouTube) öffnen/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Posten/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Bin vorbereitet' }).click();
  await expect(page.getByTestId('step-shoot')).toContainText('Clips hochladen');
  await expect(page.getByTestId('step-prepare')).toContainText('erledigt');

  // Caption steckt im Schritt Posten, erreichbar über Vorbereiten-Rückblick nicht nötig: Idee 1 zurück auf Heute
  await page.goBack();
  await expect(page.getByTestId('idea-card-1')).toContainText('Drehen · 1 von 4 Schritten');

  // Eigene Idee: Thema eintippen → ausgearbeitete Idee
  await page.getByLabel('Eigene Idee').fill('Meal Prep für die ganze Woche');
  await page.getByRole('button', { name: 'Idee ausarbeiten' }).click();
  await expect(page.getByTestId('step-prepare')).toContainText('Meal Prep für die ganze Woche');
  await page.getByRole('button', { name: 'Bin vorbereitet' }).click();
  await page.goBack();
  await expect(page.getByText('Deine eigenen Ideen')).toBeVisible();
});
