import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/useTheme';

type Props = {
  children: ReactNode;
  scroll?: boolean;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
};

/** Grundlayout: Safe Area, Hintergrund, max. Breite für Desktop-Browser (mobile-first). */
export function Screen({ children, scroll = true, edges = ['top', 'left', 'right'] }: Props) {
  const { colors, spacing } = useTheme();
  const inner = <View style={[styles.inner, { padding: spacing.md, gap: spacing.md }]}>{children}</View>;
  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: colors.background }]}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  inner: { flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
});
