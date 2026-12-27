import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { motion, web } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const grow = web({ transitionProperty: 'width, background-color', transitionDuration: `${motion.slow}ms` });

/** Schritt x von y als Segmente, für jeden geführten Ablauf. */
export function StepProgress({ index, total, color }: { index: number; total: number; color?: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (total < 2) return null;
  return (
    <View
      accessibilityRole="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={index + 1}
      accessibilityLabel={t('onboarding.stepOf', { current: index + 1, total })}
      style={styles.steps}
    >
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.track, styles.step, { backgroundColor: colors.border }]}>
          <View
            style={[
              styles.fill,
              grow,
              { width: i <= index ? '100%' : '0%', backgroundColor: color ?? colors.contrast },
            ]}
          />
        </View>
      ))}
    </View>
  );
}

/** Fortschritt von 0 bis 1. */
export function ProgressBar({ value, label, color }: { value: number; label: string; color?: string }) {
  const { colors } = useTheme();
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      style={[styles.track, { backgroundColor: colors.border }]}
    >
      <View style={[styles.fill, grow, { width: `${percent}%`, backgroundColor: color ?? colors.contrast }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', gap: 6 },
  step: { flex: 1 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
