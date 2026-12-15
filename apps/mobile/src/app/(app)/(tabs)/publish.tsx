import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';

// TODO(phase-4): Publisher-Adapter und posts-Log. Siehe docs/DECISIONS.md D-010.
export default function PublishScreen() {
  const { t } = useTranslation();
  return (
    <Screen edges={['left', 'right']}>
      <EmptyState icon="paper-plane-outline" title={t('publish.emptyTitle')} body={t('publish.emptyBody')} />
    </Screen>
  );
}
