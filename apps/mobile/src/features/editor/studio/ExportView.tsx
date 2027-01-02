import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { ProgressBar } from '@/components/Progress';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { VideoPreview } from '@/components/VideoPreview';
import { useAuth } from '@/features/auth/AuthProvider';
import { startExport, type LimitInfo } from '@/features/plans/billing';
import { LimitReached } from '@/features/plans/LimitReached';

import { renderAndUpload, type Rendered, type RenderStep } from '../api';
import { RenderError } from '../renderEngine';
import type { Timeline } from '../timeline';

/** Erstellt das fertige Video und führt weiter zum Posten. */
export function ExportView({
  projectId,
  title,
  caption,
  timeline,
  files,
  previousPaths,
  onDone,
  onBack,
  onPost,
}: {
  projectId: string;
  title: string;
  caption: string;
  timeline: Timeline;
  files: Map<string, File>;
  previousPaths: string[];
  onDone: (path: string, timeline: Timeline) => void;
  onBack: () => void;
  onPost: () => void;
}) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [step, setStep] = useState<RenderStep>({ phase: 'audio', ratio: 0, part: 1, parts: 1 });
  const [videos, setVideos] = useState<(Rendered & { url: string })[]>([]);
  const [shown, setShown] = useState('0');
  const url = videos[Number(shown)]?.url;
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<LimitInfo | null>(null);
  const started = useRef(false);

  const run = async (coins: boolean) => {
    if (!session) return;
    setLimit(null);
    // Erst buchen, dann rendern: sonst wartet jemand minutenlang auf ein Video, das er nicht speichern darf (D-084)
    const reached = await startExport(projectId, coins).catch(() => null);
    if (reached) return setLimit(reached);
    // Bildschirm anlassen: Im Hintergrund bremst der Browser das Erstellen aus
    const lock = navigator.wakeLock?.request('screen').catch(() => null);
    renderAndUpload({ userId: session.user.id, projectId, title, caption, timeline, files, previousPaths }, setStep)
      .then((done) => {
        setVideos(done.videos.map((v) => ({ ...v, url: URL.createObjectURL(v.blob) })));
        onDone(done.videos[0]?.path ?? '', done.timeline);
      })
      .catch((err: unknown) => {
        const code = err instanceof RenderError ? err.code : null;
        const key =
          code === 'unsupported' ? 'renderUnsupported' : code === 'failed' ? 'tooBig' : ('renderFailed' as const);
        setError(t(`editor.${key}`));
      })
      .finally(() => void lock?.then((l) => l?.release()));
  };

  useEffect(() => {
    if (started.current || !session) return;
    started.current = true;
    void run(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startet genau einmal
  }, [session]);

  const text = t('editor.rendering', {
    phase: t(`editor.renderPhase.${step.phase}`),
    pct: Math.round(step.ratio * 100),
  });
  const many = videos.length > 1;
  return (
    <Screen
      kind="full"
      footer={
        url ? (
          <>
            <Button testID="to-publish" icon="paper-plane-outline" label={t('editor.toPublish')} onPress={onPost} />
            <Button variant="ghost" label={t('editor.backToCut')} onPress={onBack} testID="back-to-cut" />
          </>
        ) : limit ? (
          <LimitReached.Actions info={limit} onCoins={() => void run(true)} onBack={onBack} />
        ) : error ? (
          <Button label={t('editor.backToCut')} onPress={onBack} />
        ) : undefined
      }
    >
      {url ? (
        <View style={styles.done}>
          <View style={styles.text}>
            <AppText variant="title" center>
              {many ? t('editor.versions.done', { count: videos.length }) : t('editor.renderDone')}
            </AppText>
          </View>
          {many ? (
            <Segmented
              value={shown}
              onChange={setShown}
              options={videos.map((v, i) => ({
                value: String(i),
                label: v.test ? t('editor.versions.second') : v.platforms.map((p) => t(`platforms.${p}`)).join(' + '),
              }))}
            />
          ) : null}
          <VideoPreview key={url} src={url} label={t('editor.preview')} />
        </View>
      ) : limit ? (
        <LimitReached info={limit} />
      ) : error ? (
        <Notice tone="danger" text={error} />
      ) : (
        <View style={styles.busy} testID="exporting">
          <AppText variant="title" center>
            {step.parts > 1
              ? t('editor.versions.exporting', { part: step.part, parts: step.parts })
              : t('editor.exporting')}
          </AppText>
          <ProgressBar value={step.ratio} label={text} />
          <AppText variant="muted" center>
            {text}
          </AppText>
          <AppText variant="caption" center>
            {t('editor.keepOpen')}
          </AppText>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  done: { gap: 24 },
  text: { gap: 6 },
  busy: { flex: 1, justifyContent: 'center', gap: 20 },
});
