import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';

import { useAddToPlan, usePlanEntry, useRemoveFromPlan, useUpdatePlan, type PlanSource } from './api';
import { PlanSheet } from './PlanSheet';
import { useWhen } from './useWhen';

/** „Merken“ und „Einplanen“ für eine Idee oder ein Reel. Ist ein Tag gewählt, zeigt der Knopf den Termin. */
export function PlanActions({ source, bestTime }: { source: PlanSource; bestTime?: string | null }) {
  const { t } = useTranslation();
  const when = useWhen();
  const { entry, isPending } = usePlanEntry(source);
  const add = useAddToPlan();
  const update = useUpdatePlan();
  const remove = useRemoveFromPlan();
  const [open, setOpen] = useState(false);
  const planned = entry?.planned_on ?? null;
  const busy = isPending || add.isPending || remove.isPending;
  const save = (planned_on: string | null, planned_time: string | null) => {
    const done = { onSuccess: () => setOpen(false) };
    if (entry) update.mutate({ id: entry.id, planned_on, planned_time }, done);
    else add.mutate({ ...source, planned_on, planned_time }, done);
  };
  return (
    <View style={styles.row}>
      {planned ? null : (
        <Button
          testID="plan-bookmark"
          size="sm"
          variant="secondary"
          icon={entry ? 'bookmark' : 'bookmark-outline'}
          label={t(entry ? 'plan.saved' : 'plan.remember')}
          accessibilityHint={entry ? t('plan.forgetHint') : undefined}
          disabled={busy}
          onPress={() => (entry ? remove.mutate(entry.id) : add.mutate(source))}
        />
      )}
      <Button
        testID="plan-date"
        size="sm"
        variant="secondary"
        icon={planned ? 'calendar' : 'calendar-outline'}
        label={planned ? when(planned, entry?.planned_time) : t('plan.schedule')}
        disabled={isPending}
        onPress={() => setOpen(true)}
      />
      {open ? (
        <PlanSheet
          title={t('plan.sheetTitle')}
          subtitle={source.title}
          day={planned}
          time={planned ? entry?.planned_time : bestTime}
          saveLabel={t(planned ? 'plan.move' : 'plan.confirm')}
          loading={add.isPending || update.isPending}
          failed={add.isError || update.isError}
          onSave={save}
          onClose={() => setOpen(false)}
        >
          {planned ? (
            <Button size="sm" variant="ghost" label={t('plan.unschedule')} onPress={() => save(null, null)} />
          ) : null}
        </PlanSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
