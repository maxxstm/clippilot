import { Animated, StyleSheet, View } from 'react-native';

import { comic } from '@/theme/colors';

const INK = comic.ink;

/** Die kleine Münze, nur aus Flächen gezeichnet. `time` ist eine Schleife von 0 bis 1 (Hüpfen und Blinzeln). */
export function Coin({ size, time }: { size: number; time: Animated.Value }) {
  const line = Math.max(2, size * 0.045);
  const at = (input: number[], output: number[]) => time.interpolate({ inputRange: input, outputRange: output });
  const hop = at([0, 0.36, 0.44, 0.56, 0.68, 0.76, 1], [0, 0, size * 0.05, -size * 0.3, size * 0.05, 0, 0]);
  const squash = at([0, 0.36, 0.44, 0.52, 0.62, 0.68, 0.78, 1], [1, 1, 0.9, 1.06, 1.02, 0.9, 1, 1]);
  const blink = at([0, 0.14, 0.16, 0.18, 0.86, 0.88, 0.9, 1], [1, 1, 0.08, 1, 1, 0.08, 1, 1]);
  const wave = time.interpolate({
    inputRange: [0, 0.4, 0.56, 0.7, 1],
    outputRange: ['-38deg', '-38deg', '-78deg', '-38deg', '-38deg'],
  });
  const limb = { position: 'absolute' as const, backgroundColor: INK, borderRadius: line };
  const eye = (left: number) => (
    <Animated.View
      style={[
        styles.eye,
        {
          left: size * left,
          top: size * 0.28,
          width: size * 0.22,
          height: size * 0.27,
          borderRadius: size * 0.13,
          borderWidth: line * 0.7,
          transform: [{ scaleY: blink }],
        },
      ]}
    >
      <View
        style={{
          position: 'absolute',
          right: size * 0.012,
          top: size * 0.03,
          width: size * 0.09,
          height: size * 0.09,
          borderRadius: size,
          backgroundColor: INK,
        }}
      />
    </Animated.View>
  );
  return (
    <View style={{ width: size * 1.4, height: size * 1.3 }}>
      <View style={[styles.shadow, { width: size, height: size * 0.09, left: size * 0.2, borderRadius: size }]} />
      <Animated.View style={[styles.fill, { transform: [{ translateY: hop }, { scaleY: squash }] }]}>
        <View style={[limb, { left: size * 0.5, bottom: 0, width: line * 1.2, height: size * 0.32 }]} />
        <View style={[limb, { left: size * 0.84, bottom: 0, width: line * 1.2, height: size * 0.32 }]} />
        <View style={[limb, { left: size * 0.4, bottom: 0, width: size * 0.15, height: line * 1.5 }]} />
        <View style={[limb, { left: size * 0.84, bottom: 0, width: size * 0.15, height: line * 1.5 }]} />
        <View
          style={[
            limb,
            {
              left: size * 0.02,
              top: size * 0.62,
              width: size * 0.3,
              height: line * 1.2,
              transform: [{ rotate: '-42deg' }],
            },
          ]}
        />
        <Animated.View
          style={[
            limb,
            {
              left: size * 1.08,
              top: size * 0.44,
              width: size * 0.3,
              height: line * 1.2,
              transform: [{ rotate: wave }],
            },
          ]}
        />
        {/* Dicke der Münze */}
        <View
          style={[
            styles.disc,
            { width: size, height: size, left: size * 0.26, top: size * 0.035, borderWidth: line },
            { backgroundColor: comic.goldShade },
          ]}
        />
        <View style={[styles.disc, { width: size, height: size, left: size * 0.2, borderWidth: line }]}>
          <View style={[styles.ring, { margin: size * 0.06, borderWidth: line * 0.6 }]} />
          {eye(0.2)}
          {eye(0.49)}
          <View
            style={{
              position: 'absolute',
              left: size * 0.4,
              top: size * 0.64,
              width: size * 0.11,
              height: size * 0.14,
              borderRadius: size * 0.06,
              backgroundColor: INK,
            }}
          />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shadow: { position: 'absolute', bottom: -3, backgroundColor: INK, opacity: 0.9 },
  disc: { position: 'absolute', top: 0, borderRadius: 999, borderColor: INK, backgroundColor: comic.gold },
  ring: { flex: 1, borderRadius: 999, borderColor: comic.goldShade },
  eye: { position: 'absolute', backgroundColor: comic.white, borderColor: INK, overflow: 'hidden' },
});
