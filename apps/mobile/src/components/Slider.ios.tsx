import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDrag } from '@/features/editor/studio/useDrag.ios';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

/** Stufenloser Regler (iPhone), ohne zusätzliche Bibliothek. */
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
  const [width, setWidth] = useState(1);
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const from = useRef(0);
  const drag = useDrag({
    onStart: (at) => {
      from.current = snap(min + (at.x / width) * (max - min));
      onChange(from.current);
    },
    onMove: (dx) => onChange(snap(from.current + (dx / width) * (max - min))),
  });
  const ratio = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
  const nudge = (by: number) => onChange(snap(value + by * Math.max(step, (max - min) / 20)));
  return (
    <View style={styles.row}>
      <AppText variant="muted" style={styles.label}>
        {label}
      </AppText>
      <View
        testID={testID}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: display }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={styles.track}
        {...drag}
      >
        <View pointerEvents="none" style={[styles.rail, { backgroundColor: colors.border }]}>
          <View style={[styles.filled, { width: `${ratio * 100}%`, backgroundColor: colors.primary }]} />
        </View>
        <View
          pointerEvents="none"
          style={[styles.knob, { left: ratio * width - 11, backgroundColor: colors.primary }]}
        />
      </View>
      <AppText variant="caption" tone="text" style={styles.value}>
        {display}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  label: { minWidth: 76 },
  track: { flex: 1, height: 44, justifyContent: 'center' },
  rail: { height: 5, borderRadius: 3, overflow: 'hidden' },
  filled: { height: 5 },
  knob: { position: 'absolute', width: 22, height: 22, borderRadius: 11 },
  value: { width: 48, textAlign: 'right' },
});
