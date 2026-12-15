import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';

import { useSetIdeaStatus } from './api';
import type { Idea, IdeaStatus } from './model';

const STATUS_TONE: Record<IdeaStatus, 'primary' | 'success' | 'muted' | 'neutral'> = {
  new: 'primary',
  accepted: 'success',
  dismissed: 'muted',
  produced: 'success',
};

export function IdeaCard({ idea }: { idea: Idea }) {
  const { t } = useTranslation();
  const setStatus = useSetIdeaStatus();
  const status = idea.status as IdeaStatus;
  const open = () => router.push({ pathname: '/idea/[id]', params: { id: idea.id } });

  return (
    <Card testID={`idea-card-${idea.position}`}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${idea.title}. ${t('ideas.details')}`} onPress={open}>
        <View style={styles.meta}>
          <AppText variant="muted">{t('ideas.position', { n: idea.position })}</AppText>
          <Badge label={t(`ideas.status.${status}`)} tone={STATUS_TONE[status]} />
        </View>
        <AppText variant="heading" style={[styles.title, status === 'dismissed' && styles.dismissed]}>
          {idea.title}
        </AppText>
        <AppText style={styles.hook}>„{idea.hook}“</AppText>
        <AppText variant="muted">
          {[
            idea.platforms.map((p) => t(`platforms.${p as 'instagram'}`)).join(' · '),
            idea.best_time ? t('ideas.bestTime', { time: idea.best_time }) : null,
          ]
            .filter(Boolean)
            .join('  ·  ')}
        </AppText>
      </Pressable>
      <View style={styles.actions}>
        {status === 'new' ? (
          <>
            <View style={styles.flex}>
              <Button label={t('ideas.accept')} onPress={() => setStatus.mutate({ id: idea.id, status: 'accepted' })} />
            </View>
            <View style={styles.flex}>
              <Button
                variant="ghost"
                label={t('ideas.dismiss')}
                onPress={() => setStatus.mutate({ id: idea.id, status: 'dismissed' })}
              />
            </View>
          </>
        ) : (
          <View style={styles.flex}>
            <Button variant="secondary" label={t('ideas.details')} onPress={open} />
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  title: { marginBottom: 6 },
  dismissed: { textDecorationLine: 'line-through' },
  hook: { fontStyle: 'italic', marginBottom: 6 },
  actions: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
});
