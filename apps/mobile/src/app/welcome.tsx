import { useTranslation } from 'react-i18next';

import { FormatWelcome } from '@/features/formats/FormatWelcome';
import { useStart } from '@/features/formats/useStart';
import { useTrialRequired } from '@/features/plans/billing';
import { TrialOffer } from '@/features/plans/TrialOffer';
import { TimeCheckFlow } from '@/features/timecheck/TimeCheckFlow';

/** Erstes Öffnen: Zeitrechnung (D-106), Abo-Wahl (D-107), dann die Vorlage (D-073). */
export default function WelcomeScreen() {
  const { t } = useTranslation();
  const { start, save } = useStart();
  const required = useTrialRequired();
  const onLogin = () => save({ seen: true });
  if (!start.check) return <TimeCheckFlow onDone={(check) => save({ check })} onLogin={onLogin} />;
  if (!start.pick)
    return (
      <TrialOffer
        initial={null}
        check={start.check}
        trial
        actionLabel={required ? undefined : t('common.next')}
        note={required ? t('trial.afterLogin') : t('trial.soon')}
        onContinue={(pick) => save({ pick })}
        secondary={{ label: t('formats.haveAccount'), onPress: onLogin }}
      />
    );
  return <FormatWelcome />;
}
