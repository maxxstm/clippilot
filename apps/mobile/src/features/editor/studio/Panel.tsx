import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Appear } from '@/components/Appear';
import { IconButton } from '@/components/Button';
import { useTheme } from '@/theme/useTheme';

/** Einstellungen eines Werkzeugs. Liegt über der Werkzeugleiste, das Bild bleibt dabei sichtbar. */
export function Panel({
  title,
  onClose,
  children,
  testID,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <Appear>
      <View
        testID={testID}
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
        ]}
      >
        <View style={styles.head}>
          <AppText variant="heading" style={styles.title}>
            {title}
          </AppText>
          <IconButton icon="checkmark" label={t('editor.panelDone')} onPress={onClose} testID="panel-done" />
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </Appear>
  );
}

const styles = StyleSheet.create({
  panel: { paddingTop: 12, paddingBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 10 },
  title: { flex: 1 },
  scroll: { maxHeight: 250 },
  body: { paddingHorizontal: 18, paddingVertical: 8, gap: 14 },
});
