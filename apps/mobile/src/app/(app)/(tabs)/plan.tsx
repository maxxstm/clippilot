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
import { Sheet } from '@/components/Sheet';
import { ListSkeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { TimeField } from '@/components/TimeField';
import { openReference } from '@/features/ideas/openReference';
import { canPlay, ReelViewer } from '@/features/ideas/ReelViewer';
import { platformIcon } from '@/features/platformIcons';
import { useAddToPlan, usePlan, useRemoveFromPlan, useUpdatePlan } from '@/features/plan/api';
import { byDay, localDay, monthOf, type DayItem, type PlanEntry } from '@/features/plan/model';
import { MonthGrid, type DayMark } from '@/features/plan/MonthGrid';
import { FillWeek } from '@/features/plan/FillWeek';
import { PlanSheet } from '@/features/plan/PlanSheet';
import { useWhen } from '@/features/plan/useWhen';
import { usePosts, useSyncPosts } from '@/features/publish/api';
import { lightFor } from '@/theme/colors';

type Post = NonNullable<ReturnType<typeof usePosts>['data']>[number];
type Item = DayItem<Post>;

const toneOf = (item: Item): DayMark =>
  item.kind === 'post'
    ? item.post.status === 'planned'
      ? 'highlight'
      : 'success'
    : item.entry.done_at
      ? 'success'
      : 'text';
const entryIcon = (e: PlanEntry) =>
  e.idea_id ? 'bulb-outline' : e.reel_url ? 'film-outline' : ('create-outline' as const);

/** Planer (D-064): Kalender mit geplanten Ideen und Beiträgen, daneben alles Gemerkte. */
export default function PlanScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'calendar' | 'saved'>('calendar');
  const [editing, setEditing] = useState<string | null>(null);
  const plan = usePlan();
  const posts = usePosts();
  useSyncPosts(posts.data);
  const entries = plan.data ?? [];
  const entry = entries.find((e) => e.id === editing);
  const saved = entries.filter((e) => !e.planned_on);

  return (
    <Screen kind="tab" glow={lightFor(1).scene[0]}>
      <ScreenHeader title={t('tabs.plan')} subtitle={t('plan.subtitle')} />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'calendar', label: t('plan.calendar') },
          { value: 'saved', label: saved.length ? `${t('plan.savedTab')} (${saved.length})` : t('plan.savedTab') },
        ]}
      />
      {plan.isError || posts.isError ? (
        <ErrorState onRetry={() => void Promise.all([plan.refetch(), posts.refetch()])} />
      ) : plan.isLoading || posts.isLoading ? (
        <ListSkeleton />
      ) : tab === 'calendar' ? (
        <Calendar entries={entries} saved={saved} posts={posts.data ?? []} onEdit={setEditing} />
      ) : (
        <Saved entries={saved} onEdit={setEditing} />
      )}
      {entry ? <EntrySheet key={entry.id} entry={entry} onClose={() => setEditing(null)} /> : null}
    </Screen>
  );
}

function Calendar({
  entries,
  saved,
  posts,
  onEdit,
}: {
  entries: PlanEntry[];
  saved: PlanEntry[];
  posts: Post[];
  onEdit: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const today = localDay(new Date());
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(monthOf(today));
  const [adding, setAdding] = useState(false);
  const days = byDay(entries, posts);
  const items = days.get(day) ?? [];
  const marks = (d: string) => {
    const tones = (days.get(d) ?? []).map(toneOf);
    return [...new Set(tones)].map((tone) => ({ tone, count: tones.filter((x) => x === tone).length }));
  };
  const title = new Date(`${day}T12:00:00`).toLocaleDateString(i18n.language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return (
    <>
      <Card>
        <MonthGrid month={month} onMonth={setMonth} selected={day} onSelect={setDay} marks={marks} />
      </Card>
      <View style={styles.section} testID="plan-day">
        {items.length ? (
          <List title={title}>
            {items.map((item) =>
              item.kind === 'entry' ? (
                <EntryRow key={item.entry.id} entry={item.entry} subtitle={item.time} onEdit={onEdit} />
              ) : (
                <PostRow key={item.post.id} post={item.post} time={item.time} />
              ),
            )}
          </List>
        ) : (
          <View style={styles.empty}>
            <AppText variant="heading">{title}</AppText>
            <AppText variant="muted">{t(day < today ? 'plan.emptyPast' : 'plan.emptyDay')}</AppText>
          </View>
        )}
        {day < today ? null : (
          <Button testID="plan-add" icon="add" label={t('plan.add')} onPress={() => setAdding(true)} />
        )}
        <FillWeek today={today} taken={new Set(days.keys())} entries={entries} />
      </View>
      {adding ? <AddSheet day={day} title={title} saved={saved} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function EntryRow({
  entry,
  subtitle,
  onEdit,
}: {
  entry: PlanEntry;
  subtitle: string | null;
  onEdit: (id: string) => void;
}) {
  const { t } = useTranslation();
  const update = useUpdatePlan();
  const done = !!entry.done_at;
  return (
    <View style={styles.entry}>
      <View style={styles.flex}>
        <ListRow
          testID="plan-entry"
          icon={entryIcon(entry)}
          title={entry.title}
          subtitle={[subtitle, done ? t('plan.done') : null].filter(Boolean).join(' · ') || t('plan.anyTime')}
          subtitleTone={done ? 'success' : undefined}
          right={<View />}
          onPress={() => onEdit(entry.id)}
        />
      </View>
      <IconButton
        plain
        icon={done ? 'checkmark-circle' : 'ellipse-outline'}
        label={t(done ? 'plan.markOpen' : 'plan.markDone', { title: entry.title })}
        onPress={() => update.mutate({ id: entry.id, done_at: done ? null : new Date().toISOString() })}
      />
    </View>
  );
}

function PostRow({ post, time }: { post: Post; time: string | null }) {
  const { t } = useTranslation();
  const planned = post.status === 'planned';
  const id = post.project_id;
  const variant = post.variant === 'a' || post.variant === 'b' ? t(`publish.test.${post.variant}`) : null;
  return (
    <ListRow
      testID="plan-post"
      icon={platformIcon(post.platform)}
      iconTone={planned ? 'highlight' : 'success'}
      title={post.projects?.title || post.caption.split('\n')[0] || t('editor.untitled')}
      subtitle={`${time} · ${variant ? `${variant} · ` : ''}${t(planned ? 'plan.autoPost' : 'plan.posted', { platform: t(`platforms.${post.platform as 'instagram'}`) })}`}
      onPress={id ? () => router.push({ pathname: '/post/[id]', params: { id } }) : undefined}
    />
  );
}

function Saved({ entries, onEdit }: { entries: PlanEntry[]; onEdit: (id: string) => void }) {
  const { t } = useTranslation();
  if (!entries.length)
    return <EmptyState icon="bookmark-outline" title={t('plan.savedEmptyTitle')} body={t('plan.savedEmptyBody')} />;
  return (
    <List>
      {entries.map((e) => (
        <ListRow
          key={e.id}
          testID="saved-entry"
          icon={entryIcon(e)}
          title={e.title}
          subtitle={e.reel_creator ? `@${e.reel_creator.replace(/^@/, '')}` : undefined}
          onPress={() => onEdit(e.id)}
        />
      ))}
    </List>
  );
}

/** Für den gewählten Tag: etwas Gemerktes nehmen oder selbst etwas aufschreiben. */
function AddSheet({
  day,
  title,
  saved,
  onClose,
}: {
  day: string;
  title: string;
  saved: PlanEntry[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [time, setTime] = useState('');
  const add = useAddToPlan();
  const update = useUpdatePlan();
  const date = { planned_on: day, planned_time: time || null };
  return (
    <Sheet
      testID="add-sheet"
      title={t('plan.addTitle')}
      subtitle={title}
      closeLabel={t('plan.close')}
      onClose={onClose}
      footer={
        <Button
          testID="add-save"
          label={t('plan.addSave')}
          loading={add.isPending}
          disabled={!text.trim()}
          onPress={() => add.mutate({ title: text, ...date }, { onSuccess: onClose })}
        />
      }
    >
      <TextField
        label={t('plan.what')}
        placeholder={t('plan.whatPlaceholder')}
        value={text}
        onChangeText={setText}
        maxLength={300}
      />
      <TimeField label={t('plan.timeOptional')} value={time} onChange={setTime} />
      {add.isError || update.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      {saved.length ? (
        <List title={t('plan.fromSaved')}>
          {saved.map((e) => (
            <ListRow
              key={e.id}
              testID="add-saved"
              icon={entryIcon(e)}
              title={e.title}
              right={
                <AppText variant="label" tone="highlight">
                  {t('plan.take')}
                </AppText>
              }
              onPress={() => update.mutate({ id: e.id, ...date }, { onSuccess: onClose })}
            />
          ))}
        </List>
      ) : null}
    </Sheet>
  );
}

/** Ein Eintrag: ansehen, verschieben, zurück zu „Gemerkt“ oder löschen. */
function EntrySheet({ entry, onClose }: { entry: PlanEntry; onClose: () => void }) {
  const { t } = useTranslation();
  const when = useWhen();
  const update = useUpdatePlan();
  const remove = useRemoveFromPlan();
  const [watching, setWatching] = useState(false);
  const reel = entry.reel_url
    ? { url: entry.reel_url, platform: 'instagram', creator_handle: entry.reel_creator, title: entry.title }
    : null;
  const done = { onSuccess: onClose };
  if (reel && watching) return <ReelViewer reel={reel} onClose={() => setWatching(false)} />;
  return (
    <PlanSheet
      title={entry.title}
      subtitle={entry.planned_on ? when(entry.planned_on, entry.planned_time) : t('plan.noDay')}
      day={entry.planned_on}
      time={entry.planned_time}
      saveLabel={t(entry.planned_on ? 'plan.move' : 'plan.confirm')}
      loading={update.isPending}
      failed={update.isError || remove.isError}
      onSave={(planned_on, planned_time) => update.mutate({ id: entry.id, planned_on, planned_time }, done)}
      onClose={onClose}
    >
      <View style={styles.actions}>
        {entry.idea_id ? (
          <Button
            size="sm"
            variant="secondary"
            icon="bulb-outline"
            label={t('plan.openIdea')}
            onPress={() => {
              onClose();
              router.push({ pathname: '/idea/[id]', params: { id: entry.idea_id as string } });
            }}
          />
        ) : null}
        {reel ? (
          <Button
            size="sm"
            variant="secondary"
            icon="play"
            label={t('ideas.watchReel')}
            onPress={() => (canPlay(reel) ? setWatching(true) : openReference(reel.url, reel.platform))}
          />
        ) : null}
        {entry.planned_on ? (
          <Button
            size="sm"
            variant="secondary"
            icon="bookmark-outline"
            label={t('plan.unschedule')}
            onPress={() => update.mutate({ id: entry.id, planned_on: null, planned_time: null }, done)}
          />
        ) : null}
        <Button
          testID="entry-delete"
          size="sm"
          variant="danger"
          icon="trash-outline"
          label={t('plan.delete')}
          loading={remove.isPending}
          onPress={() => remove.mutate(entry.id, done)}
        />
      </View>
    </PlanSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 16 },
  empty: { gap: 4 },
  entry: { flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
