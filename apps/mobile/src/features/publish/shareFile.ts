/** Fertiges Video an eine andere App geben. Web: Teilen-Menü oder Download. iPhone: `shareFile.ios.ts`. */
export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

export async function shareVideo(url: string, fileName: string): Promise<ShareResult> {
  const res = await fetch(url);
  const blob = await res.blob();
  const file = new File([blob], fileName, { type: 'video/mp4' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'downloaded';
}
