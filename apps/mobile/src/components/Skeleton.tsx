import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, type DimensionValue, Platform, type ViewStyle } from 'react-native';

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
  const [opacity] = useState(() => new Animated.Value(0.55));

  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || cancelled) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
          Animated.timing(opacity, { toValue: 0.55, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius ?? r.md, backgroundColor: colors.surfaceRaised, opacity }, style]}
    />
  );
}
