import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import type { Tables } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

import { ACCOUNT_PLATFORMS, normalizeHandle, type AccountPlatform } from './nicheInput';
import { shortNicheName } from './schema';

export { ACCOUNT_PLATFORMS, isReelUrl, normalizeHandle, toModelUrl, type AccountPlatform } from './nicheInput';

export type BrandAccount = Tables<'brand_accounts'>;
export type BrandFormat = Tables<'brand_formats'>;
export type ModelReel = Pick<Tables<'viral_references'>, 'id' | 'url' | 'platform' | 'notes'>;

const key = (kind: string, brandId: string | undefined) => ['niche', kind, brandId] as const;

export function useBrandAccounts(brandId: string | undefined) {
  return useQuery({
    queryKey: key('accounts', brandId),
    enabled: Boolean(brandId),
    queryFn: async (): Promise<BrandAccount[]> => {
      const { data, error } = await requireSupabase()
        .from('brand_accounts')
        .select('*')
        .eq('brand_id', brandId as string);
      if (error) throw error;
      return data;
    },
  });
}

/** Speichert alle Konten einer Nische: gefüllte Felder anlegen/ändern, leere löschen. */
export function useSaveBrandAccounts(brandId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (handles: Partial<Record<AccountPlatform, string>>) => {
      if (!brandId) throw new Error('Keine Nische');
      const sb = requireSupabase();
      const upserts = ACCOUNT_PLATFORMS.filter((p) => normalizeHandle(handles[p] ?? '')).map((platform) => ({
        brand_id: brandId,
        platform,
        handle: normalizeHandle(handles[platform] ?? ''),
      }));
      const removed = ACCOUNT_PLATFORMS.filter((p) => !normalizeHandle(handles[p] ?? ''));
      if (upserts.length) {
        const { error } = await sb.from('brand_accounts').upsert(upserts, { onConflict: 'brand_id,platform' });
        if (error) throw error;
      }
      if (removed.length) {
        const { error } = await sb.from('brand_accounts').delete().eq('brand_id', brandId).in('platform', removed);
        if (error) throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key('accounts', brandId) }),
  });
}

export function useBrandFormats(brandId: string | undefined) {
  return useQuery({
    queryKey: key('formats', brandId),
    enabled: Boolean(brandId),
    queryFn: async (): Promise<BrandFormat[]> => {
      const { data, error } = await requireSupabase()
        .from('brand_formats')
        .select('*')
        .eq('brand_id', brandId as string)
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

export type FormatInput = { name: string; intro: string; style: string; parts: number };

export function useSaveFormat(brandId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: FormatInput }) => {
      if (!brandId) throw new Error('Keine Nische');
      const sb = requireSupabase();
      const values = {
        name: input.name.trim().slice(0, 80),
        intro: input.intro.trim().slice(0, 500),
        style: input.style.trim().slice(0, 1000),
        parts: Math.min(50, Math.max(1, Math.round(input.parts))),
      };
      const { error } = id
        ? await sb.from('brand_formats').update(values).eq('id', id)
        : await sb.from('brand_formats').insert({ ...values, brand_id: brandId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key('formats', brandId) }),
  });
}

export function useToggleFormat(brandId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await requireSupabase().from('brand_formats').update({ active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key('formats', brandId) }),
  });
}

export function useDeleteFormat(brandId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from('brand_formats').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key('formats', brandId) }),
  });
}

export function useModelReels(brandId: string | undefined) {
  return useQuery({
    queryKey: key('reels', brandId),
    enabled: Boolean(brandId),
    queryFn: async (): Promise<ModelReel[]> => {
      const { data, error } = await requireSupabase()
        .from('viral_references')
        .select('id, url, platform, notes')
        .eq('brand_id', brandId as string)
        .order('added_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useAddModelReel(brandId: string | undefined, niche: string | undefined) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (url: string) => {
      if (!brandId || !session) throw new Error('Keine Nische');
      const { error } = await requireSupabase()
        .from('viral_references')
        .insert({
          user_id: session.user.id,
          brand_id: brandId,
          niche: niche ? shortNicheName(niche) : 'allgemein',
          url: url.trim(),
          platform: 'instagram',
        });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key('reels', brandId) }),
  });
}

export function useDeleteModelReel(brandId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from('viral_references').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key('reels', brandId) }),
  });
}
