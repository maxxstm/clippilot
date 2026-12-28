import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { ListSkeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { useDecideTopic, useSeries, useSeriesTemplate, useTopics } from '@/features/series/api';
import { checkOf, factsOf, formatAmount } from '@/features/series/model';

const TONES = { found: 'success', unreadable: 'neutral', missing: 'danger', pending: 'neutral' } as const;

/** Themenvorrat (D-085): Vorschläge mit ihren Quellen ansehen, freigeben oder ablehnen */
export default function TopicsScreen() {
  const { t, i18n } = useTranslation();
  const template = useSeriesTemplate();
  const series = useSeries();
  const topics = useTopics(series.data?.id);
  const decide = useDecideTopic();
  const [openId, setOpenId] = useState<string | null>(null);

  const all = topics.data ?? [];
  const open = all.find((x) => x.id === openId);
  const facts = open ? factsOf(open.facts) : [];
  const state = open ? checkOf(facts, open.checked_at).key : 'pending';
  const approvable = state === 'found' || state === 'unreadable';

  const close = () => {
    decide.reset();
    setOpenId(null);
  };
  const run = (action: 'approve' | 'reject') => open && decide.mutate({ id: open.id, action }, { onSuccess: close });

  const group = (status: string, title: string) => {
    const rows = all.filter((x) => x.status === status);
    if (!rows.length) return null;
    return (
      <List title={title}>
        {rows.map((x) => {
          const check = checkOf(factsOf(x.facts), x.checked_at);
          return (
            <ListRow
              key={x.id}
              title={x.title}
              lines={3}
              subtitle={t(`series.check.${check.key}`, { count: 'count' in check ? check.count : 0 })}
              subtitleTone={check.key === 'missing' ? 'danger' : undefined}
              onPress={() => setOpenId(x.id)}
              testID={`topic-${status}`}
            />
          );
        })}
      </List>
    );
  };

  return (
    <Screen kind="stack">
      <AppText variant="muted">{t('series.topicsIntro')}</AppText>
      {template.isError || series.isError || topics.isError ? (
        <ErrorState onRetry={() => void Promise.all([template.refetch(), series.refetch(), topics.refetch()])} />
      ) : template.data !== null && series.data !== null && topics.isPending ? (
        <ListSkeleton rows={4} />
      ) : all.length ? (
        <>
          {group('proposed', t('series.topicsProposed'))}
          {group('verified', t('series.topicsVerified'))}
        </>
      ) : (
        <EmptyState icon="bulb-outline" title={t('series.topicsEmpty')} body={t('series.topicsEmptyBody')} />
      )}

      {open ? (
        <Sheet
          title={open.title}
          subtitle={t('series.topicSources')}
          closeLabel={t('common.close')}
          onClose={close}
          testID="topic-sheet"
          footer={
            <>
              {open.status === 'proposed' ? (
                <Button
                  label={t('series.topicApprove')}
                  disabled={!approvable}
                  loading={decide.isPending && decide.variables.action === 'approve'}
                  onPress={() => run('approve')}
                  testID="topic-approve"
                />
              ) : open.error ? (
                <Button label={t('series.topicRetry')} loading={decide.isPending} onPress={() => run('approve')} />
              ) : null}
              <Button
                variant="ghost"
                label={t('series.topicReject')}
                loading={decide.isPending && decide.variables.action === 'reject'}
                onPress={() => run('reject')}
                testID="topic-reject"
              />
            </>
          }
        >
          {decide.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
          {open.status === 'verified' && open.error ? (
            <Notice tone="danger" text={t('series.topicFailed', { error: open.error })} />
          ) : null}
          <List>
            {facts.map((f) => (
              <ListRow
                key={f.id}
                title={`${f.label[i18n.language.startsWith('de') ? 'de' : 'en']}: ${formatAmount(f, i18n.language)}`}
                subtitle={`${f.source}, ${f.year}`}
                right={<Badge label={t(`series.fact.${f.check ?? 'pending'}`)} tone={TONES[f.check ?? 'pending']} />}
                onPress={() => void Linking.openURL(f.url)}
              />
            ))}
          </List>
        </Sheet>
      ) : null}
    </Screen>
  );
}
