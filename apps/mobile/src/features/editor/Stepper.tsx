import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { useTheme } from '@/theme/useTheme';

/** −/+ in festen Schritten, große Tippflächen (44 px). */
export function Stepper({
  label,
  value,
  onChange,
  step = 0.5,
  decLabel,
  incLabel,
}: {
  label: string;
  value: string;
  onChange: (delta: number) => void;
  step?: number;
  decLabel: string;
  incLabel: string;
}) {
  const { colors, radius } = useTheme();
  const btn = (delta: number, text: string, a11y: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={() => onChange(delta)}
      style={({ pressed }) => [
        styles.btn,
        { borderColor: colors.border, borderRadius: radius.sm, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[styles.btnText, { color: colors.primary }]}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={styles.row}>
      <AppText variant="muted" style={styles.label}>
        {label}
      </AppText>
      {btn(-step, '−', `${label} ${decLabel}`)}
      <AppText variant="label" style={styles.value} accessibilityLiveRegion="polite">
        {value}
      </AppText>
      {btn(step, '+', `${label} ${incLabel}`)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { width: 44 },
  value: { minWidth: 56, textAlign: 'center' },
  btn: { width: 44, height: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 22, fontWeight: '700' },
});
