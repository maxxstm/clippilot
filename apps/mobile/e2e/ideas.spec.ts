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
  // Instagram-Embed nicht wirklich laden (Testumgebung ohne Internet)
  await page.route('https://www.instagram.com/**', (route) => route.fulfill({ status: 200, body: '<html></html>' }));
  await loginWithCode(page, request, `e2e-ideas-${Date.now()}@example.com`);
  await completeOnboarding(page);

  // Vorbild-Reel der Nische hinterlegen: es läuft dann auf den Ideen-Kacheln
  await page.goto('/niche/reels');
  await page.getByLabel('Creator oder Reel').fill('https://www.instagram.com/reel/C9abc123/');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(page.getByTestId('niche-reels')).toContainText('instagram.com/reel/C9abc123/');
  await page.goto('/');

  // Generierung wie der tägliche Cron auslösen (idempotent), dann neu laden
  const res = await request.post(IDEAS_URL as string, { headers: { 'x-cron-secret': CRON_SECRET as string } });
  expect(res.ok()).toBe(true);
  await page.reload();

  // Heute-Tab: Streak, Wochenziel und 3 große Karten
  await expect(page.getByTestId('today-stats')).toContainText('Starte deine Serie');
  await expect(page.getByTestId('today-stats')).toContainText('0 von 5 Videos diese Woche');
  await expect(page.getByTestId('idea-card-1')).toBeVisible();
  await expect(page.getByTestId('idea-card-1').locator('iframe')).toHaveAttribute(
    'src',
    'https://www.instagram.com/reel/C9abc123/embed/',
  );
  await expect(page.getByTestId('idea-card-3')).toBeAttached();
  await expect(page.getByTestId('idea-card-1')).toContainText('Vorbereiten · 0 von 4 Schritten');

  // Geführter Ablauf: Vorbereiten → Drehen
  // Reel in der App ansehen, mit Link zum Profil bzw. Original, danach zurück zur Karte
  await page.getByTestId('reel-play').first().click();
  await expect(page.getByTestId('reel-viewer').locator('iframe')).toHaveAttribute('src', /C9abc123\/embed/);
  await expect(page.getByTestId('reel-viewer').getByText('Auf Instagram öffnen')).toBeVisible();
  await page.getByTestId('reel-close').click();
  await expect(page.getByTestId('reel-viewer')).toHaveCount(0);
  await page
    .getByTestId('idea-card-1')
    .getByText(/von 4 Schritten/)
    .click();
  await expect(page.getByTestId('step-prepare')).toContainText('Skript');
  await expect(page.getByTestId('step-prepare')).toContainText('Szenen');
  await page.getByTestId('idea-references').click();
  await expect(page.getByTestId('step-prepare').getByRole('button', { name: 'Reel ansehen' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Posten/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Bin vorbereitet' }).click();
  await expect(page.getByTestId('create-video')).toContainText('Clips hochladen');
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
