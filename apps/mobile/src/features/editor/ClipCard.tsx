import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button, IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { useTheme } from '@/theme/useTheme';

import { ClipThumb } from './ClipThumb';
import { clipLength, formatSeconds, type Timeline } from './timeline';

const STEP = 0.5;
type Clip = Timeline['clips'][number];

/** Ein Clip der Zeitleiste: Vorschaubild, Reihenfolge, Entfernen; Kürzen klappt erst auf Wunsch auf. */
export function ClipCard({
  clip,
  index,
  count,
  file,
  onTrim,
  onMove,
  onRemove,
}: {
  clip: Clip;
  index: number;
  count: number;
  file: File | undefined;
  onTrim: (edge: 'start' | 'end', value: number) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [trimming, setTrimming] = useState(false);
  return (
    <Card testID={`clip-${index}`} style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.thumb, { backgroundColor: colors.surfaceRaised, borderRadius: radius.sm }]}>
          <ClipThumb file={file} />
        </View>
        <View style={styles.text}>
          <AppText variant="label" numberOfLines={1}>
            {clip.name}
          </AppText>
          <AppText variant="muted">{t('editor.length', { len: formatSeconds(clipLength(clip)) })}</AppText>
          {file ? null : <Badge label={t('editor.missing')} tone="danger" />}
        </View>
        <IconButton
          plain
          icon="arrow-up"
          label={t('editor.moveUp')}
          disabled={index === 0}
          onPress={() => onMove(-1)}
        />
        <IconButton
          plain
          icon="arrow-down"
          label={t('editor.moveDown')}
          disabled={index === count - 1}
          onPress={() => onMove(1)}
        />
      </View>
      {trimming ? (
        <Appear style={styles.trim}>
          <Trim label={t('editor.trimStart')} value={clip.start} onChange={(v) => onTrim('start', v)} />
          <Trim label={t('editor.trimEnd')} value={clip.end} onChange={(v) => onTrim('end', v)} />
        </Appear>
      ) : null}
      <View style={styles.actions}>
        <Button
          size="sm"
          variant="ghost"
          icon="cut-outline"
          label={trimming ? t('editor.trimDone') : t('editor.trim')}
          onPress={() => setTrimming(!trimming)}
        />
        <Button size="sm" variant="danger" label={t('editor.remove')} onPress={onRemove} />
      </View>
    </Card>
  );
}

function Trim({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.trimRow}>
      <AppText variant="muted" style={styles.trimLabel}>
        {label}
      </AppText>
      <IconButton icon="remove" label={`${label} ${t('editor.earlier')}`} onPress={() => onChange(value - STEP)} />
      <AppText variant="label" center style={styles.trimValue} accessibilityLiveRegion="polite">
        {formatSeconds(value)}
      </AppText>
      <IconButton icon="add" label={`${label} ${t('editor.later')}`} onPress={() => onChange(value + STEP)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 12, paddingBottom: 6, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  thumb: { width: 48, height: 64, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', justifyContent: 'space-between' },
  trim: { gap: 8, paddingVertical: 8, paddingHorizontal: 4 },
  trimRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trimLabel: { flex: 1 },
  trimValue: { width: 72, fontVariant: ['tabular-nums'] },
});
