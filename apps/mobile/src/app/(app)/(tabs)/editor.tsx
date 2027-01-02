import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListSkeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { useCreateProject, useProjects } from '@/features/editor/api';
import { lightFor } from '@/theme/colors';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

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
  const { colors, radius } = useTheme();
  const projects = useProjects();
  const create = useCreateProject();

  const newVideo = () =>
    create.mutate(undefined, { onSuccess: (id) => router.push({ pathname: '/project/[id]', params: { id } }) });

  return (
    <Screen kind="tab" glow={lightFor(2).scene[0]}>
      <ScreenHeader title={t('tabs.editor')} subtitle={t('editor.subtitle')} />
      {Platform.OS === 'web' ? (
        <Button
          testID="new-film"
          variant="secondary"
          icon="sparkles-outline"
          label={t('film.title')}
          onPress={() => router.push('/product-film')}
        />
      ) : null}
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
          <View style={styles.grid}>
            {projects.data.map((p) => {
              const status = p.status as Status;
              const title = p.title || t('editor.untitled');
              return (
                <Pressable
                  key={p.id}
                  testID="project-tile"
                  accessibilityRole="button"
                  accessibilityLabel={`${title}, ${t(`editor.status.${status}`)}`}
                  onPress={() => router.push({ pathname: '/project/[id]', params: { id: p.id } })}
                  style={({ pressed }) => [styles.tile, transition, { opacity: pressed ? 0.8 : 1 }]}
                >
                  <View style={[styles.cover, { backgroundColor: colors.surfaceRaised, borderRadius: radius.lg }]}>
                    {p.cover ? (
                      <Image source={{ uri: p.cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                    ) : (
                      <Icon name="film-outline" size={28} tone="textMuted" />
                    )}
                    <View style={styles.badge}>
                      <Badge label={t(`editor.status.${status}`)} tone={TONES[status]} />
                    </View>
                  </View>
                  <AppText variant="label" numberOfLines={2}>
                    {title}
                  </AppText>
                  <AppText variant="caption">
                    {new Date(p.created_at).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 24, columnGap: 12 },
  tile: { flexGrow: 1, flexBasis: 140, maxWidth: 200, gap: 6 },
  cover: { aspectRatio: 9 / 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', left: 8, bottom: 8 },
});
