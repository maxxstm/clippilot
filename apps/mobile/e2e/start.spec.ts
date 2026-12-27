import { expect, test } from '@playwright/test';

const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const USER = '11111111-1111-4111-8111-111111111111';
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

// Ohne lokalen Stack, damit es auch in der CI läuft: Nach dem Anmelden darf keine andere Seite dazwischenkommen
test('nach dem Anmelden geht es für neue Nutzer ins Setup', async ({ page }) => {
  await page.addInitScript(
    ({ id, key }) => {
      localStorage.setItem('clippilot.paywall', '9999-12-31');
      localStorage.setItem(
        key,
        JSON.stringify({
          access_token: 'test',
          refresh_token: 'test',
          token_type: 'bearer',
          expires_in: 86400,
          expires_at: Math.floor(Date.now() / 1000) + 86400,
          user: { id, aud: 'authenticated', email: 'neu@example.com', app_metadata: {}, user_metadata: {} },
        }),
      );
    },
    { id: USER, key: `sb-${new URL(SUPABASE).hostname.split('.')[0]}-auth-token` },
  );
  await page.route(`${SUPABASE}/**`, (route) => {
    const profile = route.request().url().includes('/profiles');
    const rows = profile ? [{ user_id: USER, active_brand_id: null, onboarding_completed_at: null, plan: 'free' }] : [];
    const single = route.request().headers().accept?.includes('vnd.pgrst.object');
    return route.fulfill({ status: 200, headers, json: single ? (rows[0] ?? null) : rows });
  });
  await page.goto('/login');
  await expect(page).toHaveURL(/\/onboarding$/);
});
