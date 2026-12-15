import { Stack, router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useCreateProject } from '@/features/editor/api';
import { useIdea, useSetIdeaStatus } from '@/features/ideas/api';
import { CopyButton } from '@/features/ideas/CopyButton';
import { captionWithHashtags, parseShotList, type IdeaStatus } from '@/features/ideas/model';
import { ReferenceLink } from '@/features/ideas/ReferenceLink';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="heading">{title}</AppText>
      {children}
    </View>
  );
}

export default function IdeaDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const idea = useIdea(id);
  const setStatus = useSetIdeaStatus();
  const createProject = useCreateProject();

  if (idea.isPending) return <LoadingState />;
  if (idea.isError) return <ErrorState onRetry={() => void idea.refetch()} />;
  if (!idea.data) return <ErrorState message={t('ideas.notFound')} />;

  const data = idea.data;
  const status = data.status as IdeaStatus;
  const shots = parseShotList(data.shot_list);

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: t('ideas.position', { n: data.position }) }} />
      <View style={styles.section}>
        <Badge label={t(`ideas.status.${status}`)} tone={status === 'new' ? 'primary' : 'success'} />
        <AppText variant="title">{data.title}</AppText>
        <AppText variant="muted">
          {[
            data.platforms.map((p) => t(`platforms.${p as 'instagram'}`)).join(' · '),
            data.best_time ? t('ideas.bestTime', { time: data.best_time }) : null,
          ]
            .filter(Boolean)
            .join('  ·  ')}
        </AppText>
      </View>

      <Section title={t('ideas.hook')}>
        <AppText style={styles.hook}>„{data.hook}“</AppText>
      </Section>

      <Section title={t('ideas.script')}>
        <Card>
          <AppText selectable>{data.script}</AppText>
        </Card>
        <CopyButton text={data.script} />
      </Section>

      {shots.length ? (
        <Section title={t('ideas.shotList')}>
          {shots.map((s, i) => (
            <View key={`${s.shot}-${i}`} style={styles.shot} accessibilityRole="text">
              <AppText variant="label">
                {i + 1}. {s.shot}
                {s.durationSeconds ? ` · ${t('ideas.seconds', { count: s.durationSeconds })}` : ''}
              </AppText>
              <AppText variant="muted">{s.description}</AppText>
            </View>
          ))}
        </Section>
      ) : null}

      <Section title={t('ideas.environment')}>
        <AppText>{data.environment}</AppText>
      </Section>

      <Section title={t('ideas.caption')}>
        <Card>
          <AppText selectable>{data.caption}</AppText>
          <AppText variant="muted" selectable>
            {data.hashtags.join(' ')}
          </AppText>
        </Card>
        <CopyButton text={captionWithHashtags(data)} label={t('ideas.copyCaption')} />
      </Section>

      <Section title={t('ideas.references')}>
        {data.idea_references.length ? (
          data.idea_references.map((r) => <ReferenceLink key={r.id} reference={r} />)
        ) : (
          <AppText variant="muted">{t('ideas.referencesEmpty')}</AppText>
        )}
      </Section>

      <View style={styles.actions}>
        <Button
          label={t('ideas.createVideo')}
          loading={createProject.isPending}
          testID="create-video"
          onPress={() =>
            createProject.mutate(data.id, {
              onSuccess: (projectId) => {
                if (status === 'new') setStatus.mutate({ id: data.id, status: 'accepted' });
                router.push({ pathname: '/project/[id]', params: { id: projectId } });
              },
            })
          }
        />
        {status === 'new' ? (
          <>
            <Button
              label={t('ideas.accept')}
              variant="secondary"
              onPress={() => setStatus.mutate({ id: data.id, status: 'accepted' })}
            />
            <Button
              variant="ghost"
              label={t('ideas.dismiss')}
              onPress={() => setStatus.mutate({ id: data.id, status: 'dismissed' })}
            />
          </>
        ) : status !== 'produced' ? (
          <Button
            variant="ghost"
            label={t('ideas.reopen')}
            onPress={() => setStatus.mutate({ id: data.id, status: 'new' })}
          />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  hook: { fontSize: 18, fontStyle: 'italic', lineHeight: 26 },
  shot: { gap: 2, paddingVertical: 4 },
  actions: { gap: 8, marginTop: 8 },
});
