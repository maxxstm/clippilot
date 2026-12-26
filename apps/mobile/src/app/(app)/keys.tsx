import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { List } from '@/components/List';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { APP_SECRET_NAMES, useAppSecrets, useIsAdmin } from '@/features/settings/api';
import { SecretRow } from '@/features/settings/SecretRow';
import { envResult } from '@/lib/env';

/** Alle App-Schlüssel einzeln, für Fortgeschrittene; der normale Weg ist das geführte Verbinden. */
export default function KeysScreen() {
  const { t } = useTranslation();
  const isAdmin = useIsAdmin();
  const secrets = useAppSecrets(isAdmin.data === true);
  if (isAdmin.isPending) return <LoadingState />;
  if (!isAdmin.data) return <ErrorState message={t('connect.errors.not_admin')} />;
  const url = envResult.ok ? `${envResult.env.supabaseUrl}/functions/v1/social-connect` : '';
  return (
    <Screen kind="stack">
      <AppText variant="muted">{t('settings.keys.body')}</AppText>
      <List testID="app-keys">
        {APP_SECRET_NAMES.map((name) => (
          <SecretRow key={name} name={name} hint={secrets.data?.get(name)?.hint} />
        ))}
      </List>
      <AppText variant="caption" selectable>
        {t('settings.keys.redirect', { url })}
      </AppText>
    </Screen>
  );
}
