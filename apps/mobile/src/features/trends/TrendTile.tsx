import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { KpiRow } from '@/features/ideas/KpiRow';
import { embedUrl, kpis } from '@/features/ideas/reel';
import { ReelBackground } from '@/features/ideas/ReelBackground';
import { lightFor } from '@/theme/colors';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import type { Trend } from './model';

/** Virales Reel als Hochkant-Kachel: Loop oder Standbild, Aufrufe und Creator. */
export function TrendTile({ trend, index }: { trend: Trend; index: number }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const creator = trend.creator_handle ? `@${trend.creator_handle}` : t('platforms.instagram');
  return (
    <Pressable
      testID={`trend-${index + 1}`}
      accessibilityRole="button"
      accessibilityLabel={`${index + 1}. ${creator}${trend.title ? `: ${trend.title}` : ''}`}
      onPress={() => router.push({ pathname: '/trends/[id]', params: { id: trend.id } } as unknown as Href)}
      style={({ pressed }) => [
        styles.tile,
        transition,
        {
          borderRadius: radius.lg,
          backgroundColor: colors.surface,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
    >
      <LinearGradient colors={lightFor((index % 3) + 1).scene} style={StyleSheet.absoluteFill} />
      <ReelBackground video={trend.video_url} poster={trend.thumbnail_url} embed={embedUrl(trend)} />
      <LinearGradient
        colors={['rgba(7,7,8,0)', 'rgba(7,7,8,0.25)', 'rgba(7,7,8,0.92)']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.text}>
        <KpiRow items={kpis(trend).slice(0, 1)} />
        <AppText variant="label" numberOfLines={1}>
          {creator}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { width: '48%', flexGrow: 1, maxWidth: 260, aspectRatio: 0.66, overflow: 'hidden', justifyContent: 'flex-end' },
  text: { padding: 14, gap: 4 },
});
