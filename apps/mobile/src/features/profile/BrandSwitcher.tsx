import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { useIsAdmin } from '@/features/settings/api';
import { requireSupabase } from '@/lib/supabase';
import { transition } from '@/theme/tokens';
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
  const used = (brands.data ?? []).filter((b) => !b.is_demo).length;
  const canAdd = isAdmin.data === true || used < maxBrands;

  return (
    <View style={styles.section} testID="brand-switcher">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.row}
      >
        {(brands.data ?? []).map((b) => {
          const isActive = b.id === active?.id;
          return (
            <Pressable
              testID={b.is_demo ? 'brand-demo' : undefined}
              key={b.id}
              accessibilityRole="button"
              aria-current={isActive}
              accessibilityLabel={
                isActive ? `${b.name}, ${t('brands.active')}` : t('brands.switchTo', { name: b.name })
              }
              onPress={() => (isActive ? router.push('/profile') : setActive.mutate(b.id))}
              style={({ pressed }) => [
                styles.brand,
                transition,
                {
                  borderRadius: radius.lg,
                  borderColor: 'transparent',
                  backgroundColor: isActive ? colors.selected : colors.surface,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={styles.brandHead}>
                <AppText variant="title" tone={isActive ? 'selectedIcon' : 'textMuted'}>
                  {b.name.slice(0, 1).toUpperCase()}
                </AppText>
                {isActive ? <Icon name="checkmark-circle" size={20} tone="selectedIcon" /> : null}
              </View>
              <AppText variant="label" tone={isActive ? 'onSelected' : 'text'} numberOfLines={2}>
                {b.name}
              </AppText>
            </Pressable>
          );
        })}
        <Pressable
          testID="brand-add"
          accessibilityRole="button"
          accessibilityLabel={t('brands.add')}
          aria-disabled={!canAdd}
          disabled={!canAdd}
          onPress={() => router.push('/brand-new')}
          style={({ pressed }) => [
            styles.brand,
            styles.add,
            transition,
            {
              borderRadius: radius.lg,
              borderColor: colors.borderStrong,
              opacity: !canAdd ? 0.5 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Icon name="add" size={26} tone="accent" />
          <AppText variant="label" numberOfLines={2}>
            {t('brands.add')}
          </AppText>
        </Pressable>
      </ScrollView>
      <AppText variant="caption">
        {isAdmin.data
          ? t('brands.planUnlimited', { plan: plan?.name ?? '' })
          : t('brands.plan', { plan: plan?.name ?? '', used, max: maxBrands })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  bleed: { marginHorizontal: -20 },
  row: { gap: 10, paddingHorizontal: 20 },
  brand: { width: 168, minHeight: 116, borderWidth: 1, padding: 16, gap: 8, justifyContent: 'space-between' },
  brandHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  add: { borderStyle: 'dashed', width: 140 },
});
