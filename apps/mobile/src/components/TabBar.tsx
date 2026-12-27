import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { paper } from '@/theme/colors';
import { layout, motion, transition, web } from '@/theme/tokens';
import { Paper } from '@/theme/Paper';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Viewfinder } from './Viewfinder';

type TabIcon = { icon: IconName; active: IconName };

/** Navigation: auf dem Handy eine schwebende weiße Leiste, ab 900 px Breite eine ruhige Leiste links. */
export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  icons,
}: BottomTabBarProps & { icons: Record<string, TabIcon> }) {
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const rail = width >= layout.wide;

  const pill = rail ? colors.selected : paper.selected;

  const tabs = state.routes.map((route, index) => {
    const focused = state.index === index;
    const title = descriptors[route.key]?.options.title ?? route.name;
    const glyph = icons[route.name];
    if (!glyph) return null;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        aria-selected={focused}
        accessibilityLabel={title}
        onPress={() => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }}
        style={({ pressed }) => [styles.tab, rail && styles.railTab, transition, pressed && { opacity: 0.7 }]}
      >
        <View
          style={[
            styles.pill,
            { borderRadius: radius.pill, backgroundColor: focused ? pill : 'transparent' },
            web({ transitionProperty: 'background-color', transitionDuration: `${motion.base}ms` }),
          ]}
        >
          <Icon name={focused ? glyph.active : glyph.icon} size={22} tone={focused ? 'selectedIcon' : 'textMuted'} />
        </View>
        <AppText variant="caption" tone={focused ? 'text' : 'textMuted'} style={styles.label}>
          {title}
        </AppText>
      </Pressable>
    );
  });

  if (rail) {
    return (
      <View style={[styles.rail, { borderColor: colors.border, paddingTop: insets.top + 28 }]}>
        <Viewfinder color={colors.primary} size={11} stroke={3} round={6} style={styles.mark}>
          <Icon name="play" size={16} tone="highlight" />
        </Viewfinder>
        <View role="tablist" style={styles.railTabs}>
          {tabs}
        </View>
      </View>
    );
  }
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dock,
        { paddingBottom: Math.max(insets.bottom, 12) },
        web({ backgroundImage: `linear-gradient(180deg, transparent 0%, ${colors.background} 72%)` }),
      ]}
    >
      <Paper>
        <View role="tablist" style={[styles.bar, { borderRadius: radius.xl, backgroundColor: paper.surface }]}>
          {tabs}
        </View>
      </Paper>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 24,
    alignItems: 'center',
  },
  bar: {
    width: '100%',
    maxWidth: 440,
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 7,
    boxShadow: '0 16px 40px -8px rgba(0, 0, 0, 0.6)',
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 52 },
  pill: { width: 52, height: 30, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, lineHeight: 16 },
  rail: { width: layout.rail, alignItems: 'center', gap: 36, borderRightWidth: StyleSheet.hairlineWidth },
  railTabs: { gap: 14, width: '100%' },
  railTab: { flex: 0, minHeight: 60 },
  mark: { width: 32, height: 42, alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },
});
