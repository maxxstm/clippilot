import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/useTheme';

/** Fläche für Inhalte; raised = hervorgehoben (z. B. aktive Auswahl). */
export function Card({
  children,
  testID,
  raised,
  style,
}: {
  children: ReactNode;
  testID?: string;
  raised?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, radius } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: raised ? colors.surfaceRaised : colors.surface,
          borderColor: raised ? colors.primary : colors.border,
          borderRadius: radius.lg,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ card: { borderWidth: 1, padding: 16, gap: 12 } });
