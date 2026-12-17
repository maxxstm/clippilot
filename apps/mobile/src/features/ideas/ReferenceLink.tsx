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
      <View style={[styles.icon, { backgroundColor: `${colors.primary}22`, borderRadius: radius.sm }]}>
        <Ionicons name={ICONS[platformKey]} size={20} color={colors.primary} accessibilityElementsHidden />
      </View>
      <View style={styles.text}>
        {reference.is_source ? (
          <AppText variant="eyebrow" style={{ color: colors.accentPink }}>
            {t('ideas.sourceVideo')}
          </AppText>
        ) : null}
        <AppText variant="label" numberOfLines={1}>
          {reference.creator_handle ?? t(`platforms.${platformKey}`)}
        </AppText>
        {reference.title ? (
          <AppText variant="muted" numberOfLines={2}>
            „{reference.title}“
          </AppText>
        ) : null}
        {kpiLine(reference) ? <AppText variant="label">{kpiLine(reference)}</AppText> : null}
        {reference.why_it_works ? <AppText variant="muted">{reference.why_it_works}</AppText> : null}
        <AppText variant="muted" style={{ color: colors.primary }}>
          {label}
        </AppText>
      </View>
      <Ionicons
        name="open-outline"
        size={18}
        color={colors.textMuted}
        accessibilityElementsHidden
        style={styles.open}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 1, padding: 12, minHeight: 48 },
  text: { flex: 1, gap: 3 },
  open: { marginTop: 8 },
});
