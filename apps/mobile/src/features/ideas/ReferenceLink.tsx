import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, IconTile } from '@/components/Icon';
import { platformIcon } from '@/features/platformIcons';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { KpiRow } from './KpiRow';
import type { IdeaReference } from './model';
import { openReference } from './openReference';
import { kpis } from './reel';
import { canPlay, ReelViewer } from './ReelViewer';

const KNOWN = ['instagram', 'tiktok', 'youtube'] as const;

/** Virales Beispiel: läuft direkt hier, sonst öffnet es sich in der App der Plattform. */
export function ReferenceLink({ reference }: { reference: IdeaReference }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const platform = KNOWN.find((p) => p === reference.platform) ?? 'instagram';
  const [open, setOpen] = useState(false);
  const playable = canPlay(reference);
  const label = playable ? t('ideas.watchReel') : t('ideas.openOn', { platform: t(`platforms.${platform}`) });

  return (
    <>
      <Pressable
        accessibilityRole={playable ? 'button' : 'link'}
        accessibilityLabel={label}
        accessibilityHint={reference.why_it_works ?? undefined}
        onPress={() => (playable ? setOpen(true) : openReference(reference.url, reference.platform))}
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
        <Icon name={playable ? 'play-circle-outline' : 'open-outline'} size={18} tone="accent" />
      </Pressable>
      {open ? <ReelViewer reel={reference} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14 },
  text: { flex: 1, gap: 4 },
});
