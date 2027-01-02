import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parseTimeline, totalDuration } from '@/features/editor/timeline';
import { postingStats } from '@/features/ideas/progress';
import { buildTiles, viewsPerDay, type InsightPost, type Video } from '@/features/insights/model';
import { sourcesOf } from '@/features/series/model';
import type { Database } from '@/lib/database.types';

import { demoFetch, demoVideoUrl, resetDemo } from './backend';
import { createDemoDb, DEMO_BRAND } from './data';
import { setDemoOn } from './state';

const client = () =>
  createClient<Database>('http://demo.test', 'schluessel', {
    global: { fetch: demoFetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
const network = vi.fn<typeof fetch>(
  async () => new Response('[]', { headers: { 'content-type': 'application/json' } }),
);

beforeEach(() => {
  vi.stubGlobal('fetch', network);
  network.mockClear();
  resetDemo();
  setDemoOn(true);
});
afterEach(() => {
  setDemoOn(false);
  vi.unstubAllGlobals();
});

describe('Demo-Modus', () => {
  it('fragt ausgeschaltet den Server, eingeschaltet nie', async () => {
    const db = client();
    expect((await db.from('projects').select('*')).data?.length).toBeGreaterThan(5);
    await db.from('posts').insert({ user_id: 'u', platform: 'instagram' });
    await db.functions.invoke('publish-post', { body: { action: 'create' } });
    await db.storage.from('renders').upload('u/p/1.mp4', new Blob(['x']), { contentType: 'video/mp4' });
    expect(network).not.toHaveBeenCalled();
    setDemoOn(false);
    expect((await db.from('projects').select('*')).data).toEqual([]);
    expect(network).toHaveBeenCalledOnce();
  });

  it('lässt Erinnerungen echt, denn sie gehören zum Gerät', async () => {
    await client().from('notification_settings').select('ideas').maybeSingle();
    await client().functions.invoke('notify', { body: { action: 'key' } });
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('filtert, sortiert, ändert und löscht wie die Datenbank', async () => {
    const db = client();
    const ideas = await db.from('daily_ideas').select('*').eq('brand_id', DEMO_BRAND).order('position');
    expect(ideas.data?.map((i) => i.position)).toEqual([1, 2, 3]);
    const id = ideas.data?.[0]?.id as string;
    await db.from('daily_ideas').update({ status: 'accepted' }).eq('id', id);
    expect((await db.from('daily_ideas').select('status').eq('id', id).single()).data?.status).toBe('accepted');

    const added = await db
      .from('content_plan')
      .insert({ user_id: 'u', brand_id: DEMO_BRAND, title: 'Neu' })
      .select('*')
      .single();
    expect(added.data).toMatchObject({ title: 'Neu', planned_on: null });
    await db
      .from('content_plan')
      .delete()
      .eq('id', added.data?.id as string);
    expect((await db.from('content_plan').select('*').eq('title', 'Neu').maybeSingle()).data).toBeNull();

    const dates = (await db.from('posts').select('*').order('scheduled_at', { ascending: false })).data ?? [];
    // Wie Postgres: absteigend stehen leere Werte vorn
    expect(dates[0]?.scheduled_at).toBeNull();
    expect((await db.from('projects').select('*').in('id', ['demo-project-tools', 'x'])).data).toHaveLength(1);
  });

  it('legt zu einer Kampagne ein Skript an (D-150)', async () => {
    const db = client();
    const { data } = await db.functions.invoke<{ id: string }>('create-custom-idea', {
      body: { campaignId: 'demo-campaign' },
    });
    const idea = await db
      .from('daily_ideas')
      .select('campaign_id')
      .eq('id', data?.id as string)
      .single();
    expect(idea.data?.campaign_id).toBe('demo-campaign');
    const entry = { user_id: 'u', post_id: 'demo-post-tools-youtube', paid: 3, submitted_at: null };
    await db.from('campaign_entries').upsert(entry, { onConflict: 'post_id' });
    expect((await db.from('campaign_entries').select('*').eq('post_id', entry.post_id)).data).toHaveLength(1);
  });

  it('beginnt nach dem Einschalten wieder frisch', async () => {
    const db = client();
    await db.from('projects').delete().eq('brand_id', DEMO_BRAND);
    expect((await db.from('projects').select('*')).data).toEqual([]);
    resetDemo();
    expect((await db.from('projects').select('*')).data).not.toEqual([]);
  });

  it('erstellt Ideen für eine selbst angelegte Nische und eigene Ideen', async () => {
    const db = client();
    const brand = await db
      .from('brands')
      .insert({ user_id: 'u', name: 'Kochen', niche: 'Kochen' })
      .select('*')
      .single();
    await db
      .from('profiles')
      .update({ active_brand_id: brand.data?.id as string })
      .eq('user_id', 'u');
    await db.functions.invoke('generate-daily-ideas', { body: {} });
    await db.functions.invoke('generate-daily-ideas', { body: {} });
    const own = await db
      .from('daily_ideas')
      .select('*')
      .eq('brand_id', brand.data?.id as string);
    expect(own.data).toHaveLength(3);
    const custom = await db.functions.invoke<{ id: string }>('create-custom-idea', { body: { topic: 'Brot' } });
    const idea = await db
      .from('daily_ideas')
      .select('*')
      .eq('id', custom.data?.id as string)
      .single();
    expect(idea.data).toMatchObject({ title: 'Brot', source: 'custom' });
  });

  it('postet nur zum Schein', async () => {
    const db = client();
    const send = (platform: string, action = 'create') =>
      db.functions.invoke<{ status: string; postId: string }>('publish-post', {
        body: { action, projectId: 'demo-project-abend', platform, accountId: `demo-account-${platform}`, at: 'x' },
      });
    expect((await send('youtube')).data?.status).toBe('published');
    expect((await send('tiktok')).data?.status).toBe('inbox');
    const mine = await db.from('posts').select('*').eq('project_id', 'demo-project-abend').eq('platform', 'youtube');
    // Der geplante Beitrag ist ersetzt, nicht doppelt
    expect(mine.data?.map((p) => p.status)).toEqual(['published']);
  });

  it('zeigt den Autopiloten und nimmt Freigaben an', async () => {
    const db = client();
    const episodes = () =>
      db
        .from('episodes')
        .select('*, episode_variants(*, projects(output_path), render_jobs(progress))')
        .order('number');
    const review = (await episodes()).data?.find((e) => e.status === 'review');
    expect(review?.episode_variants[0]?.projects?.output_path).toMatch(/^demo\//);
    expect(sourcesOf(review?.script ?? null)).toHaveLength(2);
    await db.rpc('decide_episode', { p_episode: review?.id as string, p_action: 'approve' });
    expect((await episodes()).data?.some((e) => e.status === 'review')).toBe(false);

    await db.rpc('save_series', {
      p_brand: DEMO_BRAND,
      p_template: 'follow_the_money',
      p_weekdays: [1],
      p_time: '09:00',
      p_mode: 'review',
      p_channels: [{ language: 'en', voice: 'a', accounts: ['demo-account-youtube'] }],
    });
    const series = await db.from('series').select('*, series_channels(*, series_accounts(*))').single();
    expect(series.data).toMatchObject({
      weekdays: [1],
      series_channels: [{ language: 'en', series_accounts: [{ social_account_id: 'demo-account-youtube' }] }],
    });
    expect(network).not.toHaveBeenCalled();
  });

  it('zeigt ein Abo, verkauft aber nichts', async () => {
    const db = client();
    expect((await db.rpc('billing_overview')).data).toMatchObject({ plan: 'autopilot', canBuy: false });
    expect((await db.rpc('start_export', { p_project: 'x' })).data).toEqual({ allowed: true });
    expect((await db.from('contracts').select('id').not('paid_at', 'is', null)).data).toEqual([]);
    expect((await db.functions.invoke('billing', { body: { action: 'checkout' } })).error).not.toBeNull();
    expect(network).not.toHaveBeenCalled();
  });

  it('spielt ein selbst erstelltes Video wieder ab', async () => {
    expect(demoVideoUrl('demo/tools.mp4')).toContain('/demo/tools.mp4');
    expect(demoVideoUrl('u/p/1.mp4')).toBeNull();
    await client()
      .storage.from('renders')
      .upload('u/p/1.mp4', new Blob(['x']), { contentType: 'video/mp4' });
    expect(demoVideoUrl('u/p/1.mp4')).toMatch(/^blob:/);
  });
});

describe('Demo-Daten', () => {
  // Auch am Monatsersten und kurz nach Mitternacht muss alles gefüllt sein
  it.each(['2026-12-27T21:00:00Z', '2027-01-01T00:10:00Z', '2027-03-28T08:00:00Z'])('sind am %s voll', (iso) => {
    const now = new Date(iso);
    const db = createDemoDb(now);
    const posts = (db.posts ?? []).map((p) => ({ ...p, projects: null })) as InsightPost[];
    const tiles = buildTiles((db.social_videos ?? []) as Video[], posts, db.social_accounts ?? []);
    expect(tiles.filter((t) => t.entries.length >= 3 && t.views)).toHaveLength(9);
    const published = (db.posts ?? []).flatMap((p) => p.published_at ?? []);
    expect(published.every((p) => Date.parse(p) <= now.getTime())).toBe(true);
    expect(postingStats(published, now).streak).toBeGreaterThanOrEqual(3);

    const video = (db.social_videos ?? []).find((v) => v.id === 'demo-video-tabelle-tiktok');
    const days = (db.social_video_days ?? []).filter((d) => d.video_id === video?.id);
    expect(Math.max(...days.map((d) => d.views))).toBe(video?.views);
    expect(viewsPerDay([video as Video], days).every((d) => d.views >= 0)).toBe(true);

    for (const p of db.projects ?? []) expect(totalDuration(parseTimeline(p.timeline_json))).toBe(10);
  });
});
