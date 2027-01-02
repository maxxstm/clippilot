import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChipGroup } from '@/components/ChipGroup';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useCreateProject, useSaveProject } from '@/features/editor/api';
import { pickFiles } from '@/features/editor/fileStore';
import { TRACKS, type TrackName } from '@/features/editor/music';
import { RenderError } from '@/features/editor/renderEngine';
import { buildFilm } from '@/features/productFilm/create';
import { MAX_SCREENS } from '@/features/productFilm/plan';
import { useTheme } from '@/theme/useTheme';

type Shot = { file: File; url: string; line: string };

/** Produktfilm aus Screenshots (D-144). Das Ergebnis öffnet sich im Studio und lässt sich dort weiter schneiden. */
export default function ProductFilmScreen() {
  const { t } = useTranslation();
  const { radius } = useTheme();
  const createProject = useCreateProject();
  const saveProject = useSaveProject();
  const [name, setName] = useState('');
  const [cta, setCta] = useState('');
  const [shots, setShots] = useState<Shot[]>([]);
  const [track, setTrack] = useState<TrackName>('drive');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<'unsupported' | 'failed' | null>(null);
  const busy = progress !== null;

  const add = async () => {
    const files = await pickFiles('image');
    setShots((old) =>
      [...old, ...files.map((file) => ({ file, url: URL.createObjectURL(file), line: '' }))].slice(0, MAX_SCREENS),
    );
  };

  const create = async () => {
    setError(null);
    setProgress(0);
    try {
      const id = await createProject.mutateAsync(undefined);
      const timeline = await buildFilm(
        id,
        { name: name.trim(), cta: cta.trim(), shots, track },
        {
          track: t(`editor.tracks.${track}`),
          clip: t('film.clip'),
          sounds: {
            whoosh: t('editor.sounds.whoosh'),
            riser: t('editor.sounds.riser'),
            boom: t('editor.sounds.boom'),
          },
        },
        setProgress,
      );
      await saveProject.mutateAsync({ id, title: name.trim(), caption: '', timeline });
      router.replace({ pathname: '/project/[id]', params: { id } });
    } catch (err) {
      setError(err instanceof RenderError && err.code === 'unsupported' ? 'unsupported' : 'failed');
      setProgress(null);
    }
  };

  return (
    <Screen
      kind="stack"
      footer={
        <Button
          testID="film-create"
          icon="sparkles-outline"
          label={busy ? t('film.busy', { percent: Math.round((progress ?? 0) * 100) }) : t('film.create')}
          disabled={busy || !name.trim() || !shots.length}
          onPress={() => void create()}
        />
      }
    >
      <Stack.Screen options={{ title: t('film.title') }} />
      <AppText variant="muted">{t('film.intro', { max: MAX_SCREENS })}</AppText>
      <TextField label={t('film.name')} value={name} onChangeText={setName} limit={40} />
      {shots.map((shot, i) => (
        <View key={shot.url} style={styles.shot}>
          <Image
            source={{ uri: shot.url }}
            style={[styles.thumb, { borderRadius: radius.md }]}
            accessibilityLabel={t('film.screenshot', { n: i + 1 })}
          />
          <View style={styles.fill}>
            <TextField
              label={t('film.line', { n: i + 1 })}
              value={shot.line}
              limit={60}
              onChangeText={(line) => setShots((old) => old.map((s) => (s.url === shot.url ? { ...s, line } : s)))}
            />
            <Button
              size="sm"
              variant="ghost"
              label={t('film.remove', { n: i + 1 })}
              disabled={busy}
              onPress={() => setShots((old) => old.filter((s) => s.url !== shot.url))}
            />
          </View>
        </View>
      ))}
      <Button
        testID="film-add"
        variant="secondary"
        icon="images-outline"
        label={t('film.add')}
        disabled={busy || shots.length >= MAX_SCREENS}
        onPress={() => void add()}
      />
      <TextField
        label={t('film.cta')}
        placeholder={t('film.ctaExample')}
        value={cta}
        onChangeText={setCta}
        limit={60}
      />
      <ChipGroup
        label={t('editor.panel.music')}
        options={TRACKS.map((k) => ({ value: k, label: t(`editor.tracks.${k}`) }))}
        selected={[track]}
        onToggle={setTrack}
        multiple={false}
      />
      {error ? <Notice tone="danger" text={t(`film.errors.${error}`)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  shot: { flexDirection: 'row', gap: 12 },
  thumb: { width: 72, height: 110 },
  fill: { flex: 1, gap: 4 },
});
