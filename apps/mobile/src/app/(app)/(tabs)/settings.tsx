import Constants from 'expo-constants';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { MenuRow } from '@/components/MenuRow';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/features/auth/AuthProvider';
import { signOut } from '@/features/auth/authApi';
import { BrandSwitcher } from '@/features/profile/BrandSwitcher';
import { useActiveBrand } from '@/features/profile/brands';
import { useBrandAccounts, useBrandFormats, useModelReels } from '@/features/profile/niche';
import { useSocialAccounts } from '@/features/settings/api';
import { useTheme } from '@/theme/useTheme';

/** Profil-Tab als kurze Übersicht; Details auf eigenen Seiten (Max, 2026-12-16: mobil weniger scrollen). */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { session } = useAuth();
  const { instagram } = useLocalSearchParams<{ instagram?: string }>();
  const { brand } = useActiveBrand();
  const accounts = useBrandAccounts(brand?.id);
  const formats = useBrandFormats(brand?.id);
  const reels = useModelReels(brand?.id);
  const social = useSocialAccounts();

  // Alte OAuth-Rückleitung auf /settings weiterreichen
  useEffect(() => {
    if (instagram) router.replace({ pathname: '/connections', params: { instagram } });
  }, [instagram]);

  const go = (href: Href) => () => router.push(href);
  const activeFormats = (formats.data ?? []).filter((f) => f.active).length;
  const igConnected = (social.data ?? []).some((a) => a.platform === 'instagram' && a.status === 'connected');

  return (
    <Screen>
      <ScreenHeader eyebrow={session?.user.email ?? undefined} title={t('tabs.settings')} />
      <BrandSwitcher />

      {brand ? (
        <View style={styles.group}>
          <AppText variant="eyebrow">{t('menu.niche', { name: brand.name })}</AppText>
          <MenuRow
            icon="create-outline"
            title={t('menu.edit')}
            subtitle={brand.niche}
            onPress={go('/profile')}
            testID="menu-edit"
          />
          <MenuRow
            icon="sparkles-outline"
            title={t('setup.redo')}
            subtitle={t('setup.redoHint')}
            onPress={go('/setup')}
            testID="menu-setup"
          />
          <MenuRow
            icon="at-outline"
            tint={colors.accentPink}
            title={t('menu.accounts')}
            subtitle={
              accounts.data?.length ? accounts.data.map((a) => `@${a.handle}`).join(' · ') : t('menu.accountsEmpty')
            }
            onPress={go('/niche/accounts')}
            testID="menu-accounts"
          />
          <MenuRow
            icon="repeat-outline"
            tint={colors.accentCyan}
            title={t('menu.formats')}
            subtitle={formats.data?.length ? t('menu.formatsCount', { count: activeFormats }) : t('menu.formatsEmpty')}
            onPress={go('/niche/formats')}
            testID="menu-formats"
          />
          <MenuRow
            icon="flame-outline"
            tint={colors.accentPink}
            title={t('menu.reels')}
            subtitle={reels.data?.length ? t('menu.reelsCount', { count: reels.data.length }) : t('menu.reelsEmpty')}
            onPress={go('/niche/reels')}
            testID="menu-reels"
          />
        </View>
      ) : null}

      <View style={styles.group}>
        <AppText variant="eyebrow">{t('menu.app')}</AppText>
        <MenuRow
          icon="key-outline"
          tint={colors.accentCyan}
          title={t('menu.connections')}
          subtitle={igConnected ? t('menu.connectionsOn') : t('menu.connectionsOff')}
          onPress={go('/connections')}
          testID="menu-connections"
        />
      </View>

      <View style={styles.footer}>
        <AppText variant="muted">{t('settings.signedInAs', { email: session?.user.email ?? '' })}</AppText>
        <Button label={t('auth.signOut')} variant="ghost" size="sm" onPress={() => void signOut()} />
        <AppText variant="muted" style={styles.version}>
          {t('settings.version', { version: Constants.expoConfig?.version ?? '–' })}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  footer: { gap: 4, marginTop: 'auto', alignItems: 'center' },
  version: { textAlign: 'center' },
});
