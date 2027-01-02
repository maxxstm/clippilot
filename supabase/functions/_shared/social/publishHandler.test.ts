import { beforeEach, describe, expect, it } from 'vitest';

import { chooseAccount } from './account.ts';
import { fakeAdmin } from './fakeAdmin.ts';
import { coverMs, handlePublish, videoFor } from './publishHandler.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const USER = uuid(1);
const DE = uuid(10);
const EN = uuid(11);
const A = uuid(20);
const B = uuid(21);
const PROJECT_DE = uuid(30);
const PROJECT_EN = uuid(31);

const account = (id: string, language: string | null, updated_at: string, status = 'connected') => ({
  id,
  user_id: USER,
  platform: 'instagram',
  provider: 'instagram_unified',
  external_profile_id: id === A ? 'ig-a' : 'ig-b',
  status,
  language,
  updated_at,
});
const project = (id: string, brand_id: string) => ({
  id,
  user_id: USER,
  brand_id,
  title: 'Popcorn',
  output_path: `${USER}/${id}.mp4`,
});

type Table = Record<string, unknown>[];
let tables: { brands: Table; social_accounts: Table; social_tokens: Table; projects: Table; posts: Table };
let limitReached = false;
let refunded: unknown[] = [];
/** Aufrufe bei Instagram: Konto, Schlüssel, Inhalt */
let calls: { path: string; token: string; body: Record<string, unknown> }[];

const send = async (body: object, headers: Record<string, string> = { Authorization: 'Bearer nutzer' }) => {
  const admin = fakeAdmin(tables, {
    userId: USER,
    rpc: {
      verify_cron_secret: () => true,
      consume_usage: () => ({ allowed: !limitReached }),
      refund_usage: (args) => refunded.push(args.p_ref),
      claim_due_posts: () =>
        tables.posts
          .filter((p) => p.status === 'planned' && String(p.scheduled_at) <= new Date().toISOString())
          .map((p) => Object.assign(p, { status: 'scheduled' }))
          .map((p) => ({ ...p })),
    },
  });
  const res = await handlePublish(
    new Request('https://x.test', { method: 'POST', headers, body: JSON.stringify(body) }),
    {
      admin,
      env: () => undefined,
      fetchImpl: async (raw, init) => {
        const path = new URL(raw).pathname.replace('/v26.0/', '');
        const token = new Headers(init?.headers).get('Authorization') ?? '';
        calls.push({ path, token, body: init?.body ? JSON.parse(String(init.body)) : {} });
        const answer = path.endsWith('/media')
          ? { id: `container-${path.split('/')[0]}` }
          : path.endsWith('/media_publish')
            ? { id: 'media' }
            : path.startsWith('container-')
              ? { status_code: 'FINISHED' }
              : { permalink: 'https://www.instagram.com/reel/1/' };
        return new Response(JSON.stringify(answer));
      },
    },
  );
  return { status: res.status, body: (await res.json()) as Record<string, string> };
};
const create = (projectId: string, more: object = {}) =>
  send({ action: 'create', platform: 'instagram', caption: 'Text', projectId, ...more });
const plan = (projectId: string, more: object = {}) =>
  send({
    action: 'plan',
    platform: 'instagram',
    caption: 'Text',
    projectId,
    at: new Date(Date.now() + 60_000).toISOString(),
    ...more,
  });
const cron = () => send({ action: 'due' }, { 'x-cron-secret': 'geheim' });
const uploads = () => calls.filter((c) => c.path.endsWith('/media'));

function reset() {
  calls = [];
  limitReached = false;
  refunded = [];
  tables = {
    brands: [
      { id: DE, user_id: USER, language: 'de' },
      { id: EN, user_id: USER, language: 'en' },
    ],
    // A postet auf Deutsch, B auf Englisch
    social_accounts: [account(A, 'de', '2026-12-01T00:00:00Z'), account(B, 'en', '2026-12-27T00:00:00Z')],
    social_tokens: [
      { social_account_id: A, access_token: 'token-a', expires_at: null },
      { social_account_id: B, access_token: 'token-b', expires_at: null },
    ],
    projects: [project(PROJECT_DE, DE), project(PROJECT_EN, EN)],
    posts: [],
  };
}

describe('Posten mit zwei Instagram-Konten', () => {
  beforeEach(reset);

  it('ist das Kontingent leer, geht weder Posten noch Planen', async () => {
    limitReached = true;
    for (const res of [await create(PROJECT_DE), await plan(PROJECT_DE)])
      expect([res.status, res.body]).toEqual([402, { error: 'plan_limit' }]);
    expect(tables.posts).toHaveLength(0);
    expect(uploads()).toHaveLength(0);
  });

  it('ein Video aus einem fremden Ordner wird nie gepostet', async () => {
    for (const path of [`${uuid(2)}/fremd.mp4`, `${USER}/../${uuid(2)}/fremd.mp4`]) {
      tables.projects[0]!.output_path = path;
      for (const res of [await create(PROJECT_DE), await plan(PROJECT_DE)])
        expect(res.status).toBeGreaterThanOrEqual(400);
    }
    expect(tables.posts).toHaveLength(0);
    expect(uploads()).toHaveLength(0);
  });

  it('ein abgesagter Beitrag zählt nur, wenn das Video schon woanders raus ist', async () => {
    await plan(PROJECT_DE);
    await send({ action: 'cancel', postId: tables.posts[0]!.id });
    expect(refunded).toEqual([PROJECT_DE]);
    await create(PROJECT_DE);
    await plan(PROJECT_DE);
    await send({ action: 'cancel', postId: tables.posts.find((p) => p.status === 'planned')!.id });
    expect(refunded).toEqual([PROJECT_DE]);
  });

  it.each([
    ['A', A],
    ['B', B],
  ])('Deutsch geht auf A, Englisch auf B, auch wenn %s zuletzt verbunden wurde', async (_name, latest) => {
    tables.social_accounts.sort((x, y) => Number(y.id === latest) - Number(x.id === latest));
    for (const a of tables.social_accounts)
      a.updated_at = a.id === latest ? '2026-12-27T12:00:00Z' : '2026-12-01T00:00:00Z';

    const de = await create(PROJECT_DE);
    const en = await create(PROJECT_EN);
    expect(uploads().map((c) => [c.path, c.token, c.body.video_url])).toEqual([
      ['ig-a/media', 'Bearer token-a', `https://files.test/${USER}/${PROJECT_DE}.mp4`],
      ['ig-b/media', 'Bearer token-b', `https://files.test/${USER}/${PROJECT_EN}.mp4`],
    ]);
    expect(tables.posts.map((p) => p.social_account_id)).toEqual([A, B]);

    // Statusprüfung und Veröffentlichen laufen über dasselbe Konto
    calls = [];
    expect((await send({ action: 'check', postId: de.body.postId })).body.status).toBe('published');
    expect(calls.every((c) => c.token === 'Bearer token-a')).toBe(true);
    expect(calls.map((c) => c.path)).toContain('ig-a/media_publish');
    calls = [];
    expect((await send({ action: 'check', postId: en.body.postId })).body.status).toBe('published');
    expect(calls.every((c) => c.token === 'Bearer token-b')).toBe(true);
    expect(calls.map((c) => c.path)).toContain('ig-b/media_publish');
  });

  it('geplante Beiträge behalten ihr Konto, auch wenn danach alles umsortiert wird', async () => {
    await plan(PROJECT_DE);
    await plan(PROJECT_EN);
    for (const a of tables.social_accounts) a.language = a.id === A ? 'en' : 'de';
    for (const p of tables.posts) p.scheduled_at = new Date(Date.now() - 1000).toISOString();

    expect((await cron()).body.started).toBe(2);
    expect(uploads().map((c) => [c.path, c.token, c.body.video_url])).toEqual([
      ['ig-a/media', 'Bearer token-a', `https://files.test/${USER}/${PROJECT_DE}.mp4`],
      ['ig-b/media', 'Bearer token-b', `https://files.test/${USER}/${PROJECT_EN}.mp4`],
    ]);
    calls = [];
    expect((await cron()).body.checked).toBe(2);
    expect(calls.filter((c) => c.path.endsWith('_publish')).map((c) => [c.path, c.token])).toEqual([
      ['ig-a/media_publish', 'Bearer token-a'],
      ['ig-b/media_publish', 'Bearer token-b'],
    ]);
    expect(tables.posts.map((p) => p.status)).toEqual(['published', 'published']);
  });

  it('postet nie ersatzweise auf dem anderen Konto', async () => {
    // Deutsches Konto abgelaufen
    tables.social_accounts[0]!.status = 'expired';
    expect(await create(PROJECT_DE)).toMatchObject({ status: 412, body: { error: 'not_connected' } });
    // Kein deutsches Konto
    tables.social_accounts[0]!.status = 'connected';
    tables.social_accounts[0]!.language = null;
    expect(await create(PROJECT_DE)).toMatchObject({ status: 412, body: { error: 'account_not_assigned' } });
    expect(await plan(PROJECT_DE)).toMatchObject({ status: 412, body: { error: 'account_not_assigned' } });
    expect(tables.posts).toEqual([]);

    // Konto nach dem Planen getrennt: der Beitrag scheitert, statt auf B zu landen
    await plan(PROJECT_DE, { accountId: A });
    tables.social_accounts.shift();
    Object.assign(tables.posts[0]!, { social_account_id: null, scheduled_at: '2026-01-01T00:00:00Z' });
    await cron();
    expect(tables.posts[0]).toMatchObject({ status: 'failed' });
    expect(calls).toEqual([]);
  });

  it('ein ausdrücklich gewähltes Konto gilt, ein fremdes nicht', async () => {
    await create(PROJECT_DE, { accountId: B });
    expect(uploads()[0]?.path).toBe('ig-b/media');
    expect(await create(PROJECT_EN, { accountId: uuid(99) })).toMatchObject({ status: 412 });
  });

  it('gibt die KI-Kennzeichnung weiter, sofort und geplant', async () => {
    await create(PROJECT_DE, { aiGenerated: true });
    await create(PROJECT_EN);
    expect(uploads().map((c) => c.body.is_ai_generated)).toEqual([true, undefined]);
    calls = [];
    tables.posts = [];
    await plan(PROJECT_DE, { aiGenerated: true });
    tables.posts[0]!.scheduled_at = '2026-01-01T00:00:00Z';
    await cron();
    expect(uploads()[0]?.body.is_ai_generated).toBe(true);
  });
});

describe('Kontowahl', () => {
  const row = (id: string, language: string | null, status = 'connected') => ({ id, language, status });
  const none = { error: 'account_not_assigned' };
  it('nimmt ein einzelnes Konto nur, wenn es keine andere Sprache hat', () => {
    expect(chooseAccount([row(A, null)], { language: 'de' })).toMatchObject({ account: { id: A } });
    expect(chooseAccount([row(A, 'en')], { language: 'de' })).toEqual(none);
    expect(chooseAccount([row(A, 'en')], { language: null })).toEqual(none);
    expect(chooseAccount([row(A, null), row(B, null)], { language: 'de' })).toEqual(none);
  });
  it('rät bei zwei Konten derselben Sprache nicht, die ausdrückliche Wahl gilt', () => {
    const both = [row(A, 'de'), row(B, 'de')];
    expect(chooseAccount(both, { language: 'de' })).toEqual(none);
    expect(chooseAccount(both, { language: 'de', accountId: B })).toMatchObject({ account: { id: B } });
  });
  it('zählt abgelaufene Konten mit, statt still auszuweichen', () => {
    expect(chooseAccount([row(A, 'de', 'expired'), row(B, null)], { language: 'de' })).toEqual({
      error: 'not_connected',
    });
    expect(chooseAccount([row(A, null, 'expired'), row(B, null)], { language: 'de' })).toEqual(none);
    expect(chooseAccount([], { language: 'de' })).toEqual({ error: 'not_connected' });
  });
});

describe('Eigene Fassung je Plattform (D-146)', () => {
  const own = (path: string, on = true) => ({ versions: { instagram: { on, path, seconds: 6 } }, coverMs: 9000 });
  beforeEach(reset);
  it('postet die Fassung der Plattform', async () => {
    const shared = tables.projects[0]!.output_path as string;
    const path = shared.replace(/[^/]+$/, 'fassung.mp4');
    tables.projects[0]!.timeline_json = own(path);
    await create(PROJECT_DE);
    expect(tables.posts[0]?.video_path).toBe(path);
    tables.projects[0]!.timeline_json = own(path, false);
    tables.posts = [];
    await create(PROJECT_DE);
    expect(tables.posts[0]?.video_path).toBe(shared);
  });
  it('lehnt eine Fassung aus einem fremden Ordner ab', async () => {
    tables.projects[0]!.timeline_json = own('fremd/p/1.mp4');
    expect(await create(PROJECT_DE)).toMatchObject({ status: 409 });
    expect(uploads()).toHaveLength(0);
  });
  it('begrenzt das Titelbild auf die Länge der Fassung', () => {
    const project = { title: 'T', output_path: 'u/1.mp4', timeline_json: own('u/2.mp4') };
    expect(videoFor(project, 'instagram')).toEqual({ path: 'u/2.mp4', title: 'T', hook: '', coverMs: 5900 });
    expect(videoFor(project, 'youtube')).toMatchObject({ path: 'u/1.mp4' });
  });
});

describe('Testreels und Hook-Test (D-148)', () => {
  const A_PATH = `${USER}/a.mp4`;
  const B_PATH = `${USER}/b.mp4`;
  const withTest = (on = true) => ({
    versions: {
      instagram: {
        on: true,
        hook: 'Erster',
        path: A_PATH,
        seconds: 9,
        test: { on, hook: 'Zweiter', path: B_PATH, seconds: 9 },
      },
    },
  });
  beforeEach(() => {
    reset();
    tables.projects[0]!.timeline_json = withTest();
  });

  it('postet ein einzelnes Testreel statt in den Feed', async () => {
    await create(PROJECT_DE, { trial: true });
    expect(uploads()[0]?.body).toMatchObject({ trial_params: { graduation_strategy: 'MANUAL' } });
    expect(uploads()[0]?.body).not.toHaveProperty('share_to_feed');
    expect(tables.posts[0]).toMatchObject({ trial: true, variant: null });
    tables.posts = [];
    await create(PROJECT_DE);
    expect(uploads()[1]?.body).toMatchObject({ share_to_feed: true });
    expect(uploads()[1]?.body).not.toHaveProperty('trial_params');
  });

  it('postet beide Einstiege mit eigener Datei als Testreel', async () => {
    await create(PROJECT_DE, { variant: 'a' });
    await create(PROJECT_DE, { variant: 'b' });
    expect(tables.posts).toMatchObject([
      { variant: 'a', trial: true, hook: 'Erster', video_path: A_PATH },
      { variant: 'b', trial: true, hook: 'Zweiter', video_path: B_PATH },
    ]);
    expect(uploads().every((u) => !!u.body.trial_params)).toBe(true);
  });

  it('postet beim zweiten Versuch nur den Einstieg, der fehlt', async () => {
    await create(PROJECT_DE, { variant: 'a' });
    Object.assign(tables.posts[0]!, { status: 'published', permalink: 'https://www.instagram.com/reel/a/' });
    expect((await create(PROJECT_DE, { variant: 'a' })).body).toMatchObject({ status: 'published' });
    await create(PROJECT_DE, { variant: 'b' });
    expect(uploads()).toHaveLength(2);
  });

  it('plant beide, ersetzt den normalen Termin und postet sie per Cron', async () => {
    await plan(PROJECT_DE);
    await plan(PROJECT_DE, { variant: 'a' });
    await plan(PROJECT_DE, { variant: 'b' });
    await plan(PROJECT_DE, { variant: 'b' });
    expect(tables.posts.map((p) => p.variant)).toEqual(['a', 'b']);
    for (const p of tables.posts) p.scheduled_at = new Date(Date.now() - 1000).toISOString();
    await cron();
    expect(uploads().map((u) => String(u.body.video_url).split('/').pop())).toEqual(['a.mp4', 'b.mp4']);
    // Doch ein normaler Beitrag: der Test entfällt
    tables.posts = [];
    await plan(PROJECT_DE, { variant: 'a' });
    await plan(PROJECT_DE, { variant: 'b' });
    await plan(PROJECT_DE);
    expect(tables.posts.map((p) => p.variant)).toEqual([null]);
  });

  it('lehnt einen Test ohne zweites Video und auf anderen Plattformen ab', async () => {
    tables.projects[0]!.timeline_json = withTest(false);
    expect((await create(PROJECT_DE, { variant: 'a' })).status).toBe(409);
    expect((await create(PROJECT_DE, { variant: 'b' })).status).toBe(409);
    expect((await create(PROJECT_DE, { platform: 'tiktok', trial: true })).status).toBe(400);
    expect(uploads()).toHaveLength(0);
  });
});

describe('Titelbild', () => {
  const clips = [{ start: 1, end: 5, speed: 2 }];
  it('bleibt innerhalb des Videos', () => {
    expect(coverMs({ clips, coverMs: 500 })).toBe(500);
    expect(coverMs({ clips, coverMs: 9000 })).toBe(1900);
  });
  it('fehlt ohne Wahl', () => {
    expect(coverMs({ clips })).toBeUndefined();
    expect(coverMs({ clips, coverMs: 0 })).toBeUndefined();
    expect(coverMs(null)).toBeUndefined();
  });
});

describe('Bezahlte Videos (D-150)', () => {
  it('gehen sofort und geplant nie ohne „Werbung“ am Anfang raus', async () => {
    reset();
    tables.projects[0]!.timeline_json = { adLabel: true };
    await create(PROJECT_DE);
    await plan(PROJECT_DE);
    await create(PROJECT_EN);
    expect(tables.posts.map((p) => p.caption)).toEqual(['Werbung | Text', 'Werbung | Text', 'Text']);
    expect(uploads()[0]?.body.caption).toBe('Werbung | Text');
  });
});
