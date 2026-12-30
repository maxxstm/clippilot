import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { CustomIdeaError, useCreateCustomIdea } from '@/features/ideas/api';
import { KpiTiles } from '@/features/ideas/KpiRow';
import { openReference } from '@/features/ideas/openReference';
import { ReelPlayer } from '@/features/ideas/ReelPlayer';
import { CreatorLink } from '@/features/ideas/ReelViewer';
import { platformIcon } from '@/features/platformIcons';
import { useTopics, useTrends } from '@/features/trends/api';
import type { Topic } from '@/features/trends/model';
import { useTheme } from '@/theme/useTheme';

export default function TopicScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const topics = useTopics();
  if (topics.isPending) return <LoadingState />;
  if (topics.isError) return <ErrorState onRetry={() => void topics.refetch()} />;
  const topic = topics.data.find((x) => x.id === id);
  if (!topic?.reels.length) return <ErrorState message={t('trends.topicGone')} />;
  return <Viewer topic={topic} />;
}

/** Vollbild: die Videos eines Trends nacheinander (D-107). */
function Viewer({ topic }: { topic: Topic }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const trends = useTrends();
  const create = useCreateCustomIdea();
  const total = topic.reels.length;
  const reel = topic.reels[Math.min(index, total - 1)]!;
  // „Idee daraus machen“ gibt es für Reels, die auch als Trend gespeichert sind
  const trendId = trends.data?.find((x) => x.url === reel.url)?.id;
  const limited = create.error instanceof CustomIdeaError && create.error.code === 'limit_reached';
  const step = (by: number) => {
    create.reset();
    setIndex((i) => (i + by + total) % total);
  };
  return (
    <View
      testID="topic-viewer"
      style={[
        styles.screen,
        { backgroundColor: colors.background, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 },
      ]}
    >
      <View style={styles.top}>
        <IconButton
          icon="close"
          label={t('ideas.closeReel')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/trends' as Href))}
        />
        <View style={styles.flex}>
          <View style={styles.title}>
            {topic.hot ? <Icon name="flame" size={18} tone="highlight" /> : null}
            <AppText variant="heading" numberOfLines={1} style={styles.shrink}>
              {topic.title}
            </AppText>
          </View>
          <AppText variant="caption">{t('trends.topicOf', { n: index + 1, total })}</AppText>
        </View>
      </View>
      <View style={[styles.stage, { borderRadius: radius.lg }]}>
        <ReelPlayer reel={reel} key={reel.url} />
      </View>
      <View style={styles.bottom}>
        <View style={styles.pager}>
          <IconButton icon="chevron-back" label={t('trends.prev')} disabled={total < 2} onPress={() => step(-1)} />
          <View style={styles.center}>
            <CreatorLink reel={reel} />
          </View>
          <IconButton icon="chevron-forward" label={t('trends.next')} disabled={total < 2} onPress={() => step(1)} />
        </View>
        <KpiTiles reel={reel} />
        {reel.title ? (
          <AppText variant="muted" numberOfLines={2}>
            {reel.title}
          </AppText>
        ) : null}
        {create.isError ? <Notice tone="danger" text={t(limited ? 'today.customLimit' : 'today.customError')} /> : null}
        {trendId ? (
          <Button
            testID="topic-idea"
            icon="sparkles-outline"
            label={t(create.isPending ? 'trends.creating' : 'trends.makeIdea')}
            loading={create.isPending}
            onPress={() =>
              create.mutate(
                { trendId },
                { onSuccess: (idea) => router.replace({ pathname: '/idea/[id]', params: { id: idea } }) },
              )
            }
          />
        ) : null}
        <Button
          variant="secondary"
          icon={platformIcon(reel.platform)}
          external
          label={t('ideas.openOn', { platform: t(`platforms.${reel.platform as 'instagram'}`) })}
          onPress={() => openReference(reel.url, reel.platform)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  screen: { flex: 1, gap: 12, paddingHorizontal: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stage: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', overflow: 'hidden', backgroundColor: '#000' },
  bottom: { gap: 10, width: '100%', maxWidth: 520, alignSelf: 'center' },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  center: { flex: 1, alignItems: 'center' },
});
