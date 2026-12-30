import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import type { Topic } from './model';

/** Ein gebündelter Trend: Platz, Flamme bei viel Betrieb, worum es geht (D-107). */
export function TopicTile({ topic }: { topic: Topic }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const top = topic.rank <= 3;
  const counts = `${t('trends.topicPosts', { count: topic.posts })} · ${t('trends.topicVideos', { count: topic.reels.length })}`;
  return (
    <Pressable
      testID={`topic-${topic.rank}`}
      accessibilityRole="button"
      accessibilityLabel={[top ? `#${topic.rank}` : null, topic.title, topic.hot ? t('trends.hot') : null, counts]
        .filter(Boolean)
        .join(', ')}
      onPress={() => router.push({ pathname: '/trends/topic/[id]', params: { id: topic.id } } as unknown as Href)}
      style={({ pressed }) => [
        styles.tile,
        transition,
        {
          borderRadius: radius.lg,
          backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
          borderColor: top ? colors.primary : 'transparent',
        },
      ]}
    >
      <View style={styles.head}>
        {top ? (
          <AppText variant="heading" tone="highlight">
            #{topic.rank}
          </AppText>
        ) : null}
        <AppText variant="heading" style={styles.flex}>
          {topic.title}
        </AppText>
        {topic.hot ? <Icon name="flame" size={22} tone="highlight" /> : null}
      </View>
      {topic.summary ? <AppText variant="muted">{topic.summary}</AppText> : null}
      <View style={styles.head}>
        <AppText variant="caption" style={styles.flex}>
          {counts}
        </AppText>
        <Icon name="chevron-forward" size={18} tone="textMuted" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { padding: 16, gap: 8, borderWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
});
