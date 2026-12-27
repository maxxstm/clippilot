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
  disabled,
  onPress,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  selected: boolean;
  multiple?: boolean;
  /** Sichtbar, aber noch nicht wählbar; der Grund steht in `subtitle` */
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      aria-checked={selected}
      aria-disabled={!!disabled}
      disabled={disabled}
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        transition,
        {
          borderRadius: radius.lg,
          borderColor: selected ? colors.primary : 'transparent',
          backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceRaised : colors.surface,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={24} tone={selected ? 'highlight' : 'textMuted'} /> : null}
      <View style={styles.text}>
        <AppText variant="label" tone={disabled ? 'textMuted' : undefined}>
          {title}
        </AppText>
        {subtitle ? <AppText variant="muted">{subtitle}</AppText> : null}
      </View>
      <View
        aria-hidden
        style={[
          styles.mark,
          transition,
          {
            borderRadius: multiple ? 7 : 12,
            borderColor: selected ? colors.primary : colors.borderStrong,
            backgroundColor: selected ? colors.primary : 'transparent',
          },
        ]}
      >
        {selected ? <Icon name="checkmark" size={16} tone="onPrimary" /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 60, padding: 16, borderWidth: 1 },
  text: { flex: 1, gap: 2 },
  mark: { width: 24, height: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
