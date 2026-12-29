import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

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
import { useBilling } from './billing';
import { CheckoutSheet } from './CheckoutSheet';
import { Comparison } from './Comparison';
import {
  AUTOPILOT_VIDEOS,
  BILLINGS,
  EXPORTS,
  formatPrice,
  PAID_PLANS,
  perMonth,
  perVideo,
  PRICES,
  yearlySaving,
  type Billing,
  type PaidPlan,
} from './model';

/** Eigene Zeichnungen der beiden Vorlagen und die Münze */
const PRESETS = [
  require('../../../assets/formats/follow-the-money.jpg'),
  require('../../../assets/formats/ai-hack.jpg'),
];
const COIN = require('../../../assets/coins/muenze.png');

/** Abo-Seite: zwei Abos zur Wahl, darunter alles im Vergleich mit Gratis (D-079). */
export function Paywall({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const { width } = useWindowDimensions();
  const waitlist = useWaitlist();
  const save = useSaveWaitlist();
  const billingState = useBilling();
  const [checkout, setCheckout] = useState(false);
  const [picked, setPicked] = useState<PaidPlan | null>(null);
  const [pickedBilling, setBilling] = useState<Billing | null>(null);

  const joined = waitlist.data ?? null;
  const plan = picked ?? joined?.plan ?? 'autopilot';
  const billing = pickedBilling ?? joined?.billing ?? 'yearly';
  const onList = joined?.plan === plan && joined.billing === billing;
  const price = (cents: number) => formatPrice(cents, i18n.language);
  const name = t(`plans.${plan}.name`);
  const canBuy = billingState.data?.canBuy && !billingState.data.subscription;

  return (
    <Screen
      wide={width >= layout.wide}
      glow={lightFor(1).scene[0]}
      footer={
        <View testID="paywall-footer" style={styles.footer}>
          {save.isError ? <Notice tone="danger" text={t('plans.error')} /> : null}
          <AppText variant="caption" center accessibilityLiveRegion="polite">
            {canBuy
              ? t(billingState.data?.test ? 'billing.testMode' : 'billing.cancelAnytime')
              : onList
                ? t('plans.joined', { plan: name })
                : t('plans.soon')}
          </AppText>
          {canBuy ? (
            <>
              <Button
                testID="paywall-buy"
                label={t('billing.choose', { plan: name })}
                onPress={() => setCheckout(true)}
              />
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

      <Segmented<Billing>
        value={billing}
        onChange={setBilling}
        options={BILLINGS.map((b) => ({ value: b, label: t(`plans.${b}`, { percent: yearlySaving() }) }))}
      />

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('plans.label')}
        style={[styles.cards, width >= layout.wide && styles.row]}
      >
        {PAID_PLANS.map((id) => {
          const selected = id === plan;
          // Groß steht immer der Monatspreis, beim Jahresabo darunter, was im Jahr abgebucht wird
          const monthly = `${price(perMonth(id, billing))} ${t('plans.per.monthly')}`;
          const total = billing === 'yearly' ? `${price(PRICES[id].yearly)} ${t('plans.per.yearly')}` : null;
          const values = {
            count: id === 'autopilot' ? AUTOPILOT_VIDEOS : EXPORTS.creator,
            exports: EXPORTS[id],
          };
          return (
            <Pressable
              key={id}
              testID={`plan-${id}`}
              accessibilityRole="radio"
              accessibilityLabel={[t(`plans.${id}.name`), monthly, total].filter(Boolean).join(', ')}
              aria-checked={selected}
              onPress={() => setPicked(id)}
              style={({ pressed }) => [
                styles.card,
                transition,
                width >= layout.wide && styles.half,
                {
                  borderRadius: radius.xl,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? colors.primarySoft : colors.surface,
                  transform: [{ scale: pressed ? 0.985 : 1 }],
                },
              ]}
            >
              <View style={styles.cardHead}>
                <View style={styles.name}>
                  <AppText variant="heading">{t(`plans.${id}.name`)}</AppText>
                  {id === 'autopilot' ? <Badge tone="primary" label={t('plans.recommended')} /> : null}
                </View>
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
                  {selected ? <Icon name="checkmark" size={16} tone="onPrimary" /> : null}
                </View>
              </View>
              <View style={styles.price}>
                <View style={styles.amount}>
                  <AppText variant="display">{price(perMonth(id, billing))}</AppText>
                  <AppText variant="muted">{t('plans.per.monthly')}</AppText>
                </View>
                {total ? <AppText variant="label">{total}</AppText> : null}
              </View>
              <View style={styles.pitch}>
                <View style={styles.points}>
                  {(['a', 'b', 'c'] as const).map((point) => (
                    <View key={point} style={styles.point}>
                      <Icon name="checkmark-circle" size={20} tone="highlight" />
                      <AppText style={styles.pointText}>{t(`plans.${id}.${point}`, values)}</AppText>
                    </View>
                  ))}
                </View>
                {id === 'autopilot' ? (
                  <View aria-hidden style={styles.presets}>
                    {PRESETS.map((source, i) => (
                      <Image
                        key={i}
                        source={source}
                        resizeMode="cover"
                        style={[
                          styles.preset,
                          { borderColor: colors.primarySoft, borderRadius: radius.md },
                          i ? styles.presetFront : styles.presetBack,
                        ]}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
              {id === 'autopilot' ? (
                <AppText variant="label" tone="highlight">
                  {t('plans.perVideo', { price: price(perVideo(billing)) })}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <Comparison plan={plan} />

      <View style={[styles.coins, { backgroundColor: colors.surface, borderRadius: radius.lg }]}>
        <Image aria-hidden source={COIN} style={styles.coin} />
        <View style={styles.headText}>
          <AppText variant="label">{t('plans.coinsTitle')}</AppText>
          <AppText variant="muted">{t('plans.coinsBody')}</AppText>
        </View>
      </View>
      {checkout ? <CheckoutSheet item={{ plan, billing }} onClose={() => setCheckout(false)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 6 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  headText: { flex: 1, gap: 4 },
  cards: { gap: 14 },
  row: { flexDirection: 'row' },
  half: { flex: 1 },
  card: { borderWidth: 2, padding: 16, gap: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  price: { gap: 2 },
  amount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  pitch: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  points: { flex: 1, gap: 8 },
  point: { flexDirection: 'row', gap: 8 },
  pointText: { flex: 1, lineHeight: 21 },
  presets: { width: 104, height: 124 },
  preset: { position: 'absolute', width: 68, height: 96, borderWidth: 3 },
  presetBack: { left: 0, top: 4, transform: [{ rotate: '-7deg' }] },
  presetFront: { right: 0, bottom: 2, transform: [{ rotate: '6deg' }] },
  coins: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  coin: { width: 62, height: 58 },
});
