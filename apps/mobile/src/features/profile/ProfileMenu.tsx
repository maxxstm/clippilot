import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Abschnitt im Profil: weiße Überschrift mit Magenta-Strich, damit man die Blöcke auf Schwarz sofort findet. */
export function ProfileSection({ title, children }: { title: string; children: ReactNode }) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <View aria-hidden style={[styles.mark, { backgroundColor: colors.primary, borderRadius: radius.pill }]} />
        <AppText variant="heading" style={styles.title}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

/** Symbol weiß auf dunklem Magenta: erkennbar, ohne mit der aktiven Nische zu konkurrieren. */
export function MenuIcon({ name }: { name: IconName }) {
  const { colors, radius } = useTheme();
  return (
    <View aria-hidden style={[styles.icon, { backgroundColor: colors.primaryMuted, borderRadius: radius.sm + 2 }]}>
      <Icon name={name} size={20} tone="onPrimary" />
    </View>
  );
}

/** Kachel im Raster: zwei nebeneinander, eine einzelne füllt die Zeile. */
export function MenuTile({
  icon,
  title,
  subtitle,
  onPress,
  testID,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        transition,
        { borderRadius: radius.lg, backgroundColor: pressed ? colors.surfaceRaised : colors.surface },
      ]}
    >
      <MenuIcon name={icon} />
      <View style={styles.text}>
        <AppText variant="label">{title}</AppText>
        <AppText variant="caption" numberOfLines={3}>
          {subtitle}
        </AppText>
      </View>
    </Pressable>
  );
}

export function TileGrid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 4, height: 20 },
  title: { flex: 1 },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 0,
    padding: 14,
    gap: 12,
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.05)',
  },
  text: { gap: 2 },
});
