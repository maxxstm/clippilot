import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <Screen>
      <EmptyState
        icon="compass-outline"
        title={t('notFound.title')}
        body={t('notFound.body')}
        action={{ label: t('notFound.home'), onPress: () => router.replace('/') }}
      />
    </Screen>
  );
}
