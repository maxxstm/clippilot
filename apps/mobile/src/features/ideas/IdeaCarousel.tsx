import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanResponder, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useFloatingSpace } from '@/components/FloatingSpace';
import { Icon } from '@/components/Icon';
import { PhoneFrame, phoneScreen } from '@/components/PhoneFrame';
import { PlanActions } from '@/features/plan/PlanActions';
import { parseTime } from '@/features/plan/model';
import { glass, lightFor } from '@/theme/colors';
import { motion, transition, web } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { useIdeaProjects } from './api';
import { useExamplePlatform } from './ExamplePlatform';
import { nextIndex, phoneSize, SHORT_SCREEN, slidePlace, swipeStep } from './carousel';
import { KpiRow } from './KpiRow';
import type { Idea } from './model';
import { ideaProgress, latestProjectByIdea, type IdeaProject } from './progress';
import { embedUrl, kpis, mediaRef, platformRefs, playableRef, sourceMedia, type ExamplePlatform } from './reel';
import { ReelBackground } from './ReelBackground';
import { canPlay, ReelViewer } from './ReelViewer';
import { useEmbedConsent } from './useEmbedConsent';
import { useReelSound } from './useReelText';

const slide = web({
  transitionProperty: 'transform',
  transitionDuration: `${motion.slow}ms`,
  transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
});

/** Abstand zwischen den Reels, sonst schimmert das Nachbar-Reel bei krummer Bildschirmskalierung am Rand durch. */
const SLIDE_GAP = 16;

const openIdea = (id: string) => router.push({ pathname: '/idea/[id]', params: { id } });

/** Was das Reel einer Idee zeigt und woher es stammt. */
function reelOf(idea: Idea, consent: boolean, platform: ExamplePlatform | null) {
  const refs = platformRefs(idea.idea_references, platform);
  // Bevorzugt: vorhandene Kopie (D-049), sonst der Player der Plattform (D-063), ohne Zustimmung das Ersatzbild zur Nische (D-050)
  const cover =
    idea.cover_video_url || idea.cover_image_url ? { video: idea.cover_video_url, poster: idea.cover_image_url } : null;
  const playable = playableRef(refs);
  const player = playable ? embedUrl(playable) : null;
  // Ohne eigene Kopie geht der Player der Plattform dem Ersatzbild vor, sobald er laden darf (D-097)
  const media = sourceMedia(refs) ?? (player && consent ? null : cover);
  const embed = !media && consent ? player : null;
  return {
    media,
    embed,
    cover: media === cover,
    loop: embed ? playable : media === cover ? undefined : mediaRef(refs),
    // Kennzahlen der Vorlage auch ohne einbettbares Video zeigen
    kpiRef: refs.find((r) => r.is_source) ?? playable,
    // Mit Reel zeigt ein Tipp erst das Video, von dort geht es zur Idee (D-064)
    player: playable && canPlay(playable) ? playable : null,
  };
}

/** Die Ideen des Tages: feststehendes iPhone, darin wischen nur die Reels (D-075). */
export function IdeaCarousel({
  ideas,
  active,
  onActive,
  showText,
}: {
  ideas: Idea[];
  active: number;
  onActive: (i: number) => void;
  showText: boolean;
}) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const size = phoneSize({ width: window.width, height: window.height - useFloatingSpace() }, showText);
  const screen = phoneScreen(size);
  const projects = useIdeaProjects(ideas.map((i) => i.id));
  const byIdea = useMemo(() => latestProjectByIdea(projects.data ?? []), [projects.data]);
  const count = ideas.length;
  const current = Math.min(active, count - 1);
  const [previous, setPrevious] = useState(current);
  const [drag, setDrag] = useState(0);
  const [watching, setWatching] = useState(false);
  const [sound, toggleSound] = useReelSound();
  const consent = useEmbedConsent();
  const [blocked, setBlocked] = useState(false);
  const platform = useExamplePlatform();
  // Tabs bleiben im Hintergrund geladen: Ton nur, solange Heute zu sehen und kein Vollbild offen ist
  const focused = useIsFocused();
  const audible = sound && focused && !watching;

  // Im Browser folgt auf ein Wischen noch ein Klick; der darf das Reel nicht öffnen
  const [swiped, setSwiped] = useState(false);

  const idea = ideas[current];
  const pan = useMemo(() => {
    const end = (dx: number) => {
      setSwiped(true);
      const step = swipeStep(dx);
      setDrag(0);
      if (!step) return;
      setPrevious(current);
      onActive(nextIndex(current, step, count));
    };
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: () => {
        setSwiped(false);
        return false;
      },
      // Nur waagerechtes Wischen übernehmen: Tippen und Scrollen bleiben unberührt
      onMoveShouldSetPanResponderCapture: (_, g) =>
        count > 1 && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => setDrag(g.dx),
      onPanResponderRelease: (_, g) => end(g.dx),
      onPanResponderTerminate: () => setDrag(0),
    });
  }, [count, current, onActive]);
  if (!idea) return null;

  const go = (step: 1 | -1) => {
    setPrevious(current);
    onActive(nextIndex(current, step, count));
  };
  const { player, media } = reelOf(idea, consent, platform);

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {count > 1 ? <Arrow back onPress={() => go(-1)} /> : null}
        <PhoneFrame width={size.width} height={size.height} island={t('ideas.position', { n: current + 1 })}>
          <View
            {...pan.panHandlers}
            style={[StyleSheet.absoluteFill, web({ touchAction: 'pan-y', userSelect: 'none' })]}
          >
            {ideas.map((item, i) => {
              const place = slidePlace(i, current, count);
              // Wer von einem Ende ans andere springt, darf dabei nicht durchs Bild fahren
              const jumps = Math.abs(place - slidePlace(i, previous, count)) > 1;
              return (
                <Reel
                  key={item.id}
                  idea={item}
                  index={i}
                  project={byIdea.get(item.id)}
                  screen={screen}
                  shown={place === 0}
                  offset={place * (screen.width + SLIDE_GAP) + drag}
                  animated={!drag && !jumps}
                  sound={audible}
                  tappable={place === 0 && focused && !watching}
                  playing={place === 0 && focused && !watching && !drag}
                  platform={platform}
                  onBlocked={setBlocked}
                  onPress={() => {
                    if (swiped) return;
                    if (reelOf(item, consent, platform).player) setWatching(true);
                    else openIdea(item.id);
                  }}
                />
              );
            })}
          </View>
          {Platform.OS === 'web' && media?.video ? (
            <SoundButton on={sound && !blocked} onPress={() => (sound && blocked ? undefined : toggleSound())} />
          ) : null}
        </PhoneFrame>
        {count > 1 ? <Arrow onPress={() => go(1)} /> : null}
      </View>
      {showText ? <IdeaText idea={idea} project={byIdea.get(idea.id)} platform={platform} /> : null}
      <View style={styles.action}>
        <Button testID="open-idea" label={t('ideas.toIdea')} onPress={() => openIdea(idea.id)} />
      </View>
      {player && watching ? (
        <ReelViewer reel={player} onClose={() => setWatching(false)}>
          <PlanActions source={{ title: idea.title, ideaId: idea.id }} bestTime={parseTime(idea.best_time)} />
          <Button
            testID="reel-idea"
            icon="bulb-outline"
            label={t('ideas.toIdea')}
            onPress={() => {
              setWatching(false);
              openIdea(idea.id);
            }}
          />
        </ReelViewer>
      ) : null}
    </View>
  );
}

function Arrow({ back, onPress }: { back?: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <Pressable
      testID={back ? 'idea-previous' : 'idea-next'}
      accessibilityRole="button"
      accessibilityLabel={t(back ? 'today.previousIdea' : 'today.nextIdea')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.arrow,
        transition,
        {
          borderRadius: radius.pill,
          borderColor: colors.border,
          backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
        },
      ]}
    >
      <Icon name={back ? 'chevron-back' : 'chevron-forward'} size={20} tone="textMuted" />
    </Pressable>
  );
}

/** Ton an oder aus, unten rechts im Bild wie bei Instagram. Solange der Browser Ton sperrt, gibt ihn der Klick frei. */
function SoundButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const { radius } = useTheme();
  return (
    <Pressable
      testID="reel-sound"
      accessibilityRole="switch"
      aria-checked={on}
      accessibilityLabel={t('today.reelSound')}
      onPress={onPress}
      style={styles.sound}
    >
      <View style={[styles.soundIcon, { borderRadius: radius.pill, backgroundColor: glass.onImage }]}>
        <Icon name={on ? 'volume-high' : 'volume-mute'} size={16} />
      </View>
    </Pressable>
  );
}

/** Ein Reel im Rahmen, ohne Text darüber. */
function Reel({
  idea,
  index,
  project,
  screen,
  shown,
  offset,
  animated,
  sound,
  tappable,
  playing,
  platform,
  onBlocked,
  onPress,
}: {
  idea: Idea;
  index: number;
  project: IdeaProject | undefined;
  screen: { width: number; height: number };
  shown: boolean;
  offset: number;
  animated: boolean;
  sound: boolean;
  tappable: boolean;
  playing: boolean;
  platform: ExamplePlatform | null;
  onBlocked: (blocked: boolean) => void;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const consent = useEmbedConsent();
  const { media, embed, player, cover } = reelOf(idea, consent, platform);
  return (
    <Pressable
      testID={`idea-card-${idea.position ?? 'custom'}`}
      accessibilityRole="button"
      accessibilityLabel={`${t('ideas.position', { n: index + 1 })}: ${idea.title}. ${t('today.progress', { count: ideaProgress(idea, project).count })}`}
      accessibilityHint={player ? t('ideas.watchReel') : undefined}
      aria-hidden={!shown}
      focusable={shown}
      onPress={onPress}
      style={[
        StyleSheet.absoluteFill,
        animated && slide,
        { transform: [{ translateX: offset }], opacity: idea.status === 'dismissed' ? 0.5 : 1 },
      ]}
    >
      {/* Nur ohne Bild: hinter einem Reel schimmert der Verlauf sonst an den runden Ecken durch */}
      {media?.poster || embed ? null : (
        <LinearGradient
          colors={lightFor(index + 1).scene}
          locations={[0, 0.55, 1]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.75, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      {media || embed ? (
        <ReelBackground
          video={media?.video ?? null}
          poster={media?.poster ?? null}
          embed={embed}
          frame={screen}
          whole={!cover}
          shown={shown}
          sound={sound}
          onBlocked={onBlocked}
          tappable={tappable}
          playing={playing}
        />
      ) : null}
    </Pressable>
  );
}

/** Titel, erster Satz und Zahlen unter dem iPhone. */
function IdeaText({
  idea,
  project,
  platform,
}: {
  idea: Idea;
  project: IdeaProject | undefined;
  platform: ExamplePlatform | null;
}) {
  const { t } = useTranslation();
  const consent = useEmbedConsent();
  const short = useWindowDimensions().height - useFloatingSpace() < SHORT_SCREEN;
  const { loop, cover, kpiRef } = reelOf(idea, consent, platform);
  const progress = ideaProgress(idea, project);
  const status =
    progress.count === 4
      ? t('ideas.posted')
      : progress.count
        ? `${t(`ideas.steps.${progress.current}`)} · ${t('today.progress', { count: progress.count })}`
        : null;
  const credit = loop?.creator_handle
    ? t(loop.is_source ? 'ideas.loopSource' : 'ideas.loopExample', { creator: loop.creator_handle })
    : cover
      ? idea.cover_credit
      : null;
  return (
    <View style={styles.text} testID="idea-text">
      <AppText
        variant="title"
        center
        numberOfLines={2}
        style={[styles.title, web({ textWrap: 'balance' }), idea.status === 'dismissed' && styles.strike]}
      >
        {idea.title}
      </AppText>
      {short ? null : (
        <AppText variant="muted" center numberOfLines={2}>
          „{idea.hook}“
        </AppText>
      )}
      {kpiRef ? <KpiRow items={kpis(kpiRef)} testID="idea-kpis" /> : null}
      {status ? (
        <AppText variant="caption" tone="highlight" testID="idea-status">
          {status}
        </AppText>
      ) : null}
      {credit ? (
        <AppText variant="caption" numberOfLines={1} testID="idea-credit" style={styles.credit}>
          {credit}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: 16 },
  // Pfeile dürfen bis an den Bildschirmrand, damit das iPhone groß bleibt
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 13, marginHorizontal: -20 },
  arrow: { width: 44, height: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sound: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  text: { width: '100%', maxWidth: 460, alignItems: 'center', gap: 7, paddingHorizontal: 8 },
  title: { fontSize: 22, lineHeight: 27, letterSpacing: -0.3 },
  strike: { textDecorationLine: 'line-through' },
  credit: { fontSize: 12 },
  action: { width: '100%', maxWidth: 220 },
});
