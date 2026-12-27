import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { paper } from '@/theme/colors';
import { Paper } from '@/theme/Paper';
import { useTheme } from '@/theme/useTheme';

/** Weiße Fläche ohne Rahmen; der Kontrast zur schwarzen Bühne reicht als Tiefe. */
export function Card({
  children,
  testID,
  style,
}: {
  children: ReactNode;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { radius } = useTheme();
  return (
    <Paper>
      <View testID={testID} style={[styles.card, { backgroundColor: paper.surface, borderRadius: radius.lg }, style]}>
        {children}
      </View>
    </Paper>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 14 },
});
