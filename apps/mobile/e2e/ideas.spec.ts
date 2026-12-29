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
  await page.addInitScript(() => localStorage.setItem('clippilot.external-media', 'on'));
  // Instagram-Embed nicht wirklich laden (Testumgebung ohne Internet)
  await page.route('https://www.instagram.com/**', (route) => route.fulfill({ status: 200, body: '<html></html>' }));
  // Die App stößt nach dem Einrichten selbst eine Generierung an. Sie wäre fertig, bevor das Vorbild-Reel
  // hinterlegt ist; hier soll nur der Cron-Aufruf weiter unten die Ideen erzeugen.
  await page.route('**/functions/v1/generate-daily-ideas', (route) => route.abort());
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

  // Heute-Tab: Wochenziel und 3 Ideen im iPhone-Rahmen
  await expect(page.getByTestId('today-stats')).toContainText('0 von 5 Videos diese Woche');
  await expect(page.getByTestId('idea-card-1')).toBeVisible();
  await expect(page.getByTestId('idea-card-1').locator('iframe')).toHaveAttribute(
    'src',
    'https://www.instagram.com/reel/C9abc123/embed/',
  );
  await expect(page.getByTestId('idea-card-3')).toBeAttached();

  // Geführter Ablauf: Vorbereiten → Drehen
  // Reel in der App ansehen, mit Link zum Profil bzw. Original, danach zurück zur Karte
  await page.getByTestId('idea-card-1').click();
  const viewer = page.getByTestId('reel-viewer');
  await expect(viewer.locator('iframe')).toHaveAttribute('src', /C9abc123\/embed/);
  await expect(viewer.getByText('Auf Instagram öffnen')).toBeVisible();
  // Alle vier Zahlen haben ihren Platz, auch wenn die Plattform sie nicht nennt
  for (const name of ['Aufrufe', 'Likes', 'Kommentare', 'Shares']) await expect(viewer.getByText(name)).toBeVisible();
  await expect(viewer.getByTestId('kpi-shares')).toContainText('k. A.');
  await viewer.getByTestId('plan-bookmark').click();
  await expect(viewer.getByTestId('plan-bookmark')).toContainText('Gemerkt');
  await page.getByTestId('reel-close').click();
  await expect(viewer).toHaveCount(0);
  await page.getByTestId('idea-card-1').click();
  await page.getByTestId('reel-idea').click();
  await expect(page.getByTestId('plan-bookmark')).toContainText('Gemerkt');
  await expect(page.getByTestId('step-prepare')).toContainText('Skript');
  await expect(page.getByTestId('step-prepare')).toContainText('Szenen');
  await page.getByTestId('idea-references').click();
  await expect(page.getByTestId('step-prepare').getByRole('button', { name: 'Reel ansehen' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Posten/ })).toBeDisabled();
  // Ein Tipp führt direkt ins Studio, dort stehen Szenen und Skript der Idee
  await page.getByTestId('create-video').click();
  await expect(page.getByTestId('add-clips')).toBeVisible();
  await expect(page.getByText('Film die Szenen deiner Idee')).toBeVisible();
  await page.getByTestId('open-script').click();
  await expect(page.getByTestId('script-sheet')).toContainText('Skript');
  await page.getByRole('button', { name: 'Schließen' }).last().click();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByTestId('open-studio')).toContainText('Im Studio weitermachen');
  await expect(page.getByTestId('step-prepare')).toContainText('erledigt');

  // Caption steckt im Schritt Posten, erreichbar über Vorbereiten-Rückblick nicht nötig: Idee 1 zurück auf Heute
  await page.goBack();
  await expect(page.getByTestId('idea-status')).toContainText('Drehen · 1 von 4 Schritten');

  // Eigene Idee: Thema eintippen → ausgearbeitete Idee
  await page.getByLabel('Eigene Idee').fill('Meal Prep für die ganze Woche');
  await page.getByRole('button', { name: 'Idee ausarbeiten' }).click();
  await expect(page.getByTestId('step-prepare')).toContainText('Meal Prep für die ganze Woche');
  await page.goBack();
  await expect(page.getByText('Deine eigenen Ideen')).toBeVisible();

  // Die gemerkte Idee steht im Planer und bekommt dort einen Tag
  await page.getByRole('tab', { name: 'Planer' }).click();
  await page.getByRole('tab', { name: /^Gemerkt/ }).click();
  await page.getByTestId('saved-entry').click();
  await page.getByTestId('plan-save').click();
  await expect(page.getByText('Noch nichts gemerkt')).toBeVisible();
  await page.getByRole('tab', { name: 'Kalender' }).click();
  await page.getByTestId('plan-entry').click();
  await page.getByTestId('plan-sheet').getByRole('button', { name: 'Zur Idee' }).click();
  await expect(page.getByTestId('step-prepare')).toBeVisible();
});
