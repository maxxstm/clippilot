import { StyleSheet, View } from 'react-native';

import type { Palette } from '@/theme/colors';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type Tone = 'neutral' | 'primary' | 'success' | 'danger' | 'info';
const TONES: Record<Tone, [fg: keyof Palette, bg: keyof Palette]> = {
  neutral: ['textMuted', 'surfaceRaised'],
  primary: ['onPrimary', 'primaryMuted'],
  success: ['success', 'successSoft'],
  danger: ['danger', 'dangerSoft'],
  info: ['info', 'infoSoft'],
};

/** Kleine Statusmarke, getönte Fläche statt Rahmen. */
export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const { colors, radius } = useTheme();
  const [fg, bg] = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors[bg], borderRadius: radius.pill }]}>
      {icon ? <Icon name={icon} size={14} tone={fg} /> : null}
      <AppText variant="caption" tone={fg}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
});
