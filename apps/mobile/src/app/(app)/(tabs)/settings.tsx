import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/features/auth/AuthProvider';
import { signOut } from '@/features/auth/authApi';
import { DemoToggle } from '@/features/demo/DemoToggle';
import { useDemo } from '@/features/demo/useDemo';
import { openLegal } from '@/features/account/legal';
import { useCampaigns } from '@/features/earn/api';
import { MainAccountPrompt } from '@/features/connect/MainAccountPrompt';
import { setEmbedConsent, useEmbedConsent } from '@/features/ideas/useEmbedConsent';
import { useBilling } from '@/features/plans/billing';
import { useProfile } from '@/features/profile/api';
import { BrandSwitcher } from '@/features/profile/BrandSwitcher';
import { MenuIcon, MenuTile, ProfileSection, TileGrid } from '@/features/profile/ProfileMenu';
import { useActiveBrand } from '@/features/profile/brands';
import { channelNames } from '@/features/profile/channels';
import { ACCOUNT_PLATFORMS, useBrandAccounts, useBrandFormats, useModelReels } from '@/features/profile/niche';
import { useDevice, useReminderSettings } from '@/features/reminders/api';
import { useEpisodes, useSeries, useSeriesTemplate } from '@/features/series/api';
import { useSocialAccounts } from '@/features/settings/api';
import { useTrends } from '@/features/trends/api';
import { profileHandle } from '@/features/trends/model';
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
  const trends = useTrends();
  const campaigns = useCampaigns();
  const social = useSocialAccounts();
  const profile = useProfile();
  const billing = useBilling();
  const device = useDevice();
  const reminders = useReminderSettings();
  const template = useSeriesTemplate();
  const series = useSeries();
  const episodes = useEpisodes(series.data?.id);

  const running = (campaigns.data ?? []).filter((c) => !c.ended).length;
  const go = (href: Href) => () => router.push(href);
  const activeFormats = (formats.data ?? []).filter((f) => f.active).length;
  const hasAccount = Boolean(billing.data?.subscription || billing.data?.coins);
  const waiting = (episodes.data ?? []).filter((e) => e.status === 'review').length;
  const creators = (reels.data ?? []).flatMap((r) => profileHandle(r.url) ?? []);
  const creatorNames = creators
    .slice(0, 2)
    .map((h) => `@${h}`)
    .join(' · ');
  const connected = (social.data ?? []).filter((a) => a.status === 'connected');
  const channels = channelNames(ACCOUNT_PLATFORMS, accounts.data ?? [], connected, profile.data?.main_account_id);

  return (
    <Screen kind="tab" glow={lightFor(1).scene[0]}>
      <ScreenHeader title={t('tabs.settings')} right={<DemoToggle />} badge={false} />
      {demo ? <Notice icon="flask-outline" text={t('demo.notice')} /> : null}
      <BrandSwitcher />
      <MainAccountPrompt />

      <ProfileSection title={t('menu.app')}>
        <List>
          <ListRow
            leading={<MenuIcon name="link-outline" />}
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
              leading={<MenuIcon name="notifications-outline" />}
              title={t('reminders.title')}
              subtitle={t(device.data === 'on' ? 'reminders.on' : 'reminders.off')}
              onPress={go('/reminders' as Href)}
              testID="menu-reminders"
            />
          ) : null}
          {STORE_APP ? null : (
            <ListRow
              leading={<MenuIcon name="diamond-outline" />}
              title={t('plans.menu')}
              subtitle={t(profile.data?.plan === 'free' ? 'plans.menuFree' : 'plans.menuPaid')}
              onPress={go((hasAccount ? '/subscription' : '/plans') as Href)}
              testID="menu-plans"
            />
          )}
        </List>
      </ProfileSection>

      {brand ? (
        <ProfileSection title={t('menu.niche', { name: brand.name })}>
          <List>
            <ListRow
              leading={<MenuIcon name="create-outline" />}
              title={t('menu.edit')}
              subtitle={brand.niche}
              lines={1}
              onPress={go('/profile')}
              testID="menu-edit"
            />
          </List>
          <TileGrid>
            <MenuTile
              icon="trending-up-outline"
              title={t('trends.title')}
              subtitle={trends.data?.length ? t('trends.count', { count: trends.data.length }) : t('trends.teaser')}
              onPress={go('/trends' as Href)}
              testID="menu-trends"
            />
            <MenuTile
              icon="flame-outline"
              title={t('menu.reels')}
              subtitle={
                creatorNames
                  ? (reels.data?.length ?? 0) > 2
                    ? t('menu.reelsMore', { names: creatorNames, count: (reels.data?.length ?? 0) - 2 })
                    : creatorNames
                  : reels.data?.length
                    ? t('menu.reelsCount', { count: reels.data.length })
                    : t('menu.reelsEmpty')
              }
              onPress={go('/niche/reels')}
              testID="menu-reels"
            />
            {template.data ? (
              <MenuTile
                icon="play-circle-outline"
                title={t('series.menu')}
                subtitle={
                  waiting
                    ? t('series.menuWaiting', { count: waiting })
                    : series.data
                      ? t(series.data.active ? 'series.running' : 'series.paused')
                      : t('series.menuOff', { name: t(`series.templates.${template.data.id}.name`) })
                }
                onPress={go('/series' as Href)}
                testID="menu-series"
              />
            ) : null}
            <MenuTile
              icon="cash-outline"
              title={t('earn.title')}
              subtitle={running ? t('earn.menuCount', { count: running }) : t('earn.menuEmpty')}
              onPress={go('/earn' as Href)}
              testID="menu-earn"
            />
            <MenuTile
              icon="repeat-outline"
              title={t('menu.formats')}
              subtitle={
                formats.data?.length ? t('menu.formatsCount', { count: activeFormats }) : t('menu.formatsEmpty')
              }
              onPress={go('/niche/formats')}
              testID="menu-formats"
            />
            <MenuTile
              icon="at-outline"
              title={t('menu.accounts')}
              subtitle={channels.length ? channels.join(' · ') : t('menu.accountsEmpty')}
              onPress={go('/niche/accounts')}
              testID="menu-accounts"
            />
            <MenuTile
              icon="sparkles-outline"
              title={t('setup.redo')}
              subtitle={t('setup.redoHint')}
              onPress={go('/setup')}
              testID="menu-setup"
            />
          </TileGrid>
        </ProfileSection>
      ) : null}

      <ProfileSection title={t('account.section')}>
        <List>
          <ListRow
            leading={quiet('play-circle-outline')}
            title={t('legal.embeds')}
            subtitle={t(embeds ? 'legal.embedsOn' : 'legal.embedsOff')}
            onPress={() => setEmbedConsent(!embeds)}
            testID="menu-embeds"
          />
          <ListRow
            leading={quiet('shield-checkmark-outline')}
            title={t('legal.privacy')}
            onPress={() => openLegal('privacy')}
            testID="menu-privacy"
          />
          <ListRow
            leading={quiet('document-text-outline')}
            title={t('legal.terms')}
            onPress={() => openLegal('terms')}
            testID="menu-terms"
          />
          <ListRow
            leading={quiet('person-remove-outline')}
            title={t('account.delete')}
            onPress={go('/delete-account' as Href)}
            testID="menu-delete-account"
          />
        </List>
      </ProfileSection>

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

/** Rechtliches bleibt bewusst leise: Symbol ohne Fläche. */
function quiet(name: IconName) {
  return (
    <View style={styles.quiet}>
      <Icon name={name} size={20} tone="textMuted" />
    </View>
  );
}

const styles = StyleSheet.create({
  quiet: { width: 40, alignItems: 'center' },
  footer: { gap: 4, marginTop: 'auto', alignItems: 'center' },
});
