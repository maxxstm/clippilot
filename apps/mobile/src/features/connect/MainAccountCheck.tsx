import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChoiceRow } from '@/components/ChoiceRow';

import { useMainAccount, useSetMainAccount } from './mainAccount';

/** Häkchen nach dem Verbinden eines weiteren Kontos (D-104). */
export function MainAccountCheck({ accountId }: { accountId: string }) {
  const { t } = useTranslation();
  const { mainId, connected } = useMainAccount();
  const set = useSetMainAccount();
  const [previous, setPrevious] = useState<string | null>(null);
  const checked = mainId === accountId;
  // Ein einzelnes Konto ist ohnehin das Main-Account; war es das schon vorher, gibt es nichts zu wählen
  if (mainId === undefined || connected.length < 2 || (checked && previous === null && !set.isSuccess)) return null;
  return (
    <View style={{ alignSelf: 'stretch', gap: 8 }}>
      <ChoiceRow
        multiple
        title={t('mainAccount.check')}
        subtitle={t('mainAccount.checkHint')}
        selected={checked}
        disabled={set.isPending}
        onPress={() => {
          if (!checked) setPrevious(mainId);
          set.mutate(checked ? previous : accountId);
        }}
      />
      {set.isError ? (
        <AppText variant="error" role="alert">
          {t('common.errorGeneric')}
        </AppText>
      ) : null}
    </View>
  );
}
