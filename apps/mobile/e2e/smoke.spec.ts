import { expect, test } from '@playwright/test';

test('Login-Seite lädt auf Deutsch', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Willkommen bei ClipPilot' })).toBeVisible();
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Login-Link senden' })).toBeVisible();
});

test('ungültige E-Mail zeigt Fehlermeldung', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('E-Mail-Adresse').fill('kein-mail');
  await page.getByRole('button', { name: 'Login-Link senden' }).click();
  await expect(page.getByText('Bitte gib eine gültige E-Mail-Adresse ein.')).toBeVisible();
});

test('PWA-Manifest ist erreichbar und verlinkt', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest\.webmanifest$/);
  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.lang).toBe('de');
  expect(manifest.display).toBe('standalone');
});
