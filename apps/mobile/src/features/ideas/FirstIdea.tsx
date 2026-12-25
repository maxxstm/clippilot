import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useTheme } from '@/theme/useTheme';

import { isDemo, parseShotList, type Idea } from './model';

/** Direkt nach dem Setup: die erste fertige Idee groß, bevor der normale Heute-Tab erscheint (D-054). */
export function FirstIdea({ idea, total, onDone }: { idea: Idea; total: number; onDone: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const shots = parseShotList(idea.shot_list).length;
  const parts = [
    { icon: 'document-text-outline', title: t('firstIdea.script'), body: t('firstIdea.scriptBody') },
    { icon: 'videocam-outline', title: t('firstIdea.shots'), body: t('firstIdea.shotsBody', { count: shots }) },
    { icon: 'chatbox-outline', title: t('firstIdea.caption'), body: t('firstIdea.captionBody') },
  ] as const;
  return (
    <View style={styles.root} testID="first-idea">
      <AppText variant="eyebrow">{t('firstIdea.eyebrow')}</AppText>
      <AppText variant="title">{t('firstIdea.title')}</AppText>
      <View style={[styles.card, { borderRadius: radius.lg }]}>
        <LinearGradient
          colors={['#3B2A78', '#6B2752']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <AppText variant="heading" style={styles.onCard}>
          {idea.title}
        </AppText>
        <AppText style={styles.onCard}>„{idea.hook}“</AppText>
      </View>
      {parts.map((p) => (
        <View key={p.icon} style={[styles.part, { borderColor: colors.border }]}>
          <Ionicons name={p.icon} size={22} color={colors.primary} accessible={false} />
          <View style={{ flex: 1 }}>
            <AppText variant="label">{p.title}</AppText>
            <AppText variant="muted">{p.body}</AppText>
          </View>
          <Ionicons name="checkmark" size={20} color={colors.success} accessible={false} />
        </View>
      ))}
      {isDemo([idea]) ? <AppText variant="muted">{t('today.demoHint')}</AppText> : null}
      <Button
        label={t('firstIdea.open')}
        onPress={() => {
          onDone();
          router.push({ pathname: '/idea/[id]', params: { id: idea.id } });
        }}
      />
      <Button variant="ghost" label={t('firstIdea.all', { count: total })} onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 14, padding: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { padding: 20, gap: 12, overflow: 'hidden' },
  onCard: { color: '#FFFFFF' },
  part: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, borderBottomWidth: 1 },
});
