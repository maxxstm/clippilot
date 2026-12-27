import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import type { Palette } from '@/theme/colors';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { localDay, monthOf, monthWeeks, shiftMonth, type Month } from './model';

export type DayMark = keyof Palette;

/** Monatskalender ab Montag. Punkte zeigen, was an einem Tag liegt; vergangene Tage lassen sich sperren. */
export function MonthGrid({
  month,
  onMonth,
  selected,
  onSelect,
  marks,
  futureOnly,
}: {
  month: Month;
  onMonth: (month: Month) => void;
  selected: string | null;
  onSelect: (day: string) => void;
  marks?: (day: string) => { tone: DayMark; count: number }[];
  futureOnly?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const today = localDay(new Date());
  const current = monthOf(today);
  const atStart = futureOnly && month.year === current.year && month.month === current.month;
  const title = new Date(month.year, month.month - 1, 1).toLocaleDateString(i18n.language, {
    month: 'long',
    year: 'numeric',
  });
  // 5. Januar 2026 ist ein Montag
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 0, 5 + i).toLocaleDateString(i18n.language, { weekday: 'short' }),
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <IconButton
          plain
          icon="chevron-back"
          label={t('plan.prevMonth')}
          disabled={atStart}
          onPress={() => onMonth(shiftMonth(month, -1))}
        />
        <AppText variant="heading" center style={styles.flex} aria-live="polite">
          {title}
        </AppText>
        <IconButton
          plain
          icon="chevron-forward"
          label={t('plan.nextMonth')}
          onPress={() => onMonth(shiftMonth(month, 1))}
        />
      </View>
      <View style={styles.week} aria-hidden>
        {weekdays.map((d) => (
          <AppText key={d} variant="caption" center style={styles.cell}>
            {d}
          </AppText>
        ))}
      </View>
      {monthWeeks(month).map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map((day, i) => {
            if (!day) return <View key={i} style={styles.cell} />;
            const active = day === selected;
            const disabled = !!futureOnly && day < today;
            const found = marks?.(day) ?? [];
            const count = found.reduce((sum, m) => sum + m.count, 0);
            const label = new Date(`${day}T12:00:00`).toLocaleDateString(i18n.language, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            });
            return (
              <View key={day} style={styles.cell}>
                <Pressable
                  testID={`day-${day}`}
                  accessibilityRole="button"
                  accessibilityLabel={count ? `${label}, ${t('plan.dayCount', { count })}` : label}
                  aria-pressed={active}
                  aria-current={day === today ? 'date' : undefined}
                  aria-disabled={disabled}
                  disabled={disabled}
                  onPress={() => onSelect(day)}
                  style={({ pressed }) => [
                    styles.day,
                    transition,
                    {
                      borderRadius: radius.md,
                      borderColor: day === today && !active ? colors.borderStrong : 'transparent',
                      backgroundColor: active ? colors.primary : pressed ? colors.surfaceRaised : 'transparent',
                    },
                  ]}
                >
                  <AppText variant="label" tone={active ? 'onPrimary' : disabled ? 'borderStrong' : 'text'}>
                    {Number(day.slice(8))}
                  </AppText>
                  <View style={styles.dots}>
                    {found.slice(0, 3).map((m) => (
                      <View
                        key={m.tone}
                        style={[styles.dot, { backgroundColor: active ? colors.onPrimary : colors[m.tone] }]}
                      />
                    ))}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center' },
  day: { width: '100%', maxWidth: 56, minHeight: 46, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 3, height: 6, alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
