import { Pressable, StyleSheet, View } from 'react-native';

import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type Option<T extends string> = { value: T; label: string; icon?: IconName };

type Props<T extends string> = {
  label: string;
  options: Option<T>[];
  selected: T[];
  onToggle: (value: T) => void;
  multiple?: boolean;
  error?: string;
  /** Gewähltes voll in Magenta, wo Vorausgewähltes sofort auffallen soll */
  strong?: boolean;
};

/** Auswahl aus kurzen Optionen. Gewählt = warme Fläche mit Akzentrand, damit der Haupt-Knopf das stärkste Element bleibt. */
export function ChipGroup<T extends string>({
  label,
  options,
  selected,
  onToggle,
  multiple = true,
  error,
  strong,
}: Props<T>) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.wrap} accessibilityRole={multiple ? undefined : 'radiogroup'} accessibilityLabel={label}>
      <AppText variant="label" style={styles.label}>
        {label}
      </AppText>
      <View style={styles.row}>
        {options.map((o) => {
          const active = selected.includes(o.value);
          return (
            <Pressable
              key={o.value}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              aria-checked={active}
              accessibilityLabel={o.label}
              onPress={() => onToggle(o.value)}
              style={({ pressed }) => [
                styles.chip,
                transition,
                {
                  borderRadius: radius.pill,
                  borderColor: active ? colors.primary : colors.border,
                  backgroundColor: active ? (strong ? colors.primary : colors.primarySoft) : colors.surface,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                },
              ]}
            >
              {o.icon ? (
                <Icon name={o.icon} size={17} tone={active ? (strong ? 'onPrimary' : 'highlight') : 'textMuted'} />
              ) : null}
              <AppText variant="label" tone={active && strong ? 'onPrimary' : 'text'} style={styles.text}>
                {o.label}
              </AppText>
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
  wrap: { gap: 10 },
  label: { fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
  },
  text: { fontSize: 15 },
});
