import { Pressable, StyleSheet, View } from 'react-native';

import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const KNOB = 22;
const TRAVEL = 20;

/** Schalter in den Farben der App, auf allen Plattformen gleich. Tippfläche 48 × 44. */
export function Toggle({
  value,
  onChange,
  label,
  disabled,
  testID,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      testID={testID}
      role="switch"
      aria-checked={value}
      aria-disabled={!!disabled}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={[styles.hit, disabled && styles.off]}
    >
      <View
        style={[
          styles.track,
          transition,
          { borderRadius: radius.pill, backgroundColor: value ? colors.primary : colors.borderStrong },
        ]}
      >
        <View
          style={[
            styles.knob,
            transition,
            {
              borderRadius: radius.pill,
              backgroundColor: value ? colors.onPrimary : colors.text,
              transform: [{ translateX: value ? TRAVEL : 0 }],
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { width: 48, height: 44, justifyContent: 'center', alignItems: 'flex-end' },
  off: { opacity: 0.45 },
  track: { width: KNOB + TRAVEL + 6, height: KNOB + 6, padding: 3 },
  knob: { width: KNOB, height: KNOB },
});
