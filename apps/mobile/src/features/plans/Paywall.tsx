import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button, IconButton } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { lightFor } from '@/theme/colors';
import { layout, transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { useSaveWaitlist, useWaitlist } from './api';
import { useBilling, useCheckout } from './billing';
import { Comparison } from './Comparison';
import {
  AUTOPILOT_VIDEOS,
  BILLINGS,
  EXPORTS,
  formatPrice,
  loyaltyCoins,
  PAID_PLANS,
  perMonth,
  PRICES,
  yearlySaving,
  type Billing,
  type PaidPlan,
} from './model';
import { useBillingError } from './useBillingError';

/** Gilt für jedes Abo; der Widerruf erstattet den ganzen Betrag (D-084) */
const TRUST = [
  { key: 'refund', icon: 'shield-checkmark-outline' },
  { key: 'cancel', icon: 'calendar-outline' },
  { key: 'methods', icon: 'card-outline' },
] as const;

/** Abo-Seite: zwei Abos zur Wahl, was im gewählten steckt und der Vergleich mit Gratis (D-079). */
export function Paywall({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const waitlist = useWaitlist();
  const save = useSaveWaitlist();
  const billingState = useBilling();
  const checkout = useCheckout();
  const errorText = useBillingError();
  const [picked, setPicked] = useState<PaidPlan | null>(null);
  const [pickedBilling, setBilling] = useState<Billing | null>(null);

  const joined = waitlist.data ?? null;
  const plan = picked ?? joined?.plan ?? 'creator';
  const billing = pickedBilling ?? joined?.billing ?? 'yearly';
  const onList = joined?.plan === plan && joined.billing === billing;
  const wide = width >= layout.wide;
  const name = t(`plans.${plan}.name`);
  const canBuy = billingState.data?.canBuy && !billingState.data.subscription;

  return (
    <Screen
      wide={wide}
      glow={lightFor(1).scene[0]}
      footer={
        <View testID="paywall-footer" style={styles.footer}>
          {save.isError ? <Notice tone="danger" text={t('plans.error')} /> : null}
          {checkout.isError ? <Notice tone="danger" text={errorText(checkout.error)} /> : null}
          {canBuy ? null : (
            <AppText variant="caption" center accessibilityLiveRegion="polite">
              {onList ? t('plans.joined', { plan: name }) : t('plans.soon')}
            </AppText>
          )}
          {canBuy ? (
            <>
              <Button
                testID="paywall-buy"
                label={t('billing.choose', { plan: name })}
                loading={checkout.isPending}
                onPress={() => checkout.mutate({ plan, billing })}
              />
              <AppText variant="caption" center>
                {t(`billing.terms.${billing}`, { price: formatPrice(PRICES[plan][billing], i18n.language) })}
                {billingState.data?.test ? `\n${t('billing.testCard')}` : ''}
              </AppText>
              <Button variant="ghost" label={t('plans.stayFree')} onPress={onClose} testID="paywall-close" />
            </>
          ) : onList ? (
            <>
              <Button label={t('plans.toApp')} onPress={onClose} testID="paywall-close" />
              <Button
                variant="ghost"
                label={t('plans.leave')}
                loading={save.isPending}
                onPress={() => save.mutate(null)}
              />
            </>
          ) : (
            <>
              <Button
                testID="paywall-join"
                label={t(joined ? 'plans.change' : 'plans.join', { plan: name })}
                loading={save.isPending}
                onPress={() => save.mutate({ plan, billing })}
              />
              <Button variant="ghost" label={t('plans.stayFree')} onPress={onClose} testID="paywall-close" />
            </>
          )}
        </View>
      }
    >
      <View style={styles.head} testID="paywall">
        <View style={styles.headText}>
          <AppText variant="title">{t('plans.title')}</AppText>
          <AppText variant="muted">{t('plans.subtitle')}</AppText>
        </View>
        <IconButton icon="close" label={t('plans.close')} onPress={onClose} />
      </View>

      <View style={[styles.main, wide && styles.columns]}>
        <View style={[styles.stack, wide && styles.half]}>
          <Segmented<Billing>
            value={billing}
            onChange={setBilling}
            options={BILLINGS.map((b) => ({ value: b, label: t(`plans.${b}`, { percent: yearlySaving() }) }))}
          />
          <View accessibilityRole="radiogroup" accessibilityLabel={t('plans.label')} style={styles.stack}>
            {PAID_PLANS.map((id) => (
              <PlanCard key={id} id={id} billing={billing} selected={id === plan} onPress={() => setPicked(id)} />
            ))}
          </View>
        </View>
        <View style={[styles.side, wide && styles.half]}>
          <View style={styles.trust}>
            {TRUST.map(({ key, icon }) => (
              <View key={key} style={styles.promise}>
                <Icon name={icon} size={22} tone="text" />
                <AppText variant="caption" center>
                  {t(`plans.trust.${key}`)}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      </View>

      <Comparison plan={plan} />
    </Screen>
  );
}

/** Ein Abo zur Wahl, kompakt: Beide sollen samt Leistungen auf einen Handybildschirm passen (Max, 30.12.). */
export function PlanCard({
  id,
  billing,
  selected,
  onPress,
  trial,
}: {
  id: PaidPlan;
  billing: Billing;
  selected: boolean;
  onPress: () => void;
  /** Zeile zum Testzeitraum */
  trial?: string;
}) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const month = formatPrice(perMonth(id, billing), i18n.language);
  const total =
    billing === 'yearly' ? `${formatPrice(PRICES[id].yearly, i18n.language)} ${t('plans.per.yearly')}` : null;
  const points = (['a', 'b', 'c', 'd', 'e'] as const).map((point) =>
    t(`plans.${id}.${point}`, {
      count: AUTOPILOT_VIDEOS,
      exports: EXPORTS[id],
      base: EXPORTS.creator,
      coins: loyaltyCoins(id, 1),
    }),
  );
  return (
    <Pressable
      testID={`plan-${id}`}
      accessibilityRole="radio"
      accessibilityLabel={[
        t(`plans.${id}.name`),
        `${month} ${t('plans.per.monthly')}`,
        total,
        trial,
        id === 'autopilot' ? t('plans.allOfCreator') : null,
        ...points,
      ]
        .filter(Boolean)
        .join(', ')}
      aria-checked={selected}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        transition,
        {
          borderRadius: radius.lg,
          borderColor: selected ? colors.primary : 'transparent',
          backgroundColor: colors.surface,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
      ]}
    >
      <View style={styles.cardHead}>
        <View
          aria-hidden
          style={[
            styles.dot,
            {
              borderColor: selected ? colors.primary : colors.borderStrong,
              backgroundColor: selected ? colors.primary : 'transparent',
            },
          ]}
        >
          {selected ? <Icon name="checkmark" size={13} tone="onPrimary" /> : null}
        </View>
        <AppText variant="heading">{t(`plans.${id}.name`)}</AppText>
        <AppText variant="caption" style={styles.name}>
          {t(`plans.${id}.tagline`)}
        </AppText>
        {trial ? (
          <AppText variant="caption" tone="highlight">
            {trial}
          </AppText>
        ) : id === 'creator' ? (
          <Badge tone="primary" label={t('plans.recommended')} />
        ) : null}
      </View>
      <View style={styles.price}>
        <View style={styles.amount}>
          <AppText variant="heading">{month}</AppText>
          <AppText variant="caption">{t('plans.per.monthly')}</AppText>
        </View>
        {total ? <AppText variant="caption">{total}</AppText> : null}
      </View>
      <View style={[styles.included, { borderTopColor: colors.border }]}>
        {id === 'autopilot' ? (
          <AppText variant="caption" tone="text">
            {t('plans.allOfCreator')}
          </AppText>
        ) : null}
        {points.map((point) => (
          <View key={point} style={styles.point}>
            <Icon name="checkmark" size={15} tone="highlight" />
            <AppText variant="caption" tone="text" style={styles.name}>
              {point}
            </AppText>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 6 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  headText: { flex: 1, gap: 4 },
  main: { gap: 14 },
  columns: { flexDirection: 'row', gap: 20 },
  half: { flex: 1 },
  stack: { gap: 14 },
  card: { borderWidth: 2, paddingHorizontal: 14, paddingVertical: 10, gap: 4 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  name: { flex: 1 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10 },
  included: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6, marginTop: 2, gap: 1 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { flexDirection: 'row', alignItems: 'baseline', columnGap: 6 },
  side: { gap: 24 },
  trust: { flexDirection: 'row', gap: 8 },
  promise: { flex: 1, alignItems: 'center', gap: 6 },
});
