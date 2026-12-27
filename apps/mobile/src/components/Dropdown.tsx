import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon } from './Icon';

/** Auswahlmenü: zeigt den gewählten Wert und klappt die Liste beim Antippen darunter auf. */
export function Dropdown<T extends string>({
  label,
  placeholder,
  value,
  options,
  onChange,
  disabled,
  testID,
}: {
  label: string;
  placeholder: string;
  value: T | null;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors, radius } = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label;
  return (
    <View
      style={[
        styles.box,
        transition,
        {
          borderRadius: radius.lg,
          borderColor: open ? colors.primary : colors.borderStrong,
          backgroundColor: colors.surfaceRaised,
        },
      ]}
    >
      <Pressable
        testID={testID}
        accessibilityRole="button"
        aria-expanded={open}
        aria-disabled={!!disabled}
        accessibilityLabel={`${label}: ${current ?? placeholder}`}
        disabled={disabled}
        onPress={() => setOpen(!open)}
        style={[styles.row, disabled && styles.off]}
      >
        <AppText variant="label" tone={current ? undefined : 'textMuted'} style={styles.text}>
          {current ?? placeholder}
        </AppText>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} tone="textMuted" />
      </Pressable>
      {open ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {options.map((o) => (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              aria-checked={o.value === value}
              accessibilityLabel={o.label}
              onPress={() => {
                setOpen(false);
                if (o.value !== value) onChange(o.value);
              }}
              style={({ pressed }) => [
                styles.row,
                { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.primarySoft },
              ]}
            >
              <AppText style={styles.text}>{o.label}</AppText>
              {o.value === value ? <Icon name="checkmark" size={20} tone="highlight" /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  text: { flex: 1 },
  off: { opacity: 0.45 },
});
