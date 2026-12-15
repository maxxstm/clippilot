import { StyleSheet, Text, type TextProps } from 'react-native';

import { useTheme } from '@/theme/useTheme';

type Variant = 'title' | 'heading' | 'body' | 'muted' | 'label' | 'error';

export function AppText({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  const { colors } = useTheme();
  const color = variant === 'muted' ? colors.textMuted : variant === 'error' ? colors.danger : colors.text;
  const role = variant === 'title' || variant === 'heading' ? 'header' : undefined;
  return <Text accessibilityRole={role} style={[styles[variant], { color }, style]} {...rest} />;
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '700', lineHeight: 34 },
  heading: { fontSize: 20, fontWeight: '600', lineHeight: 26 },
  body: { fontSize: 16, lineHeight: 22 },
  muted: { fontSize: 15, lineHeight: 21 },
  label: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  error: { fontSize: 14, lineHeight: 19 },
});
