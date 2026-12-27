import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { ProgressBar } from '@/components/Progress';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { VideoPreview } from '@/components/VideoPreview';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  TranscribeError,
  renderAndUpload,
  signedVideoUrl,
  transcribeTimeline,
  useArchiveProject,
  useProject,
  useSaveProject,
  type RenderStep,
} from '@/features/editor/api';
import { ClipCard } from '@/features/editor/ClipCard';
import { filesFor, pickVideoFiles } from '@/features/editor/fileStore';
import { RenderError, probeDuration } from '@/features/editor/renderEngine';
import { SubtitleRow } from '@/features/editor/SubtitleRow';
import {
  MAX_DURATION,
  addClip,
  addSubtitle,
  formatSeconds,
  moveClip,
  parseTimeline,
  removeClip,
  removeSubtitle,
  totalDuration,
  trimClip,
  updateSubtitle,
  validateTimeline,
  type Timeline,
} from '@/features/editor/timeline';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export default function ProjectScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useProject(id);

  if (Platform.OS !== 'web')
    return <EmptyState icon="film-outline" title={t('editor.title')} body={t('editor.webOnly')} />;
  if (project.isPending) return <LoadingState />;
  if (project.isError) return <ErrorState onRetry={() => void project.refetch()} />;
  if (!project.data) return <ErrorState message={t('ideas.notFound')} />;
  return <Editor key={project.data.id} project={project.data} />;
}

type ProjectRow = NonNullable<ReturnType<typeof useProject>['data']>;

function Editor({ project }: { project: ProjectRow }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const { session } = useAuth();
  const save = useSaveProject();
  const queryClient = useQueryClient();
  const archive = useArchiveProject();
  const files = useMemo(() => filesFor(project.id), [project.id]);
  const [, bump] = useState(0);
  const [timeline, setTimeline] = useState<Timeline>(() => parseTimeline(project.timeline_json));
  const [title, setTitle] = useState(project.title);
  const [caption, setCaption] = useState(project.caption);
  const [message, setMessage] = useState<{ text: string; tone: 'danger' | 'info' | 'success' } | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [progress, setProgress] = useState<RenderStep | null>(null);
  const [outputPath, setOutputPath] = useState<string | null>(project.output_path);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const first = useRef(true);

  // Automatisch speichern (1 s nach der letzten Änderung)
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const handle = setTimeout(() => save.mutate({ id: project.id, title, caption, timeline }), 1000);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeline, title, caption, project.id]);

  useEffect(() => {
    let alive = true;
    if (outputPath)
      signedVideoUrl(outputPath)
        .then((u) => alive && setVideoUrl(u))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [outputPath]);

  const missing = timeline.clips.filter((c) => !files.has(c.id));
  const total = totalDuration(timeline);
  const problem = validateTimeline(timeline);
  const busy = transcribing || progress !== null;

  const onAddClips = async () => {
    setMessage(null);
    const picked = await pickVideoFiles();
    let next = timeline;
    for (const file of picked) {
      // Fehlende Clips nach dem Neuladen wieder zuordnen (gleicher Name + Größe)
      const match = next.clips.find((c) => !files.has(c.id) && c.name === file.name && c.size === file.size);
      if (match) {
        files.set(match.id, file);
        continue;
      }
      try {
        const duration = await probeDuration(file);
        const clipId = crypto.randomUUID();
        files.set(clipId, file);
        next = addClip(next, { id: clipId, name: file.name, size: file.size, duration });
      } catch {
        setMessage({ text: t('editor.unreadable', { name: file.name }), tone: 'danger' });
      }
    }
    setTimeline(next);
    bump((n) => n + 1);
  };

  const onTranscribe = async () => {
    setMessage(null);
    setTranscribing(true);
    try {
      const subtitles = await transcribeTimeline(timeline, files);
      setTimeline((tl) => ({ ...tl, subtitles, subtitlesEnabled: true }));
      if (!subtitles.length) setMessage({ text: t('editor.noSpeech'), tone: 'info' });
    } catch (err) {
      const code = err instanceof TranscribeError ? err.code : 'failed';
      setMessage({
        text: t(code === 'no_transcriber' ? 'editor.noTranscriber' : 'editor.transcribeFailed'),
        tone: 'danger',
      });
    } finally {
      setTranscribing(false);
    }
  };

  const onRender = async () => {
    if (!session) return;
    setMessage(null);
    setProgress({ phase: 'audio', ratio: 0 });
    try {
      const { path } = await renderAndUpload(
        { userId: session.user.id, projectId: project.id, title, caption, timeline, files, previousPath: outputPath },
        setProgress,
      );
      setOutputPath(path);
      void queryClient.invalidateQueries({ queryKey: ['project', project.id] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      setMessage({ text: t('editor.renderDone'), tone: 'success' });
    } catch (err) {
      const code = err instanceof RenderError ? err.code : null;
      setMessage({
        text: t(
          code === 'unsupported'
            ? 'editor.renderUnsupported'
            : code === 'failed'
              ? 'editor.tooBig'
              : 'editor.renderFailed',
        ),
        tone: 'danger',
      });
    } finally {
      setProgress(null);
    }
  };

  const progressText = progress
    ? t('editor.rendering', {
        phase: t(`editor.renderPhase.${progress.phase}`),
        pct: Math.round(progress.ratio * 100),
      })
    : '';
  const renderButton = (
    <Button
      variant={videoUrl ? 'ghost' : 'primary'}
      label={outputPath ? t('editor.renderAgain') : t('editor.render')}
      onPress={() => void onRender()}
      loading={progress !== null}
      disabled={busy || !!problem || missing.length > 0}
      testID="render"
    />
  );

  return (
    <Screen
      kind="stack"
      footer={
        <>
          {progress ? (
            <View style={styles.progress}>
              <AppText variant="caption" tone="text">
                {progressText}
              </AppText>
              <ProgressBar value={progress.ratio} label={progressText} />
            </View>
          ) : null}
          {videoUrl && !progress ? (
            <Button
              icon="paper-plane-outline"
              label={t('editor.toPublish')}
              onPress={() => router.push({ pathname: '/post/[id]', params: { id: project.id } })}
              testID="to-publish"
            />
          ) : null}
          {renderButton}
        </>
      }
    >
      <Stack.Screen options={{ title: title || t('editor.untitled') }} />

      {message ? <Notice tone={message.tone} text={message.text} /> : null}
      {videoUrl && !progress ? <VideoPreview src={videoUrl} label={t('editor.preview')} /> : null}

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText variant="heading">{t('editor.clips')}</AppText>
          {timeline.clips.length ? (
            <AppText variant="caption" tone={problem === 'too_long' ? 'danger' : 'textMuted'}>
              {problem === 'too_long'
                ? t('editor.tooLong', { max: MAX_DURATION })
                : t('editor.total', { total: formatSeconds(total), max: formatSeconds(MAX_DURATION) })}
            </AppText>
          ) : null}
        </View>
        {missing.length ? <Notice tone="danger" text={t('editor.reselect')} /> : null}
        {timeline.clips.map((c, i) => (
          <ClipCard
            key={c.id}
            clip={c}
            index={i}
            count={timeline.clips.length}
            file={files.get(c.id)}
            onTrim={(edge, value) => setTimeline((tl) => trimClip(tl, c.id, edge, value))}
            onMove={(by) => setTimeline((tl) => moveClip(tl, c.id, by))}
            onRemove={() => setTimeline((tl) => removeClip(tl, c.id))}
          />
        ))}
        <Pressable
          testID="add-clips"
          accessibilityRole="button"
          accessibilityLabel={t('editor.addClips')}
          aria-disabled={busy}
          disabled={busy}
          onPress={() => void onAddClips()}
          style={({ pressed }) => [
            styles.drop,
            transition,
            {
              borderRadius: radius.lg,
              borderColor: colors.borderStrong,
              backgroundColor: pressed ? colors.surface : 'transparent',
              paddingVertical: timeline.clips.length ? 16 : 40,
              opacity: busy ? 0.5 : 1,
            },
          ]}
        >
          <Icon name="add-circle-outline" size={timeline.clips.length ? 24 : 34} tone="highlight" />
          <AppText variant="label" tone="highlight">
            {t('editor.addClips')}
          </AppText>
          {timeline.clips.length ? null : (
            <AppText variant="caption" center>
              {t('editor.clipsHint', { max: MAX_DURATION })}
            </AppText>
          )}
        </Pressable>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText variant="heading">{t('editor.subtitles')}</AppText>
          <Toggle
            label={t('editor.subtitlesOn')}
            value={timeline.subtitlesEnabled}
            onChange={(on) => setTimeline((tl) => ({ ...tl, subtitlesEnabled: on }))}
          />
        </View>
        {timeline.subtitlesEnabled ? (
          <>
            <View style={styles.actions}>
              <Button
                size="sm"
                variant="secondary"
                icon="sparkles-outline"
                label={transcribing ? t('editor.autoSubtitlesBusy') : t('editor.autoSubtitles')}
                onPress={() => void onTranscribe()}
                loading={transcribing}
                disabled={!transcribing && (busy || !timeline.clips.length || missing.length > 0)}
              />
              <Button
                size="sm"
                variant="ghost"
                icon="add"
                label={t('editor.addSubtitle')}
                onPress={() => setTimeline((tl) => addSubtitle(tl))}
              />
            </View>
            {timeline.subtitles.map((s, i) => (
              <SubtitleRow
                key={`${i}-${s.start}-${s.end}`}
                subtitle={s}
                index={i}
                onChange={(patch) => setTimeline((tl) => updateSubtitle(tl, i, patch))}
                onRemove={() => setTimeline((tl) => removeSubtitle(tl, i))}
              />
            ))}
          </>
        ) : null}
      </View>

      <View style={styles.section}>
        <AppText variant="heading">{t('editor.texts')}</AppText>
        <TextField label={t('editor.projectTitle')} value={title} onChangeText={setTitle} maxLength={200} />
        <TextField label={t('editor.caption')} value={caption} onChangeText={setCaption} multiline maxLength={2200} />
      </View>

      <Button
        size="sm"
        label={t('editor.delete')}
        icon="trash-outline"
        variant="danger"
        onPress={() => setConfirmDelete(true)}
      />
      <ConfirmDialog
        visible={confirmDelete}
        title={t('editor.deleteTitle')}
        body={t('editor.deleteBody')}
        confirmLabel={t('editor.delete')}
        cancelLabel={t('common.cancel')}
        loading={archive.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => archive.mutate(project.id, { onSuccess: () => router.back() })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 32 },
  drop: { alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderStyle: 'dashed', padding: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  progress: { gap: 8, paddingBottom: 8 },
});
