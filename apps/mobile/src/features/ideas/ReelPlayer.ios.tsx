import { useVideoPlayer, VideoView } from 'expo-video';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';

import { embedUrl, type SourceRef } from './reel';
import { ReelEmbed } from './ReelEmbed';
import { setEmbedConsent, useEmbedConsent } from './useEmbedConsent';

/** Spielt ein Reel in der App: eigene Kopie, sonst der offizielle Player der Plattform (D-063). */
export function ReelPlayer({ reel }: { reel: SourceRef }) {
  const { t } = useTranslation();
  const consent = useEmbedConsent();
  if (reel.video_url) return <OwnVideo src={reel.video_url} />;
  const embed = embedUrl(reel, true);
  const platform = t(`platforms.${reel.platform as 'instagram'}`);
  const title = reel.creator_handle ? `${t('today.reelTitle')}: ${reel.creator_handle}` : t('today.reelTitle');
  if (embed && !consent)
    return (
      <View testID="reel-consent" style={[styles.fill, styles.center]}>
        <AppText variant="muted" style={styles.text}>
          {t('ideas.embedHint', { platform })}
        </AppText>
        <Button testID="reel-consent-load" label={t('ideas.embedLoad')} onPress={() => setEmbedConsent(true)} />
      </View>
    );
  if (embed)
    return (
      <View testID="reel-embed" style={styles.fill}>
        <ReelEmbed src={embed} title={title} />
      </View>
    );
  return (
    <View style={[styles.fill, styles.center]}>
      <AppText variant="muted" style={styles.text}>
        {t('ideas.reelFailed', { platform })}
      </AppText>
    </View>
  );
}

function OwnVideo({ src }: { src: string }) {
  const player = useVideoPlayer(src, (p) => {
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={styles.fill} contentFit="contain" />;
}

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  center: { justifyContent: 'center', gap: 16, padding: 28 },
  text: { textAlign: 'center' },
});
