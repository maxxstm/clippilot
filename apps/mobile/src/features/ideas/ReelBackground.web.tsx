import { useEffect, useRef, useState } from 'react';

import { motion } from '@/theme/tokens';

import { embedCover } from './carousel';
import { youtubeId } from './reel';
import { useEmbedConsent } from './useEmbedConsent';
import { useVideoSound } from './useVideoSound';

/** Instagrams Player hat oben eine weiße Profilzeile (rund 56 px); die Kachel zeigt nur das Bild darunter. */
const INSTAGRAM_CROP = { top: -68, height: 'calc(100% + 240px)', transform: 'scale(1.2)', transformOrigin: 'top' };

/**
 * Web: Vorlagen-Video als Kachel-Hintergrund, in Schleife (D-049), stumm bis auf das Reel im iPhone (`sound`). Bei „Bewegung reduzieren"
 * bleibt das Vorschaubild stehen. Ohne eigene Kopie zeigt der Player der Plattform sein Bild (D-063),
 * aber erst nach der Zustimmung (D-097).
 */
export function ReelBackground({
  video,
  poster,
  embed,
  frame,
  whole = false,
  shown = false,
  sound = false,
  onBlocked,
  tappable = false,
  playing = false,
}: {
  video: string | null;
  poster: string | null;
  embed?: string | null;
  /** Größe der Fläche, damit der Player der Plattform sie sauber füllt */
  frame?: { width: number; height: number };
  /** Reel ganz zeigen statt die Fläche zu füllen */
  whole?: boolean;
  /** Gerade im Bild (Karussell) */
  shown?: boolean;
  sound?: boolean;
  /** Der Browser lässt Ton erst nach einem Klick zu */
  onBlocked?: (blocked: boolean) => void;
  /** Play im Player der Plattform direkt auf der Fläche antippen */
  tappable?: boolean;
  /** Ganz im Bild und in Ruhe: YouTube läuft dann von selbst (D-105) */
  playing?: boolean;
}) {
  const [reduce] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const [failed, setFailed] = useState(false);
  const consent = useEmbedConsent();
  const { frame: embedFrame, run } = useEmbedPlayback(tappable);
  const player = useVideoSound({ src: failed || reduce ? null : video, shown, sound, onBlocked });
  const style = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: whole ? 'contain' : 'cover',
    pointerEvents: 'none',
  } as const;
  if (video && !failed && !reduce)
    return (
      <video
        ref={player}
        data-testid="idea-video"
        src={video}
        poster={poster ?? undefined}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden
        onError={() => setFailed(true)}
        style={style}
      />
    );
  if (poster) return <img data-testid="idea-poster" src={poster} alt="" aria-hidden style={style} />;
  const youtube = embed && consent ? youtubeId(embed) : null;
  if (youtube) {
    const still = (
      <img
        data-testid="idea-reel-still"
        src={`https://i.ytimg.com/vi/${youtube}/hqdefault.jpg`}
        alt=""
        aria-hidden
        style={{ ...style, objectFit: 'cover' }}
      />
    );
    // Nur das Reel im Bild bekommt einen Player, die Nachbarn zeigen ihr Standbild
    return shown && !reduce ? <YouTubePlayer src={embed!} playing={playing} still={still} frame={frame} /> : still;
  }
  if (embed && consent)
    return (
      <div
        data-testid="idea-reel"
        aria-hidden={!tappable}
        style={{ ...style, overflow: 'hidden', pointerEvents: tappable ? 'auto' : 'none' }}
      >
        <iframe
          key={run}
          ref={embedFrame}
          src={embed}
          title=""
          tabIndex={tappable ? 0 : -1}
          // Sonst macht die Scrollleiste am PC den Player schmaler, und unten bleibt ein weißer Streifen
          scrolling="no"
          loading="lazy"
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          style={{
            ...style,
            pointerEvents: tappable ? 'auto' : 'none',
            border: 0,
            ...(frame ? embedCover(embed, frame) : embed.includes('instagram.com') ? INSTAGRAM_CROP : null),
          }}
        />
        {/* Nur die Mitte mit dem Play-Zeichen gehört dem Player, daneben bleiben Wischen und Antippen bei der App */}
        {tappable ? <div data-testid="idea-reel-shield" style={SHIELD} /> : null}
      </div>
    );
  return null;
}

/**
 * YouTube erlaubt stummes Abspielen von selbst und lässt sich von außen anhalten. Der Player lädt erst, wenn das Reel
 * nach dem Wischen ganz im Rahmen steht.
 */
function YouTubePlayer({
  src,
  playing,
  still,
  frame,
}: {
  src: string;
  playing: boolean;
  still: React.ReactNode;
  frame?: { width: number; height: number };
}) {
  const player = useRef<HTMLIFrameElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!playing || mounted) return;
    const timer = setTimeout(() => setMounted(true), motion.slow);
    return () => clearTimeout(timer);
  }, [playing, mounted]);
  const send = () =>
    player.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: playing ? 'playVideo' : 'pauseVideo', args: [] }),
      'https://www.youtube-nocookie.com',
    );
  useEffect(send);
  return (
    <>
      {still}
      {mounted ? (
        <iframe
          data-testid="idea-reel"
          ref={player}
          src={`${src}&enablejsapi=1`}
          title=""
          aria-hidden
          tabIndex={-1}
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin"
          onLoad={send}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            border: 0,
            pointerEvents: 'none',
            ...(frame ? embedCover(src, frame) : null),
          }}
        />
      ) : null}
    </>
  );
}

/** Fläche über dem Player mit einem Loch in der Mitte. */
const SHIELD = {
  position: 'absolute',
  inset: 0,
  clipPath: 'polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 25% 36%, 75% 36%, 75% 64%, 25% 64%, 25% 36%)',
} as const;

/**
 * Der Player der Plattform lässt sich von außen nicht anhalten. Wurde er angetippt und verschwindet dann aus dem Bild,
 * lädt er neu, damit kein Ton weiterläuft.
 */
function useEmbedPlayback(tappable: boolean) {
  const frame = useRef<HTMLIFrameElement>(null);
  const started = useRef(false);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!tappable) {
      if (started.current) setRun((n) => n + 1);
      started.current = false;
      return;
    }
    // Ein Klick in den Player ist nur daran zu erkennen, dass der Fokus in den Rahmen wandert
    const check = () => {
      if (document.activeElement === frame.current) started.current = true;
    };
    window.addEventListener('blur', check);
    return () => window.removeEventListener('blur', check);
  }, [tappable]);
  return { frame, run };
}
