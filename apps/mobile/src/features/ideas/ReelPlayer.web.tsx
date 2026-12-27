import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';

import { embedUrl, type SourceRef } from './reel';
import { ReelEmbed } from './ReelEmbed';

/** Spielt ein Reel in der App: eigene Kopie mit Ton, sonst der offizielle Player der Plattform (D-063). */
export function ReelPlayer({ reel }: { reel: SourceRef }) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const own = failed ? null : reel.video_url;
  const embed = own ? null : embedUrl(reel, true);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    // Manche Browser starten Ton erst nach einem weiteren Tipp: dann stumm beginnen, statt stehen zu bleiben
    el.play().catch((err: unknown) => {
      if (!(err instanceof DOMException) || err.name !== 'NotAllowedError') return;
      el.muted = true;
      el.play().catch(() => undefined);
    });
    return () => el.pause();
  }, [own]);

  const title = reel.creator_handle ? `${t('today.reelTitle')}: ${reel.creator_handle}` : t('today.reelTitle');
  if (own)
    return (
      <video
        ref={video}
        data-testid="reel-player"
        src={own}
        poster={reel.thumbnail_url ?? undefined}
        controls
        loop
        playsInline
        preload="auto"
        aria-label={title}
        onError={() => setFailed(true)}
        style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
      />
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
        {t('ideas.reelFailed', { platform: t(`platforms.${reel.platform as 'instagram'}`) })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  center: { justifyContent: 'center', padding: 28 },
  text: { textAlign: 'center' },
});
