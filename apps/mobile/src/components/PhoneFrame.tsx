import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { device } from '@/theme/colors';
import { motion, web } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

const BEZEL = 9;
const resize = web({
  transitionProperty: 'width, height',
  transitionDuration: `${motion.base}ms`,
  transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
});

/** Bildfläche im Rahmen, für Inhalte mit fester Größe. */
export function phoneScreen(frame: { width: number; height: number }) {
  return { width: frame.width - 2 * BEZEL, height: frame.height - 2 * BEZEL };
}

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
  const corner = Math.round(width * 0.2);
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
    boxShadow: `0 0 0 2px ${device.rim}, 0 14px 30px -14px rgba(0, 0, 0, 0.9)`,
  },
  // Schwarz wie der Rahmen, damit an den runden Ecken nichts Helles durchscheint
  screen: { flex: 1, overflow: 'hidden', backgroundColor: device.body },
  islandRow: { position: 'absolute', top: 11, left: 0, right: 0, alignItems: 'center' },
  island: { height: 30, minWidth: 88, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  islandText: { fontSize: 14, lineHeight: 18 },
});
