import { Pressable, StyleSheet } from 'react-native';

import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

/** Schalter oben rechts auf einer Hauptseite: Symbol und Zustand in einer Pille. */
export function TogglePill({
  on,
  icon,
  text,
  label,
  onToggle,
  disabled,
  testID,
}: {
  on: boolean;
  icon: IconName;
  /** Sichtbarer Text, nennt den Zustand */
  text: string;
  /** Name für Screenreader */
  label: string;
  onToggle: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      aria-checked={on}
      aria-disabled={disabled}
      disabled={disabled}
      accessibilityLabel={label}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.pill,
        transition,
        {
          borderRadius: radius.pill,
          borderColor: on ? colors.primary : colors.borderStrong,
          backgroundColor: on ? colors.primaryMuted : colors.surface,
          opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Icon name={icon} size={18} tone={on ? 'text' : 'textMuted'} />
      <AppText variant="caption" tone={on ? 'text' : 'textMuted'}>
        {text}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 44,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 15,
  },
});
