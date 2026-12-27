import { useEffect, useRef } from 'react';

/**
 * Ton für ein stumm gestartetes Video (Web). Browser erlauben Ton erst nach einem Klick auf der Seite:
 * bis dahin läuft das Video stumm weiter, der nächste Klick schaltet den Ton ein.
 */
export function useVideoSound({
  src,
  shown,
  sound,
  onBlocked,
}: {
  src: string | null;
  shown: boolean;
  sound: boolean;
  onBlocked?: (blocked: boolean) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);

  // Ein neu gezeigtes Reel beginnt vorn, damit der Hook zu hören ist
  useEffect(() => {
    const el = video.current;
    if (el && shown) el.currentTime = 0;
  }, [src, shown]);

  useEffect(() => {
    const el = video.current;
    if (!el || !shown || !sound) return;
    let current = true;
    // Verzögert melden: Der Klick, der den Ton freigibt, darf den Tonknopf nicht zugleich ausschalten
    const report = (blocked: boolean) => setTimeout(() => current && onBlocked?.(blocked), 0);
    const start = () => {
      if (!current || document.hidden) return;
      el.muted = false;
      el.play().then(
        () => {
          window.removeEventListener('click', start, true);
          report(false);
        },
        (err: unknown) => {
          if (!current || !(err instanceof DOMException) || err.name !== 'NotAllowedError') return;
          el.muted = true;
          el.play().catch(() => undefined);
          report(true);
        },
      );
    };
    // Anderer Browser-Tab oder gesperrtes Handy: nichts im Hintergrund weiterlaufen lassen
    const visibility = () => (document.hidden ? el.pause() : start());
    window.addEventListener('click', start, true);
    document.addEventListener('visibilitychange', visibility);
    start();
    return () => {
      current = false;
      window.removeEventListener('click', start, true);
      document.removeEventListener('visibilitychange', visibility);
      el.muted = true;
      if (el.paused) el.play().catch(() => undefined);
    };
  }, [src, shown, sound, onBlocked]);

  return video;
}
