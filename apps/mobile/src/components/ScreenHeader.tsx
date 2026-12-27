import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useDemo } from '@/features/demo/useDemo';

import { AppText } from './AppText';
import { Badge } from './Badge';

/**
 * Kopf einer Hauptseite: großer Titel, optional ein Satz darunter und eine Aktion rechts. Im Demo-Modus steht eine
 * Marke am Titel, damit niemand Beispielzahlen für echte hält (D-080).
 */
export function ScreenHeader({
  title,
  subtitle,
  right,
  badge = true,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  badge?: boolean;
}) {
  const { t } = useTranslation();
  const demo = useDemo();
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <View style={styles.title}>
          <AppText variant="display">{title}</AppText>
          {demo && badge ? (
            <View>
              <Badge tone="primary" label={t('demo.badge')} />
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <AppText variant="muted" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  text: { flex: 1, gap: 4 },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
});
