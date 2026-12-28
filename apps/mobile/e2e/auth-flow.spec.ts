import { expect, test } from '@playwright/test';

import { latestCode, latestMail, MAILPIT, openLogin } from './helpers';

/**
 * Kompletter Flow gegen den lokalen Supabase-Stack (supabase start):
 * Login per Code aus Mailpit → Onboarding → Tabs → Profil.
 * Läuft nur, wenn E2E_MAILPIT_URL gesetzt ist (z. B. http://127.0.0.1:54324).
 */
test.skip(!MAILPIT, 'E2E_MAILPIT_URL nicht gesetzt – lokaler Supabase-Stack nötig');

test('Login per Magic Link landet im Onboarding', async ({ page, request }) => {
  const email = `e2e-link-${Date.now()}@example.com`;
  await openLogin(page);
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByRole('button', { name: 'Login-Link senden' }).click();
  await expect(page.getByText('Schau in dein Postfach')).toBeVisible();
  const msg = await latestMail(request, email);
  const link = /href="([^"]+)"/.exec(msg.HTML ?? '')?.[1]?.replaceAll('&amp;', '&');
  expect(link).toBeTruthy();
  await page.goto(link as string);
  await expect(page.getByRole('heading', { name: 'Was willst du erreichen?' })).toBeVisible();
});

test('Login mit Code, Onboarding und Profil', async ({ page, request }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await openLogin(page);
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByRole('button', { name: 'Login-Link senden' }).click();
  await expect(page.getByText('Schau in dein Postfach')).toBeVisible();

  await page.getByLabel('Code aus der E-Mail').fill(await latestCode(request, email));
  await page.getByRole('button', { name: 'Code bestätigen' }).click();

  const next = () => page.getByRole('button', { name: 'Weiter' }).click();
  // 1: Ziel (vorausgewählt)
  await expect(page.getByRole('heading', { name: 'Was willst du erreichen?' })).toBeVisible();
  await page.getByRole('radio', { name: 'Kunden gewinnen' }).click();
  await next();

  // 2: Nische (Pflicht); Thema antippen füllt das Feld, eigener Text bleibt erhalten
  await next();
  await expect(page.getByText('Bitte gib deine Nische an.')).toBeVisible();
  await page.getByRole('radio', { name: 'Fitness' }).click();
  await expect(page.getByLabel('In deinen Worten')).toHaveValue('Fitness');
  await page.getByLabel('In deinen Worten').fill('Fitness für Berufstätige');
  await page.getByRole('radio', { name: 'Food' }).click();
  await expect(page.getByLabel('In deinen Worten')).toHaveValue('Fitness für Berufstätige');
  await next();

  // 3: Zielgruppe (Gruppe oder Text nötig)
  await expect(page.getByRole('heading', { name: 'Für wen machst du sie?' })).toBeVisible();
  await next();
  await expect(page.getByText('Tippe an, wer das ist, oder beschreib sie in ein paar Worten.')).toBeVisible();
  await page.getByRole('checkbox', { name: '25–34' }).click();
  await page.getByRole('checkbox', { name: 'Angestellte' }).click();
  await expect(page.getByText('Tippe an, wer das ist, oder beschreib sie in ein paar Worten.')).toBeHidden();
  await next();

  // 4: Probleme (Vorschläge zum Thema, eigenes hinzufügen), zurück und wieder vor behält die Auswahl
  await page.getByRole('checkbox', { name: 'Keine Zeit fürs Training' }).click();
  await page.getByRole('button', { name: 'Eigenes Problem hinzufügen' }).click();
  await page.getByLabel('Eigenes Problem hinzufügen').fill('Rücken, Nacken, Schulter');
  await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await next();
  await expect(page.getByRole('checkbox', { name: 'Rücken, Nacken, Schulter' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Keine Zeit fürs Training' })).toBeChecked();
  await next();

  // 5: Stil
  await page.getByRole('radio', { name: 'Ohne Gesicht' }).click();
  await page.getByRole('checkbox', { name: 'Tutorials' }).click();
  await next();

  // 6: Plattformen (mindestens eine), Rhythmus, Sprache
  await expect(page.getByRole('heading', { name: 'Wo und wie oft postest du?' })).toBeVisible();
  for (const p of ['Instagram', 'TikTok', 'YouTube']) await page.getByRole('checkbox', { name: p }).click();
  await page.getByRole('button', { name: 'Meine erste Idee erstellen' }).click();
  await expect(page.getByText('Wähle mindestens eine Plattform.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Instagram' }).click();
  await page.getByRole('radio', { name: '5× pro Woche' }).click();
  await page.getByRole('button', { name: 'Meine erste Idee erstellen' }).click();

  // App mit Tabs; erste Marke ist aktiv
  await expect(page.getByRole('tab', { name: 'Heute' })).toBeVisible();
  await page.getByRole('tab', { name: 'Profil' }).click();
  await expect(page.getByText(`Angemeldet als ${email}`)).toBeVisible();
  await expect(page.getByText(/^Tarif Free/)).toBeVisible();
  await page.getByRole('button', { name: 'Nische bearbeiten' }).click();
  await expect(page.getByLabel('Nische', { exact: true })).toHaveValue('Fitness für Berufstätige');
  await page.getByRole('tab', { name: 'Zielgruppe' }).click();
  await expect(page.getByLabel(/^Schmerzpunkte/)).toHaveValue('- Keine Zeit fürs Training\n- Rücken, Nacken, Schulter');
  await page.getByRole('tab', { name: 'Stil' }).click();
  await expect(page.getByLabel('Videos pro Woche')).toHaveValue('5');
  await expect(page.getByLabel(/^Worum drehen sich/)).toHaveValue('Tutorials');

  // Marke ändern und speichern
  await page.getByRole('tab', { name: 'Basis' }).click();
  await page.getByLabel('Nische', { exact: true }).fill('Fitness im Homeoffice');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Profil gespeichert.')).toBeVisible();

  // Nach Reload bleibt man eingeloggt und onboarded
  await page.reload();
  await expect(page.getByLabel('Nische', { exact: true })).toHaveValue('Fitness im Homeoffice');
});
