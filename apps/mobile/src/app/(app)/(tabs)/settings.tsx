import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/features/auth/AuthProvider';
import { signOut } from '@/features/auth/authApi';
import { DemoToggle } from '@/features/demo/DemoToggle';
import { useDemo } from '@/features/demo/useDemo';
import { openLegal } from '@/features/account/legal';
import { setEmbedConsent, useEmbedConsent } from '@/features/ideas/useEmbedConsent';
import { useBilling } from '@/features/plans/billing';
import { useProfile } from '@/features/profile/api';
import { BrandSwitcher } from '@/features/profile/BrandSwitcher';
import { useActiveBrand } from '@/features/profile/brands';
import { useBrandAccounts, useBrandFormats, useModelReels } from '@/features/profile/niche';
import { useDevice, useReminderSettings } from '@/features/reminders/api';
import { useEpisodes, useSeries, useSeriesTemplate } from '@/features/series/api';
import { useSocialAccounts } from '@/features/settings/api';
import { STORE_APP } from '@/lib/storeApp';
import { lightFor } from '@/theme/colors';

/** Profil-Tab als kurze Übersicht; Details auf eigenen Seiten (Max, 2026-12-16: mobil weniger scrollen). */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const { brand } = useActiveBrand();
  const demo = useDemo();
  const embeds = useEmbedConsent();
  const accounts = useBrandAccounts(brand?.id);
  const formats = useBrandFormats(brand?.id);
  const reels = useModelReels(brand?.id);
  const social = useSocialAccounts();
  const profile = useProfile();
  const billing = useBilling();
  const device = useDevice();
  const reminders = useReminderSettings();
  const template = useSeriesTemplate();
  const series = useSeries();
  const episodes = useEpisodes(series.data?.id);

  const go = (href: Href) => () => router.push(href);
  const activeFormats = (formats.data ?? []).filter((f) => f.active).length;
  const hasAccount = Boolean(billing.data?.subscription || billing.data?.coins);
  const waiting = (episodes.data ?? []).filter((e) => e.status === 'review').length;
  const connected = (social.data ?? []).filter((a) => a.status === 'connected');

  return (
    <Screen kind="tab" glow={lightFor(1).scene[0]}>
      <ScreenHeader title={t('tabs.settings')} right={<DemoToggle />} badge={false} />
      {demo ? <Notice icon="flask-outline" text={t('demo.notice')} /> : null}
      <BrandSwitcher />

      <List title={t('menu.app')}>
        <ListRow
          icon="link-outline"
          iconTone={connected.length ? 'success' : 'accent'}
          title={t('menu.connections')}
          subtitle={
            connected.length
              ? connected.map((a) => t(`platforms.${a.platform as 'instagram'}`)).join(' · ')
              : t('menu.connectionsOff')
          }
          onPress={go('/connections')}
          testID="menu-connections"
        />
        {reminders.isSuccess ? (
          <ListRow
            icon="notifications-outline"
            iconTone={device.data === 'on' ? 'success' : 'accent'}
            title={t('reminders.title')}
            subtitle={t(device.data === 'on' ? 'reminders.on' : 'reminders.off')}
            onPress={go('/reminders' as Href)}
            testID="menu-reminders"
          />
        ) : null}
        {STORE_APP ? null : (
          <ListRow
            icon="diamond-outline"
            title={t('plans.menu')}
            subtitle={t(profile.data?.plan === 'free' ? 'plans.menuFree' : 'plans.menuPaid')}
            onPress={go((hasAccount ? '/subscription' : '/plans') as Href)}
            testID="menu-plans"
          />
        )}
      </List>

      {brand ? (
        <List title={t('menu.niche', { name: brand.name })}>
          <ListRow
            icon="create-outline"
            title={t('menu.edit')}
            subtitle={brand.niche}
            lines={1}
            onPress={go('/profile')}
            testID="menu-edit"
          />
          <ListRow
            icon="trending-up-outline"
            title={t('trends.title')}
            subtitle={t('trends.teaser')}
            lines={1}
            onPress={go('/trends' as Href)}
            testID="menu-trends"
          />
          <ListRow
            icon="flame-outline"
            title={t('menu.reels')}
            subtitle={reels.data?.length ? t('menu.reelsCount', { count: reels.data.length }) : t('menu.reelsEmpty')}
            lines={1}
            onPress={go('/niche/reels')}
            testID="menu-reels"
          />
          {template.data ? (
            <ListRow
              icon="play-circle-outline"
              iconTone={series.data?.active ? 'success' : 'accent'}
              title={t('series.menu')}
              subtitle={
                waiting
                  ? t('series.menuWaiting', { count: waiting })
                  : series.data
                    ? t(series.data.active ? 'series.running' : 'series.paused')
                    : t('series.menuOff', { name: t(`series.templates.${template.data.id}.name`) })
              }
              lines={1}
              onPress={go('/series' as Href)}
              testID="menu-series"
            />
          ) : null}
          <ListRow
            icon="repeat-outline"
            title={t('menu.formats')}
            subtitle={formats.data?.length ? t('menu.formatsCount', { count: activeFormats }) : t('menu.formatsEmpty')}
            lines={1}
            onPress={go('/niche/formats')}
            testID="menu-formats"
          />
          <ListRow
            icon="at-outline"
            title={t('menu.accounts')}
            subtitle={
              accounts.data?.length ? accounts.data.map((a) => `@${a.handle}`).join(' · ') : t('menu.accountsEmpty')
            }
            lines={1}
            onPress={go('/niche/accounts')}
            testID="menu-accounts"
          />
          <ListRow
            icon="sparkles-outline"
            title={t('setup.redo')}
            subtitle={t('setup.redoHint')}
            lines={1}
            onPress={go('/setup')}
            testID="menu-setup"
          />
        </List>
      ) : null}

      <List title={t('account.section')}>
        <ListRow
          icon="play-circle-outline"
          iconTone={embeds ? 'success' : 'accent'}
          title={t('legal.embeds')}
          subtitle={t(embeds ? 'legal.embedsOn' : 'legal.embedsOff')}
          onPress={() => setEmbedConsent(!embeds)}
          testID="menu-embeds"
        />
        <ListRow
          icon="shield-checkmark-outline"
          title={t('legal.privacy')}
          onPress={() => openLegal('privacy')}
          testID="menu-privacy"
        />
        <ListRow
          icon="document-text-outline"
          title={t('legal.terms')}
          onPress={() => openLegal('terms')}
          testID="menu-terms"
        />
        <ListRow
          icon="person-remove-outline"
          title={t('account.delete')}
          onPress={go('/delete-account' as Href)}
          testID="menu-delete-account"
        />
      </List>

      <View style={styles.footer}>
        <AppText variant="caption">{t('settings.signedInAs', { email: session?.user.email ?? '' })}</AppText>
        <Button
          label={t('auth.signOut')}
          icon="log-out-outline"
          variant="ghost"
          size="sm"
          onPress={() => void signOut()}
        />
        <AppText variant="caption">{t('settings.version', { version: Constants.expoConfig?.version ?? '–' })}</AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ footer: { gap: 4, marginTop: 'auto', alignItems: 'center' } });
