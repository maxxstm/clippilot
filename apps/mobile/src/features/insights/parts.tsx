import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { compactNumber } from '@/features/ideas/reel';
import { platformIcon } from '@/features/platformIcons';
import { glass } from '@/theme/colors';
import { transition, web } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import type { AccountTotal, Entry, Tile } from './model';

const CHART_HEIGHT = 96;
const blur = web({ backdropFilter: glass.blur });

/** Bis 99.999 genau, darüber gekürzt, damit die Zahl auf die Kachel passt. */
const shortCount = (n: number, locale: string) => (n < 100_000 ? n.toLocaleString(locale) : compactNumber(n, locale));

/** Hinweis auf der Kachel, wenn auf einer Plattform noch etwas offen oder schiefgegangen ist. */
function tileState(entries: Entry[]) {
  return (['failed', 'inbox', 'processing'] as const).find((s) => entries.some((e) => e.status === s)) ?? null;
}

/** Ein Video, egal auf wie vielen Plattformen: Titelbild, Aufrufe insgesamt, Symbole der Plattformen. */
export function VideoTile({ tile, onPress }: { tile: Tile; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const title = tile.title || t('editor.untitled');
  const platforms = [...new Set(tile.entries.map((e) => e.platform))];
  const state = tileState(tile.entries);
  const views =
    tile.views === null
      ? t('insights.noViews')
      : t('insights.viewsCount', { value: shortCount(tile.views, i18n.language) });
  return (
    <Pressable
      testID="insight-tile"
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        views,
        platforms.map((p) => t(`platforms.${p as 'instagram'}`)).join(', '),
        state ? t(`insights.status.${state}`) : null,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, transition, { opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={[styles.cover, { backgroundColor: colors.surfaceRaised, borderRadius: radius.lg }]}>
        {tile.cover ? (
          <Image source={{ uri: tile.cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <Icon name="film-outline" size={28} tone="textMuted" />
        )}
        <View style={[styles.platforms, blur, { backgroundColor: glass.onImage, borderRadius: radius.pill }]}>
          {platforms.map((p) => (
            <Icon key={p} name={platformIcon(p)} size={15} />
          ))}
        </View>
        <View style={[styles.views, blur, { backgroundColor: glass.onImage, borderRadius: radius.pill }]}>
          <Icon name="eye-outline" size={16} />
          <AppText variant="label">{tile.views === null ? '–' : shortCount(tile.views, i18n.language)}</AppText>
        </View>
      </View>
      <AppText variant="label" numberOfLines={2}>
        {title}
      </AppText>
      <AppText variant="caption" tone={state === 'failed' ? 'danger' : undefined}>
        {state
          ? t(`insights.status.${state}`)
          : new Date(tile.at).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })}
      </AppText>
    </Pressable>
  );
}

/** Anteil an der größten Zahl, damit man Plattformen auf einen Blick vergleicht. */
export function Bar({ value, max }: { value: number; max: number }) {
  const { colors, radius } = useTheme();
  const share = max > 0 ? value / max : 0;
  return (
    <View aria-hidden style={[styles.track, { backgroundColor: colors.surfaceRaised, borderRadius: radius.pill }]}>
      <View
        style={{
          width: `${share * 100}%`,
          minWidth: value > 0 ? 6 : 0,
          height: '100%',
          backgroundColor: colors.primary,
          borderRadius: radius.pill,
        }}
      />
    </View>
  );
}

export function AccountBars({ totals }: { totals: AccountTotal[] }) {
  const { t, i18n } = useTranslation();
  const max = Math.max(...totals.map((x) => x.views));
  return (
    <View style={styles.bars}>
      {totals.map((x) => (
        <View key={x.key} style={styles.barRow} testID={`account-total-${x.platform}`}>
          <View style={styles.barHead}>
            <Icon name={platformIcon(x.platform)} size={17} />
            <AppText variant="muted" tone="text" numberOfLines={1} style={styles.flex}>
              {[t(`platforms.${x.platform as 'instagram'}`), x.account].filter(Boolean).join(' · ')}
            </AppText>
            <AppText variant="label">{x.views.toLocaleString(i18n.language)}</AppText>
          </View>
          <Bar value={x.views} max={max} />
        </View>
      ))}
    </View>
  );
}

/** Neue Aufrufe pro Tag. Antippen oder Zeigen nennt Tag und Zahl, anfangs steht dort der letzte Tag. */
export function DayChart({ days }: { days: { day: string; views: number }[] }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [picked, setPicked] = useState<string | null>(null);
  const max = Math.max(1, ...days.map((d) => d.views));
  const current = days.find((d) => d.day === picked) ?? days.at(-1);
  // Mittags, damit keine Zeitzone den Tag verschiebt
  const label = (day: string) =>
    new Date(`${day}T12:00:00`).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });
  if (!current) return null;
  return (
    <View style={styles.chart} testID="day-chart">
      <View>
        <AppText variant="heading">{`+${current.views.toLocaleString(i18n.language)}`}</AppText>
        <AppText variant="caption">{t('insights.onDay', { day: label(current.day) })}</AppText>
      </View>
      <View style={[styles.columns, { borderBottomColor: colors.borderStrong }]}>
        {days.map((d) => (
          <Pressable
            key={d.day}
            accessibilityRole="button"
            accessibilityLabel={`${label(d.day)}: ${t('insights.viewsCount', { value: d.views.toLocaleString(i18n.language) })}`}
            onPress={() => setPicked(d.day)}
            onHoverIn={() => setPicked(d.day)}
            style={styles.column}
          >
            <View
              style={[
                styles.mark,
                transition,
                {
                  height: d.views ? Math.max(4, (d.views / max) * CHART_HEIGHT) : 0,
                  backgroundColor: d.day === current.day ? colors.highlight : colors.primary,
                },
              ]}
            />
          </Pressable>
        ))}
      </View>
      <View style={styles.axis}>
        <AppText variant="caption">{label(days[0]?.day ?? current.day)}</AppText>
        <AppText variant="caption">{label(days.at(-1)?.day ?? current.day)}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tile: { flexGrow: 1, flexBasis: 140, maxWidth: 200, gap: 6 },
  cover: { aspectRatio: 9 / 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  platforms: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
    height: 28,
    alignItems: 'center',
  },
  views: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 11,
    height: 32,
    alignItems: 'center',
  },
  track: { height: 8, overflow: 'hidden' },
  bars: { gap: 14 },
  barRow: { gap: 7 },
  barHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  chart: { gap: 12 },
  columns: { flexDirection: 'row', height: CHART_HEIGHT, borderBottomWidth: 1 },
  column: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 1 },
  mark: { width: '100%', maxWidth: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
});
