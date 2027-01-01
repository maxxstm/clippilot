import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon, IconTile, type IconName } from '@/components/Icon';
import { StepNumber } from '@/components/StepNumber';
import { CopyButton } from '@/features/ideas/CopyButton';
import type { Shot } from '@/features/ideas/model';
import { layout, transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { hasLiveCamera } from '../camera';
import { MAX_DURATION } from '../timeline';

/** Geräte mit Touch öffnen über den Dateidialog direkt die Kamera. */
const hasCamera = () =>
  Platform.OS !== 'web' || (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches);

/** Clips holen: aus der Galerie oder direkt filmen. Kommt das Projekt aus einer Idee, steht der Drehplan dabei. */
export function AddClips({
  shots,
  hook,
  compact,
  onPick,
  onRecord,
  onScript,
}: {
  shots: Shot[];
  hook?: string;
  compact?: boolean;
  onPick: (camera: boolean) => void;
  onRecord: () => void;
  onScript?: () => void;
}) {
  const { t } = useTranslation();
  const [live] = useState(hasLiveCamera);
  const [camera] = useState(() => !live && hasCamera());
  const choices = (
    <View style={styles.choices}>
      {live ? <Source icon="videocam" label={t('camera.open')} testID="record" onPress={onRecord} /> : null}
      {camera ? <Source icon="videocam" label={t('editor.film')} testID="film" onPress={() => onPick(true)} /> : null}
      <Source icon="images" label={t('editor.gallery')} testID="add-clips" onPress={() => onPick(false)} />
    </View>
  );
  if (compact) return choices;
  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.empty}>
      <View style={styles.intro}>
        <AppText variant="title">{t(shots.length ? 'editor.startIdea' : 'editor.start')}</AppText>
        <AppText variant="muted">{hook ? `„${hook}“` : t('editor.clipsHint', { max: MAX_DURATION })}</AppText>
      </View>
      {choices}
      {shots.length ? (
        <View style={styles.plan}>
          <View style={styles.planHead}>
            <AppText variant="label" style={styles.fill}>
              {t('editor.scenes', { count: shots.length })}
            </AppText>
            {onScript ? (
              <Button
                size="sm"
                variant="ghost"
                icon="document-text-outline"
                label={t('editor.script')}
                onPress={onScript}
                testID="open-script"
              />
            ) : null}
          </View>
          <ShotRows shots={shots} />
        </View>
      ) : null}
    </ScrollView>
  );
}

function Source({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.source,
        transition,
        {
          borderRadius: radius.lg,
          backgroundColor: colors.primaryMuted,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Icon name={icon} size={30} />
      <AppText variant="label" center>
        {label}
      </AppText>
    </Pressable>
  );
}

function ShotRows({ shots }: { shots: Shot[] }) {
  const { t } = useTranslation();
  return shots.map((s, i) => (
    <View key={`${s.shot}-${i}`} style={styles.shot}>
      <StepNumber n={i + 1} />
      <View style={styles.shotText}>
        <AppText variant="label">
          {s.shot}
          {s.durationSeconds ? ` · ${t('ideas.seconds', { count: s.durationSeconds })}` : ''}
        </AppText>
        <AppText variant="muted">{s.description}</AppText>
      </View>
    </View>
  ));
}

/** Skript und Drehplan der Idee, jederzeit im Studio aufklappbar. */
export function ScenePlan({ shots, hook, script }: { shots: Shot[]; hook: string; script: string }) {
  const { t } = useTranslation();
  return (
    <>
      <AppText variant="quote">„{hook}“</AppText>
      <View style={styles.block}>
        <View style={styles.planHead}>
          <AppText variant="label" style={styles.fill}>
            {t('ideas.script')}
          </AppText>
          <CopyButton size="sm" text={script} />
        </View>
        <AppText selectable>{script}</AppText>
      </View>
      {shots.length ? (
        <View style={styles.block}>
          <AppText variant="label">{t('editor.scenes', { count: shots.length })}</AppText>
          <ShotRows shots={shots} />
        </View>
      ) : null}
    </>
  );
}

/** Schmale Zeile über der Zeitleiste: welche Szene der Idee als Nächstes fehlt. */
export function SceneHint({
  shots,
  count,
  onScript,
  onAdd,
}: {
  shots: Shot[];
  count: number;
  onScript: () => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const next = shots[count];
  return (
    <View style={[styles.hint, { backgroundColor: colors.surface, borderRadius: radius.md }]} testID="scene-hint">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('editor.script')}
        testID="open-script"
        onPress={onScript}
        style={styles.hintText}
      >
        <IconTile name="document-text-outline" size={32} />
        <AppText variant="caption" tone="text" numberOfLines={2} style={styles.fill}>
          {next
            ? `${t('editor.nextScene', { n: count + 1, total: shots.length })}: ${next.shot}`
            : t('editor.allScenes')}
        </AppText>
      </Pressable>
      {next ? <Button size="sm" variant="secondary" label={t('editor.addShort')} onPress={onAdd} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  empty: { width: '100%', maxWidth: layout.column, alignSelf: 'center', gap: 24, padding: 12, paddingBottom: 40 },
  intro: { gap: 8 },
  choices: { flexDirection: 'row', gap: 12 },
  source: { flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12 },
  plan: { gap: 14 },
  planHead: { flexDirection: 'row', alignItems: 'center' },
  block: { gap: 10 },
  shot: { flexDirection: 'row', gap: 14 },
  shotText: { flex: 1, gap: 2, paddingTop: 4 },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 6,
    marginHorizontal: 12,
    marginTop: 4,
  },
  hintText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
});
