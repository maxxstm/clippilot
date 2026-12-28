import { expect, test, type Page } from '@playwright/test';

/** Kamera mit Teleprompter im Studio. Läuft ohne lokalen Stack: Demo-Modus und die Test-Kamera von Chromium. */
const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';

test.use({
  permissions: ['camera', 'microphone'],
  launchOptions: {
    executablePath: process.env.PW_EXECUTABLE,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

export async function openDemo(page: Page) {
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
      localStorage.setItem('clippilot.demo', 'on');
    },
    { key: `sb-${new URL(SUPABASE).hostname.split('.')[0]}-auth-token`, user: USER },
  );
  await page.route(`${SUPABASE}/**`, (route) =>
    route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      json: [],
    }),
  );
}

test('Mit Teleprompter filmen: die Aufnahme landet als Clip im Studio', async ({ page }) => {
  await openDemo(page);
  await page.goto('/editor');
  await page.getByTestId('new-video').click();
  await page.getByTestId('record').click();
  await expect(page.getByTestId('camera')).toBeVisible();

  // Ohne Idee gibt man den Text selbst ein
  // Ohne Text weist die Kamera selbst darauf hin
  await page.getByTestId('camera-add-script').click();
  await page.getByRole('textbox', { name: 'Teleprompter-Text' }).fill('Heute zeige ich dir drei Dinge. '.repeat(20));
  await page.getByTestId('script-done').click();
  await expect(page.getByTestId('prompter')).toContainText('drei Dinge');

  await page.getByTestId('shutter').click();
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByTestId('camera-time')).toContainText('0:02', { timeout: 15_000 });
  // Der Text läuft während der Aufnahme mit
  expect(await page.getByTestId('prompter').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.getByTestId('shutter').click();

  await page.getByTestId('camera-done').click();
  await expect(page.getByTestId('camera')).toHaveCount(0);
  await expect(page.getByTestId('clip-0')).toBeVisible();
  await expect(page.getByTestId('studio-time')).toContainText(/\/ 0:0[234]\./);
  // Die Datei ist spulbar und läuft in der Vorschau
  await page.getByTestId('play').click();
  await expect(page.getByTestId('studio-time')).toContainText(/^0:01\./, { timeout: 15_000 });
});

test('Captions je Plattform und andere Hooks aus der KI-Hilfe', async ({ page }) => {
  await openDemo(page);
  await page.goto('/post/demo-project-abend');
  await page.getByTestId('adapt-captions').click();
  const youtube = page.getByRole('textbox', { name: 'Caption für YouTube' });
  await expect(youtube).toHaveValue(/#shorts/);
  await youtube.fill('Nur für YouTube');

  await page.goto('/idea/demo-idea-1');
  await page.getByTestId('more-hooks').click();
  await page.getByRole('button', { name: 'Erst das Ergebnis, dann der Trick.' }).click();
  await expect(page.getByTestId('hook-variants')).toHaveCount(0);
  await expect(page.getByText('„Erst das Ergebnis, dann der Trick.“')).toBeVisible();
});

test('Titelbild wählen und zu viele Hashtags kürzen', async ({ page }) => {
  await openDemo(page);
  await page.goto('/post/demo-project-abend');
  const frames = page.getByTestId('cover-picker').getByRole('radio');
  await expect(frames).toHaveCount(6);
  await expect(frames.first()).toBeChecked();
  await frames.nth(2).click();
  await expect(frames.nth(2)).toBeChecked();

  const caption = page.getByRole('textbox', { name: 'Caption', exact: true });
  await caption.fill('Hallo #a #b #c #d #e #f #g');
  await expect(page.getByTestId('hashtag-limit')).toContainText('7');
  await page.getByTestId('shorten-hashtags').click();
  await expect(caption).toHaveValue('Hallo #a #b #c #d #e');
  await expect(page.getByTestId('hashtag-limit')).toHaveCount(0);
});
