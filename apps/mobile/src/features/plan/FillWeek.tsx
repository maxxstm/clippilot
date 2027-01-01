import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { useInsights } from '@/features/insights/api';
import { bestTime } from '@/features/insights/recap';
import { useActiveBrand } from '@/features/profile/brands';

import { useFillWeek, useUndoFill, type Filled } from './api';
import type { PlanEntry } from './model';

/** Ein Tipp verteilt Gemerktes und frische Ideen auf die freien Tage (D-118), mit Rückweg. */
export function FillWeek({
  today,
  taken,
  entries,
}: {
  today: string;
  taken: ReadonlySet<string>;
  entries: PlanEntry[];
}) {
  const { t, i18n } = useTranslation();
  const { brand } = useActiveBrand();
  const insights = useInsights();
  const fill = useFillWeek();
  const undo = useUndoFill();
  const [result, setResult] = useState<Filled | null>(null);

  const weekday = (day: string) =>
    new Date(`${day}T12:00:00`).toLocaleDateString(i18n.language, { weekday: 'short' }).replace('.', '');
  const run = () =>
    fill.mutate(
      {
        today,
        taken,
        entries,
        perWeek: brand?.posting_frequency_per_week ?? 3,
        bestTime: bestTime(insights.data?.videos ?? [])?.time ?? null,
      },
      { onSuccess: setResult },
    );

  return (
    <View style={styles.box}>
      <Button
        testID="plan-fill"
        variant="secondary"
        icon="sparkles-outline"
        label={t('plan.fill.button')}
        loading={fill.isPending}
        disabled={!brand}
        onPress={run}
      />
      <View accessibilityLiveRegion="polite">
        {fill.isError || undo.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
        {result?.days.length ? (
          <Notice
            tone="success"
            text={t('plan.fill.done', { count: result.days.length, days: result.days.map(weekday).join(', ') })}
          >
            <View style={styles.start}>
              <Button
                testID="plan-fill-undo"
                size="sm"
                variant="ghost"
                icon="arrow-undo"
                label={t('plan.fill.undo')}
                loading={undo.isPending}
                onPress={() => undo.mutate(result, { onSuccess: () => setResult(null) })}
              />
            </View>
          </Notice>
        ) : result?.reason ? (
          <Notice text={t(`plan.fill.${result.reason}`)} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  start: { alignItems: 'flex-start' },
});
