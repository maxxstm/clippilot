import { StyleSheet, Text, type TextProps } from 'react-native';

import { useTheme } from '@/theme/useTheme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'muted' | 'label' | 'error' | 'eyebrow';

export function AppText({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  const { colors } = useTheme();
  const color =
    variant === 'muted'
      ? colors.textMuted
      : variant === 'error'
        ? colors.danger
        : variant === 'eyebrow'
          ? colors.primary
          : colors.text;
  const role = variant === 'display' || variant === 'title' || variant === 'heading' ? 'header' : undefined;
  return <Text accessibilityRole={role} style={[styles[variant], { color }, style]} {...rest} />;
}

const styles = StyleSheet.create({
  display: { fontSize: 34, fontWeight: '800', lineHeight: 40, letterSpacing: -0.5 },
  title: { fontSize: 28, fontWeight: '800', lineHeight: 34, letterSpacing: -0.3 },
  heading: { fontSize: 20, fontWeight: '600', lineHeight: 26 },
  body: { fontSize: 16, lineHeight: 22 },
  muted: { fontSize: 15, lineHeight: 21 },
  label: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  error: { fontSize: 14, lineHeight: 19 },
  eyebrow: { fontSize: 12, fontWeight: '700', lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
});
