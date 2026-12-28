import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';

import { embedUrl, type SourceRef } from './reel';
import { ReelEmbed } from './ReelEmbed';
import { setEmbedConsent, useEmbedConsent } from './useEmbedConsent';

/** Spielt ein Reel in der App: eigene Kopie mit Ton, sonst der offizielle Player der Plattform (D-063). */
export function ReelPlayer({ reel }: { reel: SourceRef }) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const consent = useEmbedConsent();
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
  const platform = t(`platforms.${reel.platform as 'instagram'}`);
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

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  center: { justifyContent: 'center', gap: 16, padding: 28 },
  text: { textAlign: 'center' },
});
