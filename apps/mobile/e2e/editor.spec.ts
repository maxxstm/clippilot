/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT } from './helpers';

/** Kompletter Ablauf im Studio: Clips, Teilen, Griffe, Tempo, Text, Untertitel, Export, Posten, Verlauf. */
test.skip(!MAILPIT, 'Lokaler Supabase-Stack (Auth, Storage) nötig');
test.setTimeout(240_000);

const fixture = (name: string) => path.join(__dirname, 'fixtures', name);

test('Video schneiden, rendern und als gepostet eintragen', async ({ page, request }) => {
  await loginWithCode(page, request, `e2e-editor-${Date.now()}@example.com`);
  await completeOnboarding(page);

  await page.getByRole('tab', { name: 'Studio' }).click();
  await page.getByTestId('new-video').click();

  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('add-clips').click();
  await (await chooser).setFiles([fixture('landscape.mp4'), fixture('portrait.mp4')]);
  await expect(page.getByTestId('clip-1')).toBeVisible();
  const time = page.getByTestId('studio-time');
  await expect(time).toContainText('/ 0:07.0');

  // Titel und Caption
  await page.getByTestId('studio-title').click();
  await page.getByLabel('Titel', { exact: true }).fill('Mein erstes Video');
  await page.getByLabel('Caption', { exact: true }).fill('Mein erstes Reel #test');
  await page.getByTestId('details-done').click();

  // Abspielen läuft wirklich
  await page.getByTestId('play').click();
  await expect(time).toContainText(/^0:01\./, { timeout: 15_000 });
  await page.getByTestId('play').click();

  // Teilen unter dem Abspielkopf, vordere Hälfte löschen, rückgängig, wiederholen
  await page.getByTestId('tool-split').click();
  await expect(page.getByTestId('clip-2')).toBeVisible();
  await page.getByTestId('clip-1').click({ position: { x: 20, y: 20 } });
  await page.getByTestId('tool-delete').click();
  await expect(page.getByTestId('clip-2')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByTestId('clip-2')).toBeVisible();
  await expect(time).toContainText('/ 0:07.0');

  // Letzten Clip mit dem Griff kürzen und doppelt so schnell machen
  await page.getByTestId('clip-2').click({ position: { x: 20, y: 20 } });
  const grip = await page.getByTestId('handle-end').boundingBox();
  if (!grip) throw new Error('Griff fehlt');
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 - 44, grip.y + grip.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(time).toContainText('/ 0:06.0');
  await page.getByTestId('tool-speed').click();
  await page.getByRole('radio', { name: '2×' }).click();
  await expect(time).toContainText('/ 0:05.0');
  await page.getByTestId('panel-done').click();
  await page.getByTestId('tool-back').click();

  // Weitere Clips sind jederzeit erreichbar, egal wo die Zeitleiste steht
  await page.getByTestId('add-clips-inline').click();
  await expect(page.getByTestId('add-sheet')).toBeVisible();
  await page.getByRole('button', { name: 'Schließen' }).last().click();

  // Text und Untertitel
  await page.getByTestId('tool-text').click();
  await page.getByLabel('Text im Bild').fill('Hallo aus ClipPilot');
  await page.getByRole('radio', { name: 'Magenta' }).click();
  await page.getByTestId('panel-done').click();
  await expect(page.getByTestId('track-text')).toContainText('Hallo aus ClipPilot');
  await page.getByTestId('tool-back').click();
  await page.getByTestId('tool-captions').click();
  await page.getByTestId('add-caption').click();
  await page.getByLabel('Text der Zeile 1').fill('Erste Zeile');
  await page.getByTestId('panel-done').click();
  await expect(page.getByTestId('track-caption')).toContainText('Erste Zeile');

  // Neu geladen ist alles noch da, auch die Dateien
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByTestId('clip-2')).toBeVisible();
  await expect(page.getByTestId('track-text')).toContainText('Hallo aus ClipPilot');
  await expect(page.getByText('Einige Dateien liegen nicht mehr')).toHaveCount(0);

  await page.getByTestId('export').click();
  await expect(page.getByText('Fertig! Dein Video ist bereit.')).toBeVisible({ timeout: 180_000 });

  // Fertiges Video prüfen (Format, Dauer, Spuren)
  const video = page.locator('video[controls]');
  const base64 = await video.evaluate(async (el: HTMLVideoElement) => {
    const blob = await (await fetch(el.src)).blob();
    return new Promise<string>((done) => {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result).split(',')[1] ?? '');
      reader.readAsDataURL(blob);
    });
  });
  const bytes = Buffer.from(base64, 'base64');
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
    expect(Number(probe.format.duration)).toBeGreaterThan(4.7);
    expect(Number(probe.format.duration)).toBeLessThan(5.4);
  } catch (err) {
    if ((err as { code?: string }).code !== 'ENOENT') throw err; // ohne ffprobe nur Download prüfen
    expect(bytes.length).toBeGreaterThan(10_000);
  }

  await page.getByTestId('to-publish').click();
  await expect(page.getByTestId('publish-connect')).toBeVisible();
  await page.getByTestId('publish-tiktok').getByRole('button', { name: 'Als gepostet markieren' }).click();
  await expect(page.getByTestId('publish-tiktok')).toContainText('In Insights eingetragen');

  // Mit verbundenen Konten: ein Tipp postet überall (Plattformen simuliert)
  const postUrl = page.url();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('**/rest/v1/social_accounts*', (r) =>
    r.fulfill({
      json: ['instagram', 'youtube'].map((platform) => ({ id: platform, platform, status: 'connected' })),
      headers: cors,
    }),
  );
  const posted: string[] = [];
  await page.route('**/functions/v1/publish-post', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    const { platform } = r.request().postDataJSON() as { platform: string };
    posted.push(platform);
    const ok = { postId: 'x', status: 'published', permalink: `https://${platform}.test/1` };
    const failed = { postId: 'y', status: 'failed', message: 'Tageslimit erreicht' };
    return r.fulfill({ json: platform === 'youtube' ? failed : ok, headers: cors });
  });
  await page.goto(postUrl);
  await page.getByTestId('post-all').click();
  await expect(page.getByTestId('publish-instagram')).toContainText('Beitrag ansehen');
  await expect(page.getByTestId('publish-youtube')).toContainText('Tageslimit erreicht');
  expect(posted.sort()).toEqual(['instagram', 'youtube']);

  // Alte Adresse führt zu Insights; dort hat das Video eine Kachel (D-078)
  await page.goto('/publish');
  await expect(page).toHaveURL(/\/insights$/);
  await expect(page.getByTestId('insight-tile')).toHaveCount(1);
  await expect(page.getByTestId('insight-tile')).toContainText('Mein erstes Video');
  await page.getByTestId('insight-tile').click();
  await expect(page.getByTestId('insight-tiktok')).toContainText('Verbinde TikTok');
});

test('Profil: Übersicht mit Unterseiten für Konten, Formate und Vorbilder', async ({ page, request }) => {
  await loginWithCode(page, request, `e2e-settings-${Date.now()}@example.com`);
  await completeOnboarding(page);
  await page.goto('/settings');
  await expect(page.getByTestId('brand-switcher')).toContainText('Fitness für Berufstätige');

  // Verbindungen auf eigener Seite
  await page.getByTestId('menu-connections').click();
  await expect(page.getByTestId('connect-instagram')).toContainText('Verbinden');
  await expect(page.getByTestId('connect-tiktok')).toContainText('Verbinden');
  await expect(page.getByTestId('connect-youtube')).toContainText('Verbinden');
  await page.goBack();

  // Konten der Nische (inkl. Snapchat)
  await page.getByTestId('menu-accounts').click();
  const accounts = page.getByTestId('niche-accounts');
  await accounts.getByLabel('Instagram', { exact: true }).fill('@max.fit');
  await accounts.getByLabel('Snapchat', { exact: true }).fill('maxsnap');
  await accounts.getByRole('button', { name: 'Konten speichern' }).click();
  await expect(accounts).toContainText('Konten gespeichert.');
  await page.goBack();
  await expect(page.getByTestId('menu-accounts')).toContainText('@max.fit');

  // Format anlegen
  await page.getByTestId('menu-formats').click();
  const formats = page.getByTestId('niche-formats');
  await formats.getByRole('button', { name: 'Format hinzufügen' }).click();
  await page.getByLabel('Name des Formats').fill('Mythos-Montag');
  await page.getByLabel('Fester Einstieg').fill('Stimmt das wirklich?');
  await page.getByLabel('Anzahl Parts').fill('5');
  await page.getByTestId('format-form').getByRole('button', { name: 'Speichern' }).click();
  await expect(formats).toContainText('Als Nächstes Part 1 von 5');
  await page.goBack();
  await expect(page.getByTestId('menu-formats')).toContainText('1 aktives Format');

  // Vorbild-Creator: Hashtag-Seite abgelehnt, @creator und Reel-Link gespeichert
  await page.getByTestId('menu-reels').click();
  const reels = page.getByTestId('niche-reels');
  await reels.getByLabel('Creator oder Reel').fill('https://www.instagram.com/explore/tags/fitness/');
  await reels.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(reels).toContainText('Bitte @creator');
  await reels.getByLabel('Creator oder Reel').fill('@anna.fit');
  await reels.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(reels).toContainText('instagram.com/anna.fit/');
});
