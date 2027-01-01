import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { ListRow } from '@/components/List';

import { useRecentDays } from './api';
import type { Tile, Video } from './model';
import { bestTime, weekRecap } from './recap';

/** Die letzten sieben Tage auf einen Blick, mit Vergleich zur Woche davor (D-119). */
export function WeekCard({ tiles }: { tiles: Tile[] }) {
  const { t, i18n } = useTranslation();
  const days = useRecentDays();
  if (!days.data) return null;
  const week = weekRecap(tiles, days.data);
  // Eine Woche ohne jede Zahl ist kein Rückblick
  if (week.views === null && !week.published && !week.publishedBefore) return null;
  const number = (n: number) => n.toLocaleString(i18n.language);
  const figures = [
    { label: t('insights.week.views'), value: week.views, before: week.viewsBefore },
    { label: t('insights.week.published'), value: week.published, before: week.publishedBefore },
  ];
  return (
    <Card testID="insights-week">
      <AppText variant="heading">{t('insights.week.title')}</AppText>
      <View style={styles.figures}>
        {figures.map((f) => (
          <View key={f.label} style={styles.figure}>
            <AppText variant="title">{f.value === null ? '–' : number(f.value)}</AppText>
            <AppText variant="caption">{f.label}</AppText>
            {f.value === null || f.before === null ? null : (
              <AppText variant="caption">{t('insights.week.before', { value: number(f.before) })}</AppText>
            )}
          </View>
        ))}
      </View>
      {week.top ? (
        <View style={styles.row}>
          <ListRow
            testID="insights-week-top"
            icon="trophy-outline"
            title={week.top.title || t('editor.untitled')}
            subtitle={t('insights.week.top', { value: number(week.top.views) })}
            onPress={() => router.push({ pathname: '/insight/[id]', params: { id: week.top!.tileId } })}
          />
        </View>
      ) : null}
    </Card>
  );
}

/** Erscheint erst, wenn die eigenen Zahlen einen klaren Unterschied zeigen. */
export function BestTimeCard({ videos }: { videos: Video[] }) {
  const { t, i18n } = useTranslation();
  const best = bestTime(videos);
  if (!best) return null;
  return (
    <Card testID="insights-best-time">
      <View>
        <AppText variant="muted">{t('insights.bestTime.title')}</AppText>
        <AppText variant="title">{t('insights.bestTime.range', { from: best.from, to: best.to })}</AppText>
      </View>
      <AppText variant="muted">
        {t('insights.bestTime.body', {
          lift: best.lift.toLocaleString(i18n.language, { maximumFractionDigits: 1 }),
          count: best.videos,
        })}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', gap: 12 },
  figure: { flex: 1 },
  // Die Zeile bringt eigenen Innenabstand mit
  row: { marginHorizontal: -16, marginBottom: -8 },
});
