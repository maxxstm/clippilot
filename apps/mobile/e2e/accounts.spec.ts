import { expect, test } from '@playwright/test';

import { completeOnboarding, loginWithCode, MAILPIT } from './helpers';

/**
 * Zwei Instagram-Konten, zwei Sprachen (D-072): festlegen in echter Datenbank, posten auf dem richtigen Konto.
 * E2E_SERVICE_KEY ist der lokale Secret Key aus `supabase status`; verbundene Konten darf nur der Server anlegen.
 */
const SERVICE_KEY = process.env.E2E_SERVICE_KEY;
const API = process.env.E2E_API_URL ?? 'http://127.0.0.1:54321';
test.skip(!MAILPIT || !SERVICE_KEY, 'Lokaler Stack und E2E_SERVICE_KEY nötig');

test('Sprache je Konto festlegen und mit dem richtigen posten', async ({ page, request }) => {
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

  // Ohne Sprache wird nicht geraten
  await page.goto(`/post/${project?.id}`);
  const post = page.getByTestId('publish-instagram');
  await expect(post).toContainText('Wähle das Konto für dieses Video');
  await expect(page.getByTestId('post-all')).toBeDisabled();

  await page.goto('/connections');
  const row = (name: string) => page.getByRole('button', { name: new RegExp(`Instagram, ${name}`) });
  const sheet = page.getByTestId('account-sheet');
  const speak = async (name: string, language: string) => {
    await row(name).click();
    await expect(sheet.getByText('Für welche Sprache postet dieses Konto?')).toBeVisible();
    await sheet.getByTestId('account-language').click();
    await sheet.getByRole('radio', { name: language }).click();
    await expect(sheet.getByTestId('account-language')).toContainText(language);
    await sheet.getByRole('button', { name: 'Fertig' }).click();
    await expect(row(name)).toContainText(language);
  };
  await expect(row('geld.de')).toContainText('noch keine Sprache gewählt');
  await speak('geld.de', 'Deutsch');
  await speak('money.en', 'Englisch');

  // Das Video der deutschen Nische geht von selbst an das deutsche Konto
  await page.goto(`/post/${project?.id}`);
  await expect(post).toContainText('geld.de');
  await page.getByTestId('ai-generated').click();
  await page.getByTestId('post-all').click();
  await expect(post).toContainText('Veröffentlicht');
  expect(calls).toEqual([
    expect.objectContaining({ action: 'create', platform: 'instagram', accountId: a?.id, aiGenerated: true }),
  ]);

  // Zwei deutsche Konten: die App fragt, statt zu raten
  await page.goto('/connections');
  await speak('money.en', 'Deutsch');
  await page.goto(`/post/${project?.id}`);
  await expect(page.getByTestId('post-all')).toBeDisabled();
  await page.getByTestId('account-instagram').click();
  await post.getByRole('radio', { name: 'money.en' }).click();
  await page.getByTestId('post-all').click();
  await expect(post).toContainText('Veröffentlicht');
  expect(calls.at(-1)).toMatchObject({ accountId: b?.id });
});
