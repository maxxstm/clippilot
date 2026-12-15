import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/features/auth/AuthProvider';
import { signOut } from '@/features/auth/authApi';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { session } = useAuth();
  return (
    <Screen edges={['left', 'right']}>
      <View style={{ gap: 8 }}>
        <AppText variant="heading">{t('settings.account')}</AppText>
        <AppText variant="muted">{t('settings.signedInAs', { email: session?.user.email ?? '' })}</AppText>
      </View>
      <Button label={t('settings.profile')} variant="secondary" onPress={() => router.push('/profile')} />
      <Button label={t('auth.signOut')} variant="ghost" onPress={() => void signOut()} />
      <AppText variant="muted" style={{ marginTop: 'auto', textAlign: 'center' }}>
        {t('settings.version', {
          version: Constants.expoConfig?.version ?? '–',
        })}
      </AppText>
    </Screen>
  );
}
