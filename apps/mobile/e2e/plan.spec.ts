import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT } from './helpers';

test.skip(!MAILPIT, 'Lokaler Stack nötig');

test('Planer: eintragen, abhaken, verschieben, merken und löschen', async ({ page, request }) => {
  await loginWithCode(page, request, `e2e-plan-${Date.now()}@example.com`);
  await completeOnboarding(page);
  await page.getByRole('tab', { name: 'Planer' }).click();
  await expect(page.getByTestId('plan-day')).toContainText('Noch nichts geplant.');

  await page.getByRole('button', { name: 'Nächster Monat' }).click();
  await page.getByTestId(/^day-.*-10$/).click();
  await page.getByTestId('plan-add').click();
  await expect(page.getByTestId('add-save')).toBeDisabled();
  await page.getByLabel('Titel').fill('Vlog vom Launch');
  await page.getByLabel('Uhrzeit (optional)').fill('18:30');
  await page.getByTestId('add-save').click();
  await expect(page.getByTestId('plan-entry')).toContainText('18:30');
  await expect(page.getByTestId(/^day-.*-10$/)).toHaveAttribute('aria-label', /1 Eintrag/);

  await page.getByRole('button', { name: 'Vlog vom Launch als erledigt markieren' }).click();
  await expect(page.getByTestId('plan-entry')).toContainText('Erledigt');

  // Auf einen anderen Tag verschieben; nach dem Neuladen steht es immer noch dort
  await page.getByTestId('plan-entry').click();
  const sheet = page.getByTestId('plan-sheet');
  await sheet.getByTestId(/^day-.*-12$/).click();
  await sheet.getByTestId('plan-save').click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId('plan-day')).toContainText('Noch nichts geplant.');
  await page.reload();
  await page.getByRole('button', { name: 'Nächster Monat' }).click();
  await page.getByTestId(/^day-.*-12$/).click();
  await page.getByTestId('plan-entry').click();

  // Termin weg, der Eintrag bleibt gemerkt und lässt sich an einem anderen Tag wieder nehmen
  await page.getByRole('button', { name: 'Nur merken, ohne Termin' }).click();
  await page.getByRole('tab', { name: 'Gemerkt (1)' }).click();
  await expect(page.getByTestId('saved-entry')).toContainText('Vlog vom Launch');
  await page.getByRole('tab', { name: 'Kalender' }).click();
  await page.getByTestId('plan-add').click();
  await page.getByTestId('add-saved').click();
  await page.getByTestId('plan-entry').click();
  await page.getByTestId('entry-delete').click();
  await expect(page.getByTestId('plan-day')).toContainText('Noch nichts geplant.');
});

test('Planer: freie Tage mit einem Tipp füllen und zurücknehmen', async ({ page, request }) => {
  await loginWithCode(page, request, `e2e-fill-${Date.now()}@example.com`);
  await completeOnboarding(page);
  await page.getByRole('tab', { name: 'Planer' }).click();

  // Etwas Gemerktes ohne Termin anlegen
  await page.getByTestId('plan-add').click();
  await page.getByLabel('Titel').fill('Kundenfrage beantworten');
  await page.getByTestId('add-save').click();
  await page.getByTestId('plan-entry').click();
  await page.getByRole('button', { name: 'Nur merken, ohne Termin' }).click();
  await expect(page.getByRole('tab', { name: 'Gemerkt (1)' })).toBeVisible();

  await page.getByTestId('plan-fill').click();
  await expect(page.getByText(/Videos? eingeplant:/)).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Gemerkt', exact: true })).toBeVisible();

  await page.getByTestId('plan-fill-undo').click();
  await expect(page.getByRole('tab', { name: 'Gemerkt (1)' })).toBeVisible();
});
