import { useTranslation } from 'react-i18next';

import { TogglePill } from '@/components/TogglePill';

import { useDemoSwitch } from './useDemo';

/** Oben rechts im Profil: ganze App mit Beispieldaten ansehen (D-083). */
export function DemoToggle() {
  const { t } = useTranslation();
  const { on, busy, toggle } = useDemoSwitch();
  return (
    <TogglePill
      testID="demo-toggle"
      on={on}
      icon={on ? 'flask' : 'flask-outline'}
      text={t(on ? 'demo.on' : 'demo.off')}
      label={t('demo.label')}
      disabled={busy}
      onToggle={toggle}
    />
  );
}
