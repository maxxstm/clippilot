import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { startDemo } from './helpers';

/** Geld verdienen (D-150) im Demo-Modus: Programme, Kampagne eintragen, Skript, Einreichen und Kennzeichnung. */
const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
};

test('Kampagne übernehmen, Skript holen und Einnahmen festhalten', async ({ page }) => {
  await startDemo(page);
  await page.getByRole('tab', { name: 'Profil' }).click();
  await page.getByTestId('menu-earn').click();
  await expect(page.getByTestId('campaign-demo-campaign')).toContainText('1 Video noch einreichen');
  await shot(page, '1-liste');

  await page.getByTestId('program-contentrewards').click();
  await expect(page.getByText('Link spätestens 30 Minuten nach dem Posten einreichen')).toBeVisible();
  await shot(page, '2-programm');
  await page.getByTestId('take-campaign').click();

  // Ohne Namen und mit falschem Betrag geht es nicht weiter
  await page.getByRole('textbox', { name: 'Pro 1.000 Aufrufe' }).fill('viel');
  await page.getByTestId('save-campaign').click();
  await expect(page.getByText('Gib der Kampagne einen Namen.')).toBeVisible();
  await expect(page.getByText('Bitte eine Zahl wie 1,50')).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('Testmarke');
  await page.getByLabel('Vorgaben der Marke').fill('Zeig das Produkt in den ersten 3 Sekunden.');
  await page.getByRole('textbox', { name: 'Pro 1.000 Aufrufe' }).fill('1,50');
  await shot(page, '3-eintragen');
  await page.getByTestId('save-campaign').click();

  await expect(page.getByText('1,50 $ pro 1.000 Aufrufe')).toBeVisible();
  await page.getByTestId('campaign-script').click();
  await expect(page.getByText('Skript für eine bezahlte Kampagne.', { exact: false })).toBeVisible();
  await shot(page, '4-skript');
});

test('Beitrag einreichen und Auszahlung eintragen', async ({ page }) => {
  await startDemo(page);
  await page.getByRole('tab', { name: 'Profil' }).click();
  await page.getByTestId('menu-earn').click();
  await page.getByTestId('campaign-demo-campaign').click();
  const money = page.getByTestId('campaign-money');
  await expect(money).toContainText('27,60');
  await shot(page, '5-kampagne');
  await page.getByTestId('entry-demo-post-tools-youtube').click();
  await page.getByTestId('entry-submitted').click();
  await page.getByLabel('Ausgezahlt').fill('7,35');
  await shot(page, '6-einreichen');
  await page.getByTestId('save-entry').click();
  await expect(page.getByTestId('entry-sheet')).toHaveCount(0);
  await expect(money).toContainText('34,95');
  await page.getByTestId('archive-campaign').click();
  await expect(page.getByTestId('campaign-script')).toHaveCount(0);
});

test('Bezahltes Video ist im Bild und in der Caption gekennzeichnet', async ({ page }) => {
  test.setTimeout(240_000);
  await startDemo(page);
  await page.getByRole('tab', { name: 'Profil' }).click();
  await page.getByTestId('menu-earn').click();
  await page.getByTestId('campaign-demo-campaign').click();
  await page.getByTestId('campaign-studio').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('add-clips').click();
  await (await chooser).setFiles([path.join(__dirname, 'fixtures', 'portrait.mp4')]);
  await expect(page.getByTestId('clip-0')).toBeVisible();
  await shot(page, '7-studio');
  await page.getByTestId('export').click();
  await page.getByTestId('to-publish').click({ timeout: 120_000 });
  await expect(page.getByTestId('ad-note')).toBeVisible();
  await expect(page.getByLabel('Caption', { exact: true })).toHaveValue('Werbung | #notizen @beispielapp');
  await expect(page.getByTestId('campaign-submit')).toHaveCount(0);
  await page.getByTestId('post-all').click();
  await expect(page.getByTestId('campaign-submit')).toBeVisible();
  await shot(page, '8-posten');
});
