import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/useTheme';

/** Ruhige Fläche ohne Rahmen; Tiefe entsteht nur durch die hellere Ebene und eine feine Lichtkante oben. */
export function Card({
  children,
  testID,
  style,
}: {
  children: ReactNode;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, radius } = useTheme();
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.lg }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 14, boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.05)' },
});
