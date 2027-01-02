import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Appear } from '@/components/Appear';
import { Icon } from '@/components/Icon';
import { isDemoOn } from '@/features/demo/state';
import { ReelBackground } from '@/features/ideas/ReelBackground';
import { BASE_PATH } from '@/lib/basePath';
import { glass, lightFor, primaryGradient } from '@/theme/colors';
import { fonts, motion, transition } from '@/theme/tokens';
import { useReducedMotion } from '@/theme/useReducedMotion';
import { useTheme } from '@/theme/useTheme';

import type { Topic } from './model';

/** Eigene 3D-Loops (D-062) als Bühne der Top 3: Bewegung, ohne fremde Videos zu kopieren (D-097). */
const LOOPS = ['studio', 'cut', 'post'] as const;
/** Abdunklung je Platz: oben Magenta, unten fast schwarz, damit die Schrift lesbar bleibt */
const SHADES = [
  ['rgba(229,0,125,0.62)', 'rgba(74,6,43,0.55)', 'rgba(7,7,8,0.95)'],
  ['rgba(168,0,92,0.62)', 'rgba(40,4,24,0.7)', 'rgba(7,7,8,0.95)'],
  ['rgba(74,10,46,0.68)', 'rgba(29,29,32,0.72)', 'rgba(7,7,8,0.95)'],
] as const;

/** Ein gebündelter Trend (D-109): Die Top 3 als Poster, alle weiteren als schlanke Zeile. */
export function TopicTile({ topic, max, index }: { topic: Topic; max: number; index: number }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const top = topic.rank <= 3;
  const lead = topic.rank === 1;
  const videos = t('trends.topicVideos', { count: topic.reels.length });
  /** In der Demo echte Aufnahmen statt der gezeichneten Loops (D-147) */
  const demo = isDemoOn() ? topic.reels[0] : undefined;
  const label = [
    top ? `#${topic.rank}` : null,
    topic.title,
    topic.hot ? t('trends.hot') : null,
    t('trends.topicPosts', { count: topic.posts }),
    videos,
  ]
    .filter(Boolean)
    .join(', ');
  /** Anteil am stärksten Trend, als Balken */
  const heat = (
    <View aria-hidden style={[styles.track, { borderRadius: radius.pill }]}>
      <LinearGradient
        colors={primaryGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.bar, { borderRadius: radius.pill, width: `${Math.round((topic.posts / max) * 100)}%` }]}
      />
    </View>
  );
  const posts = (
    <View style={styles.count}>
      <AppText style={lead ? styles.bigNumber : styles.number}>{topic.posts}</AppText>
      <AppText variant="caption" tone="text">
        {t('trends.topicPostsWord', { count: topic.posts })}
      </AppText>
    </View>
  );
  return (
    <Appear delay={index * 70} style={top && !lead ? styles.half : styles.full}>
      <Pressable
        testID={`topic-${topic.rank}`}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => router.push({ pathname: '/trends/topic/[id]', params: { id: topic.id } } as unknown as Href)}
        style={({ pressed }) => [
          styles.tile,
          transition,
          {
            borderRadius: top ? radius.xl : radius.lg,
            backgroundColor: colors.surface,
            transform: [{ scale: pressed ? 0.97 : 1 }],
          },
          lead ? [styles.lead, styles.glow] : top ? styles.podium : null,
        ]}
      >
        {top ? (
          <>
            <LinearGradient colors={lightFor(topic.rank).scene} style={StyleSheet.absoluteFill} />
            {Platform.OS === 'web' ? (
              <ReelBackground
                video={demo?.video_url ?? `${BASE_PATH}/loops/${LOOPS[topic.rank - 1]}.mp4`}
                poster={demo?.thumbnail_url ?? `${BASE_PATH}/loops/${LOOPS[topic.rank - 1]}.jpg`}
              />
            ) : null}
            <LinearGradient colors={SHADES[topic.rank - 1]!} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
            <View style={styles.head}>
              <AppText style={lead ? styles.bigRank : styles.rank}>#{topic.rank}</AppText>
              <View style={styles.flex} />
              {topic.hot ? <HotChip label={lead ? t('trends.hotShort') : null} /> : null}
            </View>
            <View style={styles.body}>
              <AppText style={lead ? styles.leadTitle : styles.title} numberOfLines={4}>
                {topic.title}
              </AppText>
              {lead && topic.summary ? (
                <AppText variant="muted" tone="text" numberOfLines={3}>
                  {topic.summary}
                </AppText>
              ) : null}
              {heat}
              <View style={styles.foot}>
                {posts}
                <View
                  style={[
                    styles.play,
                    { borderRadius: radius.pill, backgroundColor: lead ? colors.field : glass.onImage },
                  ]}
                >
                  <Icon name="play" size={16} tone={lead ? 'onField' : 'onPrimary'} />
                  {lead ? (
                    <AppText variant="label" tone="onField">
                      {videos}
                    </AppText>
                  ) : null}
                </View>
              </View>
            </View>
          </>
        ) : (
          <View style={styles.row}>
            <View style={[styles.thumb, { borderRadius: radius.md, backgroundColor: colors.primaryMuted }]}>
              <Icon name={topic.hot ? 'flame' : 'play'} size={20} tone="onPrimary" />
            </View>
            <View style={styles.rowText}>
              <AppText variant="label" numberOfLines={2}>
                {topic.title}
              </AppText>
              {heat}
              <AppText variant="caption">
                {t('trends.topicPosts', { count: topic.posts })} · {videos}
              </AppText>
            </View>
            <Icon name="chevron-forward" size={18} tone="textMuted" />
          </View>
        )}
      </Pressable>
    </Appear>
  );
}

/** Flamme, die leicht pulsiert; bei „Bewegung reduzieren“ steht sie still. */
function HotChip({ label }: { label: string | null }) {
  const { colors, radius } = useTheme();
  const reduced = useReducedMotion();
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const step = (toValue: number) =>
      Animated.timing(pulse, {
        toValue,
        duration: motion.slow * 2,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: Platform.OS !== 'web',
      });
    const run = Animated.loop(Animated.sequence([step(1), step(0)]));
    run.start();
    return () => run.stop();
  }, [reduced, pulse]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] });
  return (
    <View style={[styles.chip, { borderRadius: radius.pill, backgroundColor: colors.primary }]}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <Icon name="flame" size={18} tone="onPrimary" />
      </Animated.View>
      {label ? (
        <AppText variant="caption" tone="onPrimary">
          {label}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { width: '100%' },
  half: { flexBasis: '45%', flexGrow: 1, minWidth: 0 },
  tile: { overflow: 'hidden' },
  lead: { minHeight: 330, justifyContent: 'space-between' },
  podium: { minHeight: 270, flexGrow: 1, justifyContent: 'space-between' },
  glow: { boxShadow: '0 10px 36px rgba(229, 0, 125, 0.35)' },
  head: { flexDirection: 'row', alignItems: 'flex-start', padding: 14 },
  body: { padding: 14, gap: 10 },
  flex: { flex: 1 },
  bigRank: { fontFamily: fonts.displayBold, fontSize: 76, lineHeight: 76, letterSpacing: -3 },
  rank: { fontFamily: fonts.displayBold, fontSize: 46, lineHeight: 48, letterSpacing: -2 },
  leadTitle: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6 },
  title: { fontFamily: fonts.displayBold, fontSize: 19, lineHeight: 23, letterSpacing: -0.3 },
  bigNumber: { fontFamily: fonts.displayBold, fontSize: 34, lineHeight: 36 },
  number: { fontFamily: fonts.displayBold, fontSize: 24, lineHeight: 28 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  count: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6, flexShrink: 1 },
  play: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, minWidth: 40, paddingHorizontal: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7 },
  track: { height: 6, backgroundColor: 'rgba(255, 255, 255, 0.16)', overflow: 'hidden' },
  bar: { height: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  thumb: { width: 48, height: 64, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 6 },
});
