/** Web: offizieller Instagram-Embed-Player (startet per Tipp, Instagram erlaubt kein stummes Autoplay). */
export function ReelEmbed({ src, title }: { src: string; title: string }) {
  return (
    <iframe
      src={src}
      title={title}
      loading="lazy"
      allow="autoplay; encrypted-media; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
      style={{ border: 0, width: '100%', height: '100%', background: '#000' }}
    />
  );
}
