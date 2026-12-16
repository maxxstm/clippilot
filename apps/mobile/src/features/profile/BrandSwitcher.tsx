import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useIsAdmin } from '@/features/settings/api';
import { requireSupabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

import { useProfile } from './api';
import { useActiveBrand, useBrands, useSetActiveBrand } from './brands';

/** Liste der Tarife (öffentlich lesbar), um Limits anzuzeigen. */
function usePlans() {
  return useQuery({
    queryKey: ['plans'],
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('plans').select('id, name, limits');
      if (error) throw error;
      return data;
    },
  });
}

/** Marken-Umschalter oben im Profil-Tab (Plan 2026-12-16: mehrere Marken pro Nutzer). */
export function BrandSwitcher() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const brands = useBrands();
  const { brand: active } = useActiveBrand();
  const setActive = useSetActiveBrand();
  const profile = useProfile();
  const plans = usePlans();
  const isAdmin = useIsAdmin();

  const plan = plans.data?.find((p) => p.id === profile.data?.plan);
  const maxBrands = Number((plan?.limits as Record<string, unknown> | undefined)?.brands ?? 1);
  const used = brands.data?.length ?? 0;
  const canAdd = isAdmin.data === true || used < maxBrands;

  return (
    <View style={styles.section} testID="brand-switcher">
      <AppText variant="heading">{t('brands.title')}</AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {(brands.data ?? []).map((b) => {
          const isActive = b.id === active?.id;
          return (
            <Pressable
              key={b.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={
                isActive ? `${b.name}, ${t('brands.active')}` : t('brands.switchTo', { name: b.name })
              }
              onPress={() => (isActive ? router.push('/profile') : setActive.mutate(b.id))}
              style={[
                styles.brand,
                {
                  borderRadius: radius.lg,
                  borderColor: isActive ? colors.primary : colors.border,
                  backgroundColor: isActive ? colors.surfaceRaised : colors.surface,
                },
              ]}
            >
              <View style={[styles.avatar, { backgroundColor: isActive ? colors.primary : colors.border }]}>
                <AppText style={{ color: isActive ? colors.onPrimary : colors.text, fontWeight: '800', fontSize: 20 }}>
                  {b.name.slice(0, 1).toUpperCase()}
                </AppText>
              </View>
              <AppText variant="label" numberOfLines={1}>
                {b.name}
              </AppText>
              <AppText variant="muted" numberOfLines={1}>
                {isActive ? t('brands.active') : b.niche}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
      <AppText variant="muted">
        {isAdmin.data
          ? t('brands.planUnlimited', { plan: plan?.name ?? '' })
          : t('brands.plan', { plan: plan?.name ?? '', used, max: maxBrands })}
      </AppText>
      <View style={styles.actions}>
        <View style={{ flex: 1 }}>
          <Button size="sm" variant="secondary" label={t('brands.edit')} onPress={() => router.push('/profile')} />
        </View>
        <View style={{ flex: 1 }}>
          <Button size="sm" label={t('brands.add')} onPress={() => router.push('/brand-new')} disabled={!canAdd} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  row: { gap: 12, paddingVertical: 2 },
  brand: { width: 136, borderWidth: 1.5, padding: 14, gap: 6 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  actions: { flexDirection: 'row', gap: 12 },
});
