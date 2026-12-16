import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'md' | 'sm';
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
};

/** Haupt-Button im Neon-Verlauf (D-041); secondary = Rahmen, ghost = nur Text. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading,
  disabled,
  accessibilityHint,
  testID,
}: Props) {
  const { colors, radius } = useTheme();
  const isDisabled = disabled || loading;
  const fg = variant === 'primary' ? colors.onPrimary : variant === 'secondary' ? colors.text : colors.primary;
  const content = (
    <View style={[styles.content, size === 'sm' && styles.contentSm]}>
      {loading ? <ActivityIndicator color={fg} accessibilityElementsHidden /> : null}
      <Text style={[styles.label, size === 'sm' && styles.labelSm, { color: fg }]}>{label}</Text>
    </View>
  );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          borderRadius: radius.pill,
          borderColor: variant === 'secondary' ? colors.border : 'transparent',
          backgroundColor: variant === 'secondary' ? colors.surfaceRaised : 'transparent',
          opacity: isDisabled ? 0.55 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.97 : 1 }],
        },
      ]}
    >
      {variant === 'primary' ? (
        <LinearGradient
          colors={colors.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
        />
      ) : null}
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 48, borderWidth: 1.5, overflow: 'hidden', justifyContent: 'center' },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  contentSm: { paddingHorizontal: 14, paddingVertical: 8 },
  label: { fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
  labelSm: { fontSize: 14 },
});
