import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { lights } from '@/theme/colors';
import { useTheme } from '@/theme/useTheme';

import { Icon } from './Icon';
import { Viewfinder } from './Viewfinder';

const ICONS = ['partly-sunny', 'sunny', 'moon'] as const;
const PLACE = [
  { transform: [{ translateX: -78 }, { rotate: '-9deg' }, { scale: 0.86 }], zIndex: 0 },
  { transform: [{ translateX: 0 }], zIndex: 2 },
  { transform: [{ translateX: 78 }, { rotate: '9deg' }, { scale: 0.86 }], zIndex: 0 },
] as const;

/** Bildidee der App: drei Videos im Hochformat, je eins für Morgen, Mittag und Abend. Reine Dekoration. */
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
          <Viewfinder color={light.accent} size={14} stroke={2} round={6} style={styles.finder}>
            <Icon name={ICONS[i] ?? 'sunny'} size={30} color={light.accent} />
          </Viewfinder>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: 208, alignItems: 'center', justifyContent: 'center' },
  card: {
    position: 'absolute',
    width: 112,
    height: 199,
    padding: 11,
    overflow: 'hidden',
    boxShadow: '0 20px 40px -12px rgba(0, 0, 0, 0.8)',
  },
  finder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
