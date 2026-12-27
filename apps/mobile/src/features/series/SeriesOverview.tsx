import { router, Stack, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button, IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { ListSkeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/StateViews';
import { Toggle } from '@/components/Toggle';

import {
  useDecideEpisode,
  useEpisodes,
  useSetSeriesActive,
  useVerifiedTopics,
  type Episode,
  type useSeries,
} from './api';
import { EpisodeThumb } from './EpisodeThumb';
import { APPROVALS_FOR_AUTO, episodeNumber, SERIES_LANGUAGES, type SeriesTemplateId } from './model';
import { useSeriesTexts } from './useTexts';

type Series = NonNullable<ReturnType<typeof useSeries>['data']>;
const PAST = ['posted', 'skipped'];
const PAST_SHOWN = 5;
const open = (id: string) => () => router.push(`/episode/${id}` as Href);

/** Übersicht des Autopiloten: läuft er, was wartet auf Freigabe, was kommt als Nächstes */
export function SeriesOverview({ series, templateId }: { series: Series; templateId: SeriesTemplateId }) {
  const { t } = useTranslation();
  const texts = useSeriesTexts();
  const episodes = useEpisodes(series.id);
  const topics = useVerifiedTopics(series.id);
  const setActive = useSetSeriesActive();
  const decide = useDecideEpisode();
  const [showTopics, setShowTopics] = useState(false);

  const all = episodes.data ?? [];
  const review = all.filter((e) => e.status === 'review').sort((a, b) => a.number - b.number);
  const past = all.filter((e) => PAST.includes(e.status)).slice(0, PAST_SHOWN);
  const next = all
    .filter((e) => e.status !== 'review' && !PAST.includes(e.status))
    .sort((a, b) => (a.scheduled_at ?? '').localeCompare(b.scheduled_at ?? ''));
  const canAuto = series.mode === 'review' && all.filter((e) => e.approved_at).length >= APPROVALS_FOR_AUTO;
  const silent = SERIES_LANGUAGES.filter((l) =>
    series.series_channels.some((c) => c.language === l && c.series_accounts.length === 0),
  );
  const edit = () => router.push('/series/setup' as Href);

  const row = (e: Episode) => (
    <ListRow
      key={e.id}
      title={e.title}
      subtitle={`${t('series.episodeNumber', { number: episodeNumber(e.number) })} · ${texts.date(e.scheduled_at)}`}
      right={<Badge label={texts.stage(e)} tone={toneOf(e.status)} />}
      onPress={open(e.id)}
      testID={`episode-${e.number}`}
    />
  );

  return (
    <Screen kind="stack">
      <Stack.Screen
        options={{
          title: t(`series.templates.${templateId}.name`),
          headerRight: () => <IconButton icon="options-outline" label={t('series.edit')} onPress={edit} />,
        }}
      />
      <List>
        <ListRow
          title={t(series.active ? 'series.running' : 'series.paused')}
          subtitle={texts.schedule(series.weekdays, series.post_time)}
          right={
            <Toggle
              testID="series-active"
              label={t('series.menu')}
              value={series.active}
              disabled={setActive.isPending}
              onChange={(active) => setActive.mutate({ id: series.id, active })}
            />
          }
        />
      </List>
      {silent.map((l) => (
        <Notice key={l} text={t('series.noAccount', { language: t(`profile.languages.${l}`) })} />
      ))}
      {setActive.isError || decide.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      {canAuto ? (
        <Notice tone="success" text={t('series.autoOffer')}>
          <Button size="sm" variant="secondary" label={t('series.autoOfferAction')} onPress={edit} />
        </Notice>
      ) : null}

      {episodes.isPending ? <ListSkeleton rows={3} /> : null}
      {episodes.isError ? <ErrorState onRetry={() => void episodes.refetch()} /> : null}

      {review.length ? (
        <View style={styles.section}>
          <AppText variant="heading">{t('series.waiting')}</AppText>
          {review.map((e) => (
            <Card key={e.id} testID={`review-${e.number}`}>
              <View style={styles.review}>
                <EpisodeThumb path={e.episode_variants[0]?.projects?.output_path} />
                <View style={styles.text}>
                  <Badge label={t('series.status.review')} tone="primary" />
                  <AppText variant="label">{e.title}</AppText>
                  <AppText variant="muted">
                    {`${t('series.episodeNumber', { number: episodeNumber(e.number) })}, ${languagesOf(e)
                      .map((l) => t(`profile.languages.${l}`))
                      .join(' + ')}`}
                  </AppText>
                  <AppText variant="muted">{t('series.plannedFor', { date: texts.date(e.scheduled_at) })}</AppText>
                </View>
              </View>
              <View style={styles.actions}>
                <View style={styles.text}>
                  <Button variant="secondary" label={t('series.view')} onPress={open(e.id)} />
                </View>
                <View style={styles.text}>
                  <Button
                    label={t('series.approve')}
                    loading={decide.isPending && decide.variables.id === e.id}
                    onPress={() => decide.mutate({ id: e.id, action: 'approve' })}
                  />
                </View>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {episodes.isSuccess ? (
        <View style={styles.section}>
          <AppText variant="heading">{t('series.next')}</AppText>
          <List>
            {next.length || review.length ? (
              next.map(row)
            ) : (
              <ListRow title={t('series.empty')} subtitle={t('series.emptyBody')} />
            )}
            <ListRow
              title={t('series.topics')}
              subtitle={t('series.topicsCount', { count: topics.data?.length ?? 0 })}
              onPress={topics.data?.length ? () => setShowTopics(true) : undefined}
              testID="series-topics"
            />
          </List>
        </View>
      ) : null}
      {past.length ? (
        <View style={styles.section}>
          <AppText variant="heading">{t('series.past')}</AppText>
          <List>{past.map(row)}</List>
        </View>
      ) : null}
      {showTopics ? (
        <Sheet title={t('series.topics')} closeLabel={t('common.close')} onClose={() => setShowTopics(false)}>
          <List>
            {(topics.data ?? []).map((topic) => (
              <ListRow key={topic.id} title={topic.title} />
            ))}
          </List>
        </Sheet>
      ) : null}
    </Screen>
  );
}

const languagesOf = (e: Episode) => SERIES_LANGUAGES.filter((l) => e.episode_variants.some((v) => v.language === l));
const toneOf = (status: string) =>
  status === 'failed' ? 'danger' : ['approved', 'scheduled', 'posted'].includes(status) ? 'success' : 'neutral';

const styles = StyleSheet.create({
  section: { gap: 12 },
  review: { flexDirection: 'row', gap: 16 },
  text: { flex: 1, gap: 6 },
  actions: { flexDirection: 'row', gap: 10 },
});
