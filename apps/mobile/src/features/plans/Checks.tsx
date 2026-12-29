import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';

/** Kurze Liste mit Häkchen: was man bekommt. */
export function Checks({ items }: { items: string[] }) {
  return (
    <View role="list" style={styles.list}>
      {items.map((item) => (
        <View key={item} role="listitem" style={styles.row}>
          <Icon name="checkmark" size={20} tone="highlight" />
          <AppText style={styles.text}>{item}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  text: { flex: 1, lineHeight: 21 },
});
