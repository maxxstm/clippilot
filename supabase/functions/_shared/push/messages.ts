export type Notification = { kind: string; ref: string; language: string; data: Record<string, unknown> };
/** `url` ist ein Pfad in der App; der Service Worker setzt die Adresse der App davor. */
export type Message = { title: string; body: string; url: string; tag: string };

const PLATFORMS: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
const str = (v: unknown) => (typeof v === 'string' ? v : '');

const TEXTS = {
  de: {
    ideas: (n: number) => (n === 1 ? 'Deine Idee für heute ist da' : `Deine ${n} Ideen für heute sind da`),
    planAt: (time: string) => `Um ${time} Uhr geplant`,
    planToday: 'Heute geplant',
    published: (platform: string) => `Dein Video ist auf ${platform} online`,
    draft: (platform: string) => `Dein Video wartet in ${platform}`,
    draftBody: 'Öffne den Entwurf dort und tipp auf Posten.',
    failed: (platform: string) => `${platform} hat nicht geklappt`,
    failedBody: 'Tipp hier, um es noch einmal zu versuchen.',
    evening: 'Heute noch nichts gepostet',
    eveningBody: (title: string) => `Wie wäre es damit: ${title}`,
    review: 'Eine neue Folge wartet auf dich',
    missed: 'Heute fällt ein Beitrag aus',
    missedBody: (name: string) => `Für ${name} lag keine freigegebene Folge bereit.`,
    topics: 'Der Themenvorrat wird knapp',
    topicsBody: (name: string, n: number) =>
      `${name}: noch ${n} geprüfte${n === 1 ? 's Thema' : ' Themen'}. Schau dir die Vorschläge an.`,
    test: 'Erinnerungen sind an',
    testBody: 'So meldet sich Max Media AI ab jetzt bei dir.',
    untitled: 'Dein Video',
  },
  en: {
    ideas: (n: number) => (n === 1 ? 'Your idea for today is here' : `Your ${n} ideas for today are here`),
    planAt: (time: string) => `Planned for ${time}`,
    planToday: 'Planned for today',
    published: (platform: string) => `Your video is live on ${platform}`,
    draft: (platform: string) => `Your video is waiting in ${platform}`,
    draftBody: 'Open the draft there and tap Post.',
    failed: (platform: string) => `${platform} did not work`,
    failedBody: 'Tap here to try again.',
    evening: 'Nothing posted yet today',
    eveningBody: (title: string) => `How about this: ${title}`,
    review: 'A new episode is waiting for you',
    missed: 'No post today',
    missedBody: (name: string) => `There was no approved episode for ${name}.`,
    topics: 'Running low on topics',
    topicsBody: (name: string, n: number) =>
      `${name}: ${n} checked topic${n === 1 ? '' : 's'} left. Take a look at the suggestions.`,
    test: 'Reminders are on',
    testBody: 'This is how Max Media AI will reach you.',
    untitled: 'Your video',
  },
};

export function messageFor({ kind, ref, language, data }: Notification): Message {
  const t = TEXTS[language === 'en' ? 'en' : 'de'];
  const title = str(data.title).slice(0, 140);
  const tag = `${kind}:${ref}`;
  if (kind === 'ideas') return { title: t.ideas(Number(data.count) || 1), body: title, url: '', tag };
  if (kind === 'plan')
    return { title: str(data.time) ? t.planAt(str(data.time)) : t.planToday, body: title, url: 'plan', tag };
  if (kind === 'post') {
    const platform = PLATFORMS[str(data.platform)] ?? str(data.platform);
    const body = title || t.untitled;
    if (data.status === 'published') return { title: t.published(platform), body, url: 'insights', tag };
    if (data.status === 'draft') return { title: t.draft(platform), body: t.draftBody, url: 'insights', tag };
    return { title: t.failed(platform), body: str(data.error) || t.failedBody, url: 'insights', tag };
  }
  if (kind === 'evening') return { title: t.evening, body: t.eveningBody(title), url: '', tag };
  if (kind === 'series') {
    if (data.status === 'topics')
      return { title: t.topics, body: t.topicsBody(title, Number(data.count) || 0), url: 'series/topics', tag };
    if (data.status === 'missed') return { title: t.missed, body: t.missedBody(title), url: 'series', tag };
    return { title: t.review, body: title, url: `episode/${str(data.episode)}`, tag };
  }
  return { title: t.test, body: t.testBody, url: '', tag };
}
