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
import { checkOf, factsOf, formatAmount, hackOf } from '@/features/series/model';

const TONES = { found: 'success', unreadable: 'neutral', missing: 'danger', pending: 'neutral' } as const;

/** Themenvorrat (D-086): Vorschläge mit ihren Quellen ansehen, freigeben oder ablehnen */
export default function TopicsScreen() {
  const { t, i18n } = useTranslation();
  const template = useSeriesTemplate();
  const series = useSeries();
  const topics = useTopics(series.data?.id);
  const decide = useDecideTopic();
  const [openId, setOpenId] = useState<string | null>(null);

  const all = topics.data ?? [];
  const open = all.find((x) => x.id === openId);
  const hackFor = (x: (typeof all)[number]) => hackOf(x.brief, x.facts, x.checked_at, i18n.language);
  const hack = open ? hackFor(open) : null;
  const facts = open && !hack ? factsOf(open.facts) : [];
  const state = hack ? hack.state : open ? checkOf(facts, open.checked_at).key : 'pending';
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
          const probe = hackFor(x);
          const check = probe ? { key: probe.state } : checkOf(factsOf(x.facts), x.checked_at);
          return (
            <ListRow
              key={x.id}
              title={x.title}
              lines={3}
              subtitle={
                probe
                  ? t(`series.probe.${probe.state}`)
                  : t(`series.check.${check.key}`, { count: 'count' in check ? check.count : 0 })
              }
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
      <AppText variant="muted">
        {t(template.data?.id === 'ai_hack' ? 'series.topicsIntroHack' : 'series.topicsIntro')}
      </AppText>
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
          subtitle={t(hack ? 'series.probe.subtitle' : 'series.topicSources')}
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
          {hack ? (
            <>
              {hack.state === 'missing' ? (
                <Notice tone="danger" text={t('series.probe.failed', { reason: hack.reason })} />
              ) : null}
              <List>
                <ListRow title={t('series.probe.problem')} subtitle={hack.problem} lines={4} />
                <ListRow title={t('series.probe.prompt')} subtitle={hack.prompt} lines={8} />
                <ListRow title={t('series.probe.example')} subtitle={hack.example} lines={20} />
              </List>
              {hack.answer.length ? (
                <List title={t('series.probe.answer')}>
                  {hack.answer.map((line) => (
                    <ListRow key={line} icon="checkmark-circle-outline" title={line} lines={3} />
                  ))}
                </List>
              ) : null}
              <AppText variant="muted">{hack.note}</AppText>
            </>
          ) : (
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
          )}
        </Sheet>
      ) : null}
    </Screen>
  );
}
