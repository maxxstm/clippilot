import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { PageHead } from '@/components/PageHead';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Skeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { CopyButton } from '@/features/ideas/CopyButton';
import { useActiveBrand } from '@/features/profile/brands';
import type { BrandRow } from '@/features/profile/schema';
import { useIsAdmin } from '@/features/settings/api';
import { useDailyResearch, useSaveTrendTags, useTopics, useTrends } from '@/features/trends/api';
import { parseTags, sortTrends, topHashtags, topSounds, toResearchHint, type TrendSort } from '@/features/trends/model';
import { HASHTAG_LIMIT } from '@/features/publish/hashtags';
import { TopicTile } from '@/features/trends/TopicTile';
import { TrendTile } from '@/features/trends/TrendTile';

/** Trends der Nische (D-061): virale Reels des Tages, wiederkehrende Hashtags und Sounds, eigene Suchbegriffe. */
export default function TrendsScreen() {
  const { t, i18n } = useTranslation();
  const { brand, isPending } = useActiveBrand();
  const trends = useTrends();
  const topics = useTopics();
  const admin = useIsAdmin();
  const research = useDailyResearch(!!brand);
  const [view, setView] = useState<'reels' | 'tags'>('reels');
  const [sort, setSort] = useState<TrendSort>('new');
  const [editing, setEditing] = useState(false);

  if (isPending || trends.isPending) return <LoadingState />;
  if (!brand) return <ErrorState />;
  if (trends.isError) return <ErrorState onRetry={() => void trends.refetch()} />;

  const list = trends.data;
  const hint = research.isError ? 'failed' : toResearchHint(research.data?.status);
  const reconnect = hint === 'not_connected' || hint === 'invalid_key';
  const connect = reconnect && admin.data ? () => router.push('/connect/apify' as Href) : undefined;
  const hintText = hint ? t(reconnect && !admin.data ? 'trends.hints.locked' : `trends.hints.${hint}`) : null;

  if (!list.length && !research.isFetching)
    return (
      <Screen kind="stack">
        <EmptyState
          icon="trending-up-outline"
          title={t('trends.emptyTitle')}
          body={hintText ?? t('trends.hints.empty')}
          action={
            connect
              ? { label: t('trends.connect'), onPress: connect, testID: 'trends-connect' }
              : hint === 'failed' || hint === 'running'
                ? { label: t('common.retry'), onPress: () => void research.refetch() }
                : undefined
          }
        />
        <Tags brand={brand} key={brand.id} />
      </Screen>
    );

  const day = list[0]
    ? new Date(`${list[0].found_on}T12:00:00`).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })
    : null;
  const hashtags = topHashtags(list);
  const sounds = topSounds(list);
  // „Neu“ nur, wenn es auch ältere Treffer zum Unterscheiden gibt
  const mixed = list.some((x) => x.found_on !== list[0]?.found_on);
  const searched = brand.trend_tags.length ? brand.trend_tags.join(', ') : t('trends.auto');
  return (
    <Screen kind="stack">
      <PageHead title={t('trends.head')} body={day ? t('trends.asOf', { day }) : t('trends.searching')} />
      {hintText && list.length ? (
        <Notice text={hintText}>
          {connect ? <Button size="sm" variant="secondary" label={t('trends.connect')} onPress={connect} /> : null}
        </Notice>
      ) : null}
      {editing ? (
        <Tags brand={brand} key={brand.id} />
      ) : (
        <List>
          <ListRow
            testID="trend-search"
            icon="search-outline"
            title={t('trends.searchFor')}
            subtitle={searched}
            right={<Button size="sm" variant="ghost" label={t('trends.change')} onPress={() => setEditing(true)} />}
          />
        </List>
      )}
      {list.length ? (
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'reels', label: t('trends.tabReels') },
            { value: 'tags', label: t('trends.tabTags') },
          ]}
        />
      ) : null}
      {!list.length ? (
        <View style={styles.grid} accessibilityRole="progressbar" accessibilityLabel={t('trends.searching')}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.skeleton}>
              <Skeleton height={240} radius={20} />
            </View>
          ))}
        </View>
      ) : view === 'reels' ? (
        <>
          <Segmented
            value={sort}
            onChange={setSort}
            options={(['new', 'views', 'likes'] as const).map((value) => ({ value, label: t(`trends.sort.${value}`) }))}
          />
          {sort === 'new' && topics.data?.length ? (
            <View style={styles.topics} testID="trend-topics">
              {topics.data.map((topic, i) => (
                <TopicTile
                  key={topic.id}
                  topic={topic}
                  index={i}
                  max={Math.max(...topics.data.map((x) => x.posts), 1)}
                />
              ))}
            </View>
          ) : (
            <>
              {sort === 'new' && topics.isSuccess ? <AppText variant="muted">{t('trends.noTopics')}</AppText> : null}
              <View style={styles.grid} testID="trends">
                {sortTrends(list, sort).map((trend, i) => (
                  <TrendTile
                    key={trend.id}
                    trend={trend}
                    index={i}
                    fresh={mixed && trend.found_on === list[0]?.found_on}
                  />
                ))}
              </View>
            </>
          )}
        </>
      ) : (
        <>
          {hashtags.length ? (
            <Card testID="trend-hashtags">
              <View style={styles.head}>
                <AppText variant="heading" style={styles.flex}>
                  {t('trends.hashtags')}
                </AppText>
                <CopyButton size="sm" text={hashtags.slice(0, HASHTAG_LIMIT).join(' ')} />
              </View>
              <AppText variant="muted" selectable>
                {hashtags.join('  ')}
              </AppText>
              <AppText variant="caption">{t('trends.hashtagsCopy', { max: HASHTAG_LIMIT })}</AppText>
            </Card>
          ) : null}
          {sounds.length ? (
            <List title={t('trends.sounds')} testID="trend-sounds">
              {sounds.map((s) => (
                <ListRow
                  key={s.value}
                  icon="musical-notes-outline"
                  title={s.value}
                  subtitle={t('trends.usedBy', { count: s.count })}
                />
              ))}
            </List>
          ) : null}
        </>
      )}
      <Button
        variant="secondary"
        icon="flame-outline"
        label={t('trends.creators')}
        onPress={() => router.push('/niche/reels')}
      />
    </Screen>
  );
}

function Tags({ brand }: { brand: BrandRow }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(brand.trend_tags.join(', '));
  const save = useSaveTrendTags(brand.id);
  const tags = parseTags(value);
  const changed = tags.join() !== brand.trend_tags.join();
  return (
    <Card>
      <View style={styles.tagsHead}>
        <AppText variant="heading">{t('trends.tags')}</AppText>
        <AppText variant="muted">{t('trends.tagsBody')}</AppText>
      </View>
      <TextField
        testID="trend-tags"
        hideLabel
        label={t('trends.tags')}
        placeholder={t('trends.tagsPlaceholder')}
        value={value}
        onChangeText={(v) => {
          save.reset();
          setValue(v);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={140}
        error={save.isError ? t('common.errorGeneric') : undefined}
        hint={save.isSuccess && !changed ? t('trends.tagsSaved') : undefined}
      />
      <Button
        variant="secondary"
        label={t('common.save')}
        loading={save.isPending}
        disabled={!changed}
        onPress={() => save.mutate(tags, { onSuccess: () => setValue(tags.join(', ')) })}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  skeleton: { width: '48%', flexGrow: 1 },
  head: { flexDirection: 'row', alignItems: 'center' },
  tagsHead: { gap: 4 },
});
