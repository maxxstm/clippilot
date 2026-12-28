import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button, IconButton } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { PageHead } from '@/components/PageHead';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Sheet } from '@/components/Sheet';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { VideoPreview } from '@/components/VideoPreview';
import { CopyButton } from '@/features/ideas/CopyButton';
import { ReportButton } from '@/features/report/ReportButton';
import { useDecideEpisode, useEpisode, useVideoUrl } from '@/features/series/api';
import { episodeNumber, SERIES_LANGUAGES, sourcesOf, type SeriesLanguage } from '@/features/series/model';
import { useSeriesTexts } from '@/features/series/useTexts';

const MAX_TAKES = 5;

/** Eine Folge ansehen, prüfen und freigeben (D-082) */
export default function EpisodeScreen() {
  const { t, i18n } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const texts = useSeriesTexts();
  const episode = useEpisode(id);
  const decide = useDecideEpisode();
  const [picked, setPicked] = useState<SeriesLanguage>('de');
  const [sheet, setSheet] = useState<'more' | 'sources' | 'caption' | null>(null);
  const [confirm, setConfirm] = useState<'discard' | 'regenerate' | null>(null);

  const e = episode.data;
  const variants = e?.episode_variants ?? [];
  const languages = SERIES_LANGUAGES.filter((l) => variants.some((v) => v.language === l));
  const language = languages.includes(picked) ? picked : (languages[0] ?? 'de');
  const variant = variants.find((v) => v.language === language);
  const ready = variants.length > 0 && variants.every((v) => v.status === 'ready');
  // Bei „Neu erzeugen“ hängt noch das alte Video am Projekt
  const url = useVideoUrl(variant?.status === 'ready' ? variant.projects?.output_path : null);

  if (episode.isPending) return <LoadingState />;
  if (episode.isError) return <ErrorState onRetry={() => void episode.refetch()} />;
  if (!e) return <ErrorState message={t('ideas.notFound')} />;

  const sources = sourcesOf(e.script);
  const caption = variant?.projects?.caption ?? '';
  const canApprove = ready && ['review', 'skipped', 'failed'].includes(e.status);
  const final = ['posted', 'discarded'].includes(e.status);
  const atLimit = variants.some((v) => v.take >= MAX_TAKES);
  const working = variants.some((v) => ['voicing', 'rendering'].includes(v.status));
  const run = (action: 'approve' | 'discard' | 'regenerate') =>
    decide.mutate(
      { id: e.id, action },
      {
        onSuccess: () => action === 'discard' && router.dismissTo('/series' as Href),
        onSettled: () => setConfirm(null),
      },
    );

  return (
    <Screen
      kind="stack"
      footer={
        canApprove ? (
          <Button
            testID="episode-approve"
            label={t(languages.length > 1 ? 'series.approveAll' : 'series.approve')}
            loading={decide.isPending && decide.variables.action === 'approve'}
            onPress={() => run('approve')}
          />
        ) : null
      }
    >
      <Stack.Screen
        options={{
          title: t('series.episodeNumber', { number: episodeNumber(e.number) }),
          headerRight: final
            ? undefined
            : () => (
                <IconButton
                  icon="ellipsis-horizontal"
                  label={t('series.more')}
                  onPress={() => setSheet('more')}
                  testID="episode-more"
                />
              ),
        }}
      />
      {languages.length > 1 ? (
        <Segmented
          options={languages.map((l) => ({ value: l, label: t(`profile.languages.${l}`) }))}
          value={language}
          onChange={setPicked}
        />
      ) : null}
      {decide.isError ? (
        <Notice
          tone="danger"
          text={decide.error.message === 'too_late' ? t('series.tooLate') : t('common.errorGeneric')}
        />
      ) : null}
      {['approved', 'scheduled'].includes(e.status) ? (
        <Notice tone="success" text={t('series.approved', { date: texts.date(e.scheduled_at) })} />
      ) : null}
      {e.status === 'skipped' && ready ? <Notice text={t('series.skippedBody')} /> : null}
      {e.status === 'failed' ? (
        <Notice tone="danger" text={t('series.failedBody', { error: e.error ?? '–' })}>
          {ready ? null : <AppText variant="muted">{t('series.failedRender')}</AppText>}
        </Notice>
      ) : null}
      {url.data ? (
        <VideoPreview key={url.data} src={url.data} label={`${e.title}, ${t(`profile.languages.${language}`)}`} />
      ) : e.status === 'producing' ? (
        <Notice text={t('series.notReady')} />
      ) : e.status === 'posted' && !variant?.projects?.output_path ? (
        <Notice text={t('series.filesGone')} />
      ) : null}
      <PageHead
        title={e.title}
        body={final ? undefined : t('series.plannedFor', { date: texts.date(e.scheduled_at) })}
      />
      <List>
        {variant?.status === 'ready' ? (
          <ListRow
            title={t('series.quality')}
            subtitle={t('series.qualityBody')}
            right={<Badge label={t('series.passed')} tone="success" />}
          />
        ) : (
          <ListRow title={texts.stage(e)} />
        )}
        {sources.length ? (
          <ListRow
            title={t('series.sources')}
            subtitle={t('series.sourcesCount', { count: sources.length })}
            onPress={() => setSheet('sources')}
            testID="episode-sources"
          />
        ) : null}
        {caption ? (
          <ListRow title={t('series.caption')} subtitle={caption} lines={1} onPress={() => setSheet('caption')} />
        ) : null}
      </List>
      <ReportButton key={e.id} kind="episode" id={e.id} />

      {sheet === 'more' ? (
        <Sheet
          title={t('series.episodeNumber', { number: episodeNumber(e.number) })}
          closeLabel={t('common.close')}
          onClose={() => setSheet(null)}
        >
          <List>
            <ListRow
              icon="refresh"
              title={t('series.regenerate')}
              subtitle={t(atLimit ? 'series.regenerateLimit' : working ? 'series.notReady' : 'series.regenerateBody')}
              onPress={
                atLimit || working
                  ? undefined
                  : () => {
                      setSheet(null);
                      setConfirm('regenerate');
                    }
              }
              testID="episode-regenerate"
            />
            <ListRow
              icon="trash-outline"
              iconTone="danger"
              title={t('series.discard')}
              onPress={() => {
                setSheet(null);
                setConfirm('discard');
              }}
              testID="episode-discard"
            />
          </List>
        </Sheet>
      ) : null}
      {sheet === 'sources' ? (
        <Sheet title={t('series.sources')} closeLabel={t('common.close')} onClose={() => setSheet(null)}>
          <List>
            {sources.map((s) => (
              <ListRow
                key={s.url}
                title={s.titel}
                subtitle={[
                  s.hinweis,
                  s.abgerufen
                    ? t('series.checkedOn', { date: new Date(s.abgerufen).toLocaleDateString(i18n.language) })
                    : null,
                ]
                  .filter(Boolean)
                  .join('. ')}
                onPress={() => void Linking.openURL(s.url)}
              />
            ))}
          </List>
        </Sheet>
      ) : null}
      {sheet === 'caption' ? (
        <Sheet
          title={t('series.caption')}
          subtitle={t(`profile.languages.${language}`)}
          closeLabel={t('common.close')}
          onClose={() => setSheet(null)}
        >
          <AppText selectable>{caption}</AppText>
          <CopyButton text={caption} label={t('series.caption')} />
        </Sheet>
      ) : null}
      <ConfirmDialog
        visible={confirm !== null}
        title={t(confirm === 'discard' ? 'series.discard' : 'series.regenerate')}
        body={t(confirm === 'discard' ? 'series.discardBody' : 'series.regenerateBody')}
        confirmLabel={t(confirm === 'discard' ? 'series.discardConfirm' : 'series.regenerate')}
        cancelLabel={t('common.cancel')}
        loading={decide.isPending}
        onConfirm={() => confirm && run(confirm)}
        onCancel={() => setConfirm(null)}
      />
    </Screen>
  );
}
