import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT } from './helpers';

/** Erinnerungen: Gerät anmelden, auswählen, Nachricht im Service Worker anzeigen, wieder abschalten. */
test.skip(!MAILPIT, 'Lokaler Supabase-Stack (Auth) nötig');

test('Erinnerungen einschalten und empfangen', async ({ page, request, context }) => {
  await context.grantPermissions(['notifications']);
  // Der echte Push-Dienst ist im Test nicht erreichbar: nur die Anmeldung dort ist nachgestellt
  await page.addInitScript(() => {
    const store = () => localStorage.getItem('test-push');
    const sub = () => ({
      endpoint: `https://fcm.googleapis.com/fcm/send/${store()}`,
      toJSON: () => ({ keys: { p256dh: 'A'.repeat(87), auth: 'B'.repeat(22) } }),
      unsubscribe: async () => (localStorage.removeItem('test-push'), true),
    });
    PushManager.prototype.getSubscription = async () => (store() ? sub() : null) as unknown as PushSubscription;
    PushManager.prototype.subscribe = async () => {
      localStorage.setItem('test-push', String(Date.now()));
      return sub() as unknown as PushSubscription;
    };
  });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('**/functions/v1/notify', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    const { action } = r.request().postDataJSON() as { action: string };
    return r.fulfill({ json: action === 'key' ? { key: 'B'.repeat(87) } : { sent: 1 }, headers: cors });
  });

  await loginWithCode(page, request, `e2e-push-${Date.now()}@example.com`);
  await completeOnboarding(page);
  await page.goto('/settings');
  await expect(page.getByTestId('menu-reminders')).toContainText('Auf diesem Gerät aus');
  await page.getByTestId('menu-reminders').click();
  await page.getByTestId('reminder-enable').click();
  await page.getByTestId('reminder-test').click();
  await expect(page.getByText('Die Probe ist unterwegs.')).toBeVisible();

  const saved = page.waitForResponse(
    (r) => r.url().includes('notification_settings') && r.request().method() === 'POST',
  );
  await page.getByTestId('reminder-evening').click();
  await page.getByLabel('Morgens um').fill('07:15');
  expect((await saved).ok()).toBe(true);
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByTestId('reminder-evening')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('reminder-ideas')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('Morgens um')).toHaveValue('07:15');

  // Echter Service Worker, Nachricht so, wie der Push-Dienst sie zustellt
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const shown = await worker.evaluate(
    async (payload) => {
      type Scope = { registration: ServiceWorkerRegistration; dispatchEvent(e: Event): boolean };
      const scope = globalThis as unknown as Scope;
      return new Promise<[string, NotificationOptions | undefined]>((done) => {
        scope.registration.showNotification = async (title, options) => done([title, options]);
        const Push = (globalThis as unknown as { PushEvent: new (t: string, i: { data: string }) => Event }).PushEvent;
        scope.dispatchEvent(new Push('push', { data: payload }));
      });
    },
    JSON.stringify({ title: 'Deine 3 Ideen für heute sind da', body: 'Hook', url: 'plan', tag: 'x' }),
  );
  expect(shown).toMatchObject(['Deine 3 Ideen für heute sind da', { body: 'Hook', tag: 'x', data: { url: 'plan' } }]);

  await page.getByTestId('reminder-disable').click();
  await expect(page.getByTestId('reminder-enable')).toBeVisible();
});
