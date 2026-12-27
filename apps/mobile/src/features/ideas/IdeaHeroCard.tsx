import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Glass } from '@/components/Glass';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/Button';
import { StepProgress } from '@/components/Progress';
import { Viewfinder } from '@/components/Viewfinder';
import { PlanActions } from '@/features/plan/PlanActions';
import { parseTime } from '@/features/plan/model';
import { lightFor } from '@/theme/colors';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { KpiRow } from './KpiRow';
import type { Idea } from './model';
import { ideaProgress, type IdeaProject } from './progress';
import { embedUrl, kpis, mediaRef, playableRef, sourceMedia } from './reel';
import { ReelBackground } from './ReelBackground';
import { canPlay, ReelHint, ReelViewer } from './ReelViewer';

/** Seitenverhältnis der Karten im Heute-Tab. */
export const CARD_RATIO = 1.42;

/** Große Hochkant-Karte im Heute-Tab: Blick durch den Sucher, jede Idee in ihrem Licht. */
export function IdeaHeroCard({
  idea,
  index,
  project,
  width,
}: {
  idea: Idea;
  index: number;
  project: IdeaProject | undefined;
  width: number;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const progress = ideaProgress(idea, project);
  const dismissed = idea.status === 'dismissed';
  const light = lightFor(index + 1);
  const height = Math.round(width * CARD_RATIO);
  // Bevorzugt: gespiegeltes Vorlagen-Video (D-049), sonst Bild/Loop zur Nische (D-050), sonst das Bild aus dem Player der Plattform (D-063)
  const cover =
    idea.cover_video_url || idea.cover_image_url ? { video: idea.cover_video_url, poster: idea.cover_image_url } : null;
  const media = sourceMedia(idea.idea_references) ?? cover;
  const playable = playableRef(idea.idea_references);
  const embed = !media && playable ? embedUrl(playable) : null;
  const loop = embed ? playable : media === cover ? undefined : mediaRef(idea.idea_references);
  const credit = loop?.creator_handle
    ? t(loop.is_source ? 'ideas.loopSource' : 'ideas.loopExample', { creator: loop.creator_handle })
    : media === cover
      ? idea.cover_credit
      : null;
  // Kennzahlen der Vorlage auch ohne einbettbares Video zeigen
  const kpiRef = idea.idea_references.find((r) => r.is_source) ?? playable;
  // Mit Reel zeigt ein Tipp erst das Video, von dort geht es zur Idee (D-064)
  const reel = playable && canPlay(playable) ? playable : null;
  const [watching, setWatching] = useState(false);
  const openIdea = () => {
    setWatching(false);
    router.push({ pathname: '/idea/[id]', params: { id: idea.id } });
  };
  const status =
    progress.count === 4
      ? t('ideas.posted')
      : `${t(`ideas.steps.${progress.current}`)} · ${t('today.progress', { count: progress.count })}`;

  return (
    <View style={{ width, height }}>
      <Pressable
        testID={`idea-card-${idea.position ?? 'custom'}`}
        accessibilityRole="button"
        accessibilityLabel={`${t('ideas.position', { n: index + 1 })}: ${idea.title}. ${t('today.progress', { count: progress.count })}`}
        accessibilityHint={reel ? t('ideas.watchReel') : undefined}
        onPress={reel ? () => setWatching(true) : openIdea}
        style={({ pressed }) => [
          styles.card,
          transition,
          {
            width,
            height,
            borderRadius: radius.xl,
            backgroundColor: colors.surface,
            opacity: dismissed ? 0.5 : 1,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          },
        ]}
      >
        <LinearGradient
          colors={light.scene}
          locations={[0, 0.55, 1]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.75, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {media || embed ? (
          <>
            <ReelBackground video={media?.video ?? null} poster={media?.poster ?? null} embed={embed} />
            <LinearGradient
              colors={[
                'rgba(7,7,8,0.72)',
                'rgba(7,7,8,0.14)',
                'rgba(7,7,8,0.2)',
                'rgba(7,7,8,0.74)',
                'rgba(7,7,8,0.95)',
              ]}
              locations={[0, 0.22, 0.32, 0.55, 1]}
              style={StyleSheet.absoluteFill}
            />
          </>
        ) : null}
        <Viewfinder
          color={light.accent}
          size={20}
          stroke={2}
          round={8}
          style={[StyleSheet.absoluteFill, styles.finder]}
        />
        <View style={styles.content}>
          <View style={styles.head}>
            <View style={styles.top}>
              <AppText variant="label" style={{ color: media || embed ? colors.text : light.accent }}>
                {t('ideas.position', { n: index + 1 })}
              </AppText>
              {idea.best_time ? (
                <Glass onImage style={[styles.time, { borderRadius: radius.pill }]}>
                  <Icon name="time-outline" size={15} />
                  <AppText variant="caption" tone="text">
                    {idea.best_time}
                  </AppText>
                </Glass>
              ) : null}
            </View>
            {reel ? <ReelHint /> : null}
          </View>
          <View style={styles.bottom}>
            {kpiRef ? <KpiRow items={kpis(kpiRef)} testID="idea-kpis" /> : null}
            <AppText
              variant="title"
              numberOfLines={4}
              style={[(media || embed) && styles.onMedia, dismissed && styles.strike]}
            >
              {idea.title}
            </AppText>
            <AppText numberOfLines={3} style={styles.hook}>
              „{idea.hook}“
            </AppText>
            <View style={styles.progress}>
              <StepProgress index={progress.count - 1} total={4} color={light.accent} />
              <AppText variant="caption" tone="text">
                {status}
              </AppText>
            </View>
            {credit ? (
              <AppText variant="caption" numberOfLines={1} testID="idea-credit" style={styles.credit}>
                {credit}
              </AppText>
            ) : null}
          </View>
        </View>
      </Pressable>
      {reel && watching ? (
        <ReelViewer reel={reel} onClose={() => setWatching(false)}>
          <PlanActions source={{ title: idea.title, ideaId: idea.id }} bestTime={parseTime(idea.best_time)} />
          <Button testID="reel-idea" icon="bulb-outline" label={t('ideas.toIdea')} onPress={openIdea} />
        </ReelViewer>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', boxShadow: '0 24px 48px -24px rgba(0, 0, 0, 0.8)' },
  finder: { margin: 14 },
  content: { flex: 1, padding: 28, justifyContent: 'space-between' },
  head: { gap: 14 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6 },
  bottom: { gap: 10 },
  hook: { opacity: 0.92 },
  // Helle Motive: Schrift bleibt auch über weißen Stellen lesbar
  onMedia: { textShadowColor: 'rgba(7, 7, 8, 0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 14 },
  strike: { textDecorationLine: 'line-through' },
  progress: { gap: 9, marginTop: 8 },
  credit: { fontSize: 12 },
});
