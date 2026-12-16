import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT, routeLocalFunctions } from './helpers';

test.skip(!MAILPIT, 'Lokaler Stack nötig');

test('DEMO füllt die App, Ausschalten führt zurück, Nische löschen startet leer', async ({ page, request }) => {
  await routeLocalFunctions(page);
  await loginWithCode(page, request, `e2e-demo-${Date.now()}@example.com`);
  await completeOnboarding(page);

  // Demo einschalten: erst Sicherheitsabfrage
  await page.getByTestId('demo-toggle').click();
  await expect(page.getByText('Bist du sicher?')).toBeVisible();
  await page.getByRole('button', { name: 'Demo starten' }).click();
  await expect(page.getByTestId('demo-toggle')).toContainText('DEMO AN');
  await expect(page.getByTestId('idea-card-1')).toContainText('Mythos-Montag – Part 3');
  await expect(page.getByTestId('idea-card-1')).toContainText('👁 2,4');
  await expect(page.getByTestId('today-stats')).toContainText('4');
  await expect(
    page.getByText('Fitness-Snacks für unterwegs').or(page.getByText('Fünf Snacks, die in jede Tasche passen')),
  ).toBeVisible();

  // Profil zeigt die Demo-Nische mit Konten und Format
  await page.getByRole('tab', { name: 'Profil' }).click();
  await expect(page.getByTestId('menu-accounts')).toContainText('@fit.im.alltag');
  await expect(page.getByTestId('menu-formats')).toContainText('1 aktives Format');

  // Demo ausschalten → zurück zur eigenen Nische, Demo-Daten weg
  await page.getByRole('tab', { name: 'Heute' }).click();
  await page.getByTestId('demo-toggle').click();
  await page.getByRole('button', { name: 'Demo beenden' }).click();
  await expect(page.getByTestId('demo-toggle')).toHaveText('DEMO');
  await page.getByRole('tab', { name: 'Profil' }).click();
  await expect(page.getByTestId('brand-switcher')).toContainText('Fitness für Berufstätige');
  await expect(page.getByTestId('brand-demo')).toHaveCount(0);

  // Eigene Nische löschen → leerer Heute-Tab mit DEMO-Schalter
  await page.getByTestId('menu-edit').click();
  await page.getByTestId('delete-niche').click();
  await page.getByRole('button', { name: 'Nische löschen' }).last().click();
  await page.getByRole('tab', { name: 'Heute' }).click();
  await expect(page.getByTestId('no-niche')).toContainText('Noch keine Nische');
  await expect(page.getByTestId('demo-toggle')).toBeVisible();
});
