import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

/** Kompakte Listenzeile, die eine Unterseite öffnet. */
export function MenuRow({
  icon,
  title,
  subtitle,
  onPress,
  testID,
}: {
  icon: string;
  title: string;
  subtitle?: string;
  onPress: () => void;
  testID?: string;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          borderRadius: radius.md,
          backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <AppText style={styles.icon} accessibilityElementsHidden importantForAccessibility="no">
        {icon}
      </AppText>
      <View style={styles.text}>
        <AppText variant="label">{title}</AppText>
        {subtitle ? (
          <AppText variant="muted" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <AppText
        style={{ color: colors.textMuted, fontSize: 22 }}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        ›
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    minHeight: 60,
    paddingVertical: 10,
  },
  icon: { fontSize: 20, width: 28, textAlign: 'center' },
  text: { flex: 1, gap: 2 },
});
