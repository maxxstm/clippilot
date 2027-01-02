import type { IconName } from '@/components/Icon';

/**
 * Programme, bei denen man mit Videos Geld verdient (D-150). Bedingungen und Sätze gehören den Anbietern und ändern
 * sich, deshalb steht das Prüfdatum immer dabei. Texte: `earn.programs` in i18n.
 */
export const CHECKED_ON = '2027-01-02';
export const GROUPS = ['views', 'video', 'platform'] as const;
export const PROGRAM_IDS = [
  'contentrewards',
  'ugcvz',
  'higgsfield',
  'influee',
  'speekly',
  'youtube',
  'tiktok',
] as const;
export type ProgramId = (typeof PROGRAM_IDS)[number];

export type Program = {
  id: ProgramId;
  group: (typeof GROUPS)[number];
  icon: IconName;
  url: string;
  platforms: readonly string[];
  /** Man postet selbst für eine Marke und kann die Kampagne in die App übernehmen; Währung als Vorgabe */
  campaign?: 'EUR' | 'USD';
};

export const PROGRAMS: readonly Program[] = [
  {
    id: 'contentrewards',
    group: 'views',
    icon: 'eye-outline',
    url: 'https://contentrewards.com',
    platforms: ['instagram', 'tiktok', 'youtube'],
    campaign: 'USD',
  },
  {
    id: 'ugcvz',
    group: 'views',
    icon: 'eye-outline',
    url: 'https://ugc-vz.de/creator',
    platforms: ['instagram', 'tiktok', 'youtube'],
    campaign: 'EUR',
  },
  {
    id: 'higgsfield',
    group: 'video',
    icon: 'sparkles-outline',
    url: 'https://higgsfield.ai/earn',
    platforms: ['instagram', 'youtube'],
    campaign: 'USD',
  },
  {
    id: 'influee',
    group: 'video',
    icon: 'videocam-outline',
    url: 'https://influee.co/at/fuer-creators',
    platforms: [],
  },
  { id: 'speekly', group: 'video', icon: 'videocam-outline', url: 'https://speekly.de/creator', platforms: [] },
  {
    id: 'youtube',
    group: 'platform',
    icon: 'logo-youtube',
    url: 'https://support.google.com/youtube/answer/12843009',
    platforms: ['youtube'],
  },
  {
    id: 'tiktok',
    group: 'platform',
    icon: 'logo-tiktok',
    url: 'https://www.tiktok.com/creator-academy/article/eligibility',
    platforms: ['tiktok'],
  },
];

export const programOf = (id: string | undefined) => PROGRAMS.find((p) => p.id === id);

/** Zuerst, was zu den Plattformen der Nische passt; sonst bleibt die Reihenfolge. */
export function programsFor(group: Program['group'], platforms: readonly string[]): Program[] {
  const fits = (p: Program) => !p.platforms.length || p.platforms.some((x) => platforms.includes(x));
  const list = PROGRAMS.filter((p) => p.group === group);
  return [...list.filter(fits), ...list.filter((p) => !fits(p))];
}
