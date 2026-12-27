import { Pressable, StyleSheet, View } from 'react-native';

import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

/** Umschalter zwischen gleichrangigen Bereichen einer Seite. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; alert?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <View role="tablist" style={[styles.wrap, { backgroundColor: colors.surface, borderRadius: radius.pill }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            aria-selected={active}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={[
              styles.item,
              transition,
              { borderRadius: radius.pill, backgroundColor: active ? colors.selected : 'transparent' },
            ]}
          >
            <AppText variant="label" tone={active ? 'onSelected' : 'textMuted'} numberOfLines={1} style={styles.text}>
              {o.label}
            </AppText>
            {o.alert ? <View style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', padding: 4, gap: 2 },
  item: { flex: 1, minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 15 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
