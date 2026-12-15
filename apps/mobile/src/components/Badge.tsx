import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'primary' | 'success' | 'muted';
}) {
  const { colors, radius } = useTheme();
  const color =
    tone === 'primary'
      ? colors.primary
      : tone === 'success'
        ? colors.success
        : tone === 'muted'
          ? colors.textMuted
          : colors.text;
  return (
    <View style={[styles.badge, { borderColor: color, borderRadius: radius.pill }]}>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  text: { fontSize: 13, fontWeight: '600' },
});
