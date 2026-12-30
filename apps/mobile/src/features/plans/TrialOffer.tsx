import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import type { Pick } from '@/features/formats/useStart';
import { span, type TimeCheck, lifetime } from '@/features/timecheck/model';
import { lightFor } from '@/theme/colors';
import { useTheme } from '@/theme/useTheme';

import { Checks } from './Checks';
import { LegalLinks } from './LegalLinks';
import {
  AUTOPILOT_VIDEOS,
  BILLINGS,
  EXPORTS,
  formatPrice,
  PAID_PLANS,
  PRICES,
  TRIALS,
  yearlySaving,
  type Billing,
} from './model';
import { PlanCard } from './Paywall';

type Props = {
  initial: Pick | null;
  check: TimeCheck | null;
  /** Erstes Abo: mit Testzeitraum */
  trial: boolean;
  onContinue: (pick: Pick) => void;
  /** Überschreibt den Knopftext, z. B. solange noch nichts verkauft wird */
  actionLabel?: string;
  note?: string;
  error?: string;
  loading?: boolean;
  /** Zweiter Weg unter dem Knopf */
  secondary: { label: string; onPress: () => void };
};

/** Abo-Wahl ohne Gratis-Weg: direkt nach der Zeitrechnung und vor der Nutzung (D-107). */
export function TrialOffer({ initial, check, trial, onContinue, actionLabel, note, error, loading, secondary }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const [plan, setPlan] = useState(initial?.plan ?? 'autopilot');
  const [billing, setBilling] = useState<Billing>(initial?.billing ?? 'yearly');
  const money = (cents: number) => formatPrice(cents, i18n.language);
  const { days, cents } = TRIALS[plan];
  const price = money(PRICES[plan][billing]);
  const [today] = useState(() => Date.now());
  const firstCharge = new Date(today + days * 86_400_000).toLocaleDateString(i18n.language);
  const saved = check ? span(lifetime(check).savedYears) : null;
  const action = trial
    ? t(cents ? 'trial.startPaid' : 'trial.startFree', { days, price: money(cents) })
    : t('billing.choose', { plan: t(`plans.${plan}.name`) });

  return (
    <Screen
      glow={lightFor(1).scene[0]}
      footer={
        <View style={styles.footer}>
          {error ? <Notice tone="danger" text={error} /> : null}
          <Button
            testID="trial-start"
            label={actionLabel ?? action}
            loading={loading}
            onPress={() => onContinue({ plan, billing })}
          />
          <AppText variant="caption" center testID="trial-terms">
            {trial
              ? t(`trial.terms.${billing}`, { today: money(cents), date: firstCharge, price })
              : t(`billing.terms.${billing}`, { price })}
            {note ? `\n${note}` : ''}
          </AppText>
          <Button variant="ghost" label={secondary.label} onPress={secondary.onPress} />
        </View>
      }
    >
      <View style={styles.head} testID="trial-offer">
        <AppText variant="title">
          {saved
            ? t(`trial.title.${saved.unit}`, {
                value: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(saved.value),
              })
            : t('plans.title')}
        </AppText>
        <AppText variant="muted">{t('trial.subtitle')}</AppText>
      </View>
      <Segmented<Billing>
        value={billing}
        onChange={setBilling}
        options={BILLINGS.map((b) => ({ value: b, label: t(`plans.${b}`, { percent: yearlySaving() }) }))}
      />
      <View accessibilityRole="radiogroup" accessibilityLabel={t('plans.label')} style={styles.stack}>
        {PAID_PLANS.map((id) => (
          <View key={id} style={styles.option}>
            <PlanCard id={id} billing={billing} selected={id === plan} onPress={() => setPlan(id)} />
            {trial ? (
              <AppText variant="label" tone="highlight" center>
                {t(TRIALS[id].cents ? 'trial.paid' : 'trial.free', {
                  days: TRIALS[id].days,
                  price: money(TRIALS[id].cents),
                })}
              </AppText>
            ) : null}
          </View>
        ))}
      </View>
      <View style={[styles.details, { backgroundColor: colors.surface, borderRadius: radius.xl }]}>
        <AppText variant="heading">{t('plans.inside', { plan: t(`plans.${plan}.name`) })}</AppText>
        <Checks
          items={(['a', 'b', 'c', 'd'] as const).map((point) =>
            t(`plans.${plan}.${point}`, { count: AUTOPILOT_VIDEOS, exports: EXPORTS[plan] }),
          )}
        />
      </View>
      <LegalLinks />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 6 },
  head: { gap: 6 },
  stack: { gap: 14 },
  option: { gap: 6 },
  details: { padding: 18, gap: 16 },
});
