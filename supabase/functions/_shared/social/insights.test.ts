import { beforeEach, describe, expect, it } from 'vitest';

import { fakeAdmin } from './fakeAdmin.ts';
import { linkVideos, NO_STATS, sameText, type KnownPost, type KnownVideo, type PlatformVideo } from './insights.ts';
import { handleInsights } from './insightsHandler.ts';
import { InstagramClient } from './instagram.ts';
import { TikTokClient } from './tiktok.ts';

const video = (
  externalId: string,
  caption: string,
  publishedAt = '2026-12-20T10:00:00Z',
  title = '',
): PlatformVideo => ({
  ...NO_STATS,
  externalId,
  title,
  caption,
  permalink: null,
  coverUrl: null,
  publishedAt,
});
const post = (id: string, more: Partial<KnownPost> = {}): KnownPost => ({
  id,
  projectId: `projekt-${id}`,
  platform: 'instagram',
  accountId: 'ig',
  externalId: null,
  title: '',
  caption: 'Drei Tools, die mir jede Woche Stunden sparen',
  at: '2026-12-20T10:00:00Z',
  ...more,
});
const known = (more: Partial<KnownVideo> = {}): KnownVideo => ({
  accountId: 'yt',
  externalId: 'y1',
  platform: 'youtube',
  postId: null,
  groupId: 'gruppe-1',
  title: '',
  caption: 'Drei Tools, die mir jede Woche Stunden sparen',
  at: '2026-12-20T11:00:00Z',
  ...more,
});
const IG = { id: 'ig', platform: 'instagram' };
const TT = { id: 'tt', platform: 'tiktok' };
const neu = () => 'neu';

describe('sameText', () => {
  it('erkennt denselben Text trotz anderer Hashtags, Emojis und Links', () => {
    expect(sameText('Drei Tools für dich 🔥 #ai #dev', 'Drei Tools für dich! #shorts https://x.test/a')).toBe(true);
  });
  it('erkennt am Wortende gekürzte Texte', () => {
    expect(sameText('So baust du deine erste App', 'So baust du deine erste App ohne eine Zeile Code')).toBe(true);
  });
  it('verwechselt keine Folgen einer Serie und keine Kürzel', () => {
    expect(sameText('AI Hack des Tages, Folge Nummer 1', 'AI Hack des Tages, Folge Nummer 12')).toBe(false);
    expect(sameText('AI Hack des Tages', 'AI Hack des Tages: Mails sortieren')).toBe(false);
    expect(sameText('Neu!', 'Neu!')).toBe(false);
    expect(sameText('#ai #dev', '#ai #dev')).toBe(false);
  });
});

describe('linkVideos', () => {
  it('nimmt die ID der Plattform, auch wenn der Text geändert wurde', () => {
    const links = linkVideos(IG, [video('m1', 'ganz anderer Text')], [], [post('p1', { externalId: 'm1' })], neu);
    expect(links.get('m1')).toEqual({ postId: 'p1', groupId: 'projekt-p1' });
  });
  it('ordnet von Hand gepostete Videos über Text und Zeit zu, jeden Beitrag nur einmal', () => {
    const caption = post('p1').caption;
    const links = linkVideos(
      TT,
      [video('t1', caption, '2026-12-20T10:05:00Z'), video('t2', caption, '2026-12-21T10:05:00Z')],
      [],
      [
        post('p1', { platform: 'tiktok', accountId: null }),
        post('p2', { platform: 'tiktok', accountId: null, at: '2026-12-21T10:00:00Z' }),
      ],
      neu,
    );
    expect(links.get('t1')?.postId).toBe('p1');
    expect(links.get('t2')?.postId).toBe('p2');
  });
  it('nimmt keinen Beitrag eines anderen Kontos und keinen von vor Wochen', () => {
    const v = [video('m1', post('x').caption)];
    expect(linkVideos(IG, v, [], [post('p1', { accountId: 'ig-2' })], neu).get('m1')?.postId).toBeNull();
    expect(linkVideos(IG, v, [], [post('p1', { at: '2026-11-20T10:00:00Z' })], neu).get('m1')?.groupId).toBe('neu');
  });
  it('legt ein außerhalb gepostetes Video zur Kachel des Max-Media-AI-Videos', () => {
    const links = linkVideos(TT, [video('t1', post('p1').caption)], [], [post('p1')], neu);
    expect(links.get('t1')).toEqual({ postId: null, groupId: 'projekt-p1' });
  });
  it('führt fremde Videos zweier Plattformen zusammen, YouTube auch über den Titel', () => {
    const yt = known({ title: known().caption, caption: 'Alle Links hier' });
    expect(linkVideos(IG, [video('m1', known().caption)], [yt], [], neu).get('m1')?.groupId).toBe('gruppe-1');
  });
  it('steckt nie zwei Videos derselben Plattform in eine Kachel', () => {
    const links = linkVideos(
      IG,
      [video('m1', known().caption), video('m2', known().caption, '2026-12-20T18:00:00Z')],
      [known()],
      [],
      neu,
    );
    expect(links.get('m1')?.groupId).toBe('gruppe-1');
    expect(links.get('m2')?.groupId).toBe('neu');
  });
  it('bleibt beim nächsten Abgleich gleich, auch wenn das Projekt gelöscht wurde', () => {
    const own = known({
      accountId: 'ig',
      platform: 'instagram',
      externalId: 'm1',
      postId: 'p1',
      groupId: 'projekt-p1',
    });
    const links = linkVideos(IG, [video('m1', 'x')], [own], [post('p1', { projectId: null })], neu);
    expect(links.get('m1')).toEqual({ postId: 'p1', groupId: 'projekt-p1' });
  });
});

describe('Zahlen der Plattformen', () => {
  const reply = (body: unknown, status = 200) =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

  it('Instagram: fehlt nur bei einem Video etwas, gilt das nicht als fehlende Erlaubnis', async () => {
    const run = (deny: (id: string) => boolean) =>
      new InstagramClient({ appId: '', appSecret: '', configId: '', redirectUri: '' }, async (raw) => {
        const path = new URL(raw).pathname;
        if (path.endsWith('/media'))
          return reply({
            data: [
              { id: 'm1', media_type: 'VIDEO', caption: 'A', timestamp: '2026-12-20T10:00:00+0000', like_count: 5 },
              { id: 'm2', media_type: 'VIDEO', timestamp: '2026-12-19T10:00:00+0000' },
              { id: 'bild', media_type: 'IMAGE', timestamp: '2026-12-19T10:00:00+0000' },
            ],
          });
        const id = path.split('/').at(-2) as string;
        if (deny(id)) return reply({ error: { code: 10, message: 'nein' } }, 400);
        return reply({
          data: [
            { name: 'views', values: [{ value: 100 }] },
            { name: 'ig_reels_avg_watch_time', values: [{ value: 4321 }] },
          ],
        });
      }).videos('ig', 'token');
    const some = await run((id) => id === 'm2');
    expect(some.incomplete).toBe(false);
    expect(some.videos).toHaveLength(2);
    expect(some.videos[0]).toMatchObject({
      views: 100,
      likes: 5,
      avgWatchMs: 4321,
      reach: null,
      publishedAt: '2026-12-20T10:00:00.000Z',
    });
    const none = await run(() => true);
    expect(none.incomplete).toBe(true);
    expect(none.videos[0]).toMatchObject({ views: null, likes: 5 });
  });

  it('Instagram: holt fehlende Testreels einzeln, mit Wegwisch-Quote', async () => {
    const asked: string[] = [];
    const { videos } = await new InstagramClient(
      { appId: '', appSecret: '', configId: '', redirectUri: '' },
      async (raw) => {
        const url = new URL(raw);
        const metric = url.searchParams.get('metric');
        asked.push(`${url.pathname.split('/').slice(2).join('/')} ${metric ?? ''}`.trim());
        const media = (id: string) => ({ id, media_type: 'VIDEO', timestamp: '2026-12-20T10:00:00+0000' });
        if (url.pathname.endsWith('/media')) return reply({ data: [media('m1')] });
        if (url.pathname.endsWith('/weg')) return reply({ error: { code: 100, message: 'gelöscht' } }, 400);
        if (url.pathname.endsWith('/t1')) return reply(media('t1'));
        if (metric === 'reels_skip_rate') return reply({ data: [{ name: metric, values: [{ value: 0.314 }] }] });
        return reply({ data: [{ name: 'views', values: [{ value: 7 }] }] });
      },
    ).videos('ig', 'token', ['t1', 'weg']);
    expect(videos).toMatchObject([
      { externalId: 'm1', trial: false, skipRate: null },
      { externalId: 't1', trial: true, skipRate: 31.4, views: 7 },
    ]);
    expect(asked.filter((a) => a.endsWith('reels_skip_rate'))).toEqual(['t1/insights reels_skip_rate']);
  });

  it('TikTok: Beitrags-IDs verlieren keine Stellen', async () => {
    const client = new TikTokClient({ clientKey: '', clientSecret: '', redirectUri: '' }, async () =>
      reply(
        '{"data":{"status":"PUBLISH_COMPLETE","publicaly_available_post_id":[7306132438047116586]},"error":{"code":"ok"}}',
      ),
    );
    expect(await client.publishState('t', 'p')).toEqual({
      status: 'published',
      externalId: '7306132438047116586',
      permalink: null,
    });
  });
});

describe('sync-insights', () => {
  const caption = 'Drei Tools, die mir jede Woche Stunden sparen';
  let tables: Record<string, Record<string, unknown>[]>;
  let views: number;
  let youtubeStatus: number;
  const account = (id: string, platform: string, provider: string) => ({
    id,
    user_id: 'u1',
    platform,
    provider,
    external_profile_id: id,
    status: 'connected',
  });
  const run = async () => {
    const res = await handleInsights(
      new Request('https://x.test', { method: 'POST', headers: { Authorization: 'Bearer n' } }),
      {
        admin: fakeAdmin(tables, { userId: 'u1', rpc: { claim_insight_accounts: () => tables.social_accounts } }),
        env: () => 'geheim',
        fetchImpl: async (raw) => {
          const url = new URL(raw);
          const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
          if (url.host === 'oauth2.googleapis.com') return answer({ access_token: 'neu', expires_in: 3600 });
          if (url.host === 'cdn.test') return new Response('bild', { headers: { 'content-type': 'image/jpeg' } });
          if (url.pathname.endsWith('/channels'))
            return answer({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] }, youtubeStatus);
          if (url.pathname.endsWith('/playlistItems'))
            return answer({
              items: [{ contentDetails: { videoId: 'y1' } }, { contentDetails: { videoId: 'privat' } }],
            });
          if (url.pathname.endsWith('/videos'))
            return answer({
              items: [
                {
                  id: 'y1',
                  snippet: { title: 'Popcorn', description: caption, publishedAt: '2026-12-20T10:00:00Z' },
                  statistics: { viewCount: '50', likeCount: '0' },
                  status: { privacyStatus: 'public' },
                },
                {
                  id: 'privat',
                  snippet: { title: 'Geheim', publishedAt: '2026-12-20T10:00:00Z' },
                  status: { privacyStatus: 'private' },
                },
              ],
            });
          if (url.pathname.endsWith('/media'))
            return answer({
              data: [
                {
                  id: 'm1',
                  media_type: 'VIDEO',
                  caption,
                  timestamp: '2026-12-20T09:00:00+0000',
                  thumbnail_url: 'https://cdn.test/a.jpg',
                  permalink: 'https://www.instagram.com/reel/1/',
                },
              ],
            });
          return answer({ data: [{ name: 'views', values: [{ value: views }] }] });
        },
      },
    );
    return { status: res.status, body: await res.json() };
  };
  beforeEach(() => {
    views = 100;
    youtubeStatus = 200;
    tables = {
      social_accounts: [account('ig', 'instagram', 'instagram_unified'), account('yt', 'youtube', 'google')],
      social_tokens: [
        { social_account_id: 'ig', access_token: 'a', refresh_token: null, expires_at: null },
        { social_account_id: 'yt', access_token: 'b', refresh_token: 'r', expires_at: null },
      ],
      posts: [
        {
          id: 'p1',
          user_id: 'u1',
          project_id: 'projekt',
          platform: 'youtube',
          status: 'published',
          social_account_id: 'yt',
          external_post_id: 'y1',
          caption,
          published_at: '2026-12-20T10:00:00Z',
          created_at: '2026-12-20T10:00:00Z',
        },
      ],
    };
  });

  it('legt beide Plattformen in eine Gruppe und lässt private Videos weg', async () => {
    expect((await run()).body).toEqual({ synced: 2, failed: 0 });
    expect(tables.social_videos).toHaveLength(2);
    const [ig, yt] = tables.social_videos as Record<string, unknown>[];
    expect(ig).toMatchObject({
      external_id: 'm1',
      group_id: 'projekt',
      post_id: null,
      views: 100,
      cover_url: 'https://files.test/insights-ig/m1.jpg',
    });
    expect(yt).toMatchObject({
      external_id: 'y1',
      group_id: 'projekt',
      post_id: 'p1',
      views: 50,
      likes: 0,
      comments: null,
      shares: null,
    });
    expect(tables.social_video_days).toHaveLength(2);
  });
  it('schreibt beim nächsten Mal dieselben Zeilen fort', async () => {
    await run();
    views = 180;
    await run();
    expect(tables.social_videos).toHaveLength(2);
    expect(tables.social_videos?.[0]).toMatchObject({ views: 180, group_id: 'projekt' });
    expect(tables.social_video_days).toHaveLength(2);
  });
  it('ein abgelaufenes Konto hält die anderen nicht auf und behält seine Zahlen', async () => {
    await run();
    youtubeStatus = 401;
    expect((await run()).body).toEqual({ synced: 1, failed: 1 });
    expect(tables.social_accounts?.[1]).toMatchObject({ status: 'expired', insights_error: 'expired' });
    expect(tables.social_accounts?.[0]).toMatchObject({ status: 'connected', insights_error: null });
    expect(tables.social_videos?.[1]).toMatchObject({ views: 50 });
  });
});
