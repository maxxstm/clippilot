import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon, IconTile } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useInsights, useVideoDays } from '@/features/insights/api';
import { HookTestCard } from '@/features/insights/HookTestCard';
import { METRICS, viewsPerDay, type Entry, type Metric } from '@/features/insights/model';
import { Bar, DayChart } from '@/features/insights/parts';
import { platformIcon } from '@/features/platformIcons';
import { useTheme } from '@/theme/useTheme';

/** Ein Video mit seinen Zahlen je Plattform (D-078). */
export default function InsightScreen() {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insights = useInsights();
  const tile = insights.data?.tiles.find((x) => x.id === id);
  const test = insights.data?.tests.find((x) => x.id === tile?.projectId);
  const videos = tile?.entries.flatMap((e) => e.video ?? []) ?? [];
  const history = useVideoDays(videos.map((v) => v.id));

  if (insights.isPending) return <LoadingState />;
  if (insights.isError) return <ErrorState onRetry={() => void insights.refetch()} />;
  if (!tile) return <ErrorState message={t('insights.notFound')} />;

  const max = Math.max(0, ...tile.entries.map((e) => e.views ?? 0));
  const known = tile.entries.filter((e) => e.views !== null);
  const platforms = new Set(known.map((e) => e.platform)).size;
  const [first, second] = known;
  const winner =
    first && second && first.platform !== second.platform && (first.views ?? 0) > (second.views ?? 0) ? first : null;
  const days = viewsPerDay(videos, history.data ?? []);
  const { projectId } = tile;

  return (
    <Screen kind="stack">
      <View style={styles.head}>
        <View style={[styles.cover, { backgroundColor: colors.surfaceRaised, borderRadius: radius.md }]}>
          {tile.cover ? (
            <Image source={{ uri: tile.cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <Icon name="film-outline" size={26} tone="textMuted" />
          )}
        </View>
        <View style={styles.headText}>
          <AppText variant="heading" numberOfLines={3}>
            {tile.title || t('editor.untitled')}
          </AppText>
          <View testID="insight-total">
            <AppText variant="title" accessibilityRole="text" aria-level={undefined}>
              {tile.views === null ? '–' : tile.views.toLocaleString(i18n.language)}
            </AppText>
            <AppText variant="muted">
              {tile.views === null
                ? t('insights.noViews')
                : platforms > 1
                  ? t('insights.viewsOn', { count: platforms })
                  : t('insights.views')}
            </AppText>
          </View>
        </View>
      </View>

      {test ? <HookTestCard test={test} /> : null}

      {winner ? (
        <AppText variant="quote" testID="insight-winner">
          {t('insights.winner', {
            platform: t(`platforms.${winner.platform as 'instagram'}`),
            share: Math.round(((winner.views ?? 0) / (tile.views ?? 1)) * 100),
          })}
        </AppText>
      ) : null}

      {tile.entries.map((entry) => (
        <PlatformCard key={entry.key} entry={entry} max={known.length > 1 ? max : 0} projectId={projectId} />
      ))}

      {days.length > 1 ? (
        <Card>
          <AppText variant="heading">{t('insights.perDay')}</AppText>
          <DayChart days={days} />
        </Card>
      ) : null}

      {projectId ? (
        <Button
          variant="secondary"
          icon="paper-plane-outline"
          label={t('insights.postMore')}
          onPress={() => router.push({ pathname: '/post/[id]', params: { id: projectId } })}
        />
      ) : null}
    </Screen>
  );
}

function PlatformCard({ entry, max, projectId }: { entry: Entry; max: number; projectId: string | null }) {
  const { t, i18n } = useTranslation();
  const { video, status, missing, permalink } = entry;
  const name = t(`platforms.${entry.platform as 'instagram'}`);
  const variant = entry.variant === 'a' || entry.variant === 'b' ? t(`publish.test.${entry.variant}`) : null;
  const when = new Date(entry.at).toLocaleString(i18n.language, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const metrics = METRICS.flatMap((key) => (video && video[key] !== null ? [{ key, value: video[key] }] : []));
  const show = (key: Metric, value: number) =>
    key === 'avg_watch_ms'
      ? t('insights.seconds', {
          value: (value / 1000).toLocaleString(i18n.language, { maximumFractionDigits: 1 }),
        })
      : value.toLocaleString(i18n.language);
  const canConnect = missing === 'connect' || missing === 'expired' || missing === 'permission';

  return (
    <Card testID={`insight-${entry.platform}${entry.variant ? `-${entry.variant}` : ''}`}>
      <View style={styles.row}>
        <IconTile name={platformIcon(entry.platform)} />
        <View style={styles.flex}>
          <AppText variant="label">{[name, variant].filter(Boolean).join(' · ')}</AppText>
          <AppText variant="caption">{[entry.account, when].filter(Boolean).join(' · ')}</AppText>
        </View>
        {entry.views === null ? null : (
          <View style={styles.right}>
            <AppText variant="heading" accessibilityRole="text" aria-level={undefined}>
              {entry.views.toLocaleString(i18n.language)}
            </AppText>
            <AppText variant="caption">{t('insights.views')}</AppText>
          </View>
        )}
      </View>
      {entry.views !== null && max > 0 ? <Bar value={entry.views} max={max} /> : null}
      {metrics.length ? (
        <View style={styles.metrics}>
          {metrics.map(({ key, value }) => (
            <View key={key} style={styles.metric} testID={`metric-${key}`}>
              <AppText variant="label">{show(key, value)}</AppText>
              <AppText variant="caption">{t(`insights.metrics.${key}`)}</AppText>
            </View>
          ))}
        </View>
      ) : null}
      {status !== 'published' ? (
        <AppText variant="muted" tone={status === 'failed' ? 'danger' : undefined}>
          {[t(`insights.status.${status}`), entry.error].filter(Boolean).join(': ')}
        </AppText>
      ) : missing ? (
        <AppText variant="muted">{t(`insights.missing.${missing}`, { platform: name })}</AppText>
      ) : null}
      {permalink || canConnect || (status === 'failed' && projectId) ? (
        <View style={styles.actions}>
          {permalink ? (
            <Button
              size="sm"
              variant="secondary"
              external
              label={t('publish.viewPost')}
              onPress={() => void Linking.openURL(permalink)}
            />
          ) : null}
          {canConnect ? (
            <Button
              size="sm"
              variant="secondary"
              label={t(missing === 'connect' ? 'insights.connectOne' : 'insights.reconnect', { platform: name })}
              onPress={() => router.push({ pathname: '/connect/[target]', params: { target: entry.platform } })}
            />
          ) : null}
          {status === 'failed' && projectId ? (
            <Button
              size="sm"
              variant="secondary"
              label={t('insights.retry')}
              onPress={() => router.push({ pathname: '/post/[id]', params: { id: projectId } })}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', gap: 16 },
  cover: { width: 104, aspectRatio: 9 / 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  headText: { flex: 1, justifyContent: 'space-between', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  right: { alignItems: 'flex-end' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  metric: { width: '33.33%', paddingRight: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
