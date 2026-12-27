import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { List, ListRow } from '@/components/List';
import { Viewfinder } from '@/components/Viewfinder';
import { lightFor } from '@/theme/colors';
import { useTheme } from '@/theme/useTheme';

import { isAiBusy, isDemo, parseShotList, type Idea } from './model';

/** Direkt nach dem Setup: die erste fertige Idee groß, bevor der normale Heute-Tab erscheint (D-054). */
export function FirstIdea({ idea, total, onDone }: { idea: Idea; total: number; onDone: () => void }) {
  const { t } = useTranslation();
  const { radius } = useTheme();
  const light = lightFor(1);
  const shots = parseShotList(idea.shot_list).length;
  const parts = [
    { icon: 'document-text-outline', title: t('firstIdea.script'), body: t('firstIdea.scriptBody') },
    { icon: 'videocam-outline', title: t('firstIdea.shots'), body: t('firstIdea.shotsBody', { count: shots }) },
    { icon: 'chatbox-ellipses-outline', title: t('firstIdea.caption'), body: t('firstIdea.captionBody') },
  ] as const;
  return (
    <View style={styles.root} testID="first-idea">
      <AppText variant="display">{t('firstIdea.title')}</AppText>
      <Appear>
        <View style={[styles.card, { borderRadius: radius.xl }]}>
          <LinearGradient
            colors={light.scene}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Viewfinder
            color={light.accent}
            size={20}
            stroke={2}
            round={8}
            style={[StyleSheet.absoluteFill, styles.finder]}
          />
          <AppText variant="title">{idea.title}</AppText>
          <AppText variant="quote">„{idea.hook}“</AppText>
        </View>
      </Appear>
      <Appear delay={120}>
        <List>
          {parts.map((p) => (
            <ListRow
              key={p.icon}
              icon={p.icon}
              title={p.title}
              subtitle={p.body}
              right={<Icon name="checkmark-circle" size={22} tone="success" />}
            />
          ))}
        </List>
      </Appear>
      {isDemo([idea]) ? (
        <AppText variant="muted">{t(isAiBusy([idea]) ? 'today.busyHint' : 'today.demoHint')}</AppText>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={t('firstIdea.open')}
          onPress={() => {
            onDone();
            router.push({ pathname: '/idea/[id]', params: { id: idea.id } });
          }}
        />
        <Button variant="ghost" label={t('firstIdea.all', { count: total })} onPress={onDone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 22, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { padding: 30, paddingVertical: 36, gap: 14, overflow: 'hidden' },
  finder: { margin: 14 },
  actions: { gap: 4 },
});
