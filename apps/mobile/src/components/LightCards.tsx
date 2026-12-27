import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, View } from 'react-native';

import { ReelBackground } from '@/features/ideas/ReelBackground';
import { BASE_PATH } from '@/lib/basePath';

import { lights } from '@/theme/colors';
import { useTheme } from '@/theme/useTheme';

import { Viewfinder } from './Viewfinder';

/**
 * Selbst gerenderte 3D-Loops (D-062): keine echten Personen, Marken oder fremden Videos, damit die öffentliche
 * Anmeldeseite frei von Rechten Dritter bleibt. Reihenfolge: schneiden, aufnehmen, posten.
 */
const LOOPS = ['cut', 'studio', 'post'] as const;
const PLACE = [
  { transform: [{ translateX: -94 }, { rotate: '-9deg' }, { scale: 0.86 }], zIndex: 0 },
  { transform: [{ translateX: 0 }], zIndex: 2 },
  { transform: [{ translateX: 94 }, { rotate: '9deg' }, { scale: 0.86 }], zIndex: 0 },
] as const;

/** Bildidee der App: drei Videos im Hochformat, vom Schnitt über die Aufnahme bis zum Post. Reine Dekoration. */
export function LightCards() {
  const { radius } = useTheme();
  return (
    <View style={styles.stage} aria-hidden>
      {lights.map((light, i) => (
        <View key={light.accent} style={[styles.card, { borderRadius: radius.lg }, PLACE[i]]}>
          <LinearGradient
            colors={light.scene}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.8, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {Platform.OS === 'web' ? (
            <ReelBackground
              video={`${BASE_PATH}/loops/${LOOPS[i]}.mp4`}
              poster={`${BASE_PATH}/loops/${LOOPS[i]}.jpg`}
            />
          ) : null}
          <Viewfinder color={light.accent} size={14} stroke={2} round={6} style={styles.finder} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: 244, alignItems: 'center', justifyContent: 'center' },
  card: {
    position: 'absolute',
    width: 132,
    height: 235,
    padding: 11,
    overflow: 'hidden',
    boxShadow: '0 20px 40px -12px rgba(0, 0, 0, 0.8)',
  },
  finder: { flex: 1 },
});
