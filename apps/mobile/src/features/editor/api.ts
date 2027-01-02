import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';

import { useAuth } from '@/features/auth/AuthProvider';
import { demoVideoUrl } from '@/features/demo/backend';
import { isDemoOn } from '@/features/demo/state';
import { captionWithHashtags } from '@/features/ideas/model';
import { withAdLabel } from '@/features/publish/adLabel';
import { useActiveBrandId } from '@/features/profile/api';
import type { Json, Tables } from '@/lib/database.types';
import { invokeFunction } from '@/lib/functions';
import { requireSupabase } from '@/lib/supabase';

import { forgetFiles } from './fileStore';
import { BrowserRenderEngine, RenderError, speechTrack, type RenderProgress } from './renderEngine';
import { normalizeLocal } from './subtitles';
import { totalDuration, type Subtitle, type Timeline, type VersionPlatform } from './timeline';
import { outputsOf, withPaths, type Proposal } from './versions';
import { encodeWav, toBase64 } from './wav';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export function useProjects() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['projects', brandId],
    enabled: Boolean(session && brandId),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('projects')
        .select('id, title, status, output_path, rendered_at, created_at, caption, cover:timeline_json->>cover')
        .eq('brand_id', brandId as string)
        .neq('status', 'archived')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

async function loadProject(id: string) {
  const { data, error } = await requireSupabase().from('projects').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export function useProject(id: string | undefined) {
  return useQuery({ queryKey: ['project', id], enabled: Boolean(id), queryFn: () => loadProject(id as string) });
}

export function useCreateProject() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ideaId, campaign }: { ideaId?: string; campaign?: Tables<'campaigns'> } = {}) => {
      const db = requireSupabase();
      let title = campaign?.name ?? '';
      let caption = campaign ? withAdLabel(campaign.tags) : '';
      let campaignId = campaign?.id ?? null;
      if (ideaId) {
        const { data: idea } = await db
          .from('daily_ideas')
          .select('title, caption, hashtags, campaign_id')
          .eq('id', ideaId)
          .maybeSingle();
        if (idea) {
          title = idea.title;
          caption = captionWithHashtags(idea);
          campaignId = idea.campaign_id;
        }
      }
      const { data, error } = await db
        .from('projects')
        .insert({
          user_id: session?.user.id as string,
          brand_id: brandId ?? null,
          idea_id: ideaId ?? null,
          campaign_id: campaignId,
          // Bezahlte Videos sind von Anfang an gekennzeichnet (D-150)
          timeline_json: campaignId ? { adLabel: true } : {},
          title,
          caption,
        })
        .select('id')
        .single();
      if (error) throw error;
      return data.id;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['campaigns'] });
      return qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}

export function useSaveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { id: string; title: string; caption: string; timeline: Timeline }) => {
      const { error } = await requireSupabase()
        .from('projects')
        .update({ title: p.title, caption: p.caption, timeline_json: p.timeline as unknown as NonNullable<Json> })
        .eq('id', p.id);
      if (error) throw error;
    },
    // Sofort im Zwischenspeicher, damit das Studio beim erneuten Öffnen den neuesten Stand zeigt
    onMutate: (p) => {
      qc.setQueryData<Awaited<ReturnType<typeof loadProject>>>(
        ['project', p.id],
        (old) =>
          old && {
            ...old,
            title: p.title,
            caption: p.caption,
            timeline_json: p.timeline as unknown as NonNullable<Json>,
          },
      );
    },
    onSettled: (_d, _e, p) => {
      void qc.invalidateQueries({ queryKey: ['projects'] });
      void qc.invalidateQueries({ queryKey: ['project', p.id] });
    },
  });
}

export function useArchiveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from('projects').update({ status: 'archived' }).eq('id', id);
      if (error) throw error;
      await forgetFiles(id);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['projects'] }),
  });
}

export type RenderStep = (RenderProgress | { phase: 'upload'; ratio: number }) & { part: number; parts: number };
export type Rendered = { platforms: VersionPlatform[]; test?: boolean; path: string; seconds: number; blob: Blob };

/** Rendert im Browser, lädt die fertigen Videos hoch (je Fassung eins, D-146) und protokolliert den Job. */
export async function renderAndUpload(
  args: {
    userId: string;
    projectId: string;
    title: string;
    caption: string;
    timeline: Timeline;
    files: Map<string, File>;
    previousPaths: string[];
  },
  onProgress: (p: RenderStep) => void,
): Promise<{ timeline: Timeline; videos: Rendered[] }> {
  const db = requireSupabase();
  const { data: job } = await db
    .from('render_jobs')
    .insert({ user_id: args.userId, project_id: args.projectId })
    .select('id')
    .single();
  const setJob = async (patch: { status: string; progress?: number; output_path?: string; error?: string }) => {
    if (job) await db.from('render_jobs').update(patch).eq('id', job.id);
  };
  await setJob({ status: 'processing' });
  await db.from('projects').update({ status: 'rendering' }).eq('id', args.projectId);
  const videos: Rendered[] = [];
  try {
    const outputs = outputsOf(args.timeline);
    for (const [i, { platforms, test, timeline }] of outputs.entries()) {
      const progress = (p: RenderProgress | { phase: 'upload'; ratio: number }) =>
        onProgress({ ...p, part: i + 1, parts: outputs.length });
      const blob = await new BrowserRenderEngine().render(timeline, args.files, progress);
      if (blob.size > MAX_UPLOAD_BYTES) throw new RenderError('failed');
      progress({ phase: 'upload', ratio: 0 });
      const path = `${args.userId}/${args.projectId}/${Date.now()}.mp4`;
      const { error: upError } = await db.storage.from('renders').upload(path, blob, { contentType: 'video/mp4' });
      if (upError) throw upError;
      videos.push({ platforms, test, path, seconds: totalDuration(timeline), blob });
    }
    const timeline = { ...withPaths(args.timeline, videos), exported: true };
    // Das erste Video gilt zugleich für alles ohne eigene Fassung, z. B. Snapchat; ein weiteres würde nur Platz kosten
    const path = (videos[0] as Rendered).path;
    const { error } = await db
      .from('projects')
      .update({
        status: 'ready',
        output_path: path,
        rendered_at: new Date().toISOString(),
        title: args.title,
        caption: args.caption,
        timeline_json: timeline as unknown as NonNullable<Json>,
      })
      .eq('id', args.projectId);
    if (error) throw error;
    await setJob({ status: 'done', progress: 100, output_path: path });
    if (args.previousPaths.length) await db.storage.from('renders').remove(args.previousPaths);
    return { timeline, videos };
  } catch (err) {
    // Halb fertige Fassungen nicht liegen lassen, die bisherigen Videos gelten weiter
    if (videos.length)
      await db.storage
        .from('renders')
        .remove(videos.map((v) => v.path))
        .catch(() => undefined);
    await setJob({ status: 'failed', error: String((err as Error)?.message ?? err).slice(0, 500) });
    await db
      .from('projects')
      .update({ status: args.previousPaths.length ? 'ready' : 'draft' })
      .eq('id', args.projectId);
    throw err;
  }
}

/** Vorschlag der KI für die eigene Fassung jeder Plattform (D-146). */
export async function proposeVersions(p: {
  projectId: string;
  platforms: VersionPlatform[];
  title: string;
  caption: string;
  timeline: Timeline;
}): Promise<Partial<Record<VersionPlatform, Proposal>>> {
  const { versions } = await invokeFunction<{ versions: Partial<Record<VersionPlatform, Proposal>> }>(
    'post-assistant',
    {
      action: 'versions',
      projectId: p.projectId,
      platforms: p.platforms,
      seconds: totalDuration(p.timeline),
      title: p.title,
      caption: p.caption,
      lines: p.timeline.subtitles.slice(0, 200).map((s) => ({ ...s, text: s.text.slice(0, 300) })),
    },
  );
  return versions;
}

export class TranscribeError extends Error {
  constructor(public readonly code: 'no_transcriber' | 'limit' | 'busy' | 'failed') {
    super(code);
  }
}

/** Automatische Untertitel: Tonspur (16 kHz mono) → Edge Function → Abschnitte. */
export async function transcribeTimeline(
  t: Timeline,
  files: Map<string, File>,
  language: 'de' | 'en',
): Promise<Subtitle[]> {
  const samples = await speechTrack(t, files);
  const wav = encodeWav(samples, 16000);
  const { data, error } = await requireSupabase().functions.invoke<{ segments: Subtitle[] }>('transcribe', {
    body: { audioBase64: toBase64(wav), mimeType: 'audio/wav', duration: totalDuration(t), language },
  });
  if (error) {
    if (error instanceof FunctionsHttpError && (error.context as Response).status === 412)
      throw new TranscribeError('no_transcriber');
    if (error instanceof FunctionsHttpError && (error.context as Response).status === 429)
      throw new TranscribeError('limit');
    if (error instanceof FunctionsHttpError) {
      const body = await (error.context as Response).json().catch(() => null);
      if ((body as { error?: string } | null)?.error === 'ai_busy') throw new TranscribeError('busy');
    }
    throw new TranscribeError('failed');
  }
  return normalizeLocal(data?.segments ?? [], totalDuration(t));
}

export async function signedVideoUrl(path: string): Promise<string> {
  const demo = isDemoOn() ? demoVideoUrl(path) : null;
  if (demo) return demo;
  const { data, error } = await requireSupabase()
    .storage.from('renders')
    .createSignedUrl(path, 60 * 60);
  if (error || !data) throw error ?? new Error('sign_failed');
  return data.signedUrl;
}
