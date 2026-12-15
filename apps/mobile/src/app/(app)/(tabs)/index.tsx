import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';

// TODO(phase-2): Ideen-Karten aus daily_ideas laden (IdeaGenerator + Cron). Siehe docs/DECISIONS.md D-010.
export default function TodayScreen() {
  const { t } = useTranslation();
  return (
    <Screen edges={['left', 'right']}>
      <EmptyState icon="bulb-outline" title={t('today.emptyTitle')} body={t('today.emptyBody')} />
    </Screen>
  );
}
