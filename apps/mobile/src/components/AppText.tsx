import { Text, type TextProps } from 'react-native';

import type { Palette } from '@/theme/colors';
import { type as scale } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Variant = 'display' | 'title' | 'heading' | 'quote' | 'body' | 'label' | 'muted' | 'caption' | 'error';

const COLORS: Partial<Record<Variant, keyof Palette>> = {
  muted: 'textMuted',
  caption: 'textMuted',
  error: 'danger',
};
const HEADERS: Partial<Record<Variant, 1 | 2 | 3>> = { display: 1, title: 1, heading: 2 };

/** Einzige Textkomponente der App: Größe, Schrift und Rolle kommen aus der Schriftskala. */
export function AppText({
  variant = 'body',
  tone,
  center,
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: keyof Palette; center?: boolean }) {
  const { colors } = useTheme();
  const level = HEADERS[variant];
  return (
    <Text
      accessibilityRole={level ? 'header' : undefined}
      aria-level={level}
      style={[
        variant === 'error' ? scale.caption : scale[variant],
        { color: colors[tone ?? COLORS[variant] ?? 'text'] },
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    />
  );
}
