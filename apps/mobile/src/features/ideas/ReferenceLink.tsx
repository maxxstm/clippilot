import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { useTheme } from '@/theme/useTheme';

import { openPlatformLink } from './deepLinks';
import type { IdeaReference } from './model';
import { kpiLine } from './reel';

const ICONS = { instagram: 'logo-instagram', tiktok: 'logo-tiktok', youtube: 'logo-youtube' } as const;

export function ReferenceLink({ reference }: { reference: IdeaReference }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const platformKey = (reference.platform in ICONS ? reference.platform : 'instagram') as keyof typeof ICONS;
  const label = t('ideas.openOn', { platform: t(`platforms.${platformKey}`) });

  const onPress = () =>
    void openPlatformLink(reference.url, reference.platform, {
      os: Platform.OS,
      canOpenURL: Linking.canOpenURL,
      openURL: Linking.openURL,
      openWeb: (url) => {
        if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
      },
    });

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={reference.why_it_works ?? undefined}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderColor: colors.border, borderRadius: radius.md, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Ionicons name={ICONS[platformKey]} size={24} color={colors.primary} accessibilityElementsHidden />
      <View style={styles.text}>
        <AppText variant="label">{reference.creator_handle ? `${label} · ${reference.creator_handle}` : label}</AppText>
        {reference.is_source ? (
          <AppText variant="eyebrow" style={{ color: colors.accentPink }}>
            {t('ideas.sourceVideo')}
          </AppText>
        ) : null}
        {reference.title ? (
          <AppText variant="muted" numberOfLines={2}>
            „{reference.title}“
          </AppText>
        ) : null}
        {kpiLine(reference) ? <AppText variant="label">{kpiLine(reference)}</AppText> : null}
        {reference.why_it_works ? <AppText variant="muted">{reference.why_it_works}</AppText> : null}
      </View>
      <Ionicons name="open-outline" size={18} color={colors.textMuted} accessibilityElementsHidden />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, padding: 12, minHeight: 48 },
  text: { flex: 1, gap: 2 },
});
