import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';

// TODO(phase-3): Upload, Clip-Verwaltung und Render-Start. Siehe docs/DECISIONS.md D-010.
export default function EditorScreen() {
  const { t } = useTranslation();
  return (
    <Screen edges={['left', 'right']}>
      <EmptyState icon="film-outline" title={t('editor.emptyTitle')} body={t('editor.emptyBody')} />
    </Screen>
  );
}
