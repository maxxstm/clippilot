import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { device } from '@/theme/colors';
import { motion, web } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { BEZEL } from '@/features/ideas/carousel';

import { AppText } from './AppText';

const resize = web({
  transitionProperty: 'width, height',
  transitionDuration: `${motion.base}ms`,
  transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
});

/** Bildfläche im Rahmen, für Inhalte mit fester Größe. */
export function phoneScreen(frame: { width: number; height: number }) {
  return { width: frame.width - 2 * BEZEL, height: frame.height - 2 * BEZEL };
}

/** Rundung außen; klein genug, dass die Ecken kaum etwas vom Reel verdecken. */
export const phoneCorner = (width: number) => Math.round(width * 0.14);

/** Feststehender schwarzer iPhone-Rahmen; `island` steht dort, wo beim iPhone die Dynamic Island sitzt. */
export function PhoneFrame({
  width,
  height,
  island,
  children,
}: {
  width: number;
  height: number;
  island: string;
  children: ReactNode;
}) {
  const { colors, radius } = useTheme();
  const corner = phoneCorner(width);
  return (
    <View testID="phone-frame" style={[styles.frame, resize, { width, height, borderRadius: corner }]}>
      <View style={[styles.screen, { borderRadius: corner - BEZEL }]}>
        {children}
        <View pointerEvents="none" style={styles.islandRow}>
          <View
            testID="phone-island"
            accessibilityLiveRegion="polite"
            style={[styles.island, { borderRadius: radius.pill, backgroundColor: colors.primary }]}
          >
            <AppText variant="label" style={[styles.islandText, { color: colors.onPrimary }]}>
              {island}
            </AppText>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    padding: BEZEL,
    backgroundColor: device.body,
    boxShadow: device.glow,
  },
  // Schwarz wie der Rahmen, damit an den runden Ecken nichts Helles durchscheint
  screen: { flex: 1, overflow: 'hidden', backgroundColor: device.body },
  islandRow: { position: 'absolute', top: 8, left: 0, right: 0, alignItems: 'center' },
  island: { height: 22, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  islandText: { fontSize: 14, lineHeight: 18 },
});
