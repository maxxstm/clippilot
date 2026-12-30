import { expect, test, type Page } from '@playwright/test';

/** Demo-Modus (D-083). Läuft ohne lokalen Stack: Das echte Konto ist nachgestellt und fast leer. */
const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const BRAND = '22222222-2222-4222-8222-222222222222';

async function openProfile(page: Page) {
  /** Alles, was beim Server ankommt; im Demo-Modus darf das nur Anmeldung und Erinnerungen sein */
  const calls: string[] = [];
  await page.addInitScript(
    ({ key, user }) => {
      const session = {
        access_token: 'test',
        refresh_token: 'test',
        token_type: 'bearer',
        expires_in: 86_400,
        expires_at: Math.floor(Date.now() / 1000) + 86_400,
        user: { id: user, aud: 'authenticated', email: 'test@example.com', app_metadata: {}, user_metadata: {} },
      };
      localStorage.setItem(key, JSON.stringify(session));
    },
    { key: `sb-${new URL(SUPABASE).hostname.split('.')[0]}-auth-token`, user: USER },
  );
  await page.route(`${SUPABASE}/**`, (route) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const table = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    calls.push(table);
    const rows: Record<string, unknown> = {
      profiles: [
        { user_id: USER, active_brand_id: BRAND, onboarding_completed_at: '2026-01-01T00:00:00Z', plan: 'free' },
      ],
      brands: [{ id: BRAND, user_id: USER, name: 'Mein echtes Profil', niche: 'Echt', is_demo: false }],
    };
    return route.fulfill({ status: 200, headers, json: rows[table] ?? [] });
  });
  await page.goto('/settings');
  await expect(page.getByText('Mein echtes Profil').first()).toBeVisible();
  return calls;
}
const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click();
const onlyDevice = (calls: string[]) =>
  calls.filter((c) => !['notification_settings', 'format_templates', 'user'].includes(c));

test('Demo füllt alle Bereiche und lässt den Server in Ruhe', async ({ page }) => {
  const calls = await openProfile(page);
  const toggle = page.getByRole('switch', { name: 'App mit Beispieldaten ansehen' });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(page.getByText('KI für Gründer').first()).toBeVisible();
  await expect(page.getByText('Mein echtes Profil')).toHaveCount(0);
  calls.length = 0;

  await tab(page, 'Heute');
  await expect(page.getByTestId('idea-text')).toContainText('Feierabend');
  await tab(page, 'Planer');
  await expect(page.getByText('Vom Rohclip zum fertigen Reel in 10 Minuten').first()).toBeVisible();
  await tab(page, 'Insights');
  await expect(page.getByTestId('insight-tile').first()).toBeVisible();
  expect(await page.getByTestId('insight-tile').count()).toBeGreaterThanOrEqual(8);
  await page.getByTestId('insight-tile').filter({ hasText: 'Fertige Tabelle' }).click();
  await expect(page.getByTestId('insight-winner')).toContainText('TikTok');
  await expect(page.getByTestId('insight-youtube')).toContainText('23.600');
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByTestId('insight-winner')).toHaveCount(0);

  // Neu laden: die Demo bleibt an
  await page.goto('/editor');
  await expect(page.getByTestId('project-tile')).toHaveCount(11);
  await page.getByTestId('project-tile').first().click();
  // Die Clips kommen mit, das Studio fragt also nicht nach Dateien
  await expect(page.getByText('0:10.0').first()).toBeVisible();
  expect(onlyDevice(calls)).toEqual([]);
});

test('Posten geht nur zum Schein, Verbinden erst ohne Demo, Ausschalten bringt die echten Daten', async ({ page }) => {
  const calls = await openProfile(page);
  await page.getByTestId('demo-toggle').click();
  await expect(page.getByText('KI für Gründer').first()).toBeVisible();
  calls.length = 0;

  await page.goto('/post/demo-project-abend');
  await page.getByTestId('publish-youtube').getByRole('switch').click();
  await page.getByTestId('publish-instagram').getByRole('switch').click();
  await page.getByTestId('post-all').click();
  await expect(page.getByTestId('publish-youtube')).toContainText('Veröffentlicht');
  await expect(page.getByTestId('publish-instagram')).toContainText('Veröffentlicht');
  expect(onlyDevice(calls)).toEqual([]);

  await page.goto('/connect/instagram');
  await expect(page.getByText('Der Demo-Modus ist an')).toBeVisible();
  await page.getByTestId('demo-off').click();
  await expect(page.getByText('Der Demo-Modus ist an')).toHaveCount(0);
  await page.goto('/settings');
  await expect(page.getByText('Mein echtes Profil').first()).toBeVisible();
  await expect(page.getByText('KI für Gründer')).toHaveCount(0);
  await expect(page.getByTestId('demo-toggle')).not.toBeChecked();
});

test('Nische bekommt ein Symbol oder ein eigenes Bild', async ({ page }) => {
  await openProfile(page);
  await page.getByTestId('demo-toggle').click();
  await expect(page.getByText('KI für Gründer').first()).toBeVisible();

  await page.getByTestId('brand-look').click();
  await page.getByTestId('brand-icon-bulb').click();
  await expect(page.getByTestId('brand-look-sheet')).toHaveCount(0);
  await page.getByTestId('brand-look').click();
  await expect(page.getByTestId('brand-icon-bulb')).toHaveAttribute('aria-pressed', 'true');

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Eigenes Bild hochladen' }).click();
  await (await chooser).setFiles('public/icons/icon-192.png');
  await expect(page.getByTestId('brand-image')).toBeVisible();

  await page.getByTestId('brand-look').click();
  await page.getByTestId('brand-account-instagram').click();
  await expect(page.getByText('Für dieses Konto gibt es kein Profilbild.')).toBeVisible();
});

test('Main-Account: sichtbar, umstellbar und nach dem Trennen neu gefragt', async ({ page }) => {
  await openProfile(page);
  await page.getByTestId('demo-toggle').click();
  await expect(page.getByText('KI für Gründer').first()).toBeVisible();
  await page.getByTestId('menu-connections').click();
  await expect(page.getByTestId('connect-instagram')).toContainText('Main-Account');

  await page.getByTestId('connect-youtube').click();
  await page.getByTestId('set-main').click();
  await expect(page.getByText('Das ist dein Main-Account.')).toBeVisible();
  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(page.getByTestId('connect-youtube')).toContainText('Main-Account');

  await page.getByTestId('connect-youtube').click();
  await page.getByRole('button', { name: 'Trennen' }).first().click();
  await page.getByRole('button', { name: 'Trennen' }).last().click();
  // Die Demo-Datenbank hat keinen Fremdschlüssel: das Konto ist weg, die Wahl zeigt ins Leere
  await expect(page.getByTestId('connect-youtube')).not.toContainText('Main-Account');
});

test('Trends und Vorbild-Creator: sortieren, Hashtags, Vorschlag merken', async ({ page }) => {
  await openProfile(page);
  await page.getByRole('switch', { name: 'App mit Beispieldaten ansehen' }).click();
  await page.getByTestId('menu-trends').click();
  await expect(page.getByTestId('trend-search')).toContainText('ki tools');
  await expect(page.getByTestId('topic-1')).toContainText('#1');
  await page.getByTestId('topic-1').click();
  await expect(page.getByTestId('topic-viewer')).toContainText('Video 1 von 3');
  await page.getByRole('button', { name: 'Nächstes Video' }).click();
  await expect(page.getByTestId('topic-viewer')).toContainText('Video 2 von 3');
  await page.getByTestId('topic-viewer').getByRole('button', { name: 'Video schließen' }).click();
  await page.getByRole('tab', { name: 'Likes' }).click();
  await expect(page.getByTestId('trend-1')).toContainText('Ein Prompt');
  await page.getByRole('tab', { name: 'Hashtags und Sounds' }).click();
  await expect(page.getByTestId('trend-hashtags')).toContainText('#ki');
  await page.getByRole('button', { name: 'Vorbild-Creator verwalten' }).click();
  await page.getByRole('button', { name: '@demo-studio als Vorbild merken' }).click();
  await expect(page.getByRole('button', { name: '@demo-studio entfernen' })).toBeVisible();
  await expect(page.getByRole('button', { name: '@demo-studio als Vorbild merken' })).toHaveCount(0);
});
