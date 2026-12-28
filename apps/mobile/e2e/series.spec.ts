import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { loginWithCode, MAILPIT } from './helpers';

/** Autopilot (D-082) gegen die echte lokale Datenbank. Stimme und Render-Dienst sind nachgestellt. */
const SERVICE_KEY = process.env.E2E_SERVICE_KEY;
const API = process.env.E2E_API_URL ?? 'http://127.0.0.1:54321';
test.skip(!MAILPIT || !SERVICE_KEY, 'Lokaler Stack und E2E_SERVICE_KEY nötig');
test.setTimeout(120_000);

const SCRIPT = {
  quellen: { a: { titel: 'Beispielverband', url: 'https://example.org/zahlen.pdf', abgerufen: '2026-12-27' } },
  fassungen: {
    de: { caption: 'Wohin geht dein Geld?', zeilen: [{ sprecher: 'erzaehler', text: 'Hallo' }] },
    en: { caption: 'Where does it go?', zeilen: [{ sprecher: 'erzaehler', text: 'Hello' }] },
  },
};

test('Vorlage wählen, einrichten, Folge prüfen und freigeben', async ({ page, request }) => {
  const headers = { apikey: SERVICE_KEY as string, Prefer: 'return=representation' };
  const rest = async (method: 'get' | 'post' | 'patch', path: string, data?: object) => {
    const res = await request[method](`${API}/rest/v1/${path}`, { headers, ...(data ? { data } : {}) });
    expect(res.ok(), await res.text()).toBe(true);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  };
  const email = `e2e-series-${Date.now()}@example.com`;
  await loginWithCode(page, request, email, 'Follow the Money');
  await page.getByRole('button', { name: 'Meine erste Idee erstellen' }).click();
  await expect(page.getByText('Heute', { exact: true }).first()).toBeVisible();

  const { users } = await (await request.get(`${API}/auth/v1/admin/users?per_page=1000`, { headers })).json();
  const user = users.find((u: { email: string }) => u.email === email).id as string;
  await request.post(`${API}/rest/v1/app_admins`, {
    headers: { ...headers, Prefer: 'resolution=ignore-duplicates' },
    data: { user_id: user },
  });
  const video = readFileSync(join(__dirname, '../public/loops/studio.mp4'));
  for (const name of ['de', 'en']) {
    const res = await request.post(`${API}/storage/v1/object/renders/${user}/${name}.mp4`, {
      headers: { ...headers, 'content-type': 'video/mp4' },
      data: video,
    });
    expect(res.ok(), await res.text()).toBe(true);
  }
  await rest('patch', 'format_templates?id=eq.follow_the_money', {
    samples: { de: `${user}/de.mp4`, en: `${user}/en.mp4` },
  });
  const [account] = await rest('post', 'social_accounts', {
    user_id: user,
    platform: 'instagram',
    provider: 'instagram',
    external_profile_id: `ig-${user}`,
    display_name: 'followthemoney.de',
    language: 'de',
  });

  // Einstieg über „Formate“
  await page.goto('/niche/formats');
  await page.getByTestId('series-teaser').click();
  await expect(page.locator('video')).toBeVisible();
  await page.getByTestId('series-use').click();

  await expect(page.getByRole('checkbox', { name: 'followthemoney.de' })).toBeChecked();
  await expect(page.getByText('Noch kein Konto für diese Sprache verbunden.')).toBeVisible();
  await page.getByTestId('series-next').click();
  await expect(page.getByRole('radio', { name: 'Vollautomatisch' })).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'Ich gebe jede Folge frei' })).toBeChecked();
  for (const day of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) {
    const chip = page.getByRole('checkbox', { name: day, exact: true });
    if (await chip.isChecked()) await chip.click();
  }
  await page.getByTestId('series-next').click();
  await expect(page.getByText('Wähle mindestens einen Tag.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Mi', exact: true }).click();
  await page.getByRole('checkbox', { name: 'So', exact: true }).click();
  await page.getByLabel('Uhrzeit').fill('17:30');
  await page.getByTestId('series-next').click();
  await expect(page.getByRole('radio', { name: 'Besetzung A' }).first()).toBeChecked();
  await page.getByTestId('series-next').click();
  await expect(page.getByText('Mi, So um 17:30')).toBeVisible();
  await expect(page.getByText('Für Englisch ist kein Konto gewählt.', { exact: false })).toBeVisible();

  // Der Server legt eine Folge an, vertont und rendert sie
  const [series] = await rest('get', `series?user_id=eq.${user}`);

  // Themenvorrat: Vorschläge kommen vom Server, freigegeben wird in der App (D-086)
  const fact = (id: string, role: string, amount: number, label: string, check: string) => ({
    id,
    role,
    amount,
    unit: 'eur',
    label: { de: label, en: label },
    claim: label,
    year: 2025,
    source: 'Testquelle',
    url: 'https://example.org/zahlen',
    check,
  });
  await rest('post', 'rpc/propose_topics', {
    p_series: series.id,
    p_topics: ['Was kostet ein Testpaket?', 'Was kostet ein Testbrief?'].map((title) => ({
      title,
      brief: {},
      facts: [],
    })),
  });
  const proposals = await rest('get', `series_topics?series_id=eq.${series.id}&order=title.desc`);
  for (const [i, check] of ['found', 'missing'].entries())
    await rest('post', 'rpc/save_topic_check', {
      p_topic: proposals[i].id,
      p_facts: [fact('preis', 'total', 20, 'Ein Paket', 'found'), fact('lager', 'part', 9.5, 'Lager', check)],
    });
  await page.goto('/series');
  await expect(page.getByTestId('series-topics')).toContainText('2 zu prüfen');
  await page.getByTestId('series-topics').click();
  await page.getByRole('button', { name: /Testbrief/ }).click();
  await expect(page.getByText('Nicht gefunden')).toBeVisible();
  await expect(page.getByTestId('topic-approve')).toBeDisabled();
  await page.getByTestId('topic-reject').click();
  await expect(page.getByRole('button', { name: /Testbrief/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Testpaket/ }).click();
  await expect(page.getByText('Lager: 9,50 €')).toBeVisible();
  await page.getByTestId('topic-approve').click();
  await expect(page.getByTestId('topic-verified')).toContainText('Testpaket');
  await page.goto('/series');
  await expect(page.getByTestId('series-topics')).toContainText('1 geprüftes Thema');
  const episode = await rest('post', 'rpc/create_episode', {
    p_series: series.id,
    p_topic: null,
    p_title: 'Warum ist das so teuer?',
    p_script: SCRIPT,
    p_direction: {},
  });
  await page.reload();
  await expect(page.getByTestId('episode-1')).toContainText('Skript fertig');
  const claimed = await rest('post', 'rpc/claim_series_voice', { p_limit: 100 });
  for (const v of claimed.filter((c: { owner_id: string }) => c.owner_id === user)) {
    const job = await rest('post', 'rpc/save_series_voice', { p_variant: v.variant_id, p_audio: 'x.wav', p_heard: [] });
    const path = `${user}/${v.language}.mp4`;
    const [{ project_id }] = await rest('patch', `render_jobs?id=eq.${job}`, {
      status: 'done',
      progress: 100,
      output_path: path,
      report: { ok: true },
    });
    await rest('patch', `projects?id=eq.${project_id}`, { status: 'ready', output_path: path });
  }
  await rest('post', 'rpc/advance_series');
  await page.reload();
  await page.getByTestId('review-1').getByRole('button', { name: 'Ansehen' }).click();
  await expect(page.getByLabel('Warum ist das so teuer?, Deutsch')).toBeVisible();
  await expect(page.getByText('Bestanden')).toBeVisible();
  await page.getByTestId('episode-sources').click();
  await expect(page.getByText('Beispielverband')).toBeVisible();
  await page.getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('tab', { name: 'Englisch' }).click();
  await expect(page.getByText('Where does it go?')).toBeVisible();
  await page.getByTestId('episode-approve').click();
  await expect(page.getByText(/Freigegeben\. Die Folge geht am/)).toBeVisible();

  // Nur die Sprache mit Konto wird geplant, und zwar auf genau diesem Konto
  const posts = await rest('get', `posts?user_id=eq.${user}&select=status,social_account_id,ai_generated,caption`);
  expect(posts).toEqual([
    { status: 'planned', social_account_id: account.id, ai_generated: true, caption: 'Wohin geht dein Geld?' },
  ]);

  // Pause nimmt den Beitrag zurück
  await page.goto('/series');
  await expect(page.getByTestId('episode-1')).toContainText('Geplant');
  await page.getByTestId('series-active').click();
  await expect(page.getByText('Autopilot pausiert')).toBeVisible();
  await expect(page.getByTestId('episode-1')).toContainText('Freigegeben');
  expect(await rest('get', `posts?user_id=eq.${user}`)).toEqual([]);

  await page.goto(`/episode/${episode}`);
  await page.getByTestId('episode-more').click();
  await page.getByTestId('episode-discard').click();
  await page.getByRole('button', { name: 'Verwerfen', exact: true }).click();
  await expect(page.getByText('Noch keine Folge in Arbeit')).toBeVisible();
});
