import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT } from './helpers';

/**
 * Zwei Instagram-Konten, zwei Nischen (D-072): zuordnen in echter Datenbank, posten auf dem richtigen Konto.
 * E2E_SERVICE_KEY ist der lokale Secret Key aus `supabase status`; verbundene Konten darf nur der Server anlegen.
 */
const SERVICE_KEY = process.env.E2E_SERVICE_KEY;
const API = process.env.E2E_API_URL ?? 'http://127.0.0.1:54321';
test.skip(!MAILPIT || !SERVICE_KEY, 'Lokaler Stack und E2E_SERVICE_KEY nötig');

test('Konten einer Nische zuordnen und mit dem richtigen posten', async ({ page, request }) => {
  const email = `e2e-accounts-${Date.now()}@example.com`;
  await loginWithCode(page, request, email);
  await completeOnboarding(page);

  const headers = { apikey: SERVICE_KEY as string, Prefer: 'return=representation' };
  const insert = async (table: string, data: object) => {
    const res = await request.post(`${API}/rest/v1/${table}`, { headers, data });
    expect(res.ok(), await res.text()).toBe(true);
    return (await res.json()) as { id: string }[];
  };
  const { users } = await (await request.get(`${API}/auth/v1/admin/users?per_page=1000`, { headers })).json();
  const user_id = users.find((u: { email: string }) => u.email === email).id as string;
  const [first] = await (await request.get(`${API}/rest/v1/brands?user_id=eq.${user_id}`, { headers })).json();
  await request.patch(`${API}/rest/v1/brands?id=eq.${first.id}`, { headers, data: { name: 'Geld DE' } });
  await insert('brands', { user_id, name: 'Money EN', niche: 'Prices', language: 'en' });
  const account = (display_name: string) => ({
    user_id,
    platform: 'instagram',
    provider: 'instagram_unified',
    external_profile_id: display_name,
    display_name,
  });
  const [a] = await insert('social_accounts', account('geld.de'));
  const [b] = await insert('social_accounts', account('money.en'));
  const [project] = await insert('projects', {
    user_id,
    brand_id: first.id,
    title: 'Popcorn',
    status: 'ready',
    output_path: `${user_id}/x.mp4`,
  });

  const calls: Record<string, unknown>[] = [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('**/functions/v1/publish-post', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    calls.push(r.request().postDataJSON());
    return r.fulfill({ json: { postId: 'x', status: 'published' }, headers: cors });
  });

  // Ohne Zuordnung wird nicht geraten
  await page.goto(`/post/${project?.id}`);
  await expect(page.getByTestId('assign-instagram')).toContainText('noch kein Konto festgelegt');
  await expect(page.getByTestId('post-all')).toHaveCount(0);
  await page.getByTestId('assign-instagram').click();

  const row = (name: string) => page.getByRole('button', { name: new RegExp(`Instagram, ${name}`) });
  const sheet = page.getByTestId('account-sheet');
  const assign = async (name: string, niche: string) => {
    await row(name).click();
    await sheet.getByRole('radio', { name: niche }).click();
    await expect(sheet.getByRole('radio', { name: niche })).toHaveAttribute('aria-checked', 'true');
    await sheet.getByRole('button', { name: 'Fertig' }).click();
    await expect(row(name)).toContainText(niche);
  };
  await expect(row('geld.de')).toContainText('noch keiner Nische zugeordnet');
  await assign('geld.de', 'Geld DE');
  await assign('money.en', 'Money EN');

  await page.goto(`/post/${project?.id}`);
  await expect(page.getByTestId('publish-instagram')).toContainText('geld.de');
  await page.getByTestId('ai-generated').click();
  await page.getByTestId('post-all').click();
  await expect(page.getByTestId('publish-instagram')).toContainText('Veröffentlicht');
  expect(calls).toEqual([
    expect.objectContaining({ action: 'create', platform: 'instagram', accountId: a?.id, aiGenerated: true }),
  ]);

  // Dieselbe Nische bekommt das andere Konto: das bisherige wird frei
  await page.goto('/connections');
  await assign('money.en', 'Geld DE');
  await expect(row('geld.de')).toContainText('noch keiner Nische zugeordnet');
  await page.goto(`/post/${project?.id}`);
  await expect(page.getByTestId('publish-instagram')).toContainText('money.en');
  expect(b?.id).not.toBe(a?.id);
});
