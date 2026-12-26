import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { exchangeCode } from '@/features/auth/authApi';

/** Landeseite des Magic Links (PKCE): tauscht ?code=… gegen eine Session. */
export default function AuthCallbackScreen() {
  const { t } = useTranslation();
  const { code, error_description } = useLocalSearchParams<{
    code?: string;
    error_description?: string;
  }>();
  const [exchangeFailed, setExchangeFailed] = useState(false);
  const failed = Boolean(error_description) || !code || exchangeFailed;
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !code) return;
    started.current = true;
    exchangeCode(code)
      .then(() => router.replace('/'))
      .catch(() => setExchangeFailed(true));
  }, [code]);

  if (!failed) return <LoadingState label={t('auth.callbackLoading')} />;
  return (
    <Screen footer={<Button label={t('auth.toLogin')} onPress={() => router.replace('/login')} />}>
      <ErrorState message={t('auth.callbackError')} />
    </Screen>
  );
}
