import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Appear } from './Appear';
import { Icon } from './Icon';

/** Details erst auf Wunsch zeigen (Progressive Disclosure). */
export function Disclosure({
  title,
  children,
  initiallyOpen = false,
  testID,
}: {
  title: string;
  children: ReactNode;
  initiallyOpen?: boolean;
  testID?: string;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={title}
        onPress={() => setOpen(!open)}
        style={styles.head}
      >
        <AppText variant="label" style={styles.title}>
          {title}
        </AppText>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} tone="textMuted" />
      </Pressable>
      {open ? <Appear style={styles.body}>{children}</Appear> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  title: { flex: 1 },
  body: { gap: 14, paddingTop: 4, paddingBottom: 8 },
});
