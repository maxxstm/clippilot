import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import type { Palette } from '@/theme/colors';
import { useTheme } from '@/theme/useTheme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Symbol ohne eigene Bedeutung für Screenreader; der Name steht immer am Bedienelement. */
export function Icon({
  name,
  size = 22,
  tone = 'text',
  color,
}: {
  name: IconName;
  size?: number;
  tone?: keyof Palette;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <Ionicons
      name={name}
      size={size}
      color={color ?? colors[tone]}
      accessible={false}
      aria-hidden
      importantForAccessibility="no"
    />
  );
}

/** Symbol auf ruhiger Kachel, für Listen und Karten. */
export function IconTile({ name, tone = 'text', size = 42 }: { name: IconName; tone?: keyof Palette; size?: number }) {
  const { colors, radius } = useTheme();
  return (
    <View
      aria-hidden
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: radius.sm + 2, backgroundColor: colors.surfaceRaised },
      ]}
    >
      <Icon name={name} size={Math.round(size * 0.5)} tone={tone} />
    </View>
  );
}

const styles = StyleSheet.create({ tile: { alignItems: 'center', justifyContent: 'center' } });
