/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT } from './helpers';

/** Kompletter Ablauf: Clips wählen → trimmen → Untertitel → Video im Browser rendern → Posten (Teilen) → Post-Log. */
test.skip(!MAILPIT, 'Lokaler Supabase-Stack (Auth, Storage) nötig');
test.setTimeout(240_000);

const fixture = (name: string) => path.join(__dirname, 'fixtures', name);

test('Video schneiden, rendern und als gepostet eintragen', async ({ page, request }) => {
  await loginWithCode(page, request, `e2e-editor-${Date.now()}@example.com`);
  await completeOnboarding(page);

  await page.getByRole('tab', { name: 'Studio' }).click();
  await page.getByTestId('new-video').click();
  await page.getByLabel('Titel').fill('Mein erstes Video');

  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('add-clips').click();
  await (await chooser).setFiles([fixture('landscape.mp4'), fixture('portrait.mp4')]);
  await expect(page.getByTestId('clip-0')).toContainText('landscape.mp4');
  await expect(page.getByTestId('clip-1')).toContainText('portrait.mp4');

  // Ersten Clip vorne um 1 s kürzen, Reihenfolge tauschen
  const startPlus = page.getByTestId('clip-0').getByRole('button', { name: 'Start später' });
  await startPlus.click();
  await startPlus.click();
  await expect(page.getByTestId('clip-0')).toContainText('Länge 0:03.0');
  await page
    .getByTestId('clip-1')
    .getByRole('button', { name: /Nach oben/ })
    .click();
  await expect(page.getByTestId('clip-0')).toContainText('portrait.mp4');
  await expect(page.getByText('Gesamt 0:06.0')).toBeVisible();

  await page.getByRole('button', { name: /Zeile hinzufügen/ }).click();
  await page.getByLabel('Text der Zeile 1').fill('Hallo aus ClipPilot');
  await page.getByLabel('Caption').fill('Mein erstes Reel #test');

  await page.getByTestId('render').click();
  await expect(page.getByText('Fertig! Dein Video ist bereit.')).toBeVisible({ timeout: 180_000 });

  // Fertiges Video prüfen (Format, Dauer, Spuren)
  const src = await page.locator('video').getAttribute('src');
  expect(src).toBeTruthy();
  const bytes = await (await request.get(src as string)).body();
  const out = test.info().outputPath('render.mp4');
  writeFileSync(out, bytes);
  try {
    const probe = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', out]).toString(),
    ) as {
      streams: { codec_type: string; codec_name: string; width?: number; height?: number }[];
      format: { duration: string };
    };
    const video = probe.streams.find((s) => s.codec_type === 'video');
    const audio = probe.streams.find((s) => s.codec_type === 'audio');
    expect(video).toMatchObject({ codec_name: 'h264', width: 1080, height: 1920 });
    expect(audio?.codec_name).toBe('aac');
    expect(Number(probe.format.duration)).toBeGreaterThan(5.5);
    expect(Number(probe.format.duration)).toBeLessThan(6.6);
  } catch (err) {
    if ((err as { code?: string }).code !== 'ENOENT') throw err; // ohne ffprobe nur Download prüfen
    expect(bytes.length).toBeGreaterThan(10_000);
  }

  await page.getByTestId('to-publish').click();
  await expect(page.getByTestId('publish-instagram')).toContainText('Instagram im Profil verbinden');
  await page.getByTestId('publish-tiktok').getByRole('button', { name: 'Als gepostet markieren' }).click();
  await expect(page.getByTestId('publish-tiktok')).toContainText('Im Post-Log eingetragen');

  await page.goto('/publish');
  await expect(page.getByTestId('post-log-entry').first()).toContainText('TikTok');
  await expect(page.getByTestId('post-log-entry').first()).toContainText('Veröffentlicht');
  await expect(page.getByText('Mein erstes Video').first()).toBeVisible();
});

test('Profil: Nischen, Konten, Formate und Vorbild-Reels', async ({ page, request }) => {
  await loginWithCode(page, request, `e2e-settings-${Date.now()}@example.com`);
  await completeOnboarding(page);
  await page.goto('/settings');
  await expect(page.getByTestId('instagram-card')).toContainText('Nicht verbunden');
  await expect(page.getByText('TikTok und YouTube', { exact: true })).toBeVisible();
  await expect(page.getByTestId('brand-switcher')).toContainText('Fitness für Berufstätige');

  // Konten der Nische (inkl. Snapchat) speichern
  const accounts = page.getByTestId('niche-accounts');
  await accounts.getByLabel('Instagram', { exact: true }).fill('@max.fit');
  await accounts.getByLabel('Snapchat', { exact: true }).fill('maxsnap');
  await accounts.getByRole('button', { name: 'Konten speichern' }).click();
  await expect(accounts).toContainText('Konten gespeichert.');

  // Format anlegen
  const formats = page.getByTestId('niche-formats');
  await formats.getByRole('button', { name: 'Format hinzufügen' }).click();
  await page.getByLabel('Name des Formats').fill('Mythos-Montag');
  await page.getByLabel('Fester Einstieg').fill('Stimmt das wirklich?');
  await page.getByLabel('Anzahl Parts').fill('5');
  await page.getByTestId('format-form').getByRole('button', { name: 'Speichern' }).click();
  await expect(formats).toContainText('Als Nächstes Part 1 von 5');

  // Vorbild-Reel: falscher Link wird abgelehnt, Reel-Link gespeichert
  const reels = page.getByTestId('niche-reels');
  await reels.getByLabel('Link zum Instagram-Reel').fill('https://www.instagram.com/explore/tags/fitness/');
  await reels.getByRole('button', { name: 'Reel hinzufügen' }).click();
  await expect(reels).toContainText('Bitte einen Link zu einem Instagram-Reel einfügen.');
  await reels.getByLabel('Link zum Instagram-Reel').fill('https://www.instagram.com/reel/C9abc123/');
  await reels.getByRole('button', { name: 'Reel hinzufügen' }).click();
  await expect(reels).toContainText('instagram.com/reel/C9abc123/');

  // Nach dem Neuladen ist alles noch da
  await page.reload();
  await expect(page.getByTestId('niche-accounts').getByLabel('Instagram', { exact: true })).toHaveValue('max.fit');
});
