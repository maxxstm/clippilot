import { useState } from 'react';

/**
 * Web: Vorlagen-Video als Kachel-Hintergrund, stumm in Schleife (D-049). Bei „Bewegung reduzieren"
 * bleibt das Vorschaubild stehen.
 */
export function ReelBackground({ video, poster }: { video: string | null; poster: string | null }) {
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
  return null;
}
