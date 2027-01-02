import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { lights } from '@/theme/colors';
import { type, web } from '@/theme/tokens';
import { useReducedMotion } from '@/theme/useReducedMotion';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon } from './Icon';

// Geschütztes Leerzeichen: ein normales fällt als einzelner Buchstabe im Web weg
const NAME = [...'Max\u00a0Media\u00a0AI'];
const CUES = ['light', 'camera', 'action'] as const;
/** Halbe Breite und Höhe des Suchers im fertigen Logo */
const MARK = { x: 40, y: 54 };
const CORNER = 30;
const BAR = 216;
const nativeDriver = Platform.OS !== 'web';

/**
 * Startanimation (D-073): Der Sucher schnappt aus den Bildschirmecken zum Logo zusammen, die Zeitleiste lädt,
 * dann fährt die Kamera durch den Sucher in die App. Liegt über der App, die darunter schon lädt.
 */
export function Intro({ duration, ready, onDone }: { duration: number; ready: boolean; onDone: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [time] = useState(() => new Animated.Value(0));
  const [exit] = useState(() => new Animated.Value(0));
  const [played, setPlayed] = useState(false);
  const leaving = useRef(false);

  useEffect(() => {
    if (reduced) {
      // Ohne Bewegung: fertiges Logo kurz zeigen
      time.setValue(1);
      const id = setTimeout(() => setPlayed(true), 500);
      return () => clearTimeout(id);
    }
    time.setValue(0);
    const run = Animated.timing(time, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: nativeDriver });
    run.start(({ finished }) => finished && setPlayed(true));
    return () => run.stop();
  }, [reduced, duration, time]);

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    if (reduced) return onDone();
    Animated.timing(exit, {
      toValue: 1,
      duration: 460,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start(onDone);
  }, [reduced, exit, onDone]);

  useEffect(() => {
    if (played && ready) leave();
  }, [played, ready, leave]);

  const at = (from: number, to: number, output: [number, number], easing = Easing.out(Easing.cubic)) =>
    time.interpolate({ inputRange: [from, to], outputRange: output, easing, extrapolate: 'clamp' });
  const snap = Easing.out(Easing.back(1.4));

  const corner = (sx: 1 | -1, sy: 1 | -1) => (
    <Animated.View
      key={`${sx}${sy}`}
      style={[
        styles.corner,
        {
          borderColor: colors.primary,
          [sy < 0 ? 'borderTopWidth' : 'borderBottomWidth']: 6,
          [sx < 0 ? 'borderLeftWidth' : 'borderRightWidth']: 6,
          [`border${sy < 0 ? 'Top' : 'Bottom'}${sx < 0 ? 'Left' : 'Right'}Radius`]: 14,
          opacity: at(0, 0.08, [0, 1]),
          transform: [
            { translateX: at(0.08, 0.36, [sx * (width / 2 - 36), sx * (MARK.x - CORNER / 2)], snap) },
            { translateY: at(0.08, 0.36, [sy * (height / 2 - 56), sy * (MARK.y - CORNER / 2)], snap) },
          ],
        },
      ]}
    />
  );

  return (
    <Pressable
      testID="intro"
      accessibilityRole="button"
      accessibilityLabel={t('intro.skip')}
      onPress={leave}
      style={styles.root}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: colors.background,
            opacity: exit.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1, 0] }),
          },
        ]}
      />
      <View aria-hidden style={styles.column}>
        <Animated.View
          style={[
            styles.mark,
            {
              opacity: exit.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }),
              transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 11] }) }],
            },
          ]}
        >
          <Animated.View
            style={[
              styles.glow,
              web({
                backgroundImage: `radial-gradient(closest-side, ${colors.primary}66, ${colors.primary}1A 55%, transparent)`,
              }),
              {
                opacity: Animated.multiply(
                  time.interpolate({ inputRange: [0, 0.3, 0.38, 0.6, 1], outputRange: [0, 0, 1, 0.55, 0.7] }),
                  exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                ),
                transform: [{ scale: at(0.3, 0.6, [0.5, 1]) }],
              },
            ]}
          />
          {corner(-1, -1)}
          {corner(1, -1)}
          {corner(-1, 1)}
          {corner(1, 1)}
          <Animated.View
            style={[
              styles.ring,
              {
                borderColor: colors.highlight,
                opacity: time.interpolate({ inputRange: [0, 0.3, 0.32, 0.5, 1], outputRange: [0, 0, 0.9, 0, 0] }),
                transform: [{ scale: at(0.3, 0.5, [0.4, 2.6]) }],
              },
            ]}
          />
          <Animated.View
            style={{
              opacity: exit.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' }),
              transform: [{ scale: at(0.28, 0.42, [0, 1], Easing.out(Easing.back(2.6))) }, { translateX: 3 }],
            }}
          >
            <Icon name="play" size={46} tone="text" />
          </Animated.View>
        </Animated.View>
        <Animated.View
          style={[
            styles.below,
            { opacity: exit.interpolate({ inputRange: [0, 0.35], outputRange: [1, 0], extrapolate: 'clamp' }) },
          ]}
        >
          <View style={styles.name}>
            {NAME.map((letter, i) => {
              const from = 0.38 + i * 0.018;
              return (
                <Animated.Text
                  key={i}
                  style={[
                    type.display,
                    {
                      color: colors.text,
                      opacity: at(from, from + 0.06, [0, 1]),
                      transform: [{ translateY: at(from, from + 0.12, [26, 0], snap) }],
                    },
                  ]}
                >
                  {letter}
                </Animated.Text>
              );
            })}
          </View>
          <Animated.View style={[styles.load, { opacity: at(0.5, 0.56, [0, 1]) }]}>
            {/* Ladebalken als Zeitleiste: drei Clips in den drei Lichtern der App */}
            <View style={[styles.bar, { backgroundColor: colors.surfaceRaised }]}>
              <Animated.View
                style={[
                  styles.filled,
                  { transform: [{ translateX: at(0.54, 0.97, [-BAR, 0], Easing.inOut(Easing.quad)) }] },
                ]}
              >
                <LinearGradient
                  colors={[lights[0].scene[0], colors.primary, colors.highlight]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.fill}
                />
              </Animated.View>
              <View style={[styles.cut, { left: '33%', backgroundColor: colors.background }]} />
              <View style={[styles.cut, { left: '66%', backgroundColor: colors.background }]} />
            </View>
            <View style={styles.cues}>
              {CUES.map((cue, i) => {
                const from = 0.54 + i * 0.13;
                return (
                  <Animated.View key={cue} style={[styles.cue, { opacity: at(from, from + 0.06, [0.25, 1]) }]}>
                    <AppText variant="caption" tone="text" center>
                      {t(`intro.${cue}`)}
                    </AppText>
                  </Animated.View>
                );
              })}
            </View>
          </Animated.View>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  glow: { position: 'absolute', width: 520, height: 520, left: MARK.x - 260, top: MARK.y - 260 },
  column: { alignItems: 'center' },
  mark: { width: MARK.x * 2, height: MARK.y * 2, alignItems: 'center', justifyContent: 'center' },
  corner: {
    position: 'absolute',
    left: MARK.x - CORNER / 2,
    top: MARK.y - CORNER / 2,
    width: CORNER,
    height: CORNER,
  },
  ring: { position: 'absolute', width: 90, height: 90, borderRadius: 45, borderWidth: 3 },
  below: { alignItems: 'center', gap: 30, paddingTop: 30 },
  name: { flexDirection: 'row' },
  load: { gap: 10 },
  bar: { width: BAR, height: 8, borderRadius: 4, overflow: 'hidden' },
  filled: { width: BAR, height: 8 },
  fill: { flex: 1 },
  cut: { position: 'absolute', top: 0, bottom: 0, width: 4 },
  cues: { flexDirection: 'row', width: BAR },
  cue: { flex: 1 },
});
