import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Stack, router, type Href, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Dropdown } from '@/components/Dropdown';
import { Icon } from '@/components/Icon';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Skeleton } from '@/components/Skeleton';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { VideoPreview } from '@/components/VideoPreview';
import { defaultAccount } from '@/features/connect/accounts';
import { LINKS, POST_PLATFORMS, type PostPlatform } from '@/features/connect/steps';
import { signedVideoUrl, useProject, useSaveProject } from '@/features/editor/api';
import { parseTimeline } from '@/features/editor/timeline';
import { hasHookTest } from '@/features/editor/versions';
import { CopyButton } from '@/features/ideas/CopyButton';
import { localDay, localTime, toInstant } from '@/features/plan/model';
import { PlanSheet } from '@/features/plan/PlanSheet';
import { useWhen } from '@/features/plan/useWhen';
import { platformIcon } from '@/features/platformIcons';
import {
  publishToPlatform,
  shareVideo,
  useCancelPost,
  useMarkPosted,
  usePlanPosts,
  usePosts,
  type PublishResult,
  type SharePlatform,
} from '@/features/publish/api';
import { withAdLabel } from '@/features/publish/adLabel';
import { CoverPicker } from '@/features/publish/CoverPicker';
import { countHashtags, HASHTAG_LIMIT, LIMITED_PLATFORMS, limitHashtags } from '@/features/publish/hashtags';
import { useBrands } from '@/features/profile/brands';
import { assistantError, useAdaptedCaptions, type CaptionPlatform } from '@/features/publish/useAdaptedCaptions';
import { useSocialAccounts } from '@/features/settings/api';
import { FunctionError } from '@/lib/functions';

type Progress = 'busy' | PublishResult;
const isPlanLimit = (err: unknown) => err instanceof FunctionError && err.code === 'plan_limit';

export default function PostScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const project = useProject(id);
  const accounts = useSocialAccounts();
  const brands = useBrands();
  const posts = usePosts();
  const save = useSaveProject();
  const markPosted = useMarkPosted();
  const [caption, setCaption] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<string | null>(null);
  const [choice, setChoice] = useState<Partial<Record<PostPlatform, boolean>>>({});
  const [picked, setPicked] = useState<Partial<Record<PostPlatform, string>>>({});
  const [progress, setProgress] = useState<Partial<Record<PostPlatform, Progress>>>({});
  const [aiGenerated, setAiGenerated] = useState(false);
  const [trial, setTrial] = useState(false);
  const [testWanted, setTestWanted] = useState(true);
  const [planning, setPlanning] = useState(false);
  const planPosts = usePlanPosts();
  const cancel = useCancelPost();
  const versions = useMemo(
    () => (project.data ? parseTimeline(project.data.timeline_json).versions : undefined),
    [project.data],
  );
  const adapted = useAdaptedCaptions(
    Object.fromEntries(
      POST_PLATFORMS.flatMap((x) =>
        versions?.[x]?.on && versions[x].caption.trim() ? [[x, versions[x].caption]] : [],
      ),
    ),
  );
  const when = useWhen();
  const [shareInfo, setShareInfo] = useState<Partial<Record<SharePlatform, string>>>({});

  const outputPath = project.data?.output_path ?? null;
  /** Eigene Fassung der Plattform, sonst das gemeinsame Video; der Server wählt genauso (D-146) */
  const pathFor = (platform: SharePlatform) =>
    (platform !== 'snapchat' && versions?.[platform]?.on && versions[platform].path) || outputPath;
  const instagram = versions?.instagram;
  /** Zweiter Einstieg für den Hook-Test mit Testreels (D-148) */
  const secondPath = instagram?.path && hasHookTest(instagram) ? instagram.test?.path : undefined;
  const testing = !!secondPath && testWanted;
  const allPaths =
    outputPath &&
    [...new Set([outputPath, ...POST_PLATFORMS.map(pathFor), ...(secondPath ? [secondPath] : [])])].join('|');
  useEffect(() => {
    let alive = true;
    for (const path of allPaths ? allPaths.split('|') : [])
      signedVideoUrl(path)
        .then((u) => alive && setUrls((s) => ({ ...s, [path]: u })))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [allPaths]);

  if (project.isPending || accounts.isPending || brands.isPending) return <LoadingState />;
  if (project.isError) return <ErrorState onRetry={() => void project.refetch()} />;
  if (!project.data) return <ErrorState message={t('editor.gone')} />;
  const p = project.data;
  if (!p.output_path) return <ErrorState message={t('publish.noVideo')} />;

  const urlFor = (platform: SharePlatform) => urls[pathFor(platform) ?? ''] ?? null;
  /** Je Fassung ein Eintrag, damit man vor dem Posten jede ansehen kann */
  const videos = (allPaths ?? '').split('|').map((path) => ({
    value: path,
    label:
      path === secondPath
        ? t('publish.test.b')
        : POST_PLATFORMS.filter((x) => pathFor(x) === path)
            .map((x) => t(`platforms.${x}`))
            .join(' + '),
  }));
  const url = urls[shown ?? p.output_path] ?? null;
  const text = caption ?? p.caption;
  const ad = parseTimeline(p.timeline_json).adLabel;
  /** Bezahlte Videos beginnen mit „Werbung“ (D-150) */
  const labeled = (value: string) => (ad ? withAdLabel(value) : value);
  const language = brands.data?.find((b) => b.id === p.brand_id)?.language ?? null;
  const connectedTo = (platform: PostPlatform) =>
    (accounts.data ?? []).filter((a) => a.platform === platform && a.status === 'connected');
  /** Was auf dieser Plattform wirklich gepostet wird */
  const textFor = (platform: CaptionPlatform) => labeled(adapted.captions[platform]?.trim() || text);
  /** Selbst gewähltes Konto, sonst das in der Sprache des Videos; undefined = erst wählen (D-072) */
  const accountOf = (platform: PostPlatform) =>
    connectedTo(platform).find((a) => a.id === picked[platform]) ??
    defaultAccount(accounts.data ?? [], platform, language);
  const isConnected = (platform: PostPlatform) => connectedTo(platform).length > 0;
  const direct = POST_PLATFORMS.filter(isConnected);
  const share: SharePlatform[] = [...POST_PLATFORMS.filter((x) => !isConnected(x)), 'snapchat'];
  /** Frühere Veröffentlichung oder laufender Upload dieses Videos, damit nichts doppelt gepostet wird */
  const earlier = (platform: PostPlatform) => {
    const sent = (posts.data ?? []).filter(
      (x) => x.project_id === p.id && x.platform === platform && !['failed', 'planned'].includes(x.status),
    );
    // Kam beim Hook-Test nur ein Einstieg durch, ist Instagram noch offen
    const half = platform === 'instagram' && testing && sent.length > 0 && sent.every((x) => x.variant);
    return half && new Set(sent.map((x) => x.variant)).size < 2 ? undefined : sent[0];
  };
  const plannedPosts = (platform: PostPlatform) =>
    (posts.data ?? []).filter((x) => x.project_id === p.id && x.platform === platform && x.status === 'planned');
  const plannedPost = (platform: PostPlatform) => plannedPosts(platform)[0];
  /** Was für eine Plattform rausgeht: beim Hook-Test zwei Testreels, sonst ein Beitrag */
  const partsFor = (platform: PostPlatform): { trial?: boolean; variant?: 'a' | 'b' }[] =>
    platform !== 'instagram' ? [{}] : testing ? [{ variant: 'a' }, { variant: 'b' }] : [{ trial }];
  const isSettled = (platform: PostPlatform) => {
    const s = progress[platform];
    return s ? s === 'busy' || s.status !== 'failed' : !!earlier(platform);
  };
  const isChosen = (platform: PostPlatform) =>
    !!accountOf(platform) && !isSettled(platform) && (choice[platform] ?? !plannedPost(platform));
  const chosen = direct.filter(isChosen);
  const busy = direct.some((x) => progress[x] === 'busy');

  const persistCaption = () => {
    if (caption !== null && caption !== p.caption)
      save.mutate({ id: p.id, title: p.title, caption, timeline: parseTimeline(p.timeline_json) });
  };

  const postOne = async (platform: PostPlatform) => {
    const accountId = accountOf(platform)?.id;
    if (!accountId) return;
    setProgress((s) => ({ ...s, [platform]: 'busy' }));
    const send = (part: { trial?: boolean; variant?: 'a' | 'b' }) =>
      publishToPlatform({
        projectId: p.id,
        platform,
        caption: textFor(platform),
        accountId,
        aiGenerated,
        ...part,
      }).catch((err: Error): PublishResult => ({
        status: 'failed',
        message:
          err instanceof FunctionError && err.code === 'account_not_assigned'
            ? t('publish.direct.notAssigned')
            : isPlanLimit(err)
              ? t('billing.postLimit')
              : err.message,
      }));
    const results = await Promise.all(partsFor(platform).map(send));
    // Gilt erst als gepostet, wenn beide Einstiege durch sind
    const result =
      results.find((r) => r.status === 'failed') ?? results.find((r) => r.status === 'timeout') ?? results[0];
    setProgress((s) => ({ ...s, [platform]: result }));
  };
  const onPost = async () => {
    persistCaption();
    // TikTok übernimmt bei Entwürfen keine Caption, deshalb liegt sie zum Einfügen bereit
    if (chosen.includes('tiktok')) await Clipboard.setStringAsync(textFor('tiktok')).catch(() => undefined);
    await Promise.all(chosen.map(postOne));
    void qc.invalidateQueries({ queryKey: ['posts'] });
    void accounts.refetch();
  };

  const onShare = async (platform: SharePlatform) => {
    const own = urlFor(platform);
    if (!own) return;
    persistCaption();
    await Clipboard.setStringAsync(textFor(platform));
    const r = await shareVideo(own, `${(p.title || 'clippilot').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}.mp4`);
    if (r === 'downloaded') setShareInfo((s) => ({ ...s, [platform]: t('publish.share.downloaded') }));
  };

  const onMarked = (platform: SharePlatform) =>
    markPosted.mutate(
      { projectId: p.id, platform, caption: textFor(platform), videoPath: pathFor(platform) },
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
    const at = plannedPost(platform)?.scheduled_at;
    if (at) return t('publish.plan.at', { when: when(localDay(at), localTime(at)) });
    if (!accountOf(platform)) return t('publish.direct.notAssigned');
    const as = t(`publish.direct.as.${platform}`);
    const name = accountOf(platform)?.display_name;
    return name ? `${name} · ${as}` : as;
  };
  const inInbox = (platform: PostPlatform) => {
    const s = progress[platform];
    return s ? s !== 'busy' && s.status === 'inbox' : earlier(platform)?.status === 'draft';
  };
  const permalink = (platform: PostPlatform) => {
    const s = progress[platform];
    return (s && s !== 'busy' ? s.permalink : null) ?? earlier(platform)?.permalink;
  };

  const tested = (posts.data ?? []).some((x) => x.project_id === p.id && x.variant && x.status !== 'planned');
  const posted = (posts.data ?? []).some((x) => x.project_id === p.id && ['published', 'draft'].includes(x.status));
  const open = direct.some((x) => !isSettled(x));
  // Nur für Plattformen, auf die dieses Video noch geht
  const adaptable: CaptionPlatform[] = [...direct.filter((x) => !isSettled(x)), ...share];
  // Instagram und TikTok nehmen nur 5 Hashtags: vor dem Posten darauf hinweisen (D-088)
  const limited = adaptable.filter((x) => LIMITED_PLATFORMS.includes(x));
  const hashtags = Math.max(0, ...limited.map((x) => countHashtags(textFor(x))));
  const shortenHashtags = () => {
    setCaption(limitHashtags(text));
    for (const x of limited) {
      const own = adapted.captions[x];
      if (own !== undefined) adapted.change(x, limitHashtags(own));
    }
  };
  const timeline = parseTimeline(p.timeline_json);
  const instagramUrl = urlFor('instagram');
  const pickCover = (coverMs: number) =>
    save.mutate({ id: p.id, title: p.title, caption: text, timeline: { ...timeline, coverMs } });
  return (
    <Screen
      kind="stack"
      footer={
        !direct.length ? (
          <Button icon="link-outline" label={t('publish.direct.connect')} onPress={() => router.push('/connections')} />
        ) : busy || open ? (
          <>
            <Button
              testID="post-all"
              icon="paper-plane"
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
            {busy || !chosen.length ? null : (
              <Button
                testID="post-later"
                variant="ghost"
                icon="calendar-outline"
                label={t('publish.plan.button')}
                disabled={posts.isPending}
                onPress={() => setPlanning(true)}
              />
            )}
          </>
        ) : null
      }
    >
      <Stack.Screen options={{ title: p.title || t('editor.untitled') }} />
      {videos.length > 1 ? (
        <Segmented
          value={shown ?? p.output_path}
          onChange={setShown}
          options={videos.map((v) => ({ ...v, label: v.label || t('platforms.snapchat') }))}
        />
      ) : null}
      {url ? (
        <VideoPreview key={url} src={url} label={p.title} />
      ) : (
        <View accessibilityRole="progressbar" accessibilityLabel={t('publish.loadingVideo')} style={styles.loading}>
          <Skeleton width={216} height={384} radius={20} />
        </View>
      )}

      {instagramUrl && direct.includes('instagram') && !isSettled('instagram') ? (
        <CoverPicker src={instagramUrl} value={timeline.coverMs ?? 0} onChange={pickCover} />
      ) : null}

      <View style={styles.section}>
        <TextField
          label={t('publish.caption')}
          value={text}
          onChangeText={setCaption}
          onBlur={persistCaption}
          multiline
          maxLength={2200}
        />
        <View style={styles.start}>
          <CopyButton size="sm" variant="ghost" text={labeled(text)} label={t('publish.copyCaption')} />
        </View>
        {ad ? (
          <View testID="ad-note">
            <Notice icon="pricetag-outline" text={t('earn.label.post')} />
          </View>
        ) : null}
        {hashtags > HASHTAG_LIMIT ? (
          <View style={styles.section} testID="hashtag-limit">
            <Notice text={t('publish.hashtags.warn', { count: hashtags, max: HASHTAG_LIMIT })} />
            <View style={styles.start}>
              <Button
                testID="shorten-hashtags"
                size="sm"
                variant="secondary"
                label={t('publish.hashtags.shorten', { max: HASHTAG_LIMIT })}
                onPress={shortenHashtags}
              />
            </View>
          </View>
        ) : null}
        {adaptable.length ? (
          Object.keys(adapted.captions).length ? (
            <View style={styles.section} testID="adapted">
              {adaptable.map((platform) =>
                adapted.captions[platform] === undefined ? null : (
                  <TextField
                    key={platform}
                    label={t('publish.adapt.field', { platform: t(`platforms.${platform}`) })}
                    value={adapted.captions[platform]}
                    onChangeText={(value) => adapted.change(platform, value)}
                    multiline
                    maxLength={2200}
                  />
                ),
              )}
              <AppText variant="caption">{t('publish.adapt.hint')}</AppText>
              <View style={styles.start}>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="close"
                  label={t('publish.adapt.reset')}
                  onPress={adapted.reset}
                />
              </View>
            </View>
          ) : (
            <>
              <Button
                testID="adapt-captions"
                size="sm"
                variant="secondary"
                icon="sparkles-outline"
                label={t(adapted.adapt.isPending ? 'publish.adapt.busy' : 'publish.adapt.button')}
                loading={adapted.adapt.isPending}
                disabled={text.trim().length < 3}
                onPress={() =>
                  adapted.adapt.mutate({
                    caption: text,
                    platforms: adaptable,
                    language: language === 'en' ? 'en' : 'de',
                  })
                }
              />
              {adapted.adapt.isError ? (
                <Notice text={t(`publish.assistant.${assistantError((adapted.adapt.error as FunctionError).code)}`)} />
              ) : null}
            </>
          )
        ) : null}
      </View>

      {p.campaign_id && posted ? (
        <View testID="campaign-submit">
          <Notice icon="cash-outline" text={t('earn.submitNote')}>
            <View style={styles.actions}>
              <Button
                size="sm"
                variant="secondary"
                label={t('earn.toCampaign')}
                onPress={() => router.push(`/earn/campaign/${p.campaign_id}` as Href)}
              />
            </View>
          </Notice>
        </View>
      ) : null}

      {direct.length ? (
        <View style={styles.section}>
          <List title={t('publish.targets')}>
            {direct.map((platform) => {
              const link = permalink(platform);
              const s = progress[platform];
              const done = isSettled(platform) && s !== 'busy';
              const waiting = plannedPost(platform);
              const options = connectedTo(platform);
              const pickable = !isSettled(platform) && (options.length > 1 || !accountOf(platform));
              const failed = !!s && s !== 'busy' && s.status === 'failed';
              return (
                <ListRow
                  key={platform}
                  testID={`publish-${platform}`}
                  icon={platformIcon(platform)}
                  title={t(`platforms.${platform}`)}
                  subtitle={statusText(platform)}
                  subtitleTone={failed ? 'danger' : undefined}
                  right={
                    done ? (
                      <Icon name="checkmark-circle" size={26} tone="success" />
                    ) : (
                      <Toggle
                        label={t(`platforms.${platform}`)}
                        value={s === 'busy' || isChosen(platform)}
                        disabled={busy || !accountOf(platform)}
                        onChange={(v) => setChoice((c) => ({ ...c, [platform]: v }))}
                      />
                    )
                  }
                >
                  {pickable ? (
                    <Dropdown
                      testID={`account-${platform}`}
                      label={t('publish.direct.account', { platform: t(`platforms.${platform}`) })}
                      placeholder={t('publish.direct.pick')}
                      value={accountOf(platform)?.id ?? null}
                      options={options.map((a) => ({
                        value: a.id,
                        label: a.display_name || t(`platforms.${platform}`),
                      }))}
                      onChange={(id) => setPicked((c) => ({ ...c, [platform]: id }))}
                    />
                  ) : null}
                  {platform === 'instagram' && done && tested ? (
                    <View style={styles.actions}>
                      <Button
                        testID="to-hook-test"
                        size="sm"
                        variant="secondary"
                        label={t('publish.test.result')}
                        onPress={() => router.push({ pathname: '/insight/[id]', params: { id: p.id } })}
                      />
                    </View>
                  ) : null}
                  {link || inInbox(platform) || (waiting && !s) ? (
                    <View style={styles.actions}>
                      {link ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          external
                          label={t('publish.viewPost')}
                          onPress={() => void Linking.openURL(link)}
                        />
                      ) : null}
                      {waiting && !s ? (
                        <Button
                          testID={`cancel-${platform}`}
                          size="sm"
                          variant="secondary"
                          icon="close"
                          label={t('publish.plan.cancel')}
                          loading={cancel.isPending}
                          onPress={() => cancel.mutate(plannedPosts(platform).map((x) => x.id))}
                        />
                      ) : null}
                      {inInbox(platform) ? (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            external
                            label={t('publish.direct.openTiktok')}
                            onPress={() => void Linking.openURL(LINKS.tiktok)}
                          />
                          <CopyButton
                            size="sm"
                            variant="ghost"
                            text={textFor(platform)}
                            label={t('publish.copyCaption')}
                          />
                        </>
                      ) : null}
                    </View>
                  ) : null}
                </ListRow>
              );
            })}
          </List>
          {open ? (
            <List>
              <ListRow
                icon="sparkles-outline"
                title={t('publish.ai.label')}
                subtitle={t(aiGenerated && chosen.includes('tiktok') ? 'publish.ai.tiktok' : 'publish.ai.hint')}
                right={
                  <Toggle
                    testID="ai-generated"
                    label={t('publish.ai.label')}
                    value={aiGenerated}
                    disabled={busy}
                    onChange={setAiGenerated}
                  />
                }
              />
              {chosen.includes('instagram') && secondPath ? (
                <ListRow
                  icon="flask-outline"
                  title={t('publish.test.label')}
                  subtitle={t('publish.test.hint')}
                  right={
                    <Toggle
                      testID="hook-test-on"
                      label={t('publish.test.label')}
                      value={testWanted}
                      disabled={busy}
                      onChange={setTestWanted}
                    />
                  }
                />
              ) : null}
              {chosen.includes('instagram') && !testing ? (
                <ListRow
                  icon="eye-off-outline"
                  title={t('publish.trial.label')}
                  subtitle={t('publish.trial.hint')}
                  right={
                    <Toggle
                      testID="trial-reel"
                      label={t('publish.trial.label')}
                      value={trial}
                      disabled={busy}
                      onChange={setTrial}
                    />
                  }
                />
              ) : null}
            </List>
          ) : null}
          {chosen.includes('instagram') && testing ? (
            <AppText variant="caption">{t('publish.test.rules')}</AppText>
          ) : null}
          {busy ? (
            <Notice text={t('publish.direct.keepOpen')} />
          ) : chosen.includes('tiktok') ? (
            <AppText variant="caption">{t('publish.direct.tiktokCaption')}</AppText>
          ) : null}
        </View>
      ) : (
        <View testID="publish-connect">
          <Notice icon="flash-outline" text={t('publish.direct.connectHint')} />
        </View>
      )}

      <View style={styles.section}>
        <List title={t('publish.share.heading')}>
          {share.map((platform) => (
            <ListRow
              key={platform}
              testID={`publish-${platform}`}
              icon={platformIcon(platform)}
              title={t(`platforms.${platform}`)}
              subtitle={shareInfo[platform]}
              subtitleTone="success"
              right={
                <View style={styles.shareActions}>
                  <IconButton
                    plain
                    icon="checkmark-done"
                    tone="textMuted"
                    label={t('publish.share.markPosted')}
                    onPress={() => onMarked(platform)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="share-outline"
                    label={t('publish.share.button')}
                    onPress={() => void onShare(platform)}
                    disabled={!urlFor(platform)}
                  />
                </View>
              }
            />
          ))}
        </List>
        <AppText variant="caption">{t('publish.share.body')}</AppText>
      </View>
      {planning ? (
        <PlanSheet
          needsTime
          title={t('publish.plan.title')}
          subtitle={t('publish.plan.body', { platforms: chosen.map((x) => t(`platforms.${x}`)).join(', ') })}
          saveLabel={t('publish.plan.save')}
          loading={planPosts.isPending}
          failed={isPlanLimit(planPosts.error) ? t('billing.postLimit') : planPosts.isError}
          onClose={() => setPlanning(false)}
          onSave={(day, time) => {
            if (!time) return;
            persistCaption();
            planPosts.mutate(
              {
                projectId: p.id,
                targets: chosen.flatMap((platform) => {
                  const accountId = accountOf(platform)?.id;
                  if (!accountId) return [];
                  return partsFor(platform).map((part) => ({
                    platform,
                    accountId,
                    caption: textFor(platform),
                    ...part,
                  }));
                }),
                caption: text,
                aiGenerated,
                at: toInstant(day, time),
              },
              {
                onSuccess: () => {
                  setPlanning(false);
                  setChoice({});
                },
              },
            );
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center' },
  section: { gap: 12 },
  start: { alignItems: 'flex-start', marginTop: -8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shareActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
