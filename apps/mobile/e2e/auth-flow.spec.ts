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
  await expect(page.getByRole('heading', { name: 'Worüber machst du Videos?' })).toBeVisible();
});

test('Login mit Code, Onboarding und Profil', async ({ page, request }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto('/');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByRole('button', { name: 'Login-Link senden' }).click();
  await expect(page.getByText('Schau in dein Postfach')).toBeVisible();

  await page.getByLabel('Code aus der E-Mail').fill(await latestCode(request, email));
  await page.getByRole('button', { name: 'Code bestätigen' }).click();

  // Frage 1: Nische (Pflicht)
  await expect(page.getByRole('heading', { name: 'Worüber machst du Videos?' })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByText('Bitte gib deine Nische an.')).toBeVisible();
  await page.getByRole('radio', { name: 'Fitness' }).click();
  await page.getByLabel('Nische', { exact: true }).fill('Fitness für Berufstätige');
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Frage 2: Zielgruppe
  await expect(page.getByRole('heading', { name: 'Für wen machst du sie?' })).toBeVisible();
  await page.getByLabel('Wer ist deine Zielgruppe?').fill('Angestellte mit wenig Zeit');
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Frage 3: Plattformen (alle vorausgewählt, mindestens eine nötig)
  await expect(page.getByRole('heading', { name: 'Wo postest du?' })).toBeVisible();
  for (const p of ['Instagram', 'TikTok', 'YouTube']) await page.getByRole('checkbox', { name: p }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByText('Wähle mindestens eine Plattform.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Instagram' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Frage 4: Häufigkeit
  await expect(page.getByRole('heading', { name: 'Wie oft willst du posten?' })).toBeVisible();
  await page.getByRole('radio', { name: /5/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();

  // App mit Tabs; erste Marke ist aktiv
  await expect(page.getByRole('tab', { name: 'Heute' })).toBeVisible();
  await page.getByRole('tab', { name: 'Profil' }).click();
  await expect(page.getByText(`Angemeldet als ${email}`)).toBeVisible();
  await expect(page.getByText(/^Tarif Free/)).toBeVisible();
  await page.getByRole('button', { name: 'Nische bearbeiten' }).click();
  await expect(page.getByLabel('Nische', { exact: true })).toHaveValue('Fitness für Berufstätige');
  await expect(page.getByLabel('Videos pro Woche')).toHaveValue('5');

  // Marke ändern und speichern
  await page.getByLabel('Nische', { exact: true }).fill('Fitness im Homeoffice');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Profil gespeichert.')).toBeVisible();

  // Nach Reload bleibt man eingeloggt und onboarded
  await page.reload();
  await expect(page.getByLabel('Nische', { exact: true })).toHaveValue('Fitness im Homeoffice');
});
