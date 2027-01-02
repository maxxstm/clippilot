import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Segmented } from '@/components/Segmented';
import { ListSkeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { useInsights, useSyncInsights, type Insights } from '@/features/insights/api';
import { useTestResult } from '@/features/insights/HookTestCard';
import { recentTests } from '@/features/insights/hookTest';
import { LearningCard } from '@/features/insights/LearningCard';
import { byAccount, inPeriod, sum, type Metric, type Period } from '@/features/insights/model';
import { AccountBars, VideoTile } from '@/features/insights/parts';
import { BestTimeCard, WeekCard } from '@/features/insights/RecapCards';
import { usePosts, useSyncPosts } from '@/features/publish/api';
import { lightFor } from '@/theme/colors';

const TOTALS = ['likes', 'comments', 'shares'] as const satisfies readonly Metric[];

/** Insights (D-078): eine Kachel pro Video, egal auf wie vielen Plattformen es läuft. */
export default function InsightsScreen() {
  const { t } = useTranslation();
  const insights = useInsights();
  const sync = useSyncInsights();
  // Laufende Uploads und TikTok-Entwürfe nachführen, wie früher unter „Posten“
  useSyncPosts(usePosts().data);

  return (
    <Screen kind="tab" glow={lightFor(3).scene[0]}>
      <ScreenHeader
        title={t('tabs.insights')}
        subtitle={sync.isFetching ? t('insights.syncing') : t('insights.subtitle')}
        right={
          insights.data?.accounts.length ? (
            <IconButton
              icon="refresh"
              label={t('insights.refresh')}
              disabled={sync.isFetching}
              onPress={() => void sync.refetch()}
            />
          ) : undefined
        }
      />
      {insights.isPending ? (
        <ListSkeleton />
      ) : insights.isError ? (
        <ErrorState onRetry={() => void insights.refetch()} />
      ) : (
        <Content data={insights.data} syncing={sync.isFetching} syncFailed={sync.isError} />
      )}
    </Screen>
  );
}

function Content({ data, syncing, syncFailed }: { data: Insights; syncing: boolean; syncFailed: boolean }) {
  const { t, i18n } = useTranslation();
  const result = useTestResult();
  const [period, setPeriod] = useState<Period>('30');
  const [best, setBest] = useState(false);
  const { accounts, syncedAt } = data;
  const connected = accounts.some((a) => a.status === 'connected');

  if (!data.tiles.length) {
    if (syncing && connected) return <ListSkeleton />;
    return connected ? (
      <EmptyState
        icon="stats-chart-outline"
        title={t('insights.emptyTitle')}
        body={t(syncFailed ? 'insights.syncFailed' : 'insights.emptyBody')}
        action={{ label: t('insights.toStudio'), onPress: () => router.push('/editor') }}
      />
    ) : (
      <EmptyState
        icon="stats-chart-outline"
        title={t('insights.connectTitle')}
        body={t('insights.connectBody')}
        action={{ label: t('publish.direct.connect'), onPress: () => router.push('/connections') }}
      />
    );
  }

  const tiles = inPeriod(data.tiles, period);
  const shown = best ? [...tiles].sort((a, b) => (b.views ?? -1) - (a.views ?? -1)) : tiles;
  const tests = recentTests(data.tests);
  const organic = data.videos.filter((v) => !v.trial);
  const views = sum(tiles.map((x) => x.views));
  const totals = byAccount(tiles);
  const videos = tiles.flatMap((x) => x.entries.flatMap((e) => e.video ?? []));
  const problems = accounts.filter((a) => a.status !== 'connected' || a.insights_error === 'missing_permission');

  return (
    <>
      {problems.map((a) => {
        const reason = a.status !== 'connected' ? 'expired' : 'permission';
        const platform = t(`platforms.${a.platform as 'instagram'}`);
        return (
          <Notice
            key={a.id}
            tone={reason === 'expired' ? 'danger' : 'info'}
            text={t(`insights.missing.${reason}`, {
              platform: a.display_name ? `${platform} (${a.display_name})` : platform,
            })}
          >
            <View style={styles.start}>
              <Button
                size="sm"
                variant="secondary"
                label={t('insights.reconnect')}
                onPress={() => router.push({ pathname: '/connect/[target]', params: { target: a.platform } })}
              />
            </View>
          </Notice>
        );
      })}
      {connected ? null : (
        <Notice icon="stats-chart-outline" text={t('insights.connectBody')}>
          <View style={styles.start}>
            <Button size="sm" label={t('publish.direct.connect')} onPress={() => router.push('/connections')} />
          </View>
        </Notice>
      )}
      {syncFailed && connected ? <Notice text={t('insights.syncFailed')} /> : null}

      <WeekCard tiles={data.tiles} />

      {tests.length ? (
        <List title={t('insights.test.list')} testID="hook-tests">
          {tests.map((test) => (
            <ListRow
              key={test.id}
              icon="flask-outline"
              title={test.title || t('editor.untitled')}
              subtitle={result(test)}
              onPress={() => router.push({ pathname: '/insight/[id]', params: { id: test.id } })}
            />
          ))}
        </List>
      ) : null}

      <Segmented
        value={period}
        onChange={setPeriod}
        options={(['30', '90', 'all'] as const).map((value) => ({ value, label: t(`insights.period.${value}`) }))}
      />

      {views === null ? null : (
        <Card testID="insights-total">
          <View>
            <AppText variant="muted">{t('insights.total', { count: tiles.length })}</AppText>
            <AppText variant="display" accessibilityRole="text" aria-level={undefined}>
              {views.toLocaleString(i18n.language)}
            </AppText>
          </View>
          <View style={styles.totals}>
            {TOTALS.map((metric) => (
              <View key={metric} style={styles.total}>
                <AppText variant="label">
                  {sum(videos.map((v) => v[metric]))?.toLocaleString(i18n.language) ?? '–'}
                </AppText>
                <AppText variant="caption">{t(`insights.metrics.${metric}`)}</AppText>
              </View>
            ))}
          </View>
          {totals.length > 1 ? <AccountBars totals={totals} /> : null}
          {syncedAt ? (
            <AppText variant="caption">
              {t('insights.asOf', {
                when: new Date(syncedAt).toLocaleString(i18n.language, {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              })}
            </AppText>
          ) : null}
        </Card>
      )}

      <BestTimeCard videos={organic} />
      <LearningCard videos={organic} />

      {shown.length ? (
        <View style={styles.section}>
          <View style={styles.head}>
            <AppText variant="heading">{t('insights.videos')}</AppText>
            <Button
              testID="insights-sort"
              size="sm"
              variant="ghost"
              icon="swap-vertical"
              label={t(best ? 'insights.sortBest' : 'insights.sortNew')}
              onPress={() => setBest(!best)}
            />
          </View>
          <View style={styles.grid}>
            {shown.map((tile) => (
              <VideoTile
                key={tile.id}
                tile={tile}
                onPress={() => router.push({ pathname: '/insight/[id]', params: { id: tile.id } })}
              />
            ))}
          </View>
        </View>
      ) : (
        <AppText variant="muted" center>
          {t('insights.emptyPeriod')}
        </AppText>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  start: { alignItems: 'flex-start' },
  section: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totals: { flexDirection: 'row', gap: 12 },
  total: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 24, columnGap: 12 },
});
