import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListSkeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { useProjects } from '@/features/editor/api';
import { platformIcon } from '@/features/platformIcons';
import { usePosts, useSyncPosts } from '@/features/publish/api';
import { lightFor } from '@/theme/colors';

const TONES = { draft: 'info', planned: 'primary', scheduled: 'info', published: 'success', failed: 'danger' } as const;
type PostStatus = keyof typeof TONES;

export default function PublishScreen() {
  const { t } = useTranslation();
  const projects = useProjects();
  const posts = usePosts();
  useSyncPosts(posts.data);
  const planned = (posts.data ?? [])
    .filter((p) => p.status === 'planned')
    .sort((a, b) => (a.scheduled_at ?? '').localeCompare(b.scheduled_at ?? ''));
  const log = (posts.data ?? []).filter((p) => p.status !== 'planned').slice(0, 50);
  const ready = (projects.data ?? []).filter((p) => p.output_path);

  return (
    <Screen kind="tab" glow={lightFor(3).scene[0]}>
      <ScreenHeader title={t('tabs.publish')} subtitle={t('publish.subtitle')} />
      {projects.isPending || posts.isPending ? (
        <ListSkeleton />
      ) : projects.isError || posts.isError ? (
        <ErrorState
          onRetry={() => {
            void projects.refetch();
            void posts.refetch();
          }}
        />
      ) : (
        <>
          {ready.length ? (
            <List title={t('publish.ready')}>
              {ready.map((p) => (
                <ListRow
                  key={p.id}
                  icon="play"
                  iconTone="accent"
                  title={p.title || t('editor.untitled')}
                  subtitle={p.caption?.split('\n')[0] || undefined}
                  lines={1}
                  onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })}
                />
              ))}
            </List>
          ) : (
            <EmptyState
              icon="paper-plane-outline"
              title={t('publish.emptyTitle')}
              body={t('publish.emptyBody')}
              action={
                posts.data.length ? undefined : { label: t('publish.toStudio'), onPress: () => router.push('/editor') }
              }
            />
          )}
          {planned.length ? (
            <List title={t('publish.planned')}>
              {planned.map((post) => (
                <PostRow key={post.id} post={post} />
              ))}
            </List>
          ) : null}
          {log.length ? (
            <List title={t('publish.log')}>
              {log.map((post) => (
                <PostRow key={post.id} post={post} />
              ))}
            </List>
          ) : null}
        </>
      )}
    </Screen>
  );
}

type Post = NonNullable<ReturnType<typeof usePosts>['data']>[number];

function PostRow({ post }: { post: Post }) {
  const { t, i18n } = useTranslation();
  const status = post.status as PostStatus;
  const platform = t(`platforms.${post.platform as 'instagram'}`);
  const title =
    (post.projects as { title?: string } | null)?.title ||
    post.caption?.split('\n')[0]?.slice(0, 60) ||
    t('editor.untitled');
  const when = new Date(
    (status === 'planned' ? post.scheduled_at : post.published_at) ?? post.created_at,
  ).toLocaleString(i18n.language, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <ListRow
      testID="post-log-entry"
      icon={platformIcon(post.platform)}
      title={title}
      subtitle={`${platform}, ${when} · ${t(`publish.via.${post.method as 'api'}`)}`}
      right={<Badge label={t(`publish.status.${status}`)} tone={TONES[status]} />}
    >
      {post.error || post.permalink ? (
        <View style={{ gap: 8, alignItems: 'flex-start' }}>
          {post.error ? <AppText variant="error">{post.error}</AppText> : null}
          {post.permalink ? (
            <Button
              size="sm"
              variant="secondary"
              external
              label={t('publish.viewPost')}
              onPress={() => void Linking.openURL(post.permalink as string)}
            />
          ) : null}
        </View>
      ) : null}
    </ListRow>
  );
}
