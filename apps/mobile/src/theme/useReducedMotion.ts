import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** Im Browser sofort bekannt; nativ bis zur Antwort des Systems vorsichtshalber true. */
function initial(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Will der Nutzer weniger Bewegung? Animationen starten nur bei false. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(initial);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => active && setReduced(value));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
