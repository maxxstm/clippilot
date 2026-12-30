import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT, openLogin, passTimeCheck } from './helpers';

test('Startanimation, Auswahl und Anmeldung; danach kommt die Auswahl nicht wieder', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('intro')).toBeVisible();
  await expect(page.getByTestId('intro')).toBeHidden();
  await passTimeCheck(page);
  await expect(page.getByRole('radio', { name: 'Follow the Money' })).toBeChecked();
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();

  // Auswahl bleibt nach dem Neuladen erhalten und lässt sich ändern
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible();
  await page.reload();
  await page.getByTestId('intro').click();
  await expect(page.getByTestId('intro')).toBeHidden();
  await page.getByRole('button', { name: 'Follow the Money gewählt. Ändern' }).click();
  await page.getByRole('button', { name: 'Ich habe schon ein Konto' }).click();
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible();
  await expect(page.getByRole('button', { name: /Ändern/ })).toBeHidden();
});

test('ohne Bewegung erscheint nur kurz das Logo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLogin(page);
});

test('Vorlage verkürzt das Setup, „Neue Nische“ öffnet das Fenster', async ({ page, request }) => {
  test.skip(!MAILPIT, 'E2E_MAILPIT_URL nicht gesetzt – lokaler Supabase-Stack nötig');
  await loginWithCode(page, request, `e2e-format-${Date.now()}@example.com`, 'Follow the Money');
  const next = () => page.getByRole('button', { name: 'Weiter', exact: true }).click();

  // Nur ein Schritt: Plattformen, Rhythmus und Sprache. Zurück führt zur Auswahl.
  const onlyStep = page.getByRole('heading', { name: 'Wo und wie oft postest du?' });
  await expect(onlyStep).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ich habe schon einen Text' })).toBeHidden();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('radio', { name: 'Follow the Money' })).toBeChecked();
  await next();
  await expect(onlyStep).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Instagram' })).toBeChecked();
  // Die Antwort aus der Zeitrechnung gilt vor dem Rhythmus der Vorlage (D-106)
  await expect(page.getByRole('radio', { name: '5× pro Woche' })).toBeChecked();
  await page.getByRole('radio', { name: '5× pro Woche' }).click();
  await page.getByRole('button', { name: 'Meine erste Idee erstellen' }).click();

  await page.getByRole('tab', { name: 'Profil' }).click();
  await expect(page.getByRole('button', { name: 'Follow the Money, Aktiv' })).toBeVisible();

  // Thema, Zielgruppe und Stil kommen aus der Vorlage, der Rhythmus aus der eigenen Wahl
  await page.getByRole('button', { name: 'Nische bearbeiten' }).click();
  await expect(page.getByLabel('Nische', { exact: true })).toHaveValue(/Warum Dinge kosten/);
  await page.getByRole('tab', { name: 'Zielgruppe' }).click();
  await expect(page.getByLabel(/^Schmerzpunkte/)).toHaveValue(/Alles wird teurer/);
  await page.getByRole('tab', { name: 'Stil' }).click();
  await expect(page.getByLabel('Videos pro Woche')).toHaveValue('5');
  await page.getByRole('tab', { name: 'Basis' }).click();

  // Der Gratis-Tarif erlaubt eine Nische: löschen, dann über das Fenster individuell neu anlegen
  await page.getByTestId('delete-niche').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Nische löschen' }).click();
  await page.getByRole('tab', { name: 'Profil' }).click();
  await page.getByTestId('brand-add').click();
  const sheet = page.getByTestId('format-sheet');
  await expect(sheet.getByRole('radio', { name: 'Follow the Money' })).toBeChecked();
  await sheet.getByRole('radio', { name: 'AI-Hack des Tages' }).click();
  await sheet.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByText('AI-Hack des Tages')).toBeVisible();
  await expect(onlyStep).toBeVisible();
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await page.getByTestId('brand-add').click();
  await sheet.getByRole('radio', { name: 'Individuell' }).click();
  await sheet.getByRole('button', { name: 'Weiter' }).click();
  await expect(sheet).toBeHidden();
  await completeOnboarding(page, 'Kochen für Eilige');
});
