import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/components/Button';
import { List, ListRow } from '@/components/List';

import { useDevice, useReminderSettings } from './api';

const KEY = 'clippilot.reminder-hint';
const hidden = () => typeof localStorage === 'undefined' || localStorage.getItem(KEY) === 'off';

/** Einmaliger Hinweis auf „Heute“, bis Erinnerungen an sind oder er weggetippt wird. */
export function ReminderHint() {
  const { t } = useTranslation();
  const device = useDevice();
  // Kennt der Server Erinnerungen noch nicht, bleibt der Hinweis weg
  const ready = useReminderSettings().isSuccess;
  const [off, setOff] = useState(hidden);
  if (off || !ready || (device.data !== 'off' && device.data !== 'install')) return null;
  return (
    <List>
      <ListRow
        testID="reminder-hint"
        icon="notifications-outline"
        iconTone="accent"
        title={t('reminders.hint')}
        subtitle={t('reminders.hintBody')}
        onPress={() => router.push('/reminders' as Href)}
        right={
          <IconButton
            plain
            icon="close"
            label={t('reminders.hideHint')}
            onPress={() => {
              localStorage.setItem(KEY, 'off');
              setOff(true);
            }}
          />
        }
      />
    </List>
  );
}
