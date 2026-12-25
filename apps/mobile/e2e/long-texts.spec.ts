import { expect, test } from '@playwright/test';

import { loginWithCode, MAILPIT } from './helpers';

test.skip(!MAILPIT, 'Benötigt E2E_MAILPIT_URL (lokales Supabase)');

const NICHE =
  'AI für Developer und Student-Founder. Ich zeige meine Journey als Student, der eigene Apps und Software mit AI baut und monetarisiert, und bringe meiner Community bei, AI wirklich produktiv zu nutzen.';
const AUDIENCE = 'Developer, Studenten und junge Founder, 15 bis 30 Jahre, international. '.repeat(40).trim();
const PAIN = [
  'Tool-Overload: jede Woche neue AI-Tools, unklar, was sich lohnt',
  'Wunsch nach Einkommen neben dem Studium, aber keine Ahnung, wie man Software monetarisiert',
];

test('lange Setup-Texte bleiben beim Einrichten und Bearbeiten vollständig (D-053)', async ({ page, request }) => {
  await loginWithCode(page, request, `lang-${Date.now()}@example.com`);

  const niche = page.getByLabel('Nische', { exact: true });
  // Zu lang: nichts wird abgeschnitten, stattdessen Zähler und Fehlermeldung
  await niche.fill('x'.repeat(501));
  await expect(page.getByText('501 / 500')).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByText('Dieser Text ist zu lang.')).toBeVisible();

  await niche.fill(NICHE);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByLabel('Wer ist deine Zielgruppe?').fill(AUDIENCE);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('radio', { name: /7/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();

  await page.getByRole('tab', { name: 'Profil' }).click();
  await expect(page.getByText('Nische · AI für Developer und Student-Founder', { exact: true })).toBeVisible();
  await page.getByTestId('menu-edit').click();
  await expect(niche).toHaveValue(NICHE);
  await expect(page.getByLabel('Wer ist deine Zielgruppe?')).toHaveValue(AUDIENCE);
  await page.getByLabel(/^Schmerzpunkte/).fill(PAIN.map((p) => `- ${p}`).join('\n'));
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Profil gespeichert.')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel(/^Schmerzpunkte/)).toHaveValue(PAIN.map((p) => `- ${p}`).join('\n'));
});
