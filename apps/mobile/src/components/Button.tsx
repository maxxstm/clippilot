import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { primaryGradient } from '@/theme/colors';
import { touch, transition, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

type Props = {
  label: string;
  onPress: () => void;
  /** primary: genau eine pro Bildschirm. secondary: dunkles Magenta. ghost: nur Text in hellem Magenta. danger: Löschen. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  icon?: IconName;
  /** Öffnet eine andere App oder Webseite: Pfeil rechts */
  external?: boolean;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  external,
  loading,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: Props) {
  const { colors, radius } = useTheme();
  const inactive = !!disabled || !!loading;
  const lit = variant === 'primary' && !disabled;
  const fg = disabled
    ? colors.textMuted
    : { primary: colors.onPrimary, secondary: colors.onPrimary, ghost: colors.highlight, danger: colors.danger }[
        variant
      ];
  const flat = variant === 'secondary' || (variant === 'primary' && !!disabled);
  const small = size === 'sm';
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      aria-disabled={inactive}
      aria-busy={!!loading}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        transition,
        // Kleine Textknöpfe schließen bündig mit dem Inhalt ab
        small && variant === 'ghost' && { marginLeft: -14 },
        small && variant === 'danger' && { marginRight: -14 },
        {
          minHeight: small ? 44 : touch + 6,
          paddingHorizontal: variant === 'ghost' || variant === 'danger' ? 14 : small ? 16 : 24,
          borderRadius: radius.pill,
          backgroundColor: flat
            ? disabled
              ? colors.surfaceRaised
              : colors.primaryMuted
            : pressed && !lit
              ? colors.surfaceRaised
              : 'transparent',
          boxShadow: lit ? `inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 10px 28px -14px ${colors.primary}99` : undefined,
          opacity: loading ? 0.75 : pressed ? 0.88 : 1,
          transform: [{ scale: pressed ? 0.975 : 1 }],
        },
      ]}
    >
      {lit ? (
        <LinearGradient
          colors={primaryGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.pill, zIndex: -1 }]}
        />
      ) : null}
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color={fg} aria-hidden />
        ) : icon ? (
          <Icon name={icon} size={small ? 17 : 19} color={fg} />
        ) : null}
        <Text style={[type.button, small && styles.small, styles.label, { color: fg }]}>{label}</Text>
        {external ? <Icon name="open-outline" size={small ? 15 : 17} color={fg} /> : null}
      </View>
    </Pressable>
  );
}

/** Runder Knopf nur mit Symbol; `label` ist Pflicht für Screenreader. */
export function IconButton({
  icon,
  label,
  onPress,
  tone = 'text',
  plain,
  disabled,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: 'text' | 'accent' | 'danger' | 'textMuted';
  /** ohne Fläche */
  plain?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={!!disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.icon,
        transition,
        {
          borderRadius: radius.pill,
          backgroundColor: plain && !pressed ? 'transparent' : colors.surfaceRaised,
          opacity: disabled ? 0.35 : 1,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
      ]}
    >
      <Icon name={icon} size={20} tone={tone} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { justifyContent: 'center', alignItems: 'center', overflow: 'hidden', zIndex: 0 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  label: { textAlign: 'center', flexShrink: 1 },
  small: { fontSize: 15, lineHeight: 19 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
