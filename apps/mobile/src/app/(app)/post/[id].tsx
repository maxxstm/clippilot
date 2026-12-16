import * as Clipboard from 'expo-clipboard';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { VideoPreview } from '@/components/VideoPreview';
import { signedVideoUrl, useProject, useSaveProject } from '@/features/editor/api';
import { parseTimeline } from '@/features/editor/timeline';
import { publishToInstagram, shareVideo, useMarkPosted, type SharePlatform } from '@/features/publish/api';
import { useSocialAccounts } from '@/features/settings/api';

type IgState =
  | { s: 'idle' }
  | { s: 'busy' }
  | { s: 'processing' }
  | { s: 'published'; permalink?: string | null }
  | { s: 'failed'; message: string }
  | { s: 'timeout' };

export default function PostScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useProject(id);
  const accounts = useSocialAccounts();
  const save = useSaveProject();
  const markPosted = useMarkPosted();
  const [caption, setCaption] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [ig, setIg] = useState<IgState>({ s: 'idle' });
  const [shareInfo, setShareInfo] = useState<Partial<Record<SharePlatform, string>>>({});

  const outputPath = project.data?.output_path ?? null;
  useEffect(() => {
    let alive = true;
    if (outputPath)
      signedVideoUrl(outputPath)
        .then((u) => alive && setUrl(u))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [outputPath]);

  if (project.isPending) return <LoadingState />;
  if (project.isError) return <ErrorState onRetry={() => void project.refetch()} />;
  if (!project.data) return <ErrorState message={t('ideas.notFound')} />;
  const p = project.data;
  if (!p.output_path) return <ErrorState message={t('publish.noVideo')} />;

  const text = caption ?? p.caption;
  const igAccount = accounts.data?.find((a) => a.platform === 'instagram' && a.status === 'connected');
  const persistCaption = () => {
    if (caption !== null && caption !== p.caption)
      save.mutate({ id: p.id, title: p.title, caption, timeline: parseTimeline(p.timeline_json) });
  };

  const onInstagram = async () => {
    persistCaption();
    setIg({ s: 'busy' });
    try {
      const r = await publishToInstagram(p.id, text, () => setIg({ s: 'processing' }));
      if (r.status === 'published') setIg({ s: 'published', permalink: r.permalink });
      else if (r.status === 'failed') setIg({ s: 'failed', message: r.message ?? '' });
      else setIg({ s: 'timeout' });
    } catch (err) {
      setIg({ s: 'failed', message: (err as Error).message });
    }
  };

  const onShare = async (platform: SharePlatform) => {
    if (!url) return;
    persistCaption();
    await Clipboard.setStringAsync(text);
    const r = await shareVideo(url, `${(p.title || 'clippilot').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}.mp4`);
    if (r === 'downloaded') setShareInfo((s) => ({ ...s, [platform]: t('publish.share.downloaded') }));
  };

  const onMarked = (platform: SharePlatform) =>
    markPosted.mutate(
      { projectId: p.id, platform, caption: text, videoPath: p.output_path },
      { onSuccess: () => setShareInfo((s) => ({ ...s, [platform]: t('publish.share.marked') })) },
    );

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: p.title || t('editor.untitled') }} />
      {url ? <VideoPreview src={url} label={p.title} /> : <LoadingState label={t('publish.loadingVideo')} />}

      <TextField
        label={t('publish.caption')}
        value={text}
        onChangeText={setCaption}
        onBlur={persistCaption}
        multiline
        maxLength={2200}
      />
      <Button label={t('publish.copyCaption')} variant="ghost" onPress={() => void Clipboard.setStringAsync(text)} />

      <Card testID="publish-instagram">
        <AppText variant="heading">{t('publish.instagram.title')}</AppText>
        {!igAccount ? (
          <Button
            label={t('publish.instagram.connect')}
            variant="secondary"
            onPress={() => router.push('/connections')}
          />
        ) : ig.s === 'published' ? (
          <>
            <AppText role="status">{t('publish.instagram.published')}</AppText>
            {ig.permalink ? (
              <Button
                label={t('publish.instagram.viewPost')}
                variant="secondary"
                onPress={() => void Linking.openURL(ig.permalink as string)}
              />
            ) : null}
          </>
        ) : (
          <>
            {ig.s === 'processing' ? <AppText role="status">{t('publish.instagram.processing')}</AppText> : null}
            {ig.s === 'failed' ? (
              <AppText variant="error" role="alert">
                {t('publish.instagram.failed', { msg: ig.message })}
              </AppText>
            ) : null}
            {ig.s === 'timeout' ? <AppText variant="muted">{t('publish.instagram.timeout')}</AppText> : null}
            <Button
              label={t('publish.instagram.post')}
              onPress={() => void onInstagram()}
              loading={ig.s === 'busy' || ig.s === 'processing'}
            />
          </>
        )}
      </Card>

      {(['tiktok', 'youtube'] as const).map((platform) => {
        const name = t(`platforms.${platform}`);
        return (
          <Card key={platform} testID={`publish-${platform}`}>
            <AppText variant="heading">{t('publish.share.title', { platform: name })}</AppText>
            <AppText variant="muted">{t('publish.share.body', { platform: name })}</AppText>
            <View style={styles.actions}>
              <Button label={t('publish.share.button')} onPress={() => void onShare(platform)} disabled={!url} />
              <Button label={t('publish.share.markPosted')} variant="secondary" onPress={() => onMarked(platform)} />
            </View>
            {shareInfo[platform] ? <AppText role="status">{shareInfo[platform]}</AppText> : null}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({ actions: { gap: 8 } });
