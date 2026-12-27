import { useState } from 'react';

import { embedCover } from './carousel';

/** Instagrams Player hat oben eine weiße Profilzeile (rund 56 px); die Kachel zeigt nur das Bild darunter. */
const INSTAGRAM_CROP = { top: -68, height: 'calc(100% + 240px)', transform: 'scale(1.2)', transformOrigin: 'top' };

/**
 * Web: Vorlagen-Video als Kachel-Hintergrund, stumm in Schleife (D-049). Bei „Bewegung reduzieren"
 * bleibt das Vorschaubild stehen. Ohne eigene Kopie zeigt der Player der Plattform sein Bild (D-063).
 */
export function ReelBackground({
  video,
  poster,
  embed,
  frame,
}: {
  video: string | null;
  poster: string | null;
  embed?: string | null;
  /** Größe der Fläche, damit der Player der Plattform sie sauber füllt */
  frame?: { width: number; height: number };
}) {
  const [reduce] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const [failed, setFailed] = useState(false);
  const style = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    pointerEvents: 'none',
  } as const;
  if (video && !failed && !reduce)
    return (
      <video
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
  if (embed)
    return (
      <div data-testid="idea-reel" aria-hidden style={{ ...style, overflow: 'hidden' }}>
        <iframe
          src={embed}
          title=""
          tabIndex={-1}
          // Sonst macht die Scrollleiste am PC den Player schmaler, und unten bleibt ein weißer Streifen
          scrolling="no"
          loading="lazy"
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin"
          style={{
            ...style,
            border: 0,
            ...(frame ? embedCover(embed, frame) : embed.includes('instagram.com') ? INSTAGRAM_CROP : null),
          }}
        />
      </div>
    );
  return null;
}
