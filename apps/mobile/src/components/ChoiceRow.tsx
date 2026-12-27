import { Pressable, StyleSheet, View } from 'react-native';

import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

/** Große Auswahlzeile für einen Setup-Schritt (eine oder mehrere Antworten). */
export function ChoiceRow({
  title,
  subtitle,
  icon,
  selected,
  multiple,
  onPress,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  selected: boolean;
  multiple?: boolean;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      aria-checked={selected}
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        transition,
        {
          borderRadius: radius.lg,
          borderColor: selected ? colors.contrast : 'transparent',
          backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceRaised : colors.surface,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={24} tone={selected ? 'contrast' : 'textMuted'} /> : null}
      <View style={styles.text}>
        <AppText variant="label">{title}</AppText>
        {subtitle ? <AppText variant="muted">{subtitle}</AppText> : null}
      </View>
      <View
        aria-hidden
        style={[
          styles.mark,
          transition,
          {
            borderRadius: multiple ? 7 : 12,
            borderColor: selected ? colors.contrast : colors.borderStrong,
            backgroundColor: selected ? colors.contrast : 'transparent',
          },
        ]}
      >
        {selected ? <Icon name="checkmark" size={16} tone="onContrast" /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 60, padding: 16, borderWidth: 1 },
  text: { flex: 1, gap: 2 },
  mark: { width: 24, height: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
