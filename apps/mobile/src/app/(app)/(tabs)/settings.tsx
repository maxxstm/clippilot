import Constants from 'expo-constants';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/features/auth/AuthProvider';
import { signOut } from '@/features/auth/authApi';
import {
  APP_SECRET_NAMES,
  useAppSecrets,
  useConnectInstagram,
  useDisconnectAccount,
  useIsAdmin,
  useSocialAccounts,
} from '@/features/settings/api';
import { SecretRow } from '@/features/settings/SecretRow';
import { BrandSwitcher } from '@/features/profile/BrandSwitcher';
import { NicheDetails } from '@/features/profile/NicheDetails';
import { envResult } from '@/lib/env';

type IgResult = 'verbunden' | 'fehler' | 'abgebrochen';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const { instagram } = useLocalSearchParams<{ instagram?: string }>();
  const isAdmin = useIsAdmin();
  const secrets = useAppSecrets(isAdmin.data === true);
  const accounts = useSocialAccounts();
  const connect = useConnectInstagram();
  const disconnect = useDisconnectAccount();

  const ig = accounts.data?.find((a) => a.platform === 'instagram' && a.status === 'connected');
  const igKeysMissing =
    isAdmin.data === true &&
    !!secrets.data &&
    (!secrets.data.has('instagram_app_id') || !secrets.data.has('instagram_app_secret'));
  const result = (['verbunden', 'fehler', 'abgebrochen'] as const).includes(instagram as IgResult)
    ? (instagram as IgResult)
    : null;
  const redirectUrl = envResult.ok ? `${envResult.env.supabaseUrl}/functions/v1/instagram-oauth` : '';

  return (
    <Screen edges={['left', 'right']}>
      <BrandSwitcher />
      <NicheDetails />

      <View style={styles.section}>
        <AppText variant="heading">{t('settings.account')}</AppText>
        <AppText variant="muted">{t('settings.signedInAs', { email: session?.user.email ?? '' })}</AppText>
      </View>

      <View style={styles.section}>
        <AppText variant="heading">{t('settings.connections')}</AppText>
        {result ? (
          <AppText variant={result === 'verbunden' ? 'body' : 'error'} role="status">
            {t(`settings.instagram.result.${result}`)}
          </AppText>
        ) : null}
        <Card testID="instagram-card">
          <View style={styles.head}>
            <AppText variant="label">{t('settings.instagram.title')}</AppText>
            {ig ? <Badge label="✓" tone="success" /> : null}
          </View>
          <AppText variant="muted">
            {ig
              ? t('settings.instagram.connected', { name: ig.display_name ?? '' })
              : t('settings.instagram.notConnected')}
          </AppText>
          {igKeysMissing ? <AppText variant="muted">{t('settings.instagram.needsKeys')}</AppText> : null}
          {ig ? (
            <Button
              label={t('settings.instagram.disconnect')}
              variant="ghost"
              onPress={() => disconnect.mutate(ig.id)}
              loading={disconnect.isPending}
            />
          ) : (
            <Button
              label={t('settings.instagram.connect')}
              variant="secondary"
              onPress={() => connect.mutate()}
              loading={connect.isPending}
              disabled={Platform.OS !== 'web' || igKeysMissing}
            />
          )}
          {connect.isError ? <AppText variant="error">{t('settings.instagram.result.fehler')}</AppText> : null}
        </Card>
        <Card>
          <AppText variant="label">{t('settings.shareOnly.title')}</AppText>
          <AppText variant="muted">{t('settings.shareOnly.body')}</AppText>
        </Card>
      </View>

      {isAdmin.data ? (
        <View style={styles.section} testID="app-keys">
          <AppText variant="heading">{t('settings.keys.title')}</AppText>
          <AppText variant="muted">{t('settings.keys.body')}</AppText>
          <Card>
            {APP_SECRET_NAMES.map((name) => (
              <SecretRow key={name} name={name} hint={secrets.data?.get(name)?.hint} />
            ))}
            <AppText variant="muted" selectable>
              {t('settings.keys.redirect', { url: redirectUrl })}
            </AppText>
          </Card>
        </View>
      ) : null}

      <Button label={t('auth.signOut')} variant="ghost" onPress={() => void signOut()} />
      <AppText variant="muted" style={styles.version}>
        {t('settings.version', { version: Constants.expoConfig?.version ?? '–' })}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  version: { marginTop: 'auto', textAlign: 'center' },
});
