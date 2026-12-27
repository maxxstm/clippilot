import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

/** Schalter auf Heute, an als Vorgabe; das Gerät merkt sich die Wahl. */
function useDeviceToggle(key: string) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(key)
      .then((value) => {
        if (value === 'off') setOn(false);
      })
      .catch(() => undefined);
  }, [key]);
  const toggle = () => {
    setOn(!on);
    // Ohne Speicher (z. B. privates Fenster) gilt die Wahl bis zum Neuladen
    AsyncStorage.setItem(key, on ? 'off' : 'on').catch(() => undefined);
  };
  return [on, toggle] as const;
}

/** Text zum Reel zeigen oder ausblenden. */
export const useReelText = () => useDeviceToggle('clippilot.reel-text');

/** Ton der Reels im iPhone. */
export const useReelSound = () => useDeviceToggle('clippilot.reel-sound');
