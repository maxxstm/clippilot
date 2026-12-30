import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { ListSkeleton } from '@/components/Skeleton';
import { EmptyState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { platformIcon } from '@/features/platformIcons';
import { openReference } from '@/features/ideas/openReference';
import { compactNumber } from '@/features/ideas/reel';
import { useTopics, useTrends } from '@/features/trends/api';
import { creatorStats, profileHandle, suggestedCreators, type CreatorStat } from '@/features/trends/model';
import { useTheme } from '@/theme/useTheme';

import { toModelUrl, useAddModelReel, useDeleteModelReel, useModelReels } from './niche';

/** Runde Initiale statt Profilbild: Fremde Bilder kopieren wir nicht (D-097). */
function Initial({ name }: { name: string }) {
  const { colors, radius } = useTheme();
  return (
    <View aria-hidden style={[styles.initial, { backgroundColor: colors.primaryMuted, borderRadius: radius.pill }]}>
      <AppText variant="label" tone="onPrimary">
        {name
          .replace(/^[^\p{L}\p{N}]+/u, '')
          .charAt(0)
          .toUpperCase()}
      </AppText>
    </View>
  );
}

/** Vorbild-Creator der Nische: wer sie sind, was sie gebracht haben und wer noch passen könnte. */
export function ModelCreators({ brandId, niche }: { brandId: string; niche: string }) {
  const { t, i18n } = useTranslation();
  const reels = useModelReels(brandId);
  const trends = useTrends();
  const topics = useTopics();
  const add = useAddModelReel(brandId, niche);
  const remove = useDeleteModelReel(brandId);
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const onAdd = () => {
    const model = toModelUrl(url);
    if (!model) return setError(t('niche.reels.invalid'));
    if (reels.data?.some((r) => r.url.toLowerCase() === model.toLowerCase()))
      return setError(t('niche.reels.duplicate'));
    setError(null);
    add.mutate(model, { onSuccess: () => setUrl('') });
  };

  if (reels.isPending) return <ListSkeleton rows={3} />;
  const list = reels.data ?? [];
  const found = creatorStats(trends.data ?? []);
  const suggestions =
    trends.data && reels.isSuccess
      ? suggestedCreators(
          trends.data,
          list.map((r) => r.url),
          topics.data,
        )
      : [];
  const stats = (s: CreatorStat) =>
    s.bestViews == null
      ? t('niche.reels.hits', { count: s.reels })
      : t('niche.reels.hitsBest', { count: s.reels, views: compactNumber(s.bestViews, i18n.language) });

  return (
    <View style={styles.section} testID="niche-reels">
      <AppText variant="muted">{t('niche.reels.body')}</AppText>
      <TextField
        label={t('niche.reels.label')}
        placeholder={t('niche.reels.placeholder')}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        value={url}
        onChangeText={(v) => {
          setError(null);
          setUrl(v);
        }}
        onSubmitEditing={() => (url.trim() ? onAdd() : undefined)}
        error={error ?? (add.isError ? t('common.errorGeneric') : undefined)}
      />
      <Button icon="add" label={t('niche.reels.add')} loading={add.isPending} onPress={onAdd} disabled={!url.trim()} />
      {remove.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      {list.length ? (
        <List title={t('niche.reels.yours')}>
          {list.map((r) => {
            const handle = profileHandle(r.url);
            const hit = handle ? found.get(handle.toLowerCase()) : undefined;
            const name = handle ? `@${handle}` : r.url.replace(/^https:\/\/(www\.)?/, '');
            return (
              <ListRow
                key={r.id}
                leading={handle ? <Initial name={handle} /> : undefined}
                icon={handle ? undefined : platformIcon('instagram')}
                title={name}
                subtitle={!handle ? t('niche.reels.single') : hit ? stats(hit) : t('niche.reels.noHits')}
                right={
                  <View style={styles.actions}>
                    <IconButton
                      plain
                      icon="open-outline"
                      tone="textMuted"
                      label={t('niche.reels.open', { name })}
                      onPress={() => openReference(r.url, 'instagram')}
                    />
                    <IconButton
                      plain
                      icon="close"
                      tone="textMuted"
                      label={t('niche.reels.remove', { name })}
                      onPress={() => remove.mutate(r.id)}
                    />
                  </View>
                }
              />
            );
          })}
        </List>
      ) : (
        <View testID="reels-empty">
          <EmptyState icon="flame-outline" title={t('niche.reels.emptyTitle')} body={t('niche.reels.emptyBody')} />
        </View>
      )}
      {suggestions.length ? (
        <View style={styles.suggestions} testID="reels-suggestions">
          <List title={t('niche.reels.suggested')}>
            {suggestions.map((s) => (
              <ListRow
                key={s.handle}
                leading={<Initial name={s.handle} />}
                title={`@${s.handle}`}
                subtitle={found.has(s.handle.toLowerCase()) ? stats(s) : t('niche.reels.posts', { count: s.reels })}
                right={
                  <IconButton
                    icon="add"
                    label={t('niche.reels.save', { name: `@${s.handle}` })}
                    disabled={add.isPending}
                    onPress={() => add.mutate(`https://www.instagram.com/${s.handle}/`)}
                  />
                }
              />
            ))}
          </List>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 18, flexGrow: 1 },
  suggestions: { gap: 8 },
  actions: { flexDirection: 'row' },
  initial: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
