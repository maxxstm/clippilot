import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { useTheme } from '@/theme/useTheme';

import type { Idea } from './model';
import { IDEA_STEPS, ideaProgress, type IdeaProject } from './progress';
import { kpiLine, sourceMedia, sourceVideo } from './reel';
import { ReelBackground } from './ReelBackground';
import { ReelEmbed } from './ReelEmbed';

/** Drei Farbwelten für die drei Tagesideen (dunkel, Neon-Kante unten). */
const TINTS: readonly (readonly [string, string])[] = [
  ['#2A1B4D', '#0B0B12'],
  ['#3A1530', '#0B0B12'],
  ['#0E2A33', '#0B0B12'],
];

/** Große Hochkant-Karte im Heute-Tab (Plan: 3 Karten seitlich wischen). */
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
  const accent = [colors.primary, colors.accentPink, colors.accentCyan][index % 3] ?? colors.primary;
  const height = Math.round(width * 1.42);
  // Virales Quell-Video, aus dem die Idee abgeleitet ist (D-047); nur im Web einbettbar
  // Bevorzugt: gespiegeltes Video als Hintergrund (D-049), sonst eingebetteter Player
  const cover =
    idea.cover_video_url || idea.cover_image_url ? { video: idea.cover_video_url, poster: idea.cover_image_url } : null;
  // Ohne Vorlagen-Video: passendes Bild/Loop-Video zur Nische (D-050)
  const media = sourceMedia(idea.idea_references) ?? cover;
  const credit = media === cover ? idea.cover_credit : null;
  const source = !media && Platform.OS === 'web' ? sourceVideo(idea.idea_references) : null;
  const reel = source?.embed ?? null;
  // Kennzahlen der Vorlage auch ohne einbettbares Video zeigen
  const kpiRef = idea.idea_references.find((r) => r.is_source) ?? source?.ref;
  const kpis = kpiRef ? kpiLine(kpiRef) : '';

  return (
    <Pressable
      testID={`idea-card-${idea.position ?? 'custom'}`}
      accessibilityRole="button"
      accessibilityLabel={`${t('ideas.position', { n: index + 1 })}: ${idea.title}. ${t('today.progress', { count: progress.count })}`}
      onPress={() => router.push({ pathname: '/idea/[id]', params: { id: idea.id } })}
      style={({ pressed }) => [
        styles.card,
        {
          width,
          height,
          borderRadius: radius.xl,
          borderColor: dismissed ? colors.border : accent,
          opacity: dismissed ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
    >
      <LinearGradient
        colors={TINTS[index % 3] ?? TINTS[0]!}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.4, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: radius.xl }]}
      />
      {media ? (
        <>
          <ReelBackground video={media.video} poster={media.poster} />
          <LinearGradient
            colors={['rgba(11,11,18,0.55)', 'rgba(11,11,18,0.05)', 'rgba(11,11,18,0.92)']}
            locations={[0, 0.35, 0.8]}
            style={[StyleSheet.absoluteFill, { borderRadius: radius.xl }]}
          />
        </>
      ) : null}
      {reel ? (
        <View
          testID="idea-reel"
          style={[
            styles.reel,
            { height: Math.round(height * 0.55), borderColor: colors.border, borderRadius: radius.lg },
          ]}
        >
          <ReelEmbed src={reel} title={t('today.reelTitle')} />
        </View>
      ) : null}
      <View style={styles.top}>
        <AppText style={[reel ? styles.numberSmall : styles.number, { color: accent }]}>{index + 1}</AppText>
        {idea.best_time ? (
          <View style={[styles.pill, { borderColor: colors.border, backgroundColor: 'rgba(11,11,18,0.6)' }]}>
            <AppText variant="label">⏰ {idea.best_time}</AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.middle}>
        {kpis ? (
          <AppText variant="label" testID="idea-kpis" style={{ color: colors.textMuted }}>
            {kpis}
          </AppText>
        ) : null}
        <AppText variant="title" numberOfLines={reel ? 2 : 4} style={dismissed ? styles.strike : undefined}>
          {idea.title}
        </AppText>
        {reel ? null : (
          <AppText style={styles.hook} numberOfLines={3}>
            „{idea.hook}“
          </AppText>
        )}
      </View>

      <View style={styles.bottom}>
        <AppText variant="muted" numberOfLines={1}>
          {idea.platforms.map((p) => t(`platforms.${p as 'instagram'}`)).join(' · ')}
        </AppText>
        <View style={styles.steps}>
          {IDEA_STEPS.map((s) => (
            <View
              key={s}
              style={[styles.step, { backgroundColor: progress.done[s] ? accent : 'rgba(255,255,255,0.15)' }]}
            />
          ))}
        </View>
        {credit ? (
          <AppText variant="muted" numberOfLines={1} testID="idea-credit" style={styles.credit}>
            {credit}
          </AppText>
        ) : null}
        <AppText variant="label">
          {progress.count === 4
            ? t('ideas.posted')
            : `${t(`ideas.steps.${progress.current}`)} · ${t('today.progress', { count: progress.count })}`}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, padding: 20, overflow: 'hidden', justifyContent: 'space-between' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  number: { fontSize: 56, fontWeight: '900', lineHeight: 60 },
  numberSmall: { fontSize: 28, fontWeight: '900', lineHeight: 32 },
  reel: { overflow: 'hidden', borderWidth: 1, marginBottom: 12, backgroundColor: '#000' },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  middle: { gap: 12 },
  hook: { fontSize: 17, lineHeight: 24, fontStyle: 'italic', opacity: 0.9 },
  strike: { textDecorationLine: 'line-through' },
  credit: { fontSize: 13, opacity: 0.8 },
  bottom: { gap: 10 },
  steps: { flexDirection: 'row', gap: 6 },
  step: { flex: 1, height: 5, borderRadius: 3 },
});
