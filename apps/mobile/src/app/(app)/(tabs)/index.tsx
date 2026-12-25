import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Skeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import {
  CustomIdeaError,
  useFirstIdeaIntro,
  useCreateCustomIdea,
  useGenerateIdeas,
  useIdeaProjects,
  usePostingStats,
  useTodayIdeas,
} from '@/features/ideas/api';
import { FirstIdea } from '@/features/ideas/FirstIdea';
import { IdeaHeroCard } from '@/features/ideas/IdeaHeroCard';
import { isDemo, type Idea } from '@/features/ideas/model';
import { ideaProgress, latestProjectByIdea } from '@/features/ideas/progress';
import { DemoToggle } from '@/features/demo/DemoToggle';
import { useActiveBrand } from '@/features/profile/brands';
import { useSocialAccounts } from '@/features/settings/api';
import { useTheme } from '@/theme/useTheme';

const GAP = 14;

/** Breite einer Ideen-Karte: 80 % des Bildschirms, höchstens 340 px. */
function cardWidthFor(screen: number) {
  return Math.min(Math.round(Math.min(screen, 640) * 0.8), 340);
}

export default function TodayScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const cardSkeletonWidth = cardWidthFor(screenWidth);
  const ideas = useTodayIdeas();
  const generate = useGenerateIdeas();
  const triedAuto = useRef(false);
  const activeBrand = useActiveBrand();
  const [showFirst, hideFirst] = useFirstIdeaIntro();

  const daily = useMemo(() => (ideas.data ?? []).filter((i) => i.source === 'daily'), [ideas.data]);
  const custom = useMemo(() => (ideas.data ?? []).filter((i) => i.source === 'custom'), [ideas.data]);

  // Noch keine Tagesideen (z. B. direkt nach dem Onboarding) → einmal automatisch erzeugen.
  useEffect(() => {
    if (ideas.isSuccess && daily.length === 0 && !triedAuto.current && !activeBrand.brand?.is_demo) {
      triedAuto.current = true;
      generate.mutate({});
    }
  }, [ideas.isSuccess, daily.length, generate, activeBrand.brand?.is_demo]);

  let content: React.ReactNode;
  if (!activeBrand.isPending && !activeBrand.brand) {
    // Keine Nische (z. B. alle gelöscht): leer starten, Nische anlegen oder Demo ansehen
    content = (
      <View style={styles.list}>
        <View style={styles.headRow}>
          <AppText variant="display" style={{ flex: 1 }}>
            {t('tabs.today')}
          </AppText>
          <DemoToggle />
        </View>
        <View style={styles.center} testID="no-niche">
          <EmptyState icon="sparkles-outline" title={t('today.noNicheTitle')} body={t('today.noNicheBody')} />
          <Button label={t('brands.add')} onPress={() => router.push('/brand-new')} />
        </View>
      </View>
    );
  } else if (ideas.isPending || generate.isPending) {
    const label = generate.isPending ? t('today.generating') : t('common.loading');
    content = (
      <View style={styles.list} accessibilityRole="progressbar" accessibilityLabel={label}>
        <Header />
        <View style={styles.skeletonRow}>
          <Skeleton width={cardSkeletonWidth} height={Math.round(cardSkeletonWidth * 1.42)} radius={28} />
          <Skeleton width={40} height={Math.round(cardSkeletonWidth * 1.42)} radius={28} />
        </View>
        <AppText variant="muted" style={styles.loadingText}>
          {label}
        </AppText>
      </View>
    );
  } else if (ideas.isError) {
    content = <ErrorState onRetry={() => void ideas.refetch()} />;
  } else if (showFirst && daily[0] && !activeBrand.brand?.is_demo) {
    content = <FirstIdea idea={daily[0]} total={daily.length} onDone={hideFirst} />;
  } else {
    content = (
      <View style={styles.list}>
        <Header />
        {daily.length ? (
          <Carousel ideas={daily} />
        ) : (
          <View style={styles.center}>
            <EmptyState
              icon="bulb-outline"
              title={t('today.emptyTitle')}
              body={generate.isError ? t('today.generateError') : t('today.emptyBody')}
            />
            <Button label={t('today.generate')} onPress={() => generate.mutate({})} />
          </View>
        )}
        {isDemo(daily) && !activeBrand.brand?.is_demo ? (
          <View style={{ gap: 8 }}>
            <AppText variant="muted">{t('today.demoHint')}</AppText>
            <Button
              size="sm"
              variant="secondary"
              label={t('today.replaceDemo')}
              onPress={() => generate.mutate({ replaceDemo: true })}
            />
          </View>
        ) : isDemo(daily) ? (
          <AppText variant="muted">{t('today.demoHint')}</AppText>
        ) : null}
        <InstagramBanner />
        <CustomIdeas ideas={custom} />
      </View>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={ideas.isRefetching}
            onRefresh={() => void ideas.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {content}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Marke, Streak und Wochenziel. */
function Header() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const { brand } = useActiveBrand();
  const stats = usePostingStats();
  const goal = brand?.posting_frequency_per_week ?? 3;
  const done = stats.data?.thisWeek ?? 0;
  const streak = stats.data?.streak ?? 0;
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.headRow}>
        <View style={{ gap: 2, flex: 1 }}>
          <AppText variant="eyebrow">{t('today.greeting', { brand: brand?.name ?? '' })}</AppText>
          <AppText variant="display">{t('tabs.today')}</AppText>
        </View>
        <DemoToggle />
      </View>
      <View style={styles.stats} testID="today-stats">
        <View
          style={[
            styles.stat,
            { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
          ]}
        >
          <View style={[styles.statIcon, { backgroundColor: `${colors.accentPink}22` }]}>
            <Ionicons name="flame" size={18} color={colors.accentPink} accessible={false} />
          </View>
          <AppText variant="label" style={styles.statText}>
            {streak > 0 ? t('today.streak', { count: streak }) : t('today.streakZero')}
          </AppText>
        </View>
        <View
          style={[
            styles.stat,
            { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
          ]}
          accessibilityLabel={done >= goal ? t('today.weekDone') : t('today.week', { done, goal })}
        >
          <View style={[styles.statIcon, { backgroundColor: `${colors.accentCyan}22` }]}>
            <Ionicons name="calendar" size={18} color={colors.accentCyan} accessible={false} />
          </View>
          <View style={styles.statText}>
            <AppText variant="label">{done >= goal ? t('today.weekDone') : t('today.week', { done, goal })}</AppText>
            <View style={styles.weekBar}>
              {Array.from({ length: Math.min(goal, 14) }, (_, i) => (
                <View
                  key={i}
                  style={[styles.weekDot, { backgroundColor: i < done ? colors.accentCyan : colors.border }]}
                />
              ))}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

/** 3 große Karten zum seitlichen Wischen, darunter Punkte. */
function Carousel({ ideas }: { ideas: Idea[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const cardWidth = cardWidthFor(screen);
  const [active, setActive] = useState(0);
  const projects = useIdeaProjects(ideas.map((i) => i.id));
  const byIdea = useMemo(() => latestProjectByIdea(projects.data ?? []), [projects.data]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / (cardWidth + GAP));
    if (i !== active) setActive(Math.max(0, Math.min(ideas.length - 1, i)));
  };

  return (
    <View style={{ gap: 10 }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + GAP}
        decelerationRate="fast"
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={{ gap: GAP, paddingRight: 16 }}
        style={styles.carousel}
        accessibilityHint={t('today.swipeHint')}
      >
        {ideas.map((idea, i) => (
          <IdeaHeroCard key={idea.id} idea={idea} index={i} project={byIdea.get(idea.id)} width={cardWidth} />
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {ideas.map((idea, i) => {
          const p = ideaProgress(idea, byIdea.get(idea.id));
          return (
            <View
              key={idea.id}
              style={[
                styles.dot,
                {
                  width: i === active ? 22 : 8,
                  backgroundColor: p.count === 4 ? colors.success : i === active ? colors.primary : colors.border,
                },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

function InstagramBanner() {
  const { t } = useTranslation();
  const accounts = useSocialAccounts();
  const connected = accounts.data?.some((a) => a.platform === 'instagram' && a.status === 'connected');
  if (accounts.isPending || connected) return null;
  return (
    <Card testID="ig-style-banner">
      <AppText variant="label">{t('today.igBannerTitle')}</AppText>
      <AppText variant="muted">{t('today.igBannerBody')}</AppText>
      <Button
        size="sm"
        variant="secondary"
        label={t('today.igBannerAction')}
        onPress={() => router.push('/connections')}
      />
    </Card>
  );
}

function CustomIdeas({ ideas }: { ideas: Idea[] }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [topic, setTopic] = useState('');
  const create = useCreateCustomIdea();
  const error =
    create.error instanceof CustomIdeaError
      ? create.error.code === 'limit_reached'
        ? t('today.customLimit')
        : t('today.customError')
      : create.isError
        ? t('today.customError')
        : undefined;

  return (
    <View style={{ gap: 12 }}>
      <Card>
        <AppText variant="heading">{t('today.customTitle')}</AppText>
        <AppText variant="muted">{t('today.customBody')}</AppText>
        <TextField
          label={t('today.customTitle')}
          placeholder={t('today.customPlaceholder')}
          value={topic}
          onChangeText={setTopic}
          maxLength={500}
          error={error}
        />
        <Button
          label={create.isPending ? t('today.customCreating') : t('today.customCreate')}
          loading={create.isPending}
          disabled={topic.trim().length < 3}
          onPress={() =>
            create.mutate(topic.trim(), {
              onSuccess: (id) => {
                setTopic('');
                router.push({ pathname: '/idea/[id]', params: { id } });
              },
            })
          }
        />
      </Card>
      {ideas.length ? (
        <View style={{ gap: 8 }}>
          <AppText variant="label">{t('today.customList')}</AppText>
          {ideas.map((idea) => (
            <Pressable
              key={idea.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/idea/[id]', params: { id: idea.id } })}
              style={[
                styles.customRow,
                { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.md },
              ]}
            >
              <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                {idea.title}
              </AppText>
              <AppText variant="muted">›</AppText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scroll: { flexGrow: 1, padding: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  center: { justifyContent: 'center', gap: 16, paddingVertical: 24 },
  list: { gap: 20 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderWidth: 1, padding: 12, gap: 10, flexDirection: 'row', alignItems: 'center' },
  statIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statText: { flex: 1, gap: 6 },
  weekBar: { flexDirection: 'row', gap: 4, flexWrap: 'wrap', alignItems: 'center' },
  weekDot: { width: 8, height: 8, borderRadius: 4 },
  skeletonRow: { flexDirection: 'row', gap: 12, overflow: 'hidden' },
  loadingText: { textAlign: 'center' },
  carousel: { marginRight: -16, overflow: 'visible' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { height: 8, borderRadius: 4 },
  customRow: { borderWidth: 1, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
