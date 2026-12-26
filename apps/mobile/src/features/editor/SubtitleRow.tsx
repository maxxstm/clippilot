import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';

import type { Timeline } from './timeline';

type Subtitle = Timeline['subtitles'][number];

function parseNum(v: string): number | null {
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Eine Untertitel-Zeile mit Text und Zeitspanne. */
export function SubtitleRow({
  subtitle,
  index,
  onChange,
  onRemove,
}: {
  subtitle: Subtitle;
  index: number;
  onChange: (patch: Partial<Subtitle>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const time = (key: 'start' | 'end', label: string) => (
    <View style={styles.time}>
      <TextField
        label={label}
        defaultValue={String(subtitle[key])}
        inputMode="decimal"
        onBlur={(e) => {
          const n = parseNum((e.target as unknown as { value: string }).value ?? '');
          if (n !== null) onChange({ [key]: n });
        }}
      />
    </View>
  );
  return (
    <Card>
      <TextField
        label={t('editor.subtitleText', { n: index + 1 })}
        value={subtitle.text}
        onChangeText={(text) => onChange({ text })}
        maxLength={200}
      />
      <View style={styles.row}>
        {time('start', t('editor.from'))}
        {time('end', t('editor.to'))}
        <IconButton icon="trash-outline" tone="danger" label={t('editor.remove')} onPress={onRemove} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  time: { flex: 1 },
});
