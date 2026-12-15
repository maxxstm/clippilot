import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { useGenerateIdeas, useTodayIdeas } from '@/features/ideas/api';
import { IdeaCard } from '@/features/ideas/IdeaCard';
import { isDemo } from '@/features/ideas/model';
import { useTheme } from '@/theme/useTheme';

export default function TodayScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const ideas = useTodayIdeas();
  const generate = useGenerateIdeas();
  const triedAuto = useRef(false);

  // Noch keine Ideen für heute (z. B. direkt nach dem Onboarding) → einmal automatisch erzeugen.
  useEffect(() => {
    if (ideas.isSuccess && ideas.data.length === 0 && !triedAuto.current) {
      triedAuto.current = true;
      generate.mutate();
    }
  }, [ideas.isSuccess, ideas.data, generate]);

  let content: React.ReactNode;
  if (ideas.isPending || generate.isPending) {
    content = <LoadingState label={generate.isPending ? t('today.generating') : undefined} />;
  } else if (ideas.isError) {
    content = <ErrorState onRetry={() => void ideas.refetch()} />;
  } else if (ideas.data.length === 0) {
    content = (
      <View style={styles.center}>
        <EmptyState
          icon="bulb-outline"
          title={t('today.emptyTitle')}
          body={generate.isError ? t('today.generateError') : t('today.emptyBody')}
        />
        <Button label={t('today.generate')} onPress={() => generate.mutate()} />
      </View>
    );
  } else {
    content = (
      <View style={styles.list}>
        <View style={styles.header}>
          <AppText variant="title">{t('today.title')}</AppText>
          <AppText variant="muted">{t('today.subtitle')}</AppText>
        </View>
        {ideas.data.map((idea) => (
          <IdeaCard key={idea.id} idea={idea} />
        ))}
        {isDemo(ideas.data) ? <AppText variant="muted">{t('today.demoHint')}</AppText> : null}
      </View>
    );
  }

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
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

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, padding: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  center: { flex: 1, justifyContent: 'center', gap: 16 },
  list: { gap: 16 },
  header: { gap: 4 },
});
