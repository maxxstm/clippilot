import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';

import { STORE_APP } from '@/lib/storeApp';

import type { LimitInfo } from './billing';

/** Kontingent leer: was los ist und wann es weitergeht. */
export function LimitReached({ info }: { info: LimitInfo }) {
  const { t, i18n } = useTranslation();
  const date = info.resetsAt
    ? new Date(info.resetsAt).toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' })
    : null;
  return (
    <View style={styles.box} testID="limit-reached">
      <AppText variant="title" center>
        {t('billing.limit.title')}
      </AppText>
      <AppText variant="muted" center>
        {t('billing.limit.export', { count: info.limit ?? 0 })}
        {date ? ` ${t('billing.limit.resets', { date })}` : ''}
      </AppText>
      <AppText variant="muted" center>
        {t('billing.limit.saved')}
      </AppText>
    </View>
  );
}

LimitReached.Actions = function Actions({
  info,
  onCoins,
  onBack,
}: {
  info: LimitInfo;
  onCoins: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const enough = info.coinPrice !== null && info.coins >= info.coinPrice;
  // Store-Ausgabe: nichts kaufen und keine Münzen aus dem Web einlösen (D-086)
  if (STORE_APP) return <Button variant="ghost" label={t('editor.backToCut')} onPress={onBack} />;
  return (
    <>
      {enough ? (
        <Button
          testID="limit-coins"
          label={t('billing.limit.useCoins', { count: info.coinPrice ?? 0 })}
          accessibilityHint={t('billing.balance', { count: info.coins })}
          onPress={onCoins}
        />
      ) : (
        <Button
          testID="limit-more"
          label={t('billing.limit.more')}
          onPress={() => router.push('/subscription' as Href)}
        />
      )}
      <Button variant="ghost" label={t('editor.backToCut')} onPress={onBack} />
    </>
  );
};

const styles = StyleSheet.create({ box: { flex: 1, justifyContent: 'center', gap: 12 } });
