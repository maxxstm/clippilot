import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title">{t('notFound.title')}</AppText>
      <Button label={t('notFound.home')} onPress={() => router.replace('/')} />
    </Screen>
  );
}
