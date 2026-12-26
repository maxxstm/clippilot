import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { useProjects } from '@/features/editor/api';
import { usePosts, useSyncPosts } from '@/features/publish/api';

type PostStatus = 'draft' | 'scheduled' | 'published' | 'failed';

export default function PublishScreen() {
  const { t, i18n } = useTranslation();
  const projects = useProjects();
  const posts = usePosts();
  useSyncPosts(posts.data);
  const ready = (projects.data ?? []).filter((p) => p.output_path);

  if (projects.isPending || posts.isPending) return <LoadingState />;
  if (projects.isError || posts.isError)
    return (
      <ErrorState
        onRetry={() => {
          void projects.refetch();
          void posts.refetch();
        }}
      />
    );

  return (
    <Screen>
      <ScreenHeader eyebrow={t('publish.eyebrow')} title={t('tabs.publish')} />
      <AppText variant="heading">{t('publish.ready')}</AppText>
      {!ready.length ? (
        <EmptyState icon="paper-plane-outline" title={t('publish.emptyTitle')} body={t('publish.emptyBody')} />
      ) : (
        ready.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={p.title || t('editor.untitled')}
            onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })}
          >
            <Card>
              <AppText variant="label">{p.title || t('editor.untitled')}</AppText>
              <AppText variant="muted" numberOfLines={2}>
                {p.caption}
              </AppText>
            </Card>
          </Pressable>
        ))
      )}

      <AppText variant="heading" style={styles.logTitle}>
        {t('publish.log')}
      </AppText>
      {!posts.data.length ? (
        <AppText variant="muted">{t('publish.logEmpty')}</AppText>
      ) : (
        posts.data.map((post) => {
          const status = post.status as PostStatus;
          const when = post.published_at ?? post.created_at;
          return (
            <Card key={post.id} testID="post-log-entry">
              <View style={styles.row}>
                <AppText variant="label">{t(`platforms.${post.platform as 'instagram'}`)}</AppText>
                <Badge
                  label={t(`publish.status.${status}`)}
                  tone={status === 'published' ? 'success' : status === 'failed' ? 'muted' : 'primary'}
                />
              </View>
              <AppText variant="muted">
                {(post.projects as { title?: string } | null)?.title ||
                  post.caption?.split('\n')[0]?.slice(0, 60) ||
                  t('editor.untitled')}{' '}
                · {new Date(when).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' })} ·{' '}
                {t(`publish.via.${post.method as 'api'}`)}
              </AppText>
              {post.error ? <AppText variant="error">{post.error}</AppText> : null}
              {post.permalink ? (
                <AppText
                  accessibilityRole="link"
                  style={styles.link}
                  onPress={() => void Linking.openURL(post.permalink as string)}
                >
                  {t('publish.viewPost')} ↗
                </AppText>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logTitle: { marginTop: 16 },
  link: { textDecorationLine: 'underline', fontWeight: '600' },
});
