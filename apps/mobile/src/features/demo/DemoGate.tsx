import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState, LoadingState } from '@/components/StateViews';

import { useDemoSwitch } from './useDemo';

/** Für Seiten, auf denen es um echte Konten oder Verträge geht: erst die Demo ausschalten, dann weiter. */
export function DemoGate({ body, children }: { body: string; children: ReactNode }) {
  const { t } = useTranslation();
  const demo = useDemoSwitch();
  if (demo.busy) return <LoadingState />;
  if (!demo.on) return children;
  return (
    <EmptyState
      icon="flask-outline"
      title={t('demo.gateTitle')}
      body={body}
      action={{ label: t('demo.turnOff'), onPress: demo.toggle, testID: 'demo-off' }}
    />
  );
}
