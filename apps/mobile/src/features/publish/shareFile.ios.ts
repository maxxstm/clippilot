import { File as DeviceFile, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { ShareResult } from './shareFile';

export type { ShareResult };

/** Öffnet das Teilen-Menü von iOS (Instagram, TikTok, Snapchat, „Video sichern“). */
export async function shareVideo(url: string, fileName: string): Promise<ShareResult> {
  const file = await DeviceFile.downloadFileAsync(url, new DeviceFile(Paths.cache, fileName), { idempotent: true });
  await Sharing.shareAsync(file.uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4' });
  return 'shared';
}
