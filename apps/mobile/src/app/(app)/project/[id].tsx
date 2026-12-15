import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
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
import { filesFor, pickVideoFiles } from '@/features/editor/fileStore';
import { RenderError, probeDuration } from '@/features/editor/renderEngine';
import { Stepper } from '@/features/editor/Stepper';
import {
  MAX_DURATION,
  addClip,
  addSubtitle,
  clipLength,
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
import { useTheme } from '@/theme/useTheme';

function parseNum(v: string): number | null {
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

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
  const { colors } = useTheme();
  const { session } = useAuth();
  const save = useSaveProject();
  const queryClient = useQueryClient();
  const archive = useArchiveProject();
  const files = useMemo(() => filesFor(project.id), [project.id]);
  const [, bump] = useState(0);
  const [timeline, setTimeline] = useState<Timeline>(() => parseTimeline(project.timeline_json));
  const [title, setTitle] = useState(project.title);
  const [caption, setCaption] = useState(project.caption);
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'info' } | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [progress, setProgress] = useState<RenderStep | null>(null);
  const [outputPath, setOutputPath] = useState<string | null>(project.output_path);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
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
        setMessage({ text: t('editor.unreadable', { name: file.name }), tone: 'error' });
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
        tone: 'error',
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
      setMessage({ text: t('editor.renderDone'), tone: 'info' });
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
        tone: 'error',
      });
    } finally {
      setProgress(null);
    }
  };

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: title || t('editor.untitled') }} />
      <TextField label={t('editor.projectTitle')} value={title} onChangeText={setTitle} maxLength={200} />

      {/* Clips */}
      <View style={styles.section}>
        <AppText variant="heading">{t('editor.clips')}</AppText>
        <AppText variant="muted">{t('editor.clipsHint', { max: MAX_DURATION })}</AppText>
        {missing.length ? (
          <AppText variant="error" role="alert">
            {t('editor.reselect')}
          </AppText>
        ) : null}
        {timeline.clips.map((c, i) => (
          <Card key={c.id} testID={`clip-${i}`}>
            <View style={styles.rowBetween}>
              <AppText variant="label" numberOfLines={1} style={styles.flex}>
                {i + 1}. {c.name}
              </AppText>
              {!files.has(c.id) ? <Badge label={t('editor.missing')} tone="muted" /> : null}
            </View>
            <AppText variant="muted">{t('editor.length', { len: formatSeconds(clipLength(c)) })}</AppText>
            <Stepper
              label={t('editor.trimStart')}
              value={formatSeconds(c.start)}
              decLabel={t('editor.earlier')}
              incLabel={t('editor.later')}
              onChange={(d) => setTimeline((tl) => trimClip(tl, c.id, 'start', c.start + d))}
            />
            <Stepper
              label={t('editor.trimEnd')}
              value={formatSeconds(c.end)}
              decLabel={t('editor.earlier')}
              incLabel={t('editor.later')}
              onChange={(d) => setTimeline((tl) => trimClip(tl, c.id, 'end', c.end + d))}
            />
            <View style={styles.actions}>
              <SmallButton
                label={`↑ ${t('editor.moveUp')}`}
                disabled={i === 0}
                onPress={() => setTimeline((tl) => moveClip(tl, c.id, -1))}
              />
              <SmallButton
                label={`↓ ${t('editor.moveDown')}`}
                disabled={i === timeline.clips.length - 1}
                onPress={() => setTimeline((tl) => moveClip(tl, c.id, 1))}
              />
              <SmallButton
                label={t('editor.remove')}
                danger
                onPress={() => setTimeline((tl) => removeClip(tl, c.id))}
              />
            </View>
          </Card>
        ))}
        <Button
          label={t('editor.addClips')}
          variant="secondary"
          onPress={() => void onAddClips()}
          disabled={busy}
          testID="add-clips"
        />
        {timeline.clips.length ? (
          <AppText variant={problem === 'too_long' ? 'error' : 'muted'}>
            {problem === 'too_long'
              ? t('editor.tooLong', { max: MAX_DURATION })
              : t('editor.total', { total: formatSeconds(total), max: formatSeconds(MAX_DURATION) })}
          </AppText>
        ) : null}
      </View>

      {/* Untertitel */}
      <View style={styles.section}>
        <AppText variant="heading">{t('editor.subtitles')}</AppText>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: timeline.subtitlesEnabled }}
          onPress={() => setTimeline((tl) => ({ ...tl, subtitlesEnabled: !tl.subtitlesEnabled }))}
          style={styles.toggle}
        >
          <View
            style={[
              styles.check,
              {
                borderColor: colors.primary,
                backgroundColor: timeline.subtitlesEnabled ? colors.primary : 'transparent',
              },
            ]}
          />
          <AppText>{t('editor.subtitlesOn')}</AppText>
        </Pressable>
        <Button
          label={transcribing ? t('editor.autoSubtitlesBusy') : t('editor.autoSubtitles')}
          variant="secondary"
          onPress={() => void onTranscribe()}
          loading={transcribing}
          disabled={busy || !timeline.clips.length || missing.length > 0}
        />
        {timeline.subtitles.map((s, i) => (
          <Card key={`${i}-${s.start}-${s.end}`}>
            <TextField
              label={t('editor.subtitleText', { n: i + 1 })}
              value={s.text}
              onChangeText={(text) => setTimeline((tl) => updateSubtitle(tl, i, { text }))}
              maxLength={200}
            />
            <View style={styles.actions}>
              <View style={styles.time}>
                <TextField
                  label={t('editor.from')}
                  defaultValue={String(s.start)}
                  inputMode="decimal"
                  onBlur={(e) => {
                    const n = parseNum((e.target as unknown as { value: string }).value ?? '');
                    if (n !== null) setTimeline((tl) => updateSubtitle(tl, i, { start: n }));
                  }}
                />
              </View>
              <View style={styles.time}>
                <TextField
                  label={t('editor.to')}
                  defaultValue={String(s.end)}
                  inputMode="decimal"
                  onBlur={(e) => {
                    const n = parseNum((e.target as unknown as { value: string }).value ?? '');
                    if (n !== null) setTimeline((tl) => updateSubtitle(tl, i, { end: n }));
                  }}
                />
              </View>
              <SmallButton
                label={t('editor.remove')}
                danger
                onPress={() => setTimeline((tl) => removeSubtitle(tl, i))}
              />
            </View>
          </Card>
        ))}
        <SmallButton label={`+ ${t('editor.addSubtitle')}`} onPress={() => setTimeline((tl) => addSubtitle(tl))} />
      </View>

      <TextField label={t('editor.caption')} value={caption} onChangeText={setCaption} multiline maxLength={2200} />

      {/* Rendern */}
      <View style={styles.section}>
        {message ? (
          <AppText
            variant={message.tone === 'error' ? 'error' : 'body'}
            role={message.tone === 'error' ? 'alert' : 'status'}
          >
            {message.text}
          </AppText>
        ) : null}
        {progress ? (
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(progress.ratio * 100) }}
          >
            <AppText variant="label">
              {t('editor.rendering', {
                phase: t(`editor.renderPhase.${progress.phase}`),
                pct: Math.round(progress.ratio * 100),
              })}
            </AppText>
            <View style={[styles.bar, { backgroundColor: colors.border }]}>
              <View
                style={[
                  styles.barFill,
                  { backgroundColor: colors.primary, width: `${Math.round(progress.ratio * 100)}%` },
                ]}
              />
            </View>
          </View>
        ) : null}
        <Button
          label={outputPath ? t('editor.renderAgain') : t('editor.render')}
          onPress={() => void onRender()}
          loading={progress !== null}
          disabled={busy || !!problem || missing.length > 0}
          testID="render"
        />
        {videoUrl ? (
          <>
            <AppText variant="heading">{t('editor.preview')}</AppText>
            <VideoPreview src={videoUrl} label={t('editor.preview')} />
            <Button
              label={t('editor.toPublish')}
              onPress={() => router.push({ pathname: '/post/[id]', params: { id: project.id } })}
              testID="to-publish"
            />
          </>
        ) : null}
      </View>

      <Button
        label={t('editor.delete')}
        variant="ghost"
        onPress={() => archive.mutate(project.id, { onSuccess: () => router.back() })}
      />
    </Screen>
  );
}

function SmallButton({
  label,
  onPress,
  disabled,
  danger,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.small,
        { borderColor: colors.border, borderRadius: radius.sm, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <AppText variant="label" style={{ color: danger ? colors.danger : colors.primary }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
  small: { minHeight: 44, paddingHorizontal: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 2 },
  time: { width: 110 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 6 },
  barFill: { height: 8 },
});
