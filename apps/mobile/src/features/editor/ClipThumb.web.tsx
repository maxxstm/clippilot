import { useEffect, useRef } from 'react';

import { Icon } from '@/components/Icon';

/** Web: erstes Bild des Clips, direkt aus der gewählten Datei. */
export function ClipThumb({ file }: { file: File | undefined }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!file || !ref.current) return;
    const url = URL.createObjectURL(file);
    ref.current.src = `${url}#t=0.1`;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (!file) return <Icon name="film-outline" size={20} tone="textMuted" />;
  return (
    <video
      ref={ref}
      muted
      playsInline
      preload="metadata"
      aria-hidden
      data-thumb=""
      style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
    />
  );
}
