import type { IconName } from '@/components/Icon';

const ICONS: Record<string, IconName> = {
  instagram: 'logo-instagram',
  tiktok: 'logo-tiktok',
  youtube: 'logo-youtube',
  snapchat: 'logo-snapchat',
  gemini: 'sparkles-outline',
  apify: 'trending-up-outline',
};

/** Symbol einer Plattform oder eines Dienstes, überall dasselbe. */
export function platformIcon(platform: string): IconName {
  return ICONS[platform] ?? 'globe-outline';
}
