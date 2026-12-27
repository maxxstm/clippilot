import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Glass } from '@/components/Glass';
import { Icon } from '@/components/Icon';
import { touch } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { KpiRow } from './KpiRow';
import { openReference } from './openReference';
import { embedUrl, kpis, profileUrl, type SourceRef } from './reel';
import { ReelPlayer } from './ReelPlayer';

/** Lässt sich das Reel hier ansehen? Nativ fehlt der Player noch (siehe ReelPlayer.tsx). */
export function canPlay(reel: SourceRef): boolean {
  return Platform.OS === 'web' && !!(reel.video_url || embedUrl(reel));
}

/** Name des Creators mit Link zum Profil. */
export function CreatorLink({ reel }: { reel: SourceRef }) {
  const { t } = useTranslation();
  if (!reel.creator_handle) return null;
  const handle = reel.creator_handle.replace(/^@/, '');
  const url = profileUrl(reel);
  const name = (
    <AppText variant="heading" numberOfLines={1} style={styles.shrink}>
      @{handle}
    </AppText>
  );
  if (!url) return name;
  return (
    <Pressable
      testID="reel-profile"
      accessibilityRole="link"
      accessibilityLabel={t('ideas.openProfile', { creator: handle })}
      onPress={() => openReference(url, reel.platform)}
      style={styles.creator}
    >
      {name}
      <Icon name="open-outline" size={18} tone="accent" />
    </Pressable>
  );
}

/** Reel im Vollbild, ohne die App zu verlassen; Profil und Original bleiben einen Tipp entfernt (D-063). */
export function ReelViewer({ reel, onClose }: { reel: SourceRef; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const platform = t(`platforms.${reel.platform as 'instagram'}`);
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View
        testID="reel-viewer"
        style={[
          styles.viewer,
          { backgroundColor: colors.background, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 },
        ]}
      >
        <View style={styles.top}>
          <CreatorLink reel={reel} />
          <View style={styles.flex} />
          <Pressable
            testID="reel-close"
            accessibilityRole="button"
            accessibilityLabel={t('ideas.closeReel')}
            onPress={onClose}
            style={[styles.round, { backgroundColor: colors.surfaceRaised, borderRadius: radius.pill }]}
          >
            <Icon name="close" size={24} />
          </Pressable>
        </View>
        <View style={[styles.stage, { borderRadius: radius.lg }]}>
          <ReelPlayer reel={reel} />
        </View>
        <View style={styles.bottom}>
          <KpiRow items={kpis(reel)} />
          {reel.title ? (
            <AppText variant="muted" numberOfLines={2}>
              {reel.title}
            </AppText>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            external
            label={t('ideas.openOn', { platform })}
            onPress={() => openReference(reel.url, reel.platform)}
          />
        </View>
      </View>
    </Modal>
  );
}

/** Abspielknopf auf der Ideen-Karte. */
export function ReelPlayButton({ reel, style }: { reel: SourceRef; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const { radius } = useTheme();
  const [open, setOpen] = useState(false);
  if (!canPlay(reel)) return null;
  return (
    <>
      <Pressable
        testID="reel-play"
        accessibilityRole="button"
        accessibilityLabel={t('ideas.watchReel')}
        onPress={() => setOpen(true)}
        style={style}
      >
        <Glass onImage style={[styles.play, { borderRadius: radius.pill }]}>
          <Icon name="play" size={20} />
          <AppText variant="label">{t('ideas.watchReel')}</AppText>
        </Glass>
      </Pressable>
      {open ? <ReelViewer reel={reel} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  viewer: { flex: 1, gap: 12, paddingHorizontal: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8 },
  creator: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: touch, flexShrink: 1 },
  round: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', overflow: 'hidden', backgroundColor: '#000' },
  bottom: { gap: 8, paddingHorizontal: 8, width: '100%', maxWidth: 520, alignSelf: 'center' },
  play: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: touch, paddingLeft: 14, paddingRight: 18 },
});
