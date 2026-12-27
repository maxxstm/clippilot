import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, type DimensionValue, Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { paper } from '@/theme/colors';
import { useReducedMotion } from '@/theme/useReducedMotion';
import { Paper } from '@/theme/Paper';
import { useTheme } from '@/theme/useTheme';

/** Pulsierender Platzhalter, solange Inhalte laden. Bei „Bewegung reduzieren“ bleibt er ruhig. */
export function Skeleton({
  width = '100%',
  height,
  radius,
  style,
}: {
  width?: DimensionValue;
  height: DimensionValue;
  radius?: number;
  style?: ViewStyle;
}) {
  const { colors, radius: r } = useTheme();
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(0.6));

  useEffect(() => {
    if (reduced) return;
    const step = (toValue: number) =>
      Animated.timing(opacity, { toValue, duration: 800, useNativeDriver: Platform.OS !== 'web' });
    const loop = Animated.loop(Animated.sequence([step(1), step(0.6)]));
    loop.start();
    return () => loop.stop();
  }, [opacity, reduced]);

  return (
    <Animated.View
      aria-hidden
      style={[{ width, height, borderRadius: radius ?? r.md, backgroundColor: colors.surfaceRaised, opacity }, style]}
    />
  );
}

/** Platzhalter in der Form einer Liste (Studio, Posten, Unterseiten). */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  const { t } = useTranslation();
  const { radius } = useTheme();
  return (
    <Paper>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={t('common.loading')}
        style={[styles.list, { backgroundColor: paper.surface, borderRadius: radius.lg }]}
      >
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={styles.row}>
            <Skeleton width={42} height={42} radius={12} />
            <View style={styles.text}>
              <Skeleton width="62%" height={15} radius={6} />
              <Skeleton width="38%" height={12} radius={6} />
            </View>
          </View>
        ))}
      </View>
    </Paper>
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  text: { flex: 1, gap: 9 },
});
