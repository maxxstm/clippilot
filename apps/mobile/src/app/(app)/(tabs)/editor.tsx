import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { useCreateProject, useProjects } from '@/features/editor/api';

type Status = 'draft' | 'rendering' | 'ready' | 'failed' | 'archived';

export default function EditorScreen() {
  const { t, i18n } = useTranslation();
  const projects = useProjects();
  const create = useCreateProject();

  const newVideo = () =>
    create.mutate(undefined, { onSuccess: (id) => router.push({ pathname: '/project/[id]', params: { id } }) });

  return (
    <Screen>
      <ScreenHeader eyebrow={t('editor.eyebrow')} title={t('tabs.editor')} />
      {projects.isSuccess && !projects.data.length ? null : (
        <Button label={t('editor.newVideo')} onPress={newVideo} loading={create.isPending} testID="new-video" />
      )}
      {projects.isPending ? (
        <LoadingState />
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
        <View style={styles.list}>
          {projects.data.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={p.title || t('editor.untitled')}
              onPress={() => router.push({ pathname: '/project/[id]', params: { id: p.id } })}
            >
              <Card>
                <View style={styles.row}>
                  <Badge
                    label={t(`editor.status.${p.status as Status}`)}
                    tone={p.status === 'ready' ? 'success' : p.status === 'failed' ? 'muted' : 'primary'}
                  />
                  <AppText variant="muted">
                    {new Date(p.created_at).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })}
                  </AppText>
                </View>
                <AppText variant="label">{p.title || t('editor.untitled')}</AppText>
              </Card>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
