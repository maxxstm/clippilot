import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { PageHead } from '@/components/PageHead';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TimeField } from '@/components/TimeField';
import { Toggle } from '@/components/Toggle';
import { useDevice, useReminderSettings, useSaveReminders, useSwitchDevice } from '@/features/reminders/api';
import { sendTest, type TestResult } from '@/features/reminders/device';

const KINDS = ['ideas', 'plan', 'posts', 'evening'] as const;
const ICONS = {
  ideas: 'bulb-outline',
  plan: 'calendar-outline',
  posts: 'paper-plane-outline',
  evening: 'moon-outline',
} as const;

/** Erinnerungen einschalten und auswählen (D-070). */
export default function RemindersScreen() {
  const { t } = useTranslation();
  const device = useDevice();
  const settings = useReminderSettings();
  const save = useSaveReminders();
  const toggle = useSwitchDevice();
  const [test, setTest] = useState<TestResult | 'busy' | null>(null);

  if (device.isPending || settings.isPending) return <LoadingState />;
  if (settings.isError) return <ErrorState onRetry={() => void settings.refetch()} />;
  const state = device.data ?? 'unsupported';
  const on = state === 'on';
  const values = settings.data;
  const short = (time: string) => time.slice(0, 5);
  const setTime = (key: 'morning_time' | 'evening_time') => (value: string) => value && save.mutate({ [key]: value });

  return (
    <Screen
      kind="stack"
      footer={
        on ? (
          <Button
            variant="secondary"
            icon="notifications-outline"
            testID="reminder-test"
            label={t('reminders.test')}
            loading={test === 'busy'}
            onPress={() => {
              setTest('busy');
              void sendTest().then(setTest);
            }}
          />
        ) : state === 'off' ? (
          <Button
            icon="notifications-outline"
            testID="reminder-enable"
            label={t('reminders.enable')}
            loading={toggle.isPending}
            onPress={() => toggle.mutate(true)}
          />
        ) : null
      }
    >
      <PageHead title={t('reminders.intro')} body={t('reminders.introBody')} />
      {state === 'denied' ? <Notice tone="danger" text={t('reminders.denied')} /> : null}
      {state === 'install' ? <Notice text={t('reminders.installBody')} /> : null}
      {state === 'unsupported' ? <Notice text={t('reminders.unsupported')} /> : null}
      {toggle.isError || save.isError ? <Notice tone="danger" text={t('reminders.failed')} /> : null}
      {test && test !== 'busy' ? (
        <Notice tone={test === 'testSent' ? 'success' : 'danger'} text={t(`reminders.${test}`)} />
      ) : null}

      <List title={t('reminders.what')}>
        {KINDS.map((kind) => (
          <ListRow
            key={kind}
            icon={ICONS[kind]}
            title={t(`reminders.${kind}`)}
            subtitle={t(`reminders.${kind}Body`)}
            right={
              <Toggle
                testID={`reminder-${kind}`}
                label={t(`reminders.${kind}`)}
                value={values[kind]}
                onChange={(value) => save.mutate({ [kind]: value })}
              />
            }
          />
        ))}
      </List>
      <View style={styles.times}>
        <View style={styles.time}>
          <TimeField
            label={t('reminders.morningTime')}
            value={short(values.morning_time)}
            onChange={setTime('morning_time')}
          />
        </View>
        <View style={styles.time}>
          <TimeField
            label={t('reminders.eveningTime')}
            value={short(values.evening_time)}
            onChange={setTime('evening_time')}
          />
        </View>
      </View>
      {on ? (
        <Button
          size="sm"
          variant="ghost"
          testID="reminder-disable"
          label={t('reminders.disable')}
          loading={toggle.isPending}
          onPress={() => toggle.mutate(false)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ times: { flexDirection: 'row', gap: 12 }, time: { flex: 1 } });
