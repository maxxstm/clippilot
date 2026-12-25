import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useCreateProject } from '@/features/editor/api';
import { useIdea, useIdeaProjects, useSetIdeaStatus } from '@/features/ideas/api';
import { CopyButton } from '@/features/ideas/CopyButton';
import { captionWithHashtags, parseShotList, type Idea, type IdeaStatus } from '@/features/ideas/model';
import {
  IDEA_STEPS,
  ideaProgress,
  latestProjectByIdea,
  type IdeaProject,
  type IdeaStep,
} from '@/features/ideas/progress';
import { ReferenceLink } from '@/features/ideas/ReferenceLink';
import { useTheme } from '@/theme/useTheme';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="label">{title}</AppText>
      {children}
    </View>
  );
}

/** Idee als geführter Ablauf: Vorbereiten → Drehen → Schneiden → Posten (Plan 2026-12-16). */
export default function IdeaDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const idea = useIdea(id);
  const projects = useIdeaProjects(id ? [id] : []);

  if (idea.isPending) return <LoadingState />;
  if (idea.isError) return <ErrorState onRetry={() => void idea.refetch()} />;
  if (!idea.data) return <ErrorState message={t('ideas.notFound')} />;
  return <IdeaFlow idea={idea.data} project={latestProjectByIdea(projects.data ?? []).get(idea.data.id)} />;
}

function IdeaFlow({ idea, project }: { idea: Idea; project: IdeaProject | undefined }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const setStatus = useSetIdeaStatus();
  const createProject = useCreateProject();
  const progress = ideaProgress(idea, project);
  // Manuell geöffneter Schritt gilt nur, solange sich der Fortschritt nicht ändert;
  // danach springt der Ablauf automatisch zum nächsten offenen Schritt.
  const [manual, setManual] = useState<{ step: IdeaStep; base: IdeaStep } | null>(null);
  const open = manual && manual.base === progress.current ? manual.step : progress.current;
  const status = idea.status as IdeaStatus;
  const shots = parseShotList(idea.shot_list);

  const startProject = () =>
    createProject.mutate(idea.id, {
      onSuccess: (projectId) => {
        if (status === 'new') setStatus.mutate({ id: idea.id, status: 'accepted' });
        router.push({ pathname: '/project/[id]', params: { id: projectId } });
      },
    });

  const stepBody: Record<IdeaStep, ReactNode> = {
    prepare: (
      <View style={{ gap: 16 }}>
        {idea.prompt ? (
          <Section title={t('ideas.customTopic')}>
            <AppText>{idea.prompt}</AppText>
          </Section>
        ) : null}
        <Section title={t('ideas.hook')}>
          <AppText style={styles.hook}>„{idea.hook}“</AppText>
        </Section>
        <Section title={t('ideas.script')}>
          <Card>
            <AppText selectable>{idea.script}</AppText>
          </Card>
          <CopyButton text={idea.script} />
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
          <AppText>{idea.environment}</AppText>
        </Section>
        <Section title={t('ideas.references')}>
          {idea.idea_references.length ? (
            [...idea.idea_references]
              .sort((a, b) => Number(b.is_source) - Number(a.is_source))
              .map((r) => <ReferenceLink key={r.id} reference={r} />)
          ) : (
            <AppText variant="muted">{t('ideas.referencesEmpty')}</AppText>
          )}
        </Section>
        {!progress.done.prepare ? (
          <Button label={t('ideas.prepared')} onPress={() => setStatus.mutate({ id: idea.id, status: 'accepted' })} />
        ) : null}
      </View>
    ),
    shoot: (
      <View style={{ gap: 12 }}>
        <AppText variant="muted">{t('ideas.shootBody')}</AppText>
        {project ? (
          <Button
            label={t('ideas.continueEditing')}
            onPress={() => router.push({ pathname: '/project/[id]', params: { id: project.id } })}
          />
        ) : (
          <Button
            testID="create-video"
            label={t('ideas.uploadClips')}
            loading={createProject.isPending}
            onPress={startProject}
          />
        )}
      </View>
    ),
    cut: (
      <View style={{ gap: 12 }}>
        <AppText variant="muted">{t('ideas.cutBody')}</AppText>
        {project ? (
          <Button
            label={t('ideas.openStudio')}
            onPress={() => router.push({ pathname: '/project/[id]', params: { id: project.id } })}
          />
        ) : null}
      </View>
    ),
    post: (
      <View style={{ gap: 12 }}>
        <AppText variant="muted">{progress.done.post ? t('ideas.posted') : t('ideas.postBody')}</AppText>
        <Card>
          <AppText selectable>{idea.caption}</AppText>
          <AppText variant="muted" selectable>
            {idea.hashtags.join(' ')}
          </AppText>
        </Card>
        <CopyButton text={captionWithHashtags(idea)} label={t('ideas.copyCaption')} />
        {project?.output_path ? (
          <Button
            label={t('ideas.openPost')}
            onPress={() => router.push({ pathname: '/post/[id]', params: { id: project.id } })}
          />
        ) : null}
      </View>
    ),
  };

  const available = (s: IdeaStep) => {
    const i = IDEA_STEPS.indexOf(s);
    return i === 0 || IDEA_STEPS.slice(0, i).every((p) => progress.done[p]) || progress.done[s];
  };

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <Stack.Screen
        options={{ title: idea.source === 'custom' ? t('ideas.custom') : t('ideas.position', { n: idea.position }) }}
      />
      <View style={{ gap: 10 }}>
        <AppText variant="title">{idea.title}</AppText>
        <View style={styles.chips}>
          {idea.platforms.map((p) => (
            <Badge key={p} label={t(`platforms.${p as 'instagram'}`)} tone="primary" />
          ))}
          {idea.best_time ? <Badge label={t('ideas.bestTime', { time: idea.best_time })} tone="muted" /> : null}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        {IDEA_STEPS.map((s, i) => {
          const isOpen = open === s;
          const done = progress.done[s];
          const enabled = available(s);
          return (
            <View
              key={s}
              testID={`step-${s}`}
              style={[
                styles.step,
                {
                  borderRadius: radius.lg,
                  borderColor: isOpen ? colors.primary : colors.border,
                  backgroundColor: isOpen ? colors.surfaceRaised : colors.surface,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                aria-expanded={isOpen}
                aria-disabled={!enabled}
                accessibilityLabel={`${i + 1}. ${t(`ideas.steps.${s}`)}${done ? `, ${t('ideas.stepDone')}` : ''}`}
                accessibilityHint={enabled ? undefined : t('ideas.lockedHint')}
                disabled={!enabled}
                onPress={() => setManual({ step: s, base: progress.current })}
                style={styles.stepHead}
              >
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: done ? colors.success : isOpen ? colors.primary : 'transparent',
                      borderColor: done ? colors.success : isOpen ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <AppText style={{ color: done || isOpen ? colors.onPrimary : colors.textMuted, fontWeight: '800' }}>
                    {done ? '✓' : i + 1}
                  </AppText>
                </View>
                <AppText variant="heading" style={{ flex: 1, opacity: enabled ? 1 : 0.5 }}>
                  {t(`ideas.steps.${s}`)}
                </AppText>
                {done ? <AppText variant="muted">{t('ideas.stepDone')}</AppText> : null}
              </Pressable>
              {isOpen ? <View style={styles.stepBody}>{stepBody[s]}</View> : null}
            </View>
          );
        })}
      </View>

      {status === 'new' ? (
        <Button
          variant="ghost"
          label={t('ideas.dismiss')}
          onPress={() => {
            setStatus.mutate({ id: idea.id, status: 'dismissed' });
            router.back();
          }}
        />
      ) : status === 'dismissed' ? (
        <Button
          variant="ghost"
          label={t('ideas.reopen')}
          onPress={() => setStatus.mutate({ id: idea.id, status: 'new' })}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  section: { gap: 8 },
  hook: { fontSize: 18, fontStyle: 'italic', lineHeight: 26 },
  shot: { gap: 2, paddingVertical: 4 },
  step: { borderWidth: 1.5, overflow: 'hidden' },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 56 },
  badge: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stepBody: { paddingHorizontal: 14, paddingBottom: 16 },
});
