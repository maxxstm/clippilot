import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Palette } from '@/theme/colors';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type Tone = 'info' | 'success' | 'danger';
const LOOK: Record<Tone, { icon: IconName; bg: keyof Palette }> = {
  info: { icon: 'information-circle-outline', bg: 'infoSoft' },
  success: { icon: 'checkmark-circle', bg: 'successSoft' },
  danger: { icon: 'alert-circle-outline', bg: 'dangerSoft' },
};

/** Hinweis, Erfolg oder Fehler im Lesefluss. Fehler werden sofort vorgelesen. */
export function Notice({
  tone = 'info',
  icon,
  text,
  children,
}: {
  tone?: Tone;
  icon?: IconName;
  text: string;
  children?: ReactNode;
}) {
  const { colors, radius } = useTheme();
  const look = LOOK[tone];
  return (
    <View
      role={tone === 'danger' ? 'alert' : tone === 'success' ? 'status' : undefined}
      style={[styles.box, { backgroundColor: colors[look.bg], borderRadius: radius.md }]}
    >
      <Icon name={icon ?? look.icon} size={20} tone={tone} />
      <View style={styles.body}>
        <AppText variant="muted" tone="text">
          {text}
        </AppText>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  body: { flex: 1, gap: 10 },
});
