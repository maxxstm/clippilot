import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { STORE_APP } from '@/lib/storeApp';
import { useTheme } from '@/theme/useTheme';

import type { LimitInfo } from './billing';

/** Kontingent leer: was los ist und wann es weitergeht. */
export function LimitReached({ info }: { info: LimitInfo }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const date = info.resetsAt
    ? new Date(info.resetsAt).toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' })
    : null;
  return (
    <View style={styles.box} testID="limit-reached">
      <View aria-hidden style={[styles.icon, { backgroundColor: colors.surfaceRaised }]}>
        <Icon name="hourglass-outline" size={28} tone="highlight" />
      </View>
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
  // Store-Ausgabe: nichts kaufen und keine Münzen aus dem Web einlösen (D-087)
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

const styles = StyleSheet.create({
  box: { flex: 1, justifyContent: 'center', gap: 12 },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
