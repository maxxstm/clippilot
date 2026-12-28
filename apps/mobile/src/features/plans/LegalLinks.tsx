import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { STORE_APP } from '@/lib/storeApp';

/** Kündigen und Widerrufen müssen ohne Anmeldung zu finden sein (D-084). Die Store-Ausgabe verkauft nichts und zeigt sie nicht. */
export function LegalLinks() {
  const { t } = useTranslation();
  if (STORE_APP) return null;
  return (
    <View style={styles.row}>
      {(['cancel', 'withdraw'] as const).map((kind) => (
        <Button
          key={kind}
          testID={`legal-${kind}`}
          variant="ghost"
          size="sm"
          label={t(`contract.${kind}.open`)}
          onPress={() => router.push(`/contract?kind=${kind}` as Href)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 28 },
});
