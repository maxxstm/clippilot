import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, web } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { useFloatingSpace } from './FloatingSpace';
import { Glass } from './Glass';

type Props = {
  children: ReactNode;
  /**
   * tab: Hauptseite mit schwebender Navigation, stack: Unterseite mit Kopfzeile, full: eigenständige Seite.
   */
  kind?: 'tab' | 'stack' | 'full';
  scroll?: boolean;
  /** Hauptaktion, immer erreichbar am unteren Rand */
  footer?: ReactNode;
  /** Lichtschein am oberen Rand (Farbe) */
  glow?: string;
  refreshControl?: ScrollViewProps['refreshControl'];
  /** Breite Fläche statt Lesespalte (Heute auf großen Displays) */
  wide?: boolean;
  /** Enge Abstände, damit eine Auswahl auf einen Handybildschirm passt */
  compact?: boolean;
};

/** Platz für die schwebende Navigation am unteren Rand. */
export const TAB_BAR_SPACE = 92;

/** Grundlayout: Safe Areas, Lesespalte, Lichtschein und feste Fußleiste. */
export function Screen({ children, kind = 'full', scroll = true, footer, glow, refreshControl, wide, compact }: Props) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const floating = useFloatingSpace();
  const gutter = width < 360 ? spacing.md : 20;
  const floatingNav = kind === 'tab' && width < layout.wide;
  const inner = (
    <View
      style={[
        styles.column,
        styles.inner,
        wide && { maxWidth: layout.max },
        {
          paddingHorizontal: gutter,
          paddingTop: (kind === 'stack' ? 0 : insets.top) + (kind === 'stack' ? spacing.md : spacing.lg),
          paddingBottom:
            spacing.lg +
            (footer ? 0 : insets.bottom) +
            (floatingNav ? TAB_BAR_SPACE : 0) +
            (kind === 'tab' ? floating : 0),
        },
        compact && { gap: 10, paddingTop: insets.top + spacing.sm, paddingBottom: spacing.sm },
      ]}
    >
      {children}
    </View>
  );
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {glow ? (
        <View
          aria-hidden
          pointerEvents="none"
          style={[
            styles.glow,
            web({
              // Unterseiten: weich unter der Kopfzeile einblenden
              backgroundImage: `${kind === 'stack' ? `linear-gradient(180deg, ${colors.background} 0%, transparent 28%), ` : ''}radial-gradient(90% 100% at 22% 0%, ${glow}B0 0%, ${glow}38 42%, transparent 72%)`,
            }),
          ]}
        />
      ) : null}
      {scroll ? (
        <ScrollView
          refreshControl={refreshControl}
          style={styles.root}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
      {footer ? (
        <Glass style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View style={[styles.column, styles.footerInner, { paddingHorizontal: gutter }]}>{footer}</View>
        </Glass>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 380 },
  scroll: { flexGrow: 1 },
  column: { width: '100%', maxWidth: layout.column, alignSelf: 'center' },
  inner: { flexGrow: 1, gap: 24 },
  footer: { borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 0, paddingTop: 12 },
  footerInner: { gap: 4 },
});
