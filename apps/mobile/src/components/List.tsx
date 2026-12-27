import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { paper, type Palette } from '@/theme/colors';
import { Paper } from '@/theme/Paper';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon, IconTile, type IconName } from './Icon';

/** Zusammengehörige Zeilen auf einer weißen Fläche, getrennt durch Haarlinien statt durch einzelne Kästen. */
export function List({ title, children, testID }: { title?: string; children: ReactNode; testID?: string }) {
  const { radius } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.section} testID={testID}>
      {title ? (
        <AppText variant="caption" accessibilityRole="header" aria-level={2} style={styles.title}>
          {title}
        </AppText>
      ) : null}
      <Paper>
        <View style={[styles.list, { backgroundColor: paper.surface, borderRadius: radius.lg }]}>
          {rows.map((row, i) => (
            <View key={row.key ?? i}>
              {i > 0 ? <View style={[styles.line, { backgroundColor: paper.border }]} /> : null}
              {row}
            </View>
          ))}
        </View>
      </Paper>
    </View>
  );
}

/** Zeile: Symbol, Titel, Zusatz, rechts Status oder Pfeil. Mit onPress ist die ganze Zeile antippbar. */
export function ListRow({
  icon,
  iconTone,
  leading,
  title,
  subtitle,
  subtitleTone,
  lines = 2,
  right,
  onPress,
  testID,
  children,
}: {
  icon?: IconName;
  iconTone?: keyof Palette;
  leading?: ReactNode;
  title: string;
  subtitle?: string;
  subtitleTone?: keyof Palette;
  lines?: number;
  right?: ReactNode;
  onPress?: () => void;
  testID?: string;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const body = (
    <View style={styles.row}>
      {leading ?? (icon ? <IconTile name={icon} tone={iconTone} /> : null)}
      <View style={styles.text}>
        <AppText variant="label" numberOfLines={lines}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="muted" tone={subtitleTone} numberOfLines={lines === 1 ? 1 : undefined}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron-forward" size={18} tone="textMuted" /> : null)}
    </View>
  );
  if (onPress && !children) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
        onPress={onPress}
        style={({ pressed }) => [transition, pressed && { backgroundColor: colors.surfaceRaised }]}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View testID={testID}>
      {body}
      {children ? <View style={styles.extra}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { paddingHorizontal: 4 },
  list: { overflow: 'hidden' },
  line: { height: StyleSheet.hairlineWidth, marginLeft: 18 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 68,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  text: { flex: 1, gap: 2 },
  extra: { paddingHorizontal: 16, paddingBottom: 14, gap: 10 },
});
