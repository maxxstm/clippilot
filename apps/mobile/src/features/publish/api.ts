import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { useActiveBrandId } from '@/features/profile/api';
import { requireSupabase } from '@/lib/supabase';

export type SharePlatform = 'tiktok' | 'youtube';

export function usePosts() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['posts', brandId],
    enabled: Boolean(session && brandId),
    refetchInterval: (q) => (q.state.data?.some((p) => p.status === 'scheduled') ? 10_000 : false),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('posts')
        .select(
          'id, platform, status, method, caption, permalink, published_at, created_at, error, project_id, projects(title)',
        )
        .eq('brand_id', brandId as string)
        .order('created_at', { ascending: false })
        .limit(50);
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

type IgResponse = {
  postId?: string;
  status?: 'processing' | 'published' | 'failed';
  permalink?: string | null;
  message?: string;
  error?: string;
};

async function callIg(body: Record<string, unknown>): Promise<IgResponse> {
  const { data, error } = await requireSupabase().functions.invoke<IgResponse>('publish-instagram', { body });
  if (error) {
    let detail: IgResponse | undefined;
    try {
      detail = (await (error as { context?: Response }).context?.json()) as IgResponse;
    } catch {
      detail = undefined;
    }
    throw new Error(detail?.message ?? detail?.error ?? 'failed');
  }
  return data ?? {};
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Startet den Upload und fragt alle 5 s nach, bis Instagram fertig ist (max. ~5 Minuten). */
export async function publishToInstagram(
  projectId: string,
  caption: string,
  onStatus: (s: 'processing') => void,
): Promise<{ status: 'published' | 'failed' | 'timeout'; permalink?: string | null; message?: string }> {
  const created = await callIg({ action: 'create', projectId, caption });
  if (!created.postId) throw new Error(created.error ?? 'failed');
  onStatus('processing');
  for (let i = 0; i < 60; i++) {
    await sleep(5000);
    const r = await callIg({ action: 'check', postId: created.postId });
    if (r.status === 'published') return { status: 'published', permalink: r.permalink };
    if (r.status === 'failed') return { status: 'failed', message: r.message ?? undefined };
  }
  return { status: 'timeout' };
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
