import { expect, test } from '@playwright/test';

import { latestCode, latestMail, MAILPIT } from './helpers';

/**
 * Kompletter Flow gegen den lokalen Supabase-Stack (supabase start):
 * Login per Code aus Mailpit → Onboarding → Tabs → Profil.
 * Läuft nur, wenn E2E_MAILPIT_URL gesetzt ist (z. B. http://127.0.0.1:54324).
 */
test.skip(!MAILPIT, 'E2E_MAILPIT_URL nicht gesetzt – lokaler Supabase-Stack nötig');

test('Login per Magic Link landet im Onboarding', async ({ page, request }) => {
  const email = `e2e-link-${Date.now()}@example.com`;
  await page.goto('/');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByRole('button', { name: 'Login-Link senden' }).click();
  await expect(page.getByText('Schau in dein Postfach')).toBeVisible();
  const msg = await latestMail(request, email);
  const link = /href="([^"]+)"/.exec(msg.HTML ?? '')?.[1]?.replaceAll('&amp;', '&');
  expect(link).toBeTruthy();
  await page.goto(link as string);
  await expect(page.getByText('Schritt 1 von 3')).toBeVisible();
});

test('Login mit Code, Onboarding und Profil', async ({ page, request }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto('/');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByRole('button', { name: 'Login-Link senden' }).click();
  await expect(page.getByText('Schau in dein Postfach')).toBeVisible();

  await page.getByLabel('Code aus der E-Mail').fill(await latestCode(request, email));
  await page.getByRole('button', { name: 'Code bestätigen' }).click();

  // Schritt 1
  await expect(page.getByText('Schritt 1 von 3')).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByText('Bitte gib deine Nische an.')).toBeVisible();
  await page.getByLabel('Nische').fill('Fitness für Berufstätige');
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Schritt 2
  await expect(page.getByText('Schritt 2 von 3')).toBeVisible();
  await page.getByLabel('Wer ist deine Zielgruppe?').fill('Angestellte mit wenig Zeit');
  await page.getByLabel('Alter von').fill('25');
  await page.getByLabel('Alter bis').fill('40');
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Schritt 3
  await expect(page.getByText('Schritt 3 von 3')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Instagram' }).click();
  await page.getByRole('radio', { name: 'Locker' }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();

  // App mit Tabs (Ideen-Erzeugung läuft ggf. noch)
  await expect(page.getByRole('tab', { name: 'Heute' })).toBeVisible();
  await page.getByRole('tab', { name: 'Einstellungen' }).click();
  await expect(page.getByText(`Angemeldet als ${email}`)).toBeVisible();
  await page.getByRole('button', { name: 'Zielgruppenprofil bearbeiten' }).click();
  await expect(page.getByLabel('Nische')).toHaveValue('Fitness für Berufstätige');

  // Profil ändern und speichern
  await page.getByLabel('Nische').fill('Fitness im Homeoffice');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Profil gespeichert.')).toBeVisible();

  // Nach Reload bleibt man eingeloggt und onboarded
  await page.reload();
  await expect(page.getByLabel('Nische')).toHaveValue('Fitness im Homeoffice');
});
