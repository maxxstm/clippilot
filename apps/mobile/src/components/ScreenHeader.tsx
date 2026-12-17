import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from './AppText';

/** Großer Seitentitel der Tabs (gleiches Bild wie im Heute-Tab): optionale Zeile darüber, Aktion rechts. */
export function ScreenHeader({ eyebrow, title, right }: { eyebrow?: string; title: string; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        {eyebrow ? (
          <AppText variant="eyebrow" numberOfLines={1}>
            {eyebrow}
          </AppText>
        ) : null}
        <AppText variant="display">{title}</AppText>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, paddingTop: 8 },
  text: { flex: 1, gap: 2 },
});
