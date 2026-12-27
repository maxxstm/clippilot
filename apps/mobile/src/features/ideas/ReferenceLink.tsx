import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, IconTile } from '@/components/Icon';
import { platformIcon } from '@/features/platformIcons';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { openPlatformLink } from './deepLinks';
import { KpiRow } from './KpiRow';
import type { IdeaReference } from './model';
import { kpis } from './reel';

const KNOWN = ['instagram', 'tiktok', 'youtube'] as const;

/** Öffnet ein Video in der App der Plattform, im Web in einem neuen Tab. */
export function openReference(url: string, platform: string) {
  void openPlatformLink(url, platform, {
    os: Platform.OS,
    canOpenURL: Linking.canOpenURL,
    openURL: Linking.openURL,
    openWeb: (webUrl) => {
      if (typeof window !== 'undefined') window.open(webUrl, '_blank', 'noopener,noreferrer');
    },
  });
}

/** Virales Beispiel: öffnet das Video direkt in der App der Plattform. */
export function ReferenceLink({ reference }: { reference: IdeaReference }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const platform = KNOWN.find((p) => p === reference.platform) ?? 'instagram';
  const label = t('ideas.openOn', { platform: t(`platforms.${platform}`) });

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={reference.why_it_works ?? undefined}
      onPress={() => openReference(reference.url, reference.platform)}
      style={({ pressed }) => [
        styles.row,
        transition,
        { borderRadius: radius.md, backgroundColor: pressed ? colors.border : colors.surfaceRaised },
      ]}
    >
      <IconTile name={platformIcon(platform)} size={36} />
      <View style={styles.text}>
        {reference.is_source ? (
          <AppText variant="caption" tone="accent">
            {t('ideas.sourceVideo')}
          </AppText>
        ) : null}
        <AppText variant="label" numberOfLines={2}>
          {reference.title ?? reference.creator_handle ?? t(`platforms.${platform}`)}
        </AppText>
        {reference.title && reference.creator_handle ? (
          <AppText variant="caption">{reference.creator_handle}</AppText>
        ) : null}
        <KpiRow items={kpis(reference)} />
        {reference.why_it_works ? <AppText variant="muted">{reference.why_it_works}</AppText> : null}
      </View>
      <Icon name="open-outline" size={18} tone="accent" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14 },
  text: { flex: 1, gap: 4 },
});
