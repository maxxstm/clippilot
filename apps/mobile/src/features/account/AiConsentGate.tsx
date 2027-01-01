import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { publicUrl } from '@/lib/basePath';
import { requireSupabase } from '@/lib/supabase';

/**
 * Apple (Richtlinie 5.1.2(i)) verlangt eine ausdrückliche Zustimmung, bevor persönliche Daten an eine fremde KI
 * gehen. Nur in der nativen App; die Wahl steht am Konto (`user_metadata.ai_consent_at`), ohne Migration (D-129).
 */
export function AiConsentGate() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const agree = async () => {
    setBusy(true);
    setFailed(false);
    const { error } = await requireSupabase().auth.updateUser({ data: { ai_consent_at: new Date().toISOString() } });
    if (error) setFailed(true);
    setBusy(false);
  };

  return (
    <Screen
      kind="full"
      footer={
        <>
          <Button testID="ai-consent-agree" label={t('aiConsent.agree')} loading={busy} onPress={() => void agree()} />
          <Button
            variant="ghost"
            label={t('aiConsent.decline')}
            onPress={() => void requireSupabase().auth.signOut()}
          />
        </>
      }
    >
      <View style={styles.body}>
        <AppText variant="title">{t('aiConsent.title')}</AppText>
        <AppText>{t('aiConsent.intro')}</AppText>
        <AppText>{t('aiConsent.data')}</AppText>
        <AppText>{t('aiConsent.use')}</AppText>
        <Button
          size="sm"
          variant="secondary"
          external
          label={t('aiConsent.privacy')}
          onPress={() => void Linking.openURL(publicUrl('/datenschutz.html'))}
        />
        {failed ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ body: { flex: 1, justifyContent: 'center', gap: 16 } });
