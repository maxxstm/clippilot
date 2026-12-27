import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListSkeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { useCreateProject, useProjects } from '@/features/editor/api';
import { lightFor } from '@/theme/colors';

const TONES = {
  draft: 'neutral',
  rendering: 'info',
  ready: 'success',
  failed: 'danger',
  archived: 'neutral',
} as const;
type Status = keyof typeof TONES;

export default function EditorScreen() {
  const { t, i18n } = useTranslation();
  const projects = useProjects();
  const create = useCreateProject();

  const newVideo = () =>
    create.mutate(undefined, { onSuccess: (id) => router.push({ pathname: '/project/[id]', params: { id } }) });

  return (
    <Screen kind="tab" glow={lightFor(2).scene[0]}>
      <ScreenHeader title={t('tabs.editor')} subtitle={t('editor.subtitle')} />
      {projects.isPending ? (
        <ListSkeleton />
      ) : projects.isError ? (
        <ErrorState onRetry={() => void projects.refetch()} />
      ) : !projects.data.length ? (
        <EmptyState
          icon="film-outline"
          title={t('editor.emptyTitle')}
          body={t('editor.emptyBody')}
          action={{ label: t('editor.newVideo'), onPress: newVideo, testID: 'new-video' }}
        />
      ) : (
        <>
          <Button
            icon="add"
            label={t('editor.newVideo')}
            onPress={newVideo}
            loading={create.isPending}
            testID="new-video"
          />
          <List>
            {projects.data.map((p) => {
              const status = p.status as Status;
              return (
                <ListRow
                  key={p.id}
                  icon={status === 'ready' ? 'play' : 'film-outline'}
                  iconTone={status === 'ready' ? 'accent' : 'textMuted'}
                  title={p.title || t('editor.untitled')}
                  subtitle={new Date(p.created_at).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })}
                  onPress={() => router.push({ pathname: '/project/[id]', params: { id: p.id } })}
                  right={<Badge label={t(`editor.status.${status}`)} tone={TONES[status]} />}
                />
              );
            })}
          </List>
        </>
      )}
    </Screen>
  );
}
