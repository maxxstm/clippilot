import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { VideoPreview } from '@/components/VideoPreview';
import { LINKS, POST_PLATFORMS, type PostPlatform } from '@/features/connect/steps';
import { PLATFORM_ICONS, PlatformRow, StatusIcon } from '@/features/connect/ui';
import { signedVideoUrl, useProject, useSaveProject } from '@/features/editor/api';
import { parseTimeline } from '@/features/editor/timeline';
import {
  publishToPlatform,
  shareVideo,
  useMarkPosted,
  usePosts,
  type PublishResult,
  type SharePlatform,
} from '@/features/publish/api';
import { useSocialAccounts } from '@/features/settings/api';
import { useTheme } from '@/theme/useTheme';

type Progress = 'busy' | PublishResult;

export default function PostScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const project = useProject(id);
  const accounts = useSocialAccounts();
  const posts = usePosts();
  const save = useSaveProject();
  const markPosted = useMarkPosted();
  const [caption, setCaption] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [choice, setChoice] = useState<Partial<Record<PostPlatform, boolean>>>({});
  const [progress, setProgress] = useState<Partial<Record<PostPlatform, Progress>>>({});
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

  if (project.isPending || accounts.isPending) return <LoadingState />;
  if (project.isError) return <ErrorState onRetry={() => void project.refetch()} />;
  if (!project.data) return <ErrorState message={t('ideas.notFound')} />;
  const p = project.data;
  if (!p.output_path) return <ErrorState message={t('publish.noVideo')} />;

  const text = caption ?? p.caption;
  const isConnected = (platform: PostPlatform) =>
    !!accounts.data?.some((a) => a.platform === platform && a.status === 'connected');
  const direct = POST_PLATFORMS.filter(isConnected);
  const share: SharePlatform[] = [...POST_PLATFORMS.filter((x) => !isConnected(x)), 'snapchat'];
  /** Frühere Veröffentlichung oder laufender Upload dieses Videos, damit nichts doppelt gepostet wird */
  const earlier = (platform: PostPlatform) =>
    posts.data?.find((x) => x.project_id === p.id && x.platform === platform && x.status !== 'failed');
  const isSettled = (platform: PostPlatform) => {
    const s = progress[platform];
    return s ? s === 'busy' || s.status !== 'failed' : !!earlier(platform);
  };
  const isChosen = (platform: PostPlatform) => !isSettled(platform) && (choice[platform] ?? true);
  const chosen = direct.filter(isChosen);
  const busy = direct.some((x) => progress[x] === 'busy');

  const persistCaption = () => {
    if (caption !== null && caption !== p.caption)
      save.mutate({ id: p.id, title: p.title, caption, timeline: parseTimeline(p.timeline_json) });
  };

  const postOne = async (platform: PostPlatform) => {
    setProgress((s) => ({ ...s, [platform]: 'busy' }));
    const result = await publishToPlatform({ projectId: p.id, platform, caption: text }).catch(
      (err: Error): PublishResult => ({ status: 'failed', message: err.message }),
    );
    setProgress((s) => ({ ...s, [platform]: result }));
  };
  const onPost = async () => {
    persistCaption();
    // TikTok übernimmt bei Entwürfen keine Caption, deshalb liegt sie zum Einfügen bereit
    if (chosen.includes('tiktok')) await Clipboard.setStringAsync(text).catch(() => undefined);
    await Promise.all(chosen.map(postOne));
    void qc.invalidateQueries({ queryKey: ['posts'] });
    void accounts.refetch();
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

  const statusText = (platform: PostPlatform) => {
    const s = progress[platform];
    if (s === 'busy') return t('publish.direct.busy');
    if (s?.status === 'inbox') return t('publish.direct.inbox');
    if (s?.status === 'published') return t('publish.direct.published');
    if (s?.status === 'timeout') return t('publish.direct.timeout');
    if (s?.status === 'failed') return t('publish.direct.failed', { msg: s.message ?? t('common.errorGeneric') });
    const before = earlier(platform);
    if (before?.status === 'draft') return t('publish.direct.inbox');
    if (before) return t(`publish.status.${before.status as 'published'}`);
    return t(`publish.direct.as.${platform}`);
  };
  const inInbox = (platform: PostPlatform) => {
    const s = progress[platform];
    return s ? s !== 'busy' && s.status === 'inbox' : earlier(platform)?.status === 'draft';
  };
  const permalink = (platform: PostPlatform) => {
    const s = progress[platform];
    return (s && s !== 'busy' ? s.permalink : null) ?? earlier(platform)?.permalink;
  };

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

      {direct.length ? (
        <View style={styles.list}>
          <AppText variant="heading">{t('publish.targets')}</AppText>
          {direct.map((platform) => {
            const link = permalink(platform);
            const s = progress[platform];
            const done = isSettled(platform) && s !== 'busy';
            return (
              <View key={platform} role="status">
                <PlatformRow
                  testID={`publish-${platform}`}
                  icon={PLATFORM_ICONS[platform]}
                  title={t(`platforms.${platform}`)}
                  subtitle={statusText(platform)}
                  done={done}
                  right={
                    done ? (
                      <StatusIcon name="checkmark-circle" tone="success" />
                    ) : (
                      <Switch
                        accessibilityLabel={t(`platforms.${platform}`)}
                        value={s === 'busy' || isChosen(platform)}
                        disabled={busy}
                        onValueChange={(v) => setChoice((c) => ({ ...c, [platform]: v }))}
                        trackColor={{ true: colors.primary, false: colors.border }}
                        thumbColor={colors.text}
                        // react-native-web färbt den eingeschalteten Knopf sonst grün
                        {...{ activeThumbColor: colors.text }}
                      />
                    )
                  }
                >
                  {link ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      label={`${t('publish.viewPost')} ↗`}
                      onPress={() => void Linking.openURL(link)}
                    />
                  ) : null}
                  {inInbox(platform) ? (
                    <View style={styles.actions}>
                      <Button
                        size="sm"
                        variant="secondary"
                        label={`${t('publish.direct.openTiktok')} ↗`}
                        onPress={() => void Linking.openURL(LINKS.tiktok)}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        label={t('publish.copyCaption')}
                        onPress={() => void Clipboard.setStringAsync(text)}
                      />
                    </View>
                  ) : null}
                </PlatformRow>
              </View>
            );
          })}
          {chosen.includes('tiktok') ? <AppText variant="muted">{t('publish.direct.tiktokCaption')}</AppText> : null}
          {busy ? <AppText variant="muted">{t('publish.direct.keepOpen')}</AppText> : null}
          {busy || direct.some((x) => !isSettled(x)) ? (
            <Button
              testID="post-all"
              label={
                busy
                  ? t('publish.direct.busy')
                  : chosen.length
                    ? t('publish.direct.post', { count: chosen.length })
                    : t('publish.direct.none')
              }
              onPress={() => void onPost()}
              loading={busy}
              disabled={!busy && (!chosen.length || posts.isPending)}
            />
          ) : null}
        </View>
      ) : (
        <Card testID="publish-connect">
          <AppText>{t('publish.direct.connectHint')}</AppText>
          <Button label={t('publish.direct.connect')} onPress={() => router.push('/connections')} />
        </Card>
      )}

      <View style={styles.list}>
        <AppText variant="heading">{t('publish.share.heading')}</AppText>
        <AppText variant="muted">{t('publish.share.body')}</AppText>
        {share.map((platform) => (
          <PlatformRow
            key={platform}
            testID={`publish-${platform}`}
            icon={PLATFORM_ICONS[platform]}
            title={t(`platforms.${platform}`)}
            subtitle={shareInfo[platform] ?? t('connect.status.share')}
            right={
              <Button
                size="sm"
                variant="secondary"
                label={t('publish.share.button')}
                onPress={() => void onShare(platform)}
                disabled={!url}
              />
            }
          >
            <Button
              size="sm"
              variant="ghost"
              label={t('publish.share.markPosted')}
              onPress={() => onMarked(platform)}
            />
          </PlatformRow>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { gap: 10 }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
