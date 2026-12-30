import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { requireSupabase } from '@/lib/supabase';

import { profileQueryKey, useProfile } from './api';
import { toBrandValues, type BrandRow, type ProfileFormOutput, type ProfileRow } from './schema';

export const brandsQueryKey = (userId: string | undefined) => ['brands', userId] as const;

/** Fehlercode, wenn der Tarif keine weitere Marke erlaubt (Trigger enforce_brand_limit). */
export class BrandLimitError extends Error {
  constructor() {
    super('plan_limit_brands');
  }
}

export function useBrands() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: brandsQueryKey(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<BrandRow[]> => {
      const { data, error } = await requireSupabase()
        .from('brands')
        .select('*')
        .eq('user_id', userId as string)
        // Alte Demo-Nischen gibt es in der App nicht mehr (D-066)
        .eq('is_demo', false)
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

/** Die gerade aktive Marke (profiles.active_brand_id). Alle Inhalte (Ideen, Videos, Posts) hängen an ihr. */
export function useActiveBrand(): { brand: BrandRow | undefined; isPending: boolean } {
  const profile = useProfile();
  const brands = useBrands();
  const id = profile.data?.active_brand_id;
  return {
    brand: brands.data?.find((b) => b.id === id) ?? brands.data?.[0],
    isPending: profile.isPending || brands.isPending,
  };
}

/** Legt eine Marke an und macht sie aktiv. Beim ersten Mal schließt das auch das Onboarding ab. */
export function useCreateBrand() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ data, completeOnboarding }: { data: ProfileFormOutput; completeOnboarding?: boolean }) => {
      if (!userId) throw new Error('Nicht angemeldet');
      const sb = requireSupabase();
      const { data: brand, error } = await sb
        .from('brands')
        .insert({ ...toBrandValues(data), user_id: userId })
        .select('*')
        .single();
      if (error) {
        if (error.message.includes('plan_limit_brands')) throw new BrandLimitError();
        throw error;
      }
      const update: { active_brand_id: string; onboarding_completed_at?: string } = { active_brand_id: brand.id };
      if (completeOnboarding) update.onboarding_completed_at = new Date().toISOString();
      const { data: profile, error: pErr } = await sb
        .from('profiles')
        .update(update)
        .eq('user_id', userId)
        .select('*')
        .single();
      if (pErr) throw pErr;
      return { brand, profile };
    },
    onSuccess: ({ brand, profile }) => {
      queryClient.setQueryData<BrandRow[]>(brandsQueryKey(userId), (old) => [...(old ?? []), brand]);
      queryClient.setQueryData<ProfileRow>(profileQueryKey(userId), profile);
    },
  });
}

export function useUpdateBrand() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: ProfileFormOutput }) => {
      const { data: row, error } = await requireSupabase()
        .from('brands')
        .update(toBrandValues(data))
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;
      return row;
    },
    onSuccess: (row) => {
      queryClient.setQueryData<BrandRow[]>(brandsQueryKey(userId), (old) =>
        (old ?? []).map((b) => (b.id === row.id ? row : b)),
      );
    },
  });
}

export function useSetActiveBrand() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (brandId: string) => {
      const { data, error } = await requireSupabase()
        .from('profiles')
        .update({ active_brand_id: brandId })
        .eq('user_id', userId as string)
        .select('*')
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData<ProfileRow>(profileQueryKey(userId), profile);
      // Ideen, Videos und Posts gehören zur Marke → neu laden
      void queryClient.invalidateQueries({ predicate: (q) => !['profile', 'brands'].includes(String(q.queryKey[0])) });
    },
  });
}

/** Symbol oder Bild der Nische (D-103); beides null = Anfangsbuchstabe. */
export function useSetBrandLook() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, icon, avatar }: { id: string; icon: string | null; avatar: string | null }) => {
      const { data, error } = await requireSupabase()
        .from('brands')
        .update({ icon, avatar })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (row) => {
      queryClient.setQueryData<BrandRow[]>(brandsQueryKey(userId), (old) =>
        (old ?? []).map((b) => (b.id === row.id ? row : b)),
      );
    },
  });
}

/** Löscht eine Nische samt Inhalten und wechselt auf eine andere (oder keine) Nische. */
export function useDeleteBrand() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (brandId: string) => {
      if (!userId) throw new Error('Nicht angemeldet');
      const sb = requireSupabase();
      // Videos und Posts hängen per "set null" an der Nische → vorher löschen, damit nichts verwaist
      for (const table of ['posts', 'projects'] as const) {
        const { error } = await sb.from(table).delete().eq('brand_id', brandId);
        if (error) throw error;
      }
      const { error } = await sb.from('brands').delete().eq('id', brandId);
      if (error) throw error;
      const { data: rest, error: restErr } = await sb
        .from('brands')
        .select('id')
        .eq('user_id', userId)
        .eq('is_demo', false)
        .order('created_at')
        .limit(1);
      if (restErr) throw restErr;
      const { error: pErr } = await sb
        .from('profiles')
        .update({ active_brand_id: rest[0]?.id ?? null })
        .eq('user_id', userId);
      if (pErr) throw pErr;
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
