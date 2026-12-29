import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Sheet } from '@/components/Sheet';
import { platformIcon } from '@/features/platformIcons';

import { useMainAccount, useSetMainAccount } from './mainAccount';

/** Fragt nach dem Main-Account, solange bei mehreren Konten keins gewählt ist (D-104). */
export function MainAccountPrompt() {
  const { t } = useTranslation();
  const { connected, missing } = useMainAccount();
  const set = useSetMainAccount();
  const [later, setLater] = useState(false);
  if (!missing || later) return null;
  return (
    <Sheet
      testID="main-account-prompt"
      title={t('mainAccount.title')}
      subtitle={t('mainAccount.body')}
      closeLabel={t('mainAccount.later')}
      onClose={() => setLater(true)}
    >
      {set.isError ? (
        <AppText variant="error" role="alert">
          {t('common.errorGeneric')}
        </AppText>
      ) : null}
      <View role="radiogroup" aria-label={t('mainAccount.title')} style={{ gap: 10 }}>
        {connected.map((a) => (
          <ChoiceRow
            key={a.id}
            icon={platformIcon(a.platform as 'instagram')}
            title={`${t(`platforms.${a.platform as 'instagram'}`)} · ${a.display_name}`}
            selected={false}
            disabled={set.isPending}
            onPress={() => set.mutate(a.id)}
          />
        ))}
      </View>
    </Sheet>
  );
}
