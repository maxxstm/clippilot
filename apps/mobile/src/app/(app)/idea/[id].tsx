import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Disclosure } from '@/components/Disclosure';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { StepNumber } from '@/components/StepNumber';
import { useCreateProject } from '@/features/editor/api';
import { hasLiveCamera } from '@/features/editor/camera';
import { useIdea, useIdeaProjects, useSetIdeaStatus } from '@/features/ideas/api';
import { CopyButton } from '@/features/ideas/CopyButton';
import { HookVariants } from '@/features/ideas/HookVariants';
import { captionWithHashtags, parseShotList, type Idea, type IdeaStatus } from '@/features/ideas/model';
import {
  IDEA_STEPS,
  ideaProgress,
  latestProjectByIdea,
  type IdeaProject,
  type IdeaStep,
} from '@/features/ideas/progress';
import { ReferenceLink } from '@/features/ideas/ReferenceLink';
import { VideoBreakdown } from '@/features/ideas/VideoBreakdown';
import { parseTime } from '@/features/plan/model';
import { PlanActions } from '@/features/plan/PlanActions';
import { platformIcon } from '@/features/platformIcons';
import { ReportButton } from '@/features/report/ReportButton';
import { lightFor } from '@/theme/colors';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Quelle des Kartenmotivs. Pexels verlangt einen Link auf die Bildbank (D-060). */
function CoverCredit({ credit }: { credit: string }) {
  if (!credit.endsWith('Pexels')) return <AppText variant="caption">{credit}</AppText>;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={credit}
      onPress={() => void Linking.openURL('https://www.pexels.com')}
      style={styles.credit}
    >
      <AppText variant="caption" style={styles.underline}>
        {credit}
      </AppText>
    </Pressable>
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

  const openProject = (id: string, camera?: boolean) =>
    router.push({ pathname: '/project/[id]', params: camera ? { id, camera: '1' } : { id } });
  const startProject = (camera?: boolean) =>
    createProject.mutate(
      { ideaId: idea.id },
      {
        onSuccess: (projectId) => {
          if (status === 'new') setStatus.mutate({ id: idea.id, status: 'accepted' });
          openProject(projectId, camera);
        },
      },
    );
  const references = [...idea.idea_references].sort((a, b) => Number(b.is_source) - Number(a.is_source));
  const light = lightFor(idea.source === 'custom' ? 1 : (idea.position ?? 1));

  const stepBody: Record<IdeaStep, ReactNode> = {
    prepare: (
      <>
        {idea.campaign_id ? <Notice icon="cash-outline" text={t('earn.ideaNote')} /> : null}
        {idea.prompt ? (
          <View style={styles.section}>
            <AppText variant="caption">{t('ideas.customTopic')}</AppText>
            <AppText>{idea.prompt}</AppText>
          </View>
        ) : null}
        <View style={[styles.quote, { borderColor: light.accent }]}>
          <AppText variant="caption">{t('ideas.hook')}</AppText>
          <AppText variant="quote">„{idea.hook}“</AppText>
        </View>
        <HookVariants idea={idea} />
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <AppText variant="label" style={styles.flex}>
              {t('ideas.script')}
            </AppText>
            <CopyButton size="sm" text={idea.script} />
          </View>
          <AppText selectable>{idea.script}</AppText>
        </View>
        <View>
          {shots.length ? (
            <Disclosure title={`${t('ideas.shotList')} (${shots.length})`} initiallyOpen>
              {shots.map((s, i) => (
                <View key={`${s.shot}-${i}`} style={styles.shot} accessibilityRole="text">
                  <StepNumber n={i + 1} />
                  <View style={styles.shotText}>
                    <View style={styles.shotHead}>
                      <AppText variant="label" style={styles.flex}>
                        {s.shot}
                      </AppText>
                      {s.durationSeconds ? (
                        <AppText variant="caption">{t('ideas.seconds', { count: s.durationSeconds })}</AppText>
                      ) : null}
                    </View>
                    <AppText variant="muted">{s.description}</AppText>
                  </View>
                </View>
              ))}
            </Disclosure>
          ) : null}
          <Disclosure title={t('ideas.environment')}>
            <AppText variant="muted">{idea.environment}</AppText>
          </Disclosure>
          <Disclosure title={`${t('ideas.references')} (${references.length})`} testID="idea-references">
            {references.length ? (
              references.map((r) => <ReferenceLink key={r.id} reference={r} />)
            ) : (
              <AppText variant="muted">{t('ideas.referencesEmpty')}</AppText>
            )}
          </Disclosure>
          <Disclosure title={t('ideas.breakdown.heading')} testID="idea-breakdown">
            <VideoBreakdown
              ideaId={idea.id}
              links={references
                .filter((r) => r.platform === 'youtube')
                .map((r) => ({ url: r.url, title: r.title ?? r.creator_handle ?? 'YouTube' }))}
            />
          </Disclosure>
        </View>
        {idea.cover_credit ? <CoverCredit credit={idea.cover_credit} /> : null}
      </>
    ),
    shoot: (
      <>
        <AppText variant="muted">{t('ideas.shootBody')}</AppText>
        {Platform.OS === 'web' && hasLiveCamera() ? (
          <Button
            testID="film-idea"
            variant="secondary"
            icon="videocam-outline"
            label={t('camera.open')}
            loading={createProject.isPending}
            onPress={() => (project ? openProject(project.id, true) : startProject(true))}
          />
        ) : null}
      </>
    ),
    cut: <AppText variant="muted">{t('ideas.cutBody')}</AppText>,
    post: (
      <>
        <AppText variant="muted">{progress.done.post ? t('ideas.posted') : t('ideas.postBody')}</AppText>
        <View style={styles.section}>
          <AppText selectable>{idea.caption}</AppText>
          <AppText variant="muted" selectable>
            {idea.hashtags.join(' ')}
          </AppText>
        </View>
        <CopyButton text={captionWithHashtags(idea)} label={t('ideas.copyCaption')} />
      </>
    ),
  };

  // Genau eine Hauptaktion: Die Idee wird im Studio gedreht und geschnitten, ohne Umweg (D-069)
  const studio = project ? (
    <Button
      testID="open-studio"
      icon="cut-outline"
      label={t('ideas.openStudio')}
      onPress={() => openProject(project.id)}
    />
  ) : (
    <Button
      testID="create-video"
      icon="videocam-outline"
      label={t('ideas.makeInStudio')}
      loading={createProject.isPending}
      onPress={() => startProject()}
    />
  );
  const action: Record<IdeaStep, ReactNode> = {
    prepare: studio,
    shoot: studio,
    cut: studio,
    post: project?.output_path ? (
      <Button
        icon="paper-plane-outline"
        label={t('ideas.openPost')}
        onPress={() => router.push({ pathname: '/post/[id]', params: { id: project.id } })}
      />
    ) : null,
  };

  const available = (s: IdeaStep) => {
    const i = IDEA_STEPS.indexOf(s);
    return i === 0 || IDEA_STEPS.slice(0, i).every((p) => progress.done[p]) || progress.done[s];
  };

  return (
    <Screen kind="stack" glow={light.scene[0]} footer={action[open]}>
      <Stack.Screen
        options={{ title: idea.source === 'custom' ? t('ideas.custom') : t('ideas.position', { n: idea.position }) }}
      />
      <View style={styles.head}>
        <AppText variant="display">{idea.title}</AppText>
        <View style={styles.meta}>
          {idea.platforms.map((p) => (
            <View key={p} accessible accessibilityLabel={t(`platforms.${p as 'instagram'}`)}>
              <Icon name={platformIcon(p)} size={19} tone="textMuted" />
            </View>
          ))}
          {idea.best_time ? <AppText variant="muted">{t('ideas.bestTime', { time: idea.best_time })}</AppText> : null}
        </View>
        <PlanActions source={{ title: idea.title, ideaId: idea.id }} bestTime={parseTime(idea.best_time)} />
      </View>

      <View style={styles.steps}>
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
                transition,
                { borderRadius: radius.lg, backgroundColor: isOpen ? colors.surface : 'transparent' },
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
                <StepNumber n={i + 1} state={done ? 'done' : isOpen ? 'active' : 'open'} />
                <AppText variant="heading" tone={enabled ? 'text' : 'textMuted'} style={styles.flex}>
                  {t(`ideas.steps.${s}`)}
                </AppText>
                {done ? (
                  <AppText variant="caption" tone="success">
                    {t('ideas.stepDone')}
                  </AppText>
                ) : enabled ? null : (
                  <Icon name="lock-closed-outline" size={16} tone="textMuted" />
                )}
              </Pressable>
              {isOpen ? <Appear style={styles.stepBody}>{stepBody[s]}</Appear> : null}
            </View>
          );
        })}
      </View>

      {status === 'new' ? (
        <Button
          variant="danger"
          size="sm"
          label={t('ideas.dismiss')}
          onPress={() => {
            setStatus.mutate({ id: idea.id, status: 'dismissed' });
            // Über eine Erinnerung direkt geöffnet gibt es keine Seite davor
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
        />
      ) : status === 'dismissed' ? (
        <Button
          variant="ghost"
          size="sm"
          label={t('ideas.reopen')}
          onPress={() => setStatus.mutate({ id: idea.id, status: 'new' })}
        />
      ) : null}
      <ReportButton key={idea.id} kind="idea" id={idea.id} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  credit: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  underline: { textDecorationLine: 'underline' },
  head: { gap: 14 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  steps: { gap: 4, marginHorizontal: -4 },
  step: { overflow: 'hidden' },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, minHeight: 64 },
  stepBody: { paddingHorizontal: 18, paddingBottom: 18, paddingTop: 4, gap: 24 },
  section: { gap: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center' },
  quote: { borderLeftWidth: 2, paddingLeft: 16, gap: 4 },
  shot: { flexDirection: 'row', gap: 14 },
  shotText: { flex: 1, gap: 2, paddingTop: 4 },
  shotHead: { flexDirection: 'row', gap: 8, alignItems: 'baseline' },
});
