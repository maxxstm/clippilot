import { useId } from 'react';
import { StyleSheet, View } from 'react-native';

import { fonts, touch } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import type { TimeFieldProps } from './TimeField';

/** Uhrzeit mit dem Zeitwähler des Geräts, damit keine ungültige Eingabe möglich ist. */
export function TimeField({ label, value, onChange }: TimeFieldProps) {
  const { colors, radius } = useTheme();
  const id = useId();
  return (
    <View style={styles.wrap}>
      <AppText variant="label" nativeID={id} style={styles.label}>
        {label}
      </AppText>
      <input
        type="time"
        aria-labelledby={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          boxSizing: 'border-box',
          width: '100%',
          minHeight: touch + 4,
          padding: '0 16px',
          border: `2px solid ${colors.field}`,
          borderRadius: radius.md,
          background: colors.field,
          color: colors.onField,
          colorScheme: 'light',
          fontFamily: fonts.body,
          fontSize: 16,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 8 }, label: { fontSize: 15 } });
