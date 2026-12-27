import { useTranslation } from 'react-i18next';

import { TogglePill } from '@/components/TogglePill';

/** Oben rechts auf Heute: Text zum Reel ein- oder ausblenden. */
export function ReelTextToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <TogglePill
      testID="reel-text-toggle"
      on={on}
      icon={on ? 'eye-outline' : 'eye-off-outline'}
      text={t(on ? 'today.reelTextOn' : 'today.reelTextOff')}
      label={t('today.reelText')}
      onToggle={onToggle}
    />
  );
}
