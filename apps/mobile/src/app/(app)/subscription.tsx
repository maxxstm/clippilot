import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { ProgressBar } from '@/components/Progress';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { USAGE_KINDS, useBilling, useContracts, usePortal, useResume } from '@/features/plans/billing';
import { CoinSheet } from '@/features/plans/CoinSheet';
import { canWithdraw, COINS, formatPrice } from '@/features/plans/model';
import { LoyaltyList } from '@/features/plans/LoyaltyList';
import { useBillingError } from '@/features/plans/useBillingError';
import { STORE_APP } from '@/lib/storeApp';
import { useTheme } from '@/theme/useTheme';

const COIN = require('../../../assets/coins/muenze.png');

export default function SubscriptionRoute() {
  // Kein Verkauf in der Store-Ausgabe (D-087)
  return STORE_APP ? <Redirect href="/" /> : <SubscriptionScreen />;
}

/** Abo, Verbrauch, Münzen und Vertrag auf einen Blick (D-084). */
function SubscriptionScreen() {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const { done } = useLocalSearchParams<{ done?: string }>();
  const contracts = useContracts();
  const arrived = !done || Boolean(contracts.data?.some((c) => c.id === done));
  // Nach der Kasse dauert es ein paar Sekunden, bis Stripe die Zahlung meldet
  const billing = useBilling(() => arrived);
  const [checked, setChecked] = useState(0);
  if (!arrived && billing.dataUpdatedAt > checked) {
    setChecked(billing.dataUpdatedAt);
    void contracts.refetch();
  }
  const portal = usePortal();
  const resume = useResume();
  const errorText = useBillingError();
  const [pack, setPack] = useState<number | null>(null);

  if (billing.isPending || contracts.isPending) return <LoadingState />;
  if (billing.isError || contracts.isError)
    return (
      <ErrorState
        onRetry={() => {
          void billing.refetch();
          void contracts.refetch();
        }}
      />
    );
  const b = billing.data;
  const sub = b.subscription;
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' });
  const contractPage = (kind: 'cancel' | 'withdraw') => () => router.push(`/contract?kind=${kind}` as Href);
  const withdrawable = contracts.data.some((c) => canWithdraw(c.paid_at, c.status));
  const error = portal.error ?? resume.error;

  return (
    <Screen kind="stack">
      {done ? (
        <Notice tone={arrived ? 'success' : 'info'} text={t(arrived ? 'billing.thanks' : 'billing.waiting')} />
      ) : null}
      {error ? <Notice tone="danger" text={errorText(error)} /> : null}

      <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.xl }]} testID="my-plan">
        <View style={styles.head}>
          <AppText variant="heading">{t(`plans.${sub?.plan ?? 'free'}.name`)}</AppText>
          {b.test && sub ? <Badge tone="info" label={t('billing.test')} /> : null}
        </View>
        {sub ? (
          <View style={styles.price}>
            <AppText variant="label">
              {formatPrice(sub.amount, i18n.language)} {t(`plans.per.${sub.billing}`)}
            </AppText>
            <AppText variant="muted">
              {t(sub.cancels ? 'billing.endsAt' : 'billing.renewsAt', { date: day(sub.periodEnd) })}
            </AppText>
          </View>
        ) : (
          <AppText variant="muted">{t('plans.menuFree')}</AppText>
        )}
        {!sub ? (
          <Button label={t('billing.showPlans')} onPress={() => router.push('/plans' as Href)} testID="show-plans" />
        ) : sub.cancels ? (
          <Button label={t('billing.resume')} loading={resume.isPending} onPress={() => resume.mutate()} />
        ) : (
          <Button
            variant="secondary"
            external
            label={t('billing.change')}
            loading={portal.isPending && portal.variables}
            onPress={() => portal.mutate(true)}
          />
        )}
      </View>

      {b.enforced ? (
        <List title={t('billing.usage')} testID="usage">
          {USAGE_KINDS.flatMap((kind) => {
            const u = b.usage[kind];
            if (!u) return [];
            const count = u.limit === null ? t('billing.unlimited') : t('billing.of', { used: u.used, limit: u.limit });
            return [
              <ListRow
                key={kind}
                title={t(`billing.kinds.${kind}`)}
                subtitle={u.resetsAt ? t('billing.resetsAt', { date: day(u.resetsAt) }) : undefined}
                right={<AppText variant="label">{count}</AppText>}
              >
                {u.limit !== null ? (
                  <ProgressBar
                    value={u.used / Math.max(1, u.limit)}
                    label={`${t(`billing.kinds.${kind}`)}: ${count}`}
                  />
                ) : null}
              </ListRow>,
            ];
          })}
        </List>
      ) : null}

      {sub && b.loyalty ? <LoyaltyList plan={sub.plan} loyalty={b.loyalty} cancels={sub.cancels} /> : null}

      {sub || b.coins > 0 ? (
        <View style={styles.coins}>
          <View style={styles.balance}>
            <Image aria-hidden source={COIN} style={styles.coin} />
            <View style={styles.text}>
              <AppText variant="heading">{t('billing.balance', { count: b.coins })}</AppText>
              <AppText variant="muted">{t('billing.coinsBody')}</AppText>
            </View>
          </View>
          {sub && b.canBuy ? (
            <List testID="coin-packs">
              {COINS.map(({ coins, cents }) => (
                <ListRow
                  key={coins}
                  title={t('billing.coins', { count: coins })}
                  right={<AppText variant="label">{formatPrice(cents, i18n.language)}</AppText>}
                  onPress={() => setPack(coins)}
                  testID={`coins-${coins}`}
                />
              ))}
            </List>
          ) : null}
        </View>
      ) : null}

      {contracts.data.length ? (
        <List title={t('billing.contract')}>
          <ListRow
            icon="receipt-outline"
            title={t('billing.invoices')}
            subtitle={t('billing.invoicesHint')}
            onPress={() => portal.mutate(false)}
          />
          {sub && !sub.cancels ? (
            <ListRow
              icon="exit-outline"
              title={t('contract.cancel.open')}
              onPress={contractPage('cancel')}
              testID="cancel-contract"
            />
          ) : null}
          {withdrawable ? (
            <ListRow
              icon="arrow-undo-outline"
              title={t('contract.withdraw.open')}
              subtitle={t('billing.withdrawHint')}
              onPress={contractPage('withdraw')}
              testID="withdraw-contract"
            />
          ) : null}
        </List>
      ) : null}
      {pack ? <CoinSheet coins={pack} onClose={() => setPack(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  price: { gap: 2 },
  coins: { gap: 12 },
  balance: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  coin: { width: 62, height: 58 },
  text: { flex: 1, gap: 2 },
});
