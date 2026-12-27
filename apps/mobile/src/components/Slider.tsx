import { createElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

/** Stufenloser Regler mit Beschriftung und aktuellem Wert. Nur im Studio (Web) im Einsatz. */
export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  display,
  onChange,
  testID,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display: string;
  onChange: (value: number) => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <AppText variant="muted" style={styles.label}>
        {label}
      </AppText>
      {createElement('input', {
        type: 'range',
        'data-testid': testID,
        'aria-label': label,
        'aria-valuetext': display,
        value,
        min,
        max,
        step,
        onChange: (e: { target: { value: string } }) => onChange(Number(e.target.value)),
        style: { flex: 1, minWidth: 0, height: 44, margin: 0, accentColor: colors.primary, touchAction: 'pan-y' },
      })}
      <AppText variant="caption" tone="text" style={styles.value}>
        {display}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  label: { minWidth: 76 },
  value: { width: 48, textAlign: 'right' },
});
