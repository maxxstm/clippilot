import path from 'node:path';

import { expect, test } from '@playwright/test';

import { startDemo } from './helpers';

/** Eigene Fassung je Plattform (D-146) im Demo-Modus: Vorschlag, Anpassen, Export und Posten ohne Server. */
const fixture = (name: string) => path.join(__dirname, 'fixtures', name);

test('Aus einem Schnitt entsteht je Plattform ein eigenes Video', async ({ page }) => {
  test.setTimeout(240_000);
  await startDemo(page);
  await page.getByRole('tab', { name: 'Studio' }).click();
  await page.getByTestId('new-video').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('add-clips').click();
  await (await chooser).setFiles(['landscape.mp4', 'portrait.mp4', 'landscape.mp4', 'portrait.mp4'].map(fixture));
  await expect(page.getByTestId('clip-3')).toBeVisible();
  await page.getByTestId('tool-captions').click();
  await page.getByRole('button', { name: 'Automatisch erkennen' }).click();
  await expect(page.getByTestId('track-caption').first()).toBeVisible();
  await page.getByTestId('panel-done').click();

  // Die KI schlägt beim Öffnen vor
  await page.getByTestId('tool-versions').click();
  await expect(page.getByLabel('Einstieg im Bild')).toHaveValue('Das spart dir jeden Tag 10 Minuten');
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('1-instagram.png') });
  // Hook-Test: zweiter Einstieg ist vorgeschlagen und in der Vorschau umschaltbar
  await page.getByTestId('version-test').click();
  await expect(page.getByLabel('Zweiter Einstieg')).toHaveValue('Diesen Fehler machen fast alle');
  await page.getByRole('tab', { name: 'Einstieg B' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('1b-zweiter-einstieg.png') });
  await page.getByRole('tab', { name: 'TikTok' }).click();
  await expect(page.getByLabel('Einstieg im Bild')).toHaveValue('Warum macht das keiner?');
  await expect(page.getByTestId('version-opening')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('2-tiktok.png'), fullPage: true });

  // Vorgriff aus: das Video wird kürzer
  const time = page.getByTestId('versions-time');
  const before = await time.textContent();
  await page.getByTestId('version-opening').click();
  await expect(time).not.toHaveText(before ?? '');
  await page.getByTestId('version-opening').click();
  await expect(time).toHaveText(before ?? '');
  await page.getByLabel('Einstieg im Bild').fill('Mein eigener Einstieg');
  await page.getByLabel('Caption für TikTok').fill('Nur für TikTok #neu');

  // Abspielen läuft auch mit umgestelltem Anfang
  await page.getByTestId('versions-play').click();
  await expect(time).toContainText(/^0:0[2-9]\./, { timeout: 15_000 });
  await page.getByTestId('versions-play').click();

  // Änderungen überleben den Weg zurück; ein neuer Schnitt macht gemerkte Stellen ungültig
  await page.getByTestId('versions-back').click();
  await page.getByTestId('clip-3').click({ position: { x: 20, y: 20 } });
  await page.getByTestId('tool-delete').click();
  await page.getByTestId('export').click();
  await expect(page.getByText('Dein Schnitt hat sich geändert')).toBeVisible();
  await page.getByTestId('versions-back').click();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await page.getByTestId('tool-versions').click();
  await page.getByRole('tab', { name: 'TikTok' }).click();
  await expect(page.getByLabel('Einstieg im Bild')).toHaveValue('Mein eigener Einstieg');

  await page.getByTestId('versions-export').click();
  await expect(page.getByText('4 Fassungen sind fertig')).toBeVisible({ timeout: 200_000 });
  const src = () => page.locator('video[controls]').getAttribute('src');
  const first = await src();
  await page.getByRole('tab', { name: 'TikTok' }).click();
  expect(await src()).not.toBe(first);
  await page.screenshot({ path: test.info().outputPath('3-fertig.png') });

  await page.getByTestId('to-publish').click();
  await expect(page.getByLabel('Caption für TikTok')).toHaveValue('Nur für TikTok #neu');
  await page.getByRole('tab', { name: 'TikTok' }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: test.info().outputPath('4-posten.png'), fullPage: true });

  // Beide Einstiege gehen als Testreel raus, danach steht der Test in den Insights
  await expect(page.getByRole('switch', { name: 'Hook-Test starten' })).toBeChecked();
  await page.getByTestId('hook-test-on').scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('5-hook-test.png') });
  await page.getByTestId('post-all').click();
  await page.getByTestId('to-hook-test').click();
  await expect(page.getByTestId('hook-test-result')).toContainText('Läuft noch');
  await expect(page.getByTestId('hook-test-B')).toContainText('Diesen Fehler machen fast alle');
});

test('Insights nennen den Gewinner eines Hook-Tests', async ({ page }) => {
  await startDemo(page);
  await page.getByRole('tab', { name: 'Insights' }).click();
  await page.getByTestId('hook-tests').getByText('Einstieg B gewinnt').click();
  await expect(page.getByTestId('hook-test-result')).toHaveText('Einstieg B gewinnt.');
  await expect(page.getByTestId('hook-test-B')).toContainText('31 %');
  await expect(page.getByTestId('insight-instagram-a')).toBeVisible();
  await expect(page.getByText('Aufrufe auf 3 Plattformen')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('6-ergebnis.png') });
});
