/**
 * Beispieldaten für den Demo-Modus (D-083). Alles ist erfunden und rechnet ab „jetzt“, damit Kalender, Wochenziel und
 * Verlauf immer gefüllt aussehen. Creator heißen absichtlich „Demo Creator“, damit niemand Echtem Zahlen angedichtet
 * werden. Die Texte sind Inhalte wie von einem Nutzer, keine Oberfläche, und stehen deshalb nicht in i18n.
 */
import { DEMO_CLIPS, DEMO_MUSIC } from '@/features/demo/files';
import { berlinDate } from '@/features/ideas/date';
import { timelineSchema } from '@/features/editor/timeline';
import type { Overview } from '@/features/plans/billing';
import { AUTOPILOT_VIDEOS, EXPORTS, PRICES } from '@/features/plans/model';
import { webAppUrl } from '@/lib/basePath';
import type { Database, Json } from '@/lib/database.types';

type Tables = Database['public']['Tables'];
export type DemoTable = keyof Tables;
export type DemoDb = { [T in DemoTable]?: Tables[T]['Row'][] };
type Row<T extends DemoTable> = Tables[T]['Row'];

const USER = 'demo-user';
export const DEMO_BRAND = 'demo-brand';
const DEMO_CAMPAIGN = 'demo-campaign';
const DEMO_SERIES = 'demo-series';
const DAY = 86_400_000;
const REELS = 'https://www.instagram.com/reels/';
const PLATFORMS = ['instagram', 'tiktok', 'youtube'] as const;
type Platform = (typeof PLATFORMS)[number];

type VideoSeed = {
  id: string;
  title: string;
  /** Titelbild in public/demo */
  cover: string;
  caption: string;
  /** Vor so vielen Tagen veröffentlicht */
  ago: number;
  views: Record<Platform, number>;
  /** Ø angesehen auf Instagram, in Sekunden */
  watch: number;
};

const HOOK_TEST = { id: 'prompt', a: 'Dieser Prompt schreibt meine Mails', b: 'Ich tippe keine Mail mehr selbst' };
const VIDEOS: VideoSeed[] = [
  {
    id: 'tools',
    title: '3 KI-Tools, die mir 5 Stunden pro Woche sparen',
    cover: 'tools',
    caption: 'Welches Tool testest du zuerst? Speicher dir das Video für Montag.',
    ago: 1,
    views: { instagram: 18_400, tiktok: 31_200, youtube: 4_900 },
    watch: 9.4,
  },
  {
    id: 'woche',
    title: 'Eine Woche Content in 30 Minuten planen',
    cover: 'woche',
    caption: 'So sieht mein Sonntagabend aus. Schreib „Plan“ und ich schicke dir meine Vorlage.',
    ago: 2,
    views: { instagram: 12_700, tiktok: 8_300, youtube: 2_100 },
    watch: 8.1,
  },
  {
    id: 'prompt',
    title: 'Dieser Prompt schreibt meine Mails',
    cover: 'prompt',
    caption: 'Der ganze Prompt steht in den Kommentaren.',
    ago: 3,
    views: { instagram: 46_800, tiktok: 22_500, youtube: 7_400 },
    watch: 11.2,
  },
  {
    id: 'setup',
    title: 'Mein Setup für 0 Euro',
    cover: 'setup',
    caption: 'Fenster, Handy, Bücherstapel. Mehr brauchst du am Anfang nicht.',
    ago: 4,
    views: { instagram: 6_200, tiktok: 14_900, youtube: 1_300 },
    watch: 6.7,
  },
  {
    id: 'fehler',
    title: '5 Fehler beim Gründen neben dem Studium',
    cover: 'fehler',
    caption: 'Nummer 3 hat mich ein halbes Jahr gekostet.',
    ago: 6,
    views: { instagram: 9_800, tiktok: 5_600, youtube: 11_300 },
    watch: 10.3,
  },
  {
    id: 'tabelle',
    title: 'Fertige Tabelle in 10 Sekunden',
    cover: 'tabelle',
    caption: 'Screenshot rein, Tabelle raus. Schick das jemandem, der noch abtippt.',
    ago: 9,
    views: { instagram: 88_100, tiktok: 141_000, youtube: 23_600 },
    watch: 12.8,
  },
  {
    id: 'abos',
    title: 'Diese Abos brauchst du nicht',
    cover: 'abos',
    caption: 'Ich habe alle gekündigt und nichts vermisst.',
    ago: 13,
    views: { instagram: 15_300, tiktok: 9_100, youtube: 3_800 },
    watch: 7.9,
  },
  {
    id: 'tage30',
    title: 'Was nach 30 Tagen täglich Posten passiert',
    cover: 'tage30',
    caption: 'Ehrliche Zahlen, ohne Schönreden.',
    ago: 19,
    views: { instagram: 27_900, tiktok: 18_700, youtube: 9_200 },
    watch: 9.9,
  },
  {
    id: 'hook',
    title: 'Die ersten 3 Sekunden entscheiden',
    cover: 'hook',
    caption: 'Drei Einstiege, die du sofort übernehmen kannst.',
    ago: 40,
    views: { instagram: 33_500, tiktok: 12_400, youtube: 6_700 },
    watch: 8.8,
  },
];

/** Uhrzeiten der Veröffentlichung, damit auch die beste Uhrzeit etwas zu zeigen hat (D-119) */
const HOURS: Record<string, number> = { woche: 12, setup: 12, fehler: 12, abos: 12 };

const IDEAS = [
  {
    id: 'demo-idea-1',
    title: 'Ich habe meinen Feierabend zurück: 3 Aufgaben, die jetzt KI macht',
    hook: 'Diese drei Aufgaben mache ich nie wieder selbst.',
    script:
      'Diese drei Aufgaben mache ich nie wieder selbst.\n\nErstens: Mails sortieren. Die KI markiert, was heute wichtig ist, den Rest lese ich freitags.\n\nZweitens: Meetings zusammenfassen. Ich bekomme drei Stichpunkte und eine Aufgabe.\n\nDrittens: Rechnungen abtippen. Foto machen, fertig.\n\nMacht zusammen fünf Stunden pro Woche. Welche Aufgabe gibst du als Erstes ab?',
    environment: 'Schreibtisch am Fenster, Tageslicht von vorn. Handy auf Augenhöhe, Laptop offen neben dir.',
    shots: [
      ['Nah am Gesicht', 'Hook direkt in die Kamera, ohne Begrüßung.', 3],
      ['Bildschirm', 'Volles Postfach, dann die sortierte Ansicht.', 8],
      ['Halbtotale', 'Laptop zuklappen und aufstehen.', 5],
    ],
    caption: 'Welche Aufgabe gibst du als Erstes ab?',
    hashtags: ['#ki', '#produktivität', '#gründer', '#zeitsparen'],
    time: '17:30',
    clip: 'tools',
    reel: ['Drei Aufgaben, die ich nie wieder mache', 2_400_000, 91_000, 1_240, 18_300],
    why: 'Der Einstieg verspricht sofort einen Nutzen, und jede Aufgabe ist in fünf Sekunden erklärt.',
    status: 'new',
  },
  {
    id: 'demo-idea-2',
    title: 'Vom Rohclip zum fertigen Reel in 10 Minuten',
    hook: 'Zehn Minuten. Mehr Zeit bekommt kein Video von mir.',
    script:
      'Zehn Minuten. Mehr Zeit bekommt kein Video von mir.\n\nMinute eins bis drei: alles raus, was keine neue Info bringt.\n\nMinute vier bis sieben: Untertitel, groß und in der Mitte.\n\nMinute acht bis zehn: ein Satz als Hook, Musik leise drunter, fertig.\n\nPerfekt ist es nie. Online ist es heute.',
    environment: 'Sofa oder Café, Handy in der Hand. Der Schnitt läuft als Bildschirmaufnahme mit.',
    shots: [
      ['Bildschirm', 'Zeitleiste mit vielen Clips, der Timer startet.', 4],
      ['Von oben', 'Finger schneiden am Handy.', 8],
      ['Vorher und nachher', 'Rohclip links, fertiges Reel rechts.', 6],
    ],
    caption: 'Speicher dir die zehn Minuten für dein nächstes Video.',
    hashtags: ['#reelstipps', '#videoschnitt', '#contentcreator'],
    time: '12:15',
    clip: 'woche',
    reel: ['So schneide ich ein Reel in 10 Minuten', 1_100_000, 47_500, 830, 9_600],
    why: 'Der sichtbare Timer hält die Leute bis zum Ende dabei.',
    status: 'accepted',
  },
  {
    id: 'demo-idea-3',
    title: 'Warum mein schlechtestes Video die meisten Follower brachte',
    hook: 'Dieses Video wollte ich löschen. Dann kamen 2.000 Follower.',
    script:
      'Dieses Video wollte ich löschen. Dann kamen 2.000 Follower.\n\nDas Licht war schlecht, ich habe mich versprochen. Aber ich habe eine Frage beantwortet, die alle haben.\n\nSeitdem frage ich mich vor jedem Dreh nur eins: Wem hilft das heute?\n\nWelches Video traust du dich nicht zu posten?',
    environment: 'Spaziergang draußen, Handy in der Hand. Wackeln ist erlaubt.',
    shots: [
      ['Selfie im Gehen', 'Hook, während du losläufst.', 4],
      ['Bildschirm', 'Das alte Video mit seinen Zahlen.', 6],
      ['Selfie im Stehen', 'Die Frage zum Schluss, dann kurz Pause.', 5],
    ],
    caption: 'Welches Video traust du dich nicht zu posten?',
    hashtags: ['#creatorleben', '#mutzurlücke', '#gründerleben'],
    time: '19:00',
    clip: 'hook',
    reel: ['Mein peinlichstes Video lief am besten', 3_800_000, 164_000, 2_900, 27_400],
    why: 'Ehrliche Geschichten werden öfter geteilt als perfekte Tipps.',
    status: 'new',
  },
] as const;

const TRENDS = [
  ['Ein Prompt, der jede Präsentation rettet', 'tools', 4_600_000, 212_000, 'KI'],
  ['Mein Morgen als Gründer, ehrlich', 'abend', 3_900_000, 187_000, 'Alltag'],
  ['Das kostet mich mein Business im Monat', 'abos', 2_700_000, 98_000, 'Geld'],
  ['Drei Tastenkürzel, die niemand kennt', 'tabelle', 2_200_000, 121_000, 'Tipps'],
  ['Ich habe einen Tag lang nur KI arbeiten lassen', 'woche', 1_800_000, 76_000, 'KI'],
  ['So antworte ich auf 100 Mails', 'prompt', 1_300_000, 58_000, 'Tipps'],
] as const;

const SUBTITLES = [
  [0, 1.8, 'Zehn Minuten. Mehr nicht.'],
  [1.8, 3, 'So entsteht mein Video.'],
  [3, 5.1, 'Zuerst fliegt alles raus,'],
  [5.1, 7, 'was keine neue Info bringt.'],
  [7, 8.6, 'Dann nur noch posten.'],
  [8.6, 10, 'Fertig!'],
] as const;

export const demoSegments = () => SUBTITLES.map(([start, end, text]) => ({ start, end, text }));
const image = (name: string) => webAppUrl(`/demo/${name}.jpg`);
const clip = (name: string) => webAppUrl(`/demo/${name}.mp4`);
/** Echte Aufnahmen in public/demo, je ein .mp4 mit Titelbild .jpg (D-147) */
const CLIPS = ['abos', 'fehler', 'hook', 'prompt', 'setup', 'tabelle', 'tage30', 'tools', 'woche', 'abend'];

/** Fertiges Video eines Demo-Projekts. */
export const demoVideo = (path: string) => {
  const name = /^demo\/(\w+)\./.exec(path)?.[1] ?? '';
  return clip(CLIPS.includes(name) ? name : (CLIPS[path.length % CLIPS.length] as string));
};

/** Abo-Seite: aktives Abo mit Verbrauch und Münzen. Kaufen geht in der Demo nicht. */
export function demoBilling(now: Date): Overview {
  const resetsAt = new Date(now.getTime() + 18 * DAY).toISOString();
  return {
    plan: 'autopilot',
    enforced: true,
    canBuy: false,
    test: false,
    coins: 120,
    usage: {
      export: { used: 24, limit: EXPORTS.autopilot, period: 'month', resetsAt },
      post: { used: 27, limit: null, period: null, resetsAt: null },
      preset_video: { used: 11, limit: AUTOPILOT_VIDEOS, period: 'month', resetsAt },
    },
    subscription: {
      id: 'demo-contract',
      plan: 'autopilot',
      billing: 'yearly',
      amount: PRICES.autopilot.yearly,
      periodEnd: new Date(now.getTime() + 260 * DAY).toISOString(),
      cancels: false,
    },
  };
}

/** Folgen des Autopiloten, neueste zuerst: Titel, Status, Termin in Tagen ab heute */
const EPISODES: [title: string, status: string, days: number][] = [
  ['Was kostet ein Netflix-Abend wirklich?', 'producing', 4],
  ['Wer verdient an deinem Kaffee?', 'review', 3],
  ['Wohin gehen 50 Euro an der Tankstelle?', 'scheduled', 2],
  ['Was bleibt von deinem Sneaker-Preis?', 'scheduled', 1],
  ['Wer verdient an einer Pizza?', 'posted', -1],
  ['Wohin gehen 10 Euro im Kino?', 'posted', -2],
  ['Was kostet ein T-Shirt in der Herstellung?', 'posted', -3],
];

/** Drei Tagesideen für eine Nische; auch für Nischen, die man in der Demo selbst anlegt. */
export function demoIdeas(brandId: string, now: Date): Pick<Required<DemoDb>, 'daily_ideas' | 'idea_references'> {
  const own = brandId !== DEMO_BRAND;
  const at = now.toISOString();
  const id = (base: string) => (own ? `${base}-${brandId}` : base);
  return {
    daily_ideas: IDEAS.map((i, n) => ({
      id: id(i.id),
      user_id: USER,
      brand_id: brandId,
      source: 'daily',
      // Nicht „demo“, sonst bietet Heute an, Vorlagen-Ideen neu zu erstellen
      generator: 'sample',
      idea_date: berlinDate(now),
      position: n + 1,
      status: own ? 'new' : i.status,
      title: i.title,
      hook: i.hook,
      script: i.script,
      environment: i.environment,
      shot_list: i.shots.map(([shot, description, durationSeconds]) => ({ shot, description, durationSeconds })),
      caption: i.caption,
      hashtags: [...i.hashtags],
      platforms: [...PLATFORMS],
      best_time: i.time,
      cover_image_url: image(i.clip),
      cover_video_url: clip(i.clip),
      cover_credit: null,
      campaign_id: null,
      format_id: null,
      format_part: null,
      prompt: null,
      visual_query: null,
      created_at: at,
      updated_at: at,
    })),
    idea_references: IDEAS.map((i, n) => ({
      id: id(`demo-ref-${n + 1}`),
      idea_id: id(i.id),
      user_id: USER,
      url: REELS,
      platform: 'instagram',
      creator_handle: 'Demo Creator',
      why_it_works: i.why,
      is_source: true,
      title: i.reel[0],
      view_count: i.reel[1],
      like_count: i.reel[2],
      comment_count: i.reel[3],
      share_count: i.reel[4],
      video_url: clip(i.clip),
      thumbnail_url: image(i.clip),
      created_at: at,
    })),
  };
}

/** Schnitt eines Demo-Projekts: drei Clips, Hook, Untertitel und Musik, damit jede Spur im Studio gefüllt ist. */
function demoTimeline(title: string, cover: string, exported: boolean): NonNullable<Json> {
  return timelineSchema.parse({
    clips: DEMO_CLIPS.map(({ use, ...c }, i) => ({ ...c, start: 0, end: use, filter: i === 1 ? 'vivid' : 'none' })),
    subtitles: demoSegments(),
    captionStyle: 'word',
    texts: [{ id: 'demo-text', text: title, start: 0, end: 3, y: 0.2, size: 84, style: 'box' }],
    audio: [
      { id: DEMO_MUSIC.id, kind: 'music', name: 'Ruhige Musik', size: 0, duration: DEMO_MUSIC.seconds, volume: 0.25 },
    ],
    cover,
    exported,
  }) as NonNullable<Json>;
}

/** Gesamtaufrufe am Ende von Tag `age` (0 = Tag der Veröffentlichung): anfangs steil, dann flach. */
const grown = (views: number, age: number) => Math.round(views * (1 - Math.exp(-(age + 1) / 2.2)));

export function createDemoDb(now = new Date()): DemoDb {
  const at = now.toISOString();
  const stamps = { created_at: at, updated_at: at };
  /** Uhrzeit des Geräts an einem Tag relativ zu heute */
  const when = (days: number, hour: number, minute = 0) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute);
  const day = (days: number) => {
    const d = when(days, 12);
    const two = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  };

  const project = (id: string, title: string, cover: string, more: Partial<Row<'projects'>> = {}): Row<'projects'> => ({
    id: `demo-project-${id}`,
    user_id: USER,
    brand_id: DEMO_BRAND,
    idea_id: null,
    campaign_id: null,
    asset_ids: [],
    title,
    caption: '',
    status: 'ready',
    output_path: `demo/${id}.mp4`,
    rendered_at: at,
    timeline_json: demoTimeline(title, cover, more.status !== 'draft'),
    ...stamps,
    ...more,
  });
  const post = (id: string, platform: string, more: Partial<Row<'posts'>>): Row<'posts'> => ({
    id: `demo-post-${id}-${platform}`,
    user_id: USER,
    brand_id: DEMO_BRAND,
    project_id: `demo-project-${id}`,
    social_account_id: `demo-account-${platform}`,
    platform,
    status: 'published',
    method: 'api',
    source: 'human',
    agent_id: null,
    ai_generated: false,
    trial: false,
    variant: null,
    hook: null,
    caption: '',
    container_id: null,
    error: null,
    episode_variant_id: null,
    external_post_id: null,
    permalink: null,
    published_at: null,
    scheduled_at: null,
    video_path: `demo/${id}.mp4`,
    ...stamps,
    ...more,
  });

  const projects: Row<'projects'>[] = [
    project('entwurf', IDEAS[1].title, image('woche'), {
      idea_id: IDEAS[1].id,
      status: 'draft',
      output_path: null,
      rendered_at: null,
      caption: IDEAS[1].caption,
    }),
    project('abend', 'Meine Abendroutine als Gründer', image('abend'), {
      caption: 'Handy weg um neun. Meistens.',
      created_at: when(0, 9).toISOString(),
    }),
    ...VIDEOS.map((v) =>
      project(v.id, v.title, image(v.cover), {
        campaign_id: v.id === 'tools' ? DEMO_CAMPAIGN : null,
        caption: v.caption,
        created_at: when(-v.ago - 1, 15).toISOString(),
      }),
    ),
  ];

  const posts: Row<'posts'>[] = VIDEOS.flatMap((v) =>
    PLATFORMS.map((platform, i) => {
      const published = when(-v.ago, HOURS[v.id] ?? 18, 30 + i * 5).toISOString();
      return post(v.id, platform, { caption: v.caption, published_at: published, created_at: published });
    }),
  );
  posts.push(
    // Wartet bei TikTok auf die Freigabe, der Rest ist fest eingeplant
    post('abend', 'tiktok', { status: 'draft', caption: 'Handy weg um neun. Meistens.' }),
    post('abend', 'instagram', { status: 'planned', scheduled_at: when(1, 18).toISOString() }),
    post('abend', 'youtube', { status: 'planned', scheduled_at: when(1, 18, 15).toISOString() }),
  );

  const videos = VIDEOS.flatMap((v) =>
    PLATFORMS.map((platform, i): Row<'social_videos'> => {
      const views = v.views[platform];
      const published = when(-v.ago, HOURS[v.id] ?? 18, 30 + i * 5).toISOString();
      const youtube = platform === 'youtube';
      return {
        id: `demo-video-${v.id}-${platform}`,
        user_id: USER,
        social_account_id: `demo-account-${platform}`,
        post_id: `demo-post-${v.id}-${platform}`,
        group_id: `demo-project-${v.id}`,
        platform,
        external_id: `demo-${v.id}`,
        title: v.title,
        caption: v.caption,
        permalink: null,
        cover_url: image(v.cover),
        published_at: published,
        views,
        likes: Math.round(views * (0.052 + i * 0.011)),
        comments: Math.round(views * 0.0042),
        // Wie in echt: YouTube nennt weder Geteilt noch Gespeichert, Reichweite kommt nur von Instagram (D-078)
        shares: youtube ? null : Math.round(views * 0.013),
        saves: platform === 'instagram' ? Math.round(views * 0.021) : null,
        reach: platform === 'instagram' ? Math.round(views * 0.78) : null,
        avg_watch_ms: platform === 'instagram' ? v.watch * 1000 : null,
        skip_rate: null,
        trial: false,
        synced_at: at,
        created_at: published,
      };
    }),
  );
  // Hook-Test (D-148): dasselbe Video mit zwei Einstiegen, der zweite hält die Leute besser
  const tested = `demo-project-${HOOK_TEST.id}`;
  const firstPost = posts.find((p) => p.project_id === tested && p.platform === 'instagram');
  const firstVideo = videos.find((v) => v.post_id === firstPost?.id);
  if (firstPost && firstVideo) {
    Object.assign(firstPost, { trial: true, variant: 'a', hook: HOOK_TEST.a });
    Object.assign(firstVideo, { trial: true, skip_rate: 46 });
    posts.push({ ...firstPost, id: `${firstPost.id}-b`, variant: 'b', hook: HOOK_TEST.b });
    const views = Math.round((firstVideo.views ?? 0) * 1.1);
    videos.push({
      ...firstVideo,
      id: `${firstVideo.id}-b`,
      post_id: `${firstPost.id}-b`,
      external_id: `${firstVideo.external_id}-b`,
      views,
      skip_rate: 31,
      avg_watch_ms: Math.round((firstVideo.avg_watch_ms ?? 0) * 1.3),
    });
  }
  const days = VIDEOS.flatMap((v) =>
    PLATFORMS.flatMap((platform) => {
      const last = grown(v.views[platform], v.ago);
      return Array.from({ length: Math.min(v.ago + 1, 15) }, (_, n): Row<'social_video_days'> => ({
        video_id: `demo-video-${v.id}-${platform}`,
        user_id: USER,
        day: day(-n),
        // So skaliert, dass heute genau die Gesamtzahl herauskommt
        views: Math.round((v.views[platform] * grown(v.views[platform], v.ago - n)) / last),
      }));
    }),
  );

  const plan = (id: string, title: string, more: Partial<Row<'content_plan'>> = {}): Row<'content_plan'> => ({
    id: `demo-plan-${id}`,
    user_id: USER,
    brand_id: DEMO_BRAND,
    title,
    note: '',
    idea_id: null,
    reel_url: null,
    reel_creator: null,
    planned_on: null,
    planned_time: null,
    done_at: null,
    ...stamps,
    ...more,
  });

  // Autopilot (D-082): eine Folge zum Freigeben, eine in Arbeit, geplante und veröffentlichte
  const episodes: Row<'episodes'>[] = EPISODES.map(([title, status, days], i) => ({
    id: `demo-episode-${EPISODES.length - i}`,
    user_id: USER,
    series_id: DEMO_SERIES,
    topic_id: null,
    number: EPISODES.length - i,
    title,
    status,
    script: {
      fassungen: { de: { caption: `${title} Folge ${EPISODES.length - i} von „Follow the Money“.` } },
      quellen: {
        a: { titel: 'Beispielquelle 1', url: 'https://example.com/quelle-1', hinweis: 'Nur zur Ansicht in der Demo' },
        b: { titel: 'Beispielquelle 2', url: 'https://example.com/quelle-2', hinweis: 'Nur zur Ansicht in der Demo' },
      },
    },
    direction: {},
    scheduled_at: when(days, 18).toISOString(),
    approved_at: ['scheduled', 'posted'].includes(status) ? when(Math.min(days - 2, -1), 10).toISOString() : null,
    error: null,
    ...stamps,
  }));

  return {
    campaigns: [
      {
        id: DEMO_CAMPAIGN,
        user_id: USER,
        brand_id: DEMO_BRAND,
        program: 'ugcvz',
        name: 'Beispiel-App für Notizen',
        url: 'https://example.com/kampagne',
        brief:
          'Zeig die App in den ersten 5 Sekunden. 20 bis 40 Sekunden lang. Nenne eine Situation aus deinem Alltag. Keine Vergleiche mit anderen Apps.',
        tags: '#notizen @beispielapp',
        currency: 'EUR',
        per_thousand: 1.5,
        per_video: null,
        max_per_video: 60,
        ends_on: day(20),
        archived_at: null,
        ...stamps,
      },
    ],
    campaign_entries: [
      { post_id: 'demo-post-tools-instagram', user_id: USER, submitted_at: at, paid: 27.6, updated_at: at },
      { post_id: 'demo-post-tools-tiktok', user_id: USER, submitted_at: at, paid: null, updated_at: at },
    ],
    series: [
      {
        id: DEMO_SERIES,
        user_id: USER,
        brand_id: DEMO_BRAND,
        template_id: 'follow_the_money',
        active: true,
        mode: 'review',
        post_time: '18:00:00',
        timezone: 'Europe/Berlin',
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        next_number: EPISODES.length + 1,
        stock: 5,
        topics_searched_at: at,
        ...stamps,
      },
    ],
    series_channels: [{ id: 'demo-channel-de', user_id: USER, series_id: DEMO_SERIES, language: 'de', voice_id: 'a' }],
    series_accounts: PLATFORMS.map((platform) => ({
      channel_id: 'demo-channel-de',
      user_id: USER,
      platform,
      social_account_id: `demo-account-${platform}`,
    })),
    series_topics: [
      { title: 'Wohin gehen 100 Euro Miete?', status: 'proposed' },
      { title: 'Was bleibt von einem Konzertticket?', status: 'verified' },
      { title: 'Wer verdient am Döner?', status: 'verified' },
    ].map(({ title, status }, i) => ({
      id: `demo-topic-${i + 1}`,
      user_id: USER,
      series_id: DEMO_SERIES,
      title,
      // Erfundene Zahlen, die Seite dahinter gibt es nicht
      facts: (
        [
          ['gesamt', 'total', 100, 'Zusammen', 'Total'],
          ['kosten', 'part', 55, 'Kosten', 'Costs'],
          ['abgaben', 'part', 30, 'Abgaben', 'Taxes'],
          ['rest', 'result', 15, 'Was bleibt', 'What is left'],
        ] as const
      ).map(([id, role, amount, de, en]) => ({
        id,
        role,
        amount,
        unit: 'percent',
        label: { de, en },
        claim: `Beispielzahl: ${de}`,
        year: 2025,
        source: 'Beispielquelle',
        url: 'https://example.org/demo',
        check: 'found',
      })),
      status,
      checked_at: at,
      brief: {},
      attempts: 0,
      claimed_at: null,
      error: null,
      created_at: at,
    })),
    episodes,
    episode_variants: episodes.map((e) => ({
      id: `${e.id}-de`,
      user_id: USER,
      episode_id: e.id,
      language: 'de',
      status: e.status === 'producing' ? 'rendering' : 'ready',
      take: 1,
      attempts: 1,
      audio_path: null,
      project_id: null,
      render_job_id: null,
      report: null,
      error: null,
      updated_at: at,
    })),
    profiles: [
      {
        user_id: USER,
        active_brand_id: DEMO_BRAND,
        main_account_id: 'demo-account-instagram',
        demo_return_brand_id: null,
        display_name: 'Demo',
        language: 'de',
        example_platform: null,
        onboarding_completed_at: at,
        // Mit Abo, damit die Abo-Seite die Demo nicht unterbricht
        plan: 'autopilot',
        ...stamps,
      },
    ],
    plans: [{ id: 'autopilot', name: 'Autopilot', limits: { brands: 2 }, quotas: {}, sort: 4 }],
    brands: [
      {
        id: DEMO_BRAND,
        user_id: USER,
        name: 'KI für Gründer',
        niche: 'KI-Tools und ehrliche Einblicke für junge Gründer',
        goal: 'followers',
        audience_description: 'Studierende und Berufseinsteiger, die nebenbei etwas Eigenes aufbauen.',
        audience_age_min: 18,
        audience_age_max: 34,
        audience_groups: ['Studierende', 'Selbstständige'],
        audience_interests: ['KI', 'Startups', 'Produktivität'],
        audience_pain_points: ['Zu wenig Zeit', 'Kein Budget für teure Tools', 'Angst vor der Kamera'],
        audience_region: 'dach',
        camera_style: 'both',
        content_pillars: ['KI-Tools', 'Gründeralltag', 'Schnelle Tipps'],
        style_notes: null,
        icon: 'rocket',
        avatar: null,
        tone: 'casual',
        extra_notes: '',
        platforms: [...PLATFORMS],
        posting_frequency_per_week: 7,
        language: 'de',
        trend_tags: ['ki tools', 'gründer', 'produktivität'],
        is_demo: false,
        ...stamps,
      },
    ],
    ...demoIdeas(DEMO_BRAND, now),
    projects,
    posts,
    social_accounts: PLATFORMS.map((platform) => ({
      id: `demo-account-${platform}`,
      user_id: USER,
      brand_id: null,
      platform,
      provider: platform,
      external_profile_id: `demo-${platform}`,
      display_name: '@dein.profil',
      status: 'connected',
      language: 'de',
      insights_error: null,
      insights_synced_at: at,
      ...stamps,
    })),
    social_videos: videos,
    social_video_days: days,
    content_plan: [
      plan('1', IDEAS[1].title, { idea_id: IDEAS[1].id, planned_on: day(0), planned_time: '18:00' }),
      plan('2', 'Kundenfrage der Woche beantworten', { planned_on: day(2), planned_time: '12:15' }),
      plan('3', IDEAS[0].title, { idea_id: IDEAS[0].id, planned_on: day(3), planned_time: '17:30' }),
      plan('4', 'Drei Hooks für nächste Woche testen', { planned_on: day(5), planned_time: '19:00' }),
      plan('5', 'Interview mit einer Gründerin drehen', { planned_on: day(8), planned_time: '10:00' }),
      plan('6', 'Monatsrückblick mit ehrlichen Zahlen', { planned_on: day(12), planned_time: '18:00' }),
      plan('7', 'Thumbnail-Vorlage überarbeiten', { planned_on: day(-1), done_at: when(-1, 20).toISOString() }),
      ...(
        [
          ['Büro-Tour in 20 Sekunden', -5],
          ['Reaktion auf einen Kommentar', -8],
          ['Drei Bücher für Gründer', -11],
          ['Vorher und nachher: mein Schnitt', -16],
          ['Umfrage auswerten', -22],
          ['Kurzes Update zur Woche', 1],
          ['Fragen aus den Kommentaren sammeln', 4],
          ['Neue Serie testen', 15],
          ['Zwei Videos am Stück drehen', 18],
          ['Kooperation besprechen', 22],
        ] as const
      ).map(([title, d]) =>
        plan(`tag${d}`, title, {
          planned_on: day(d),
          planned_time: d > 0 ? '16:00' : null,
          done_at: d < 0 ? when(d, 20).toISOString() : null,
        }),
      ),
      plan('8', 'Q&A: Eure Fragen zu KI im Studium'),
      plan('9', TRENDS[0][0], { reel_url: REELS, reel_creator: 'Demo Creator' }),
      plan('10', 'Ein Tag ohne KI, geht das noch?'),
      plan('11', 'Mein Schreibtisch, früher und heute'),
    ],
    trend_topics: (
      [
        [
          'Ein Prompt statt Handarbeit',
          'Vorher mühsam, dann erledigt es ein einziger Satz an die KI.',
          14,
          true,
          [0, 5, 3],
        ],
        [
          'Ehrlicher Gründer-Alltag',
          'Direkt in die Kamera erzählen, was der Tag wirklich gebracht hat.',
          9,
          true,
          [1, 4],
        ],
        ['Was mein Business kostet', 'Alle Abos und Ausgaben offen auf dem Tisch, Summe am Ende.', 6, true, [2]],
        ['Versteckte Tastenkürzel', 'Bildschirmaufnahme mit drei Tricks in unter 20 Sekunden.', 2, false, [3]],
      ] as const
    ).map(([title, summary, count, hot, picks], i) => ({
      id: `demo-topic-${i + 1}`,
      user_id: USER,
      brand_id: DEMO_BRAND,
      found_on: berlinDate(now),
      rank: i + 1,
      title,
      summary,
      posts: count,
      hot,
      reels: picks.map((n) => ({
        url: REELS,
        platform: 'instagram',
        creator_handle: ['demo-creator', 'demo-studio', 'demo-buero'][n % 3]!,
        video_url: clip(TRENDS[n]![1]),
        thumbnail_url: image(TRENDS[n]![1]),
        title: TRENDS[n]![0],
        view_count: TRENDS[n]![2],
        like_count: TRENDS[n]![3],
        comment_count: null,
        share_count: null,
      })),
      creators: [],
      created_at: at,
    })),
    trend_reels: TRENDS.map(([title, cover, views, likes, tag], i) => ({
      id: `demo-trend-${i + 1}`,
      user_id: USER,
      brand_id: DEMO_BRAND,
      platform: 'instagram',
      url: REELS,
      // Bindestriche gibt es in echten Instagram-Namen nicht
      creator_handle: ['demo-creator', 'demo-studio', 'demo-buero'][i % 3]!,
      title,
      rank: i + 1,
      found_on: berlinDate(now),
      view_count: views,
      like_count: likes,
      comment_count: Math.round(likes / 60),
      share_count: Math.round(likes / 7),
      duration_seconds: 14 + i * 3,
      hashtags: ['ki', 'gründer', tag.toLowerCase(), 'reels'].filter((x, n, all) => all.indexOf(x) === n),
      sound: i % 2 ? 'Ruhiger Beat' : 'Originalton',
      transcript: null,
      posted_at: new Date(now.getTime() - (i + 2) * DAY).toISOString(),
      thumbnail_url: image(cover),
      video_url: clip(cover),
      created_at: at,
    })),
    brand_accounts: PLATFORMS.map((platform) => ({
      id: `demo-handle-${platform}`,
      user_id: USER,
      brand_id: DEMO_BRAND,
      platform,
      handle: 'dein.profil',
      ...stamps,
    })),
    brand_formats: [
      ['Tool der Woche', 'Ein Tool, ein Nutzen, 20 Sekunden.', 8, 4],
      ['Gründer-Tagebuch', 'Was diese Woche schiefging und was ich daraus lerne.', 12, 7],
    ].map(([name, intro, parts, next], i) => ({
      id: `demo-format-${i + 1}`,
      user_id: USER,
      brand_id: DEMO_BRAND,
      name: String(name),
      intro: String(intro),
      style: 'Direkt in die Kamera, schnelle Schnitte',
      parts: Number(parts),
      next_part: Number(next),
      active: true,
      ...stamps,
    })),
    viral_references: [
      {
        id: 'demo-model-1',
        user_id: USER,
        brand_id: DEMO_BRAND,
        niche: 'KI für Gründer',
        // Bindestriche gibt es in echten Instagram-Namen nicht
        url: 'https://www.instagram.com/demo-creator/',
        platform: 'instagram',
        creator_handle: 'Demo Creator',
        notes: 'Starker Einstieg, klare Schnitte',
        added_at: at,
      },
    ],
  };
}
