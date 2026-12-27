import { useEffect, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';

import { useReducedMotion } from '@/theme/useReducedMotion';

/** Läuft endlos von 0 bis 1. Bei „Bewegung reduzieren“ bleibt der Wert auf `still` stehen. */
export function useLoop(duration: number, still = 0): Animated.Value {
  const reduced = useReducedMotion();
  const [value] = useState(() => new Animated.Value(still));
  useEffect(() => {
    value.setValue(reduced ? still : 0);
    if (reduced) return;
    const loop = Animated.loop(
      Animated.timing(value, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, still, duration, value]);
  return value;
}
