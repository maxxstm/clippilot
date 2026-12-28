import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/Button';
import { PageHead } from '@/components/PageHead';
import { Screen } from '@/components/Screen';
import { LegalLinks } from '@/features/plans/LegalLinks';

import { FormatPicker } from './FormatPicker';
import { useStart } from './useStart';

/** Erste Auswahl nach der Startanimation. Danach folgen Anmeldung und Setup. */
export function FormatWelcome({ signedIn }: { signedIn?: boolean }) {
  const { t } = useTranslation();
  const { start, save } = useStart();
  const [format, setFormat] = useState(start.format ?? 'follow_the_money');
  return (
    <Screen
      footer={
        <>
          <Button label={t('common.next')} onPress={() => save({ seen: true, format })} />
          {signedIn ? null : (
            <Button
              variant="ghost"
              label={t('formats.haveAccount')}
              onPress={() => save({ seen: true, format: null })}
            />
          )}
        </>
      }
    >
      <PageHead title={t('formats.title')} body={t('formats.subtitle')} />
      <FormatPicker value={format} onChange={setFormat} />
      {/* Am Ende der Seite statt in der Fußleiste, sonst verdecken sie auf dem Handy die Auswahl */}
      {signedIn ? null : <LegalLinks />}
    </Screen>
  );
}
