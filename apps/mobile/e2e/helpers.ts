import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const MAILPIT = process.env.E2E_MAILPIT_URL;

export async function latestMail(request: APIRequestContext, email: string): Promise<{ Text?: string; HTML?: string }> {
  for (let i = 0; i < 20; i++) {
    const list = await (await request.get(`${MAILPIT}/api/v1/search?query=to:${encodeURIComponent(email)}`)).json();
    const id = list.messages?.[0]?.ID;
    if (id) return (await request.get(`${MAILPIT}/api/v1/message/${id}`)).json();
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Keine E-Mail in Mailpit gefunden');
}

export async function latestCode(request: APIRequestContext, email: string): Promise<string> {
  const msg = await latestMail(request, email);
  const match = /\b(\d{6})\b/.exec(msg.Text ?? msg.HTML ?? '');
  if (!match?.[1]) throw new Error('Kein Code in der E-Mail');
  return match[1];
}

/** Die Zeitrechnung vor der Vorlage (D-106) */
export async function passTimeCheck(page: Page) {
  await page.getByLabel('Alter in Jahren').fill('22');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect(page.getByTestId('time-result')).toBeVisible();
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect(page.getByTestId('time-gain')).toBeVisible();
  await page.getByRole('button', { name: 'Zeit zurückholen' }).click();
  // Abo-Wahl (D-107): Solange nicht verkauft wird, geht es einfach weiter
  await expect(page.getByTestId('trial-offer')).toBeVisible();
  await page.getByTestId('trial-start').click();
}

/** Erstes Öffnen: Startanimation abwarten, Vorlage wählen (D-073), dann steht die Anmeldung da. */
export async function openLogin(page: Page, format = 'Individuell') {
  await page.goto('/');
  await passTimeCheck(page);
  await expect(page.getByRole('heading', { name: 'Was willst du starten?' })).toBeVisible();
  await page.getByRole('radio', { name: format }).click();
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible();
}

export async function loginWithCode(page: Page, request: APIRequestContext, email: string, format?: string) {
  await openLogin(page, format);
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByRole('button', { name: 'Login-Link senden' }).click();
  await expect(page.getByText('Schau in dein Postfach')).toBeVisible();
  await page.getByLabel('Code aus der E-Mail').fill(await latestCode(request, email));
  await page.getByRole('button', { name: 'Code bestätigen' }).click();
}

export async function completeOnboarding(page: Page, niche = 'Fitness für Berufstätige') {
  const next = () => page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByRole('heading', { name: 'Was willst du erreichen?' })).toBeVisible();
  await next();
  await page.getByLabel('In deinen Worten').fill(niche);
  await next();
  await page.getByRole('checkbox', { name: 'Angestellte' }).click();
  await next();
  // Feste Vorschläge oder KI-Vorschläge, je nachdem ob setup-assistant läuft
  await expect(page.getByRole('heading', { name: 'Was beschäftigt sie?' })).toBeVisible();
  await page.getByRole('checkbox').first().click();
  await next();
  await next();
  // Instagram, TikTok und YouTube sind vorausgewählt
  await page.getByRole('checkbox', { name: 'YouTube' }).click();
  await page.getByRole('radio', { name: '5× pro Woche' }).click();
  await page.getByRole('button', { name: 'Meine erste Idee erstellen' }).click();
  // Warten, bis die Nische gespeichert ist und der Heute-Tab steht
  await expect(page.getByRole('heading', { name: 'Wo und wie oft postest du?' })).toBeHidden();
  await expect(page.getByText('Heute', { exact: true }).first()).toBeVisible();
}

/**
 * Optional: Edge Functions laufen lokal per Deno statt im Edge-Runtime-Container.
 * E2E_FUNCTION_PORTS = "generate-daily-ideas:8101,create-custom-idea:8102" leitet Browser-Aufrufe dorthin um.
 */
export async function routeLocalFunctions(page: Page) {
  const map = Object.fromEntries(
    (process.env.E2E_FUNCTION_PORTS ?? '')
      .split(',')
      .filter(Boolean)
      .map((e) => e.split(':') as [string, string]),
  );
  if (!Object.keys(map).length) return;
  await page.route('**/functions/v1/**', async (route) => {
    const req = route.request();
    const name = new URL(req.url()).pathname.split('/').pop() ?? '';
    const port = map[name];
    if (!port) return route.continue();
    if (req.method() === 'OPTIONS')
      return route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      });
    // Hintergrund-Aufrufe (Bilder, Trends) können noch laufen, wenn der Test schon fertig ist
    const res = await route.fetch({ url: `http://127.0.0.1:${port}/` }).catch(() => null);
    if (!res) return route.abort().catch(() => undefined);
    return route.fulfill({ response: res, headers: { ...res.headers(), 'access-control-allow-origin': '*' } });
  });
}

const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const BRAND = '22222222-2222-4222-8222-222222222222';

/** Angemeldet mit Beispieldaten, ohne lokalen Stack */
export async function startDemo(page: Page) {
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
    const rows: Record<string, unknown> = {
      profiles: [
        { user_id: USER, active_brand_id: BRAND, onboarding_completed_at: '2026-01-01T00:00:00Z', plan: 'free' },
      ],
      brands: [{ id: BRAND, user_id: USER, name: 'Mein Profil', niche: 'Test', is_demo: false }],
    };
    return route.fulfill({ status: 200, headers, json: rows[table] ?? [] });
  });
  await page.goto('/settings');
  await page.getByTestId('demo-toggle').click();
  await expect(page.getByText('KI für Gründer').first()).toBeVisible();
}
