import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { useProject } from '@/features/editor/api';
import { Studio } from '@/features/editor/studio/Studio';

export default function ProjectScreen() {
  const { t } = useTranslation();
  const { id, camera } = useLocalSearchParams<{ id: string; camera?: string }>();
  const project = useProject(id);

  if (Platform.OS === 'android')
    return <EmptyState icon="film-outline" title={t('editor.title')} body={t('editor.webOnly')} />;
  if (project.isPending) return <LoadingState />;
  if (project.isError) return <ErrorState onRetry={() => void project.refetch()} />;
  if (!project.data) return <ErrorState message={t('ideas.notFound')} />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Studio key={project.data.id} project={project.data} startCamera={camera === '1'} />
    </>
  );
}
