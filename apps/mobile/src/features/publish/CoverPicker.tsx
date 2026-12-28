import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';
import { coverFrames, type CoverFrame } from './coverFrames';

/** Titelbild für Instagram aus dem fertigen Video wählen (D-087). Ohne lesbares Video erscheint nichts. */
export function CoverPicker({ src, value, onChange }: { src: string; value: number; onChange: (ms: number) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [frames, setFrames] = useState<CoverFrame[]>([]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let alive = true;
    coverFrames(src)
      .then((f) => alive && setFrames(f))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [src]);
  if (!frames.length) return null;
  // Die gespeicherte Stelle kann von einer früheren Fassung des Videos stammen
  const selected = frames.reduce((a, b) => (Math.abs(b.ms - value) < Math.abs(a.ms - value) ? b : a));

  return (
    <View style={styles.wrap} testID="cover-picker">
      <AppText variant="label">{t('publish.cover.title')}</AppText>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t('publish.cover.title')}>
        {frames.map((frame) => {
          const active = frame === selected;
          return (
            <Pressable
              key={frame.ms}
              accessibilityRole="radio"
              aria-checked={active}
              accessibilityLabel={t('publish.cover.frame', { second: Math.round(frame.ms / 1000) })}
              onPress={() => onChange(frame.ms)}
              style={[styles.frame, { borderRadius: radius.sm, borderColor: active ? colors.primary : 'transparent' }]}
            >
              <Image source={{ uri: frame.image }} style={styles.image} />
              {active ? (
                <View style={styles.check}>
                  <Icon name="checkmark-circle" size={18} tone="highlight" />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <AppText variant="caption">{t('publish.cover.hint')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', gap: 4 },
  frame: { flex: 1, maxWidth: 80, aspectRatio: 9 / 16, borderWidth: 2, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  check: { position: 'absolute', right: 2, bottom: 2 },
});
