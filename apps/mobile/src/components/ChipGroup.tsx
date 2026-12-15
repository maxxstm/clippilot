import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label: string;
  options: Option<T>[];
  selected: T[];
  onToggle: (value: T) => void;
  multiple?: boolean;
  error?: string;
};

export function ChipGroup<T extends string>({ label, options, selected, onToggle, multiple = true, error }: Props<T>) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.wrap} accessibilityRole={multiple ? undefined : 'radiogroup'} accessibilityLabel={label}>
      <AppText variant="label">{label}</AppText>
      <View style={styles.row}>
        {options.map((o) => {
          const active = selected.includes(o.value);
          return (
            <Pressable
              key={o.value}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityState={multiple ? { checked: active } : { selected: active }}
              accessibilityLabel={o.label}
              onPress={() => onToggle(o.value)}
              style={[
                styles.chip,
                {
                  borderRadius: radius.pill,
                  borderColor: active ? colors.primary : colors.border,
                  backgroundColor: active ? colors.primary : colors.surface,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? colors.onPrimary : colors.text }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <AppText variant="error" role="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  chipText: { fontSize: 15, fontWeight: '500' },
});
