import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import type { PostPlatform } from '@/features/connect/steps';
import { useActiveBrandId } from '@/features/profile/api';
import { invokeFunction } from '@/lib/functions';
import { requireSupabase } from '@/lib/supabase';

export type SharePlatform = PostPlatform | 'snapchat';

export function usePosts() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['posts', brandId],
    enabled: Boolean(session && brandId),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('posts')
        .select(
          'id, platform, status, method, caption, permalink, published_at, scheduled_at, created_at, error, project_id, trial, variant, projects(title)',
        )
        .eq('brand_id', brandId as string)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Manuell (per Teilen-Menü) gepostet → im Log festhalten. */
export function useMarkPosted() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: {
      projectId: string;
      platform: SharePlatform;
      caption: string;
      videoPath: string | null;
    }) => {
      const { error } = await requireSupabase()
        .from('posts')
        .insert({
          user_id: session?.user.id as string,
          brand_id: brandId ?? null,
          project_id: p.projectId,
          platform: p.platform,
          status: 'published',
          method: 'share',
          caption: p.caption,
          video_path: p.videoPath,
          published_at: new Date().toISOString(),
        });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['posts'] }),
  });
}

type PublishResponse = {
  postId?: string;
  status?: 'processing' | 'inbox' | 'published' | 'failed';
  permalink?: string | null;
  message?: string;
};
export type PublishResult = {
  status: 'inbox' | 'published' | 'failed' | 'timeout';
  permalink?: string | null;
  message?: string;
};

const checkPost = (postId: string) => invokeFunction<PublishResponse>('publish-post', { action: 'check', postId });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Startet den Upload und fragt alle 5 s nach, bis die Plattform fertig ist (max. ~5 Minuten). */
export async function publishToPlatform(p: {
  projectId: string;
  platform: PostPlatform;
  caption: string;
  accountId: string;
  aiGenerated: boolean;
  trial?: boolean;
  variant?: 'a' | 'b';
}): Promise<PublishResult> {
  let r = await invokeFunction<PublishResponse>('publish-post', { action: 'create', ...p });
  const postId = r.postId;
  if (!postId) return { status: 'failed' };
  for (let i = 0; i < 60; i++) {
    if (r.status === 'published') return { status: 'published', permalink: r.permalink };
    if (r.status === 'failed') return { status: 'failed', message: r.message };
    if (r.status === 'inbox') return { status: 'inbox' };
    await sleep(5000);
    // Ein Netzwerkfehler beim Nachfragen bedeutet nicht, dass der Post gescheitert ist
    r = await checkPost(postId).catch((): PublishResponse => ({ status: 'processing' }));
  }
  return { status: 'timeout' };
}

/** Beitrag für später vormerken; der Server postet ihn zur gewählten Zeit (D-065). */
export function usePlanPosts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: {
      projectId: string;
      targets: {
        platform: PostPlatform;
        accountId: string;
        caption?: string;
        trial?: boolean;
        variant?: 'a' | 'b';
      }[];
      caption: string;
      aiGenerated: boolean;
      at: Date;
    }) => {
      for (const target of p.targets)
        await invokeFunction('publish-post', {
          action: 'plan',
          projectId: p.projectId,
          ...target,
          caption: target.caption ?? p.caption,
          aiGenerated: p.aiGenerated,
          at: p.at.toISOString(),
        });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['posts'] }),
  });
}

export function useCancelPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postIds: string[]) =>
      Promise.all(postIds.map((postId) => invokeFunction('publish-post', { action: 'cancel', postId }))),
    onSettled: () => qc.invalidateQueries({ queryKey: ['posts'] }),
  });
}

/** Hält laufende Posts und Entwürfe im Plattform-Posteingang aktuell, auch wenn der Posten-Bildschirm geschlossen ist. */
export function useSyncPosts(posts: ReturnType<typeof usePosts>['data']) {
  const qc = useQueryClient();
  const open = (posts ?? [])
    .filter((p) => p.method === 'api' && (p.status === 'scheduled' || p.status === 'draft'))
    .map((p) => p.id)
    .join(',');
  useQuery({
    queryKey: ['posts-sync', open],
    enabled: open !== '',
    refetchInterval: 15_000,
    queryFn: async () => {
      await Promise.allSettled(open.split(',').map(checkPost));
      await qc.invalidateQueries({ queryKey: ['posts'] });
      return true;
    },
  });
}

/** Video als Datei teilen (Web Share API Level 2) – sonst Download. */
export async function shareVideo(url: string, fileName: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const res = await fetch(url);
  const blob = await res.blob();
  const file = new File([blob], fileName, { type: 'video/mp4' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'downloaded';
}
