import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

const KEY = 'clippilot.reel-text';

/** Text zum Reel zeigen oder ausblenden; das Gerät merkt sich die Wahl. */
export function useReelText() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((value) => {
        if (value === 'off') setOn(false);
      })
      .catch(() => undefined);
  }, []);
  const toggle = () => {
    setOn(!on);
    // Ohne Speicher (z. B. privates Fenster) gilt die Wahl bis zum Neuladen
    AsyncStorage.setItem(KEY, on ? 'off' : 'on').catch(() => undefined);
  };
  return [on, toggle] as const;
}
