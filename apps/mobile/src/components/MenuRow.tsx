import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

/** Kompakte Listenzeile, die eine Unterseite öffnet. */
export function MenuRow({
  icon,
  tint,
  title,
  subtitle,
  onPress,
  testID,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  /** Akzentfarbe der Icon-Kachel */
  tint?: string;
  title: string;
  subtitle?: string;
  onPress: () => void;
  testID?: string;
}) {
  const { colors, radius } = useTheme();
  const accent = tint ?? colors.primary;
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
      <View
        style={[styles.icon, { backgroundColor: `${accent}22`, borderRadius: radius.sm }]}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        <Ionicons name={icon} size={20} color={accent} />
      </View>
      <View style={styles.text}>
        <AppText variant="label">{title}</AppText>
        {subtitle ? (
          <AppText variant="muted" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={colors.textMuted}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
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
    minHeight: 64,
    paddingVertical: 10,
  },
  icon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
