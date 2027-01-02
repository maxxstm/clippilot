// Max-Media-AI-Vorschau: läuft komplett im Browser (ohne Login/Server), für die Handy-Demo als Artifact.
// Nutzt dieselbe Logik wie die App: Demo-Ideen-Generator, Timeline, Browser-Rendering.
import { DemoIdeaGenerator } from '../../supabase/functions/_shared/ideas/demoGenerator.ts';
import type { GeneratedIdea } from '../../supabase/functions/_shared/ideas/types.ts';
import { BrowserRenderEngine, RenderError, probeDuration } from '../../apps/mobile/src/features/editor/renderEngine';
import {
  MAX_DURATION,
  addClip,
  addSubtitle,
  clipLength,
  emptyTimeline,
  formatSeconds,
  moveClip,
  removeClip,
  removeSubtitle,
  totalDuration,
  trimClip,
  updateSubtitle,
  validateTimeline,
  type Timeline,
} from '../../apps/mobile/src/features/editor/timeline';

type Profile = {
  niche: string;
  audience: string;
  pain: string;
  interest: string;
  platforms: string[];
  frequency: number;
  id: string;
  accounts: Record<string, string>;
  formats: Fmt[];
  reels: string[];
};
type Fmt = {
  id: string;
  name: string;
  intro: string;
  style: string;
  parts: number;
  next: number;
  active: boolean;
  lastDate?: string;
};
type CustomIdea = { key: string; topic: string; idea: GeneratedIdea; nicheId?: string };
type Project = {
  id: string;
  title: string;
  caption: string;
  timeline: Timeline;
  ideaKey: string | null;
  rendered: boolean;
  created: number;
};
type Post = { id: string; projectId?: string; projectTitle: string; platform: string; at: number };
type State = {
  profile: Profile;
  niches: Profile[];
  activeId: string;
  prepared: Record<string, true>;
  custom: CustomIdea[];
  projects: Project[];
  posts: Post[];
};

const KEY = 'clippilot-preview-v4';
const DEMO_KEY = 'clippilot-preview-demo';
const P: Record<string, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  snapchat: 'Snapchat',
};
const ACCOUNT_PLATFORMS = ['instagram', 'tiktok', 'youtube', 'snapchat'];
const today = new Date();
const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const newId = () => Math.random().toString(36).slice(2, 10);
const blankNiche = (niche: string): Profile => ({
  id: newId(),
  niche,
  audience: '',
  pain: '',
  interest: '',
  platforms: ['instagram', 'tiktok', 'youtube'],
  frequency: 3,
  accounts: {},
  formats: [],
  reels: [],
});
const firstNiche: Profile = {
  id: 'n1',
  niche: 'Fitness',
  audience: 'Berufstätige zwischen 25 und 40 mit wenig Zeit',
  pain: 'keine Zeit fürs Gym',
  interest: 'Meal Prep',
  platforms: ['instagram', 'tiktok', 'youtube'],
  frequency: 5,
  accounts: {},
  formats: [],
  reels: [],
};
// Max, 2026-12-16: keine vorgegebene Nische, die Vorschau startet leer
const defaults: State = {
  profile: undefined as unknown as Profile,
  niches: [],
  activeId: '',
  prepared: {},
  custom: [],
  projects: [],
  posts: [],
};
const DEFAULTS_JSON = JSON.stringify(defaults);
let real: State = JSON.parse(DEFAULTS_JSON) as State;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) real = { ...defaults, ...JSON.parse(raw) };
} catch {
  /* ohne Speicher weiter */
}
const relink = (st: State) => {
  st.profile = st.niches.find((n) => n.id === st.activeId) ?? st.niches[0]!;
  if (st.profile) st.activeId = st.profile.id;
};
relink(real);

/** Kennzahlen der viralen Vorlage pro Idee (Demo; live kommen sie von Apify). */
type Source = {
  creator: string;
  title: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  why: string;
};
const DEMO_SOURCES: Source[] = [
  {
    creator: 'mythbuster.fit',
    title: '10.000 Schritte – Mythos oder Fakt?',
    views: 2400000,
    likes: 182000,
    comments: 3100,
    shares: 41000,
    why: 'Mythos-Check mit klarer Auflösung hält bis zum Ende.',
  },
  {
    creator: 'desk.mobility',
    title: 'Du sitzt gerade krumm. Ja, du.',
    views: 5100000,
    likes: 390000,
    comments: 5200,
    shares: 120000,
    why: 'Direkte Ansprache plus sofort nachmachbare Übung.',
  },
  {
    creator: 'prep.in.20',
    title: 'Meal Prep in 20 Minuten für 3 Tage',
    views: 3700000,
    likes: 240000,
    comments: 2800,
    shares: 95000,
    why: 'Ergebnis zuerst zeigen, dann der Weg dorthin.',
  },
];
function makeDemo(): State {
  const n: Profile = {
    ...structuredClone(firstNiche),
    id: 'demo',
    niche: 'Fitness für Berufstätige',
    accounts: { instagram: 'fit.im.alltag', tiktok: 'fitimalltag', youtube: 'FitImAlltag', snapchat: 'fitalltag' },
    formats: [
      {
        id: 'f1',
        name: 'Mythos-Montag',
        intro: 'Stimmt das wirklich? Ich check das für dich.',
        style: 'Green-Screen, schnelle Schnitte, Daumen hoch oder runter',
        parts: 8,
        next: 3,
        active: true,
        lastDate: dateKey,
      },
    ],
    reels: ['https://www.instagram.com/mythbuster.fit/', 'https://www.instagram.com/desk.mobility/'],
  };
  const day = 86400000;
  return {
    profile: n,
    niches: [n],
    activeId: 'demo',
    prepared: { demod1: true },
    custom: [],
    projects: [],
    posts: [1, 2, 3, 4].map((g) => ({
      id: `p${g}`,
      projectId: `x${g}`,
      projectTitle: `Demo-Video ${g}`,
      platform: ['instagram', 'tiktok', 'youtube'][g % 3]!,
      at: Date.now() - g * day,
    })),
  };
}
let demoOn = false;
try {
  demoOn = localStorage.getItem(DEMO_KEY) === '1';
} catch {
  /* egal */
}
let state: State = demoOn ? makeDemo() : real;
const hasNiche = () => Boolean(state.profile);
const save = () => {
  if (demoOn) return; // Demo-Daten werden nie gespeichert
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, profile: undefined }));
  } catch {
    /* egal */
  }
};
const fmtNum = (n: number) =>
  new Intl.NumberFormat('de-DE', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const kpis = (x: Source) =>
  `👁 ${fmtNum(x.views)} · ❤ ${fmtNum(x.likes)} · 💬 ${fmtNum(x.comments)} · ↗ ${fmtNum(x.shares)}`;
const sourceFor = (i: number): Source | undefined => (demoOn ? DEMO_SOURCES[i] : undefined);

// Nur in dieser Sitzung: Clips und fertige Videos
const files = new Map<string, Map<string, File>>();
const videos = new Map<string, string>();
const filesFor = (id: string) => files.get(id) ?? (files.set(id, new Map()), files.get(id)!);

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const app = document.getElementById('app')!;
const nav = document.getElementById('nav')!;
const toastEl = document.getElementById('toast')!;
let tt: number | undefined;
function toast(t: string) {
  toastEl.textContent = t;
  toastEl.classList.add('on');
  clearTimeout(tt);
  tt = window.setTimeout(() => toastEl.classList.remove('on'), 1800);
}
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Kopiert');
  } catch {
    toast('Kopieren nicht möglich');
  }
}

// ---------------- Ideen ----------------
let ideas: GeneratedIdea[] = [];
const activeFormat = () => state.profile?.formats.find((f) => f.active);
async function loadIdeas() {
  const p = state.profile;
  if (!p) {
    ideas = [];
    return;
  }
  const f = activeFormat();
  if (f && f.lastDate !== dateKey) {
    // Jeden Tag der nächste Part, nach dem letzten wieder Part 1
    if (f.lastDate) f.next = f.next >= f.parts ? 1 : f.next + 1;
    f.lastDate = dateKey;
    save();
  }
  ideas = await new DemoIdeaGenerator().generate({
    profile: {
      displayName: null,
      niche: p.niche || 'Content',
      audienceDescription: p.audience || 'deine Zielgruppe',
      ageMin: null,
      ageMax: null,
      interests: p.interest ? [p.interest] : [],
      painPoints: p.pain ? [p.pain] : [],
      tone: 'locker',
      platforms: p.platforms,
      language: 'de',
    },
    date: dateKey,
    references: [],
    format: f ? { name: f.name, intro: f.intro, style: f.style, part: f.next, parts: f.parts } : undefined,
  });
}
const captionOf = (i: GeneratedIdea) => `${i.caption}\n\n${i.hashtags.join(' ')}`;
const refs = (niche: string) => {
  const tag = encodeURIComponent(niche.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')) || 'reels';
  return [
    {
      label: 'Instagram',
      cls: 'instagram',
      url: `https://www.instagram.com/explore/tags/${tag}/`,
      note: 'Aktuelle Reels zu deiner Nische',
    },
    {
      label: 'TikTok',
      cls: 'tiktok',
      url: `https://www.tiktok.com/tag/${tag}`,
      note: 'Virale Videos unter dem Hashtag',
    },
    {
      label: 'YouTube',
      cls: 'youtube',
      url: `https://www.youtube.com/results?search_query=${tag}+%23shorts&sp=CAM%253D`,
      note: 'Meistgesehene Shorts',
    },
  ];
};
const STEPS = ['prepare', 'shoot', 'cut', 'post'] as const;
type Step = (typeof STEPS)[number];
const STEP_LABEL: Record<Step, string> = {
  prepare: 'Vorbereiten',
  shoot: 'Drehen',
  cut: 'Schneiden',
  post: 'Posten',
};
const GRADIENTS = [
  'linear-gradient(160deg,#7c3aed 0%,#db2777 100%)',
  'linear-gradient(160deg,#0891b2 0%,#7c3aed 100%)',
  'linear-gradient(160deg,#db2777 0%,#f59e0b 100%)',
];
let openStep: string | null = null;

const dk = (i: number) => `${state.profile.id}d${i}`;
const ideaByKey = (k: string): GeneratedIdea | undefined =>
  k.startsWith('c')
    ? state.custom.find((c) => c.key === k)?.idea
    : k.startsWith(`${state.profile.id}d`)
      ? ideas[Number(k.slice(state.profile.id.length + 1)) - 1]
      : undefined;
const reelEmbed = (url: string) => {
  const m = url.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(reels?|p)\/([\w-]{5,40})/i);
  return m ? `https://www.instagram.com/${m[1]!.toLowerCase() === 'p' ? 'p' : 'reel'}/${m[2]}/embed/` : null;
};
const latestProject = (k: string) => state.projects.find((p) => p.ideaKey === k);
function progressOf(k: string) {
  const proj = latestProject(k);
  const done: Record<Step, boolean> = {
    prepare: Boolean(state.prepared[k]),
    shoot: Boolean(proj && proj.timeline.clips.length > 0),
    cut: Boolean(proj?.rendered),
    post: Boolean(proj && state.posts.some((x) => x.projectId === proj.id)),
  };
  // Schritte bauen aufeinander auf: alles vor dem ersten offenen Schritt gilt als erledigt
  let current: Step | null = null;
  for (const s of STEPS) if (!done[s] && !current) current = s;
  const count = current ? STEPS.indexOf(current) : 4;
  for (const [i, s] of STEPS.entries()) done[s] = i < count;
  return { done, current, count, proj };
}
const dayKey = (t: number) => new Date(t).toDateString();
function postingStats() {
  const days = new Set(state.posts.map((x) => dayKey(x.at)));
  let streak = 0;
  const d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = new Set(state.posts.filter((x) => x.at >= monday.getTime()).map((x) => x.projectId ?? x.id)).size;
  return { streak, week };
}
function progressBar(k: string) {
  const pr = progressOf(k);
  const label = pr.current ? `${STEP_LABEL[pr.current]} · ${pr.count} von 4 Schritten` : 'Gepostet · fertig';
  return `<div class="segs" aria-hidden="true">${STEPS.map((s) => `<i class="${pr.done[s] ? 'on' : ''}"></i>`).join('')}</div><small class="seglabel">${label}</small>`;
}
const demoBtn = () =>
  `<button class="demobtn ${demoOn ? 'on' : ''}" data-demo-ask role="switch" aria-checked="${demoOn}">${demoOn ? 'DEMO AN' : 'DEMO'}</button>`;
function viewToday() {
  if (!hasNiche())
    return `<header class="row between"><h1 class="display">Heute</h1>${demoBtn()}</header>
  <div class="empty card static"><p><b>Noch keine Nische</b></p><p class="mute">Leg deine erste Nische an, dann bekommst du jeden Morgen 3 Ideen aus echten viralen Videos. Oder schau dir mit DEMO an, wie alles aussieht.</p><a class="btn pri wide" href="#profil-neu">Nische anlegen</a></div>`;
  const { streak, week } = postingStats();
  const goal = state.profile.frequency || 5;
  const dots = Array.from({ length: goal }, (_, i) => `<i class="${i < week ? 'on' : ''}"></i>`).join('');
  const cards = ideas
    .map((x, i) => {
      const src = sourceFor(i);
      const fmt = i === 0 && activeFormat() ? '<span class="pill">Format</span>' : '';
      const top = src
        ? `<div class="srcbox"><span class="srclabel">Virale Vorlage · @${esc(src.creator)}</span><b>„${esc(src.title)}“</b><span class="kpis">${kpis(src)}</span></div>`
        : '';
      return `<div class="hcard" style="background:${GRADIENTS[i % 3]}"><a class="hlink" href="#idee-${dk(i + 1)}"><div class="row between"><span class="num">${i + 1}</span><span class="row">${fmt}<span class="pill">⏰ ${esc(x.bestTime)}</span></span></div>${top}<div class="hbody"><h2>${esc(x.title)}</h2><p>„${esc(x.hook)}“</p>${progressBar(dk(i + 1))}</div></a></div>`;
    })
    .join('');
  const mine = state.custom.filter((c) => (c.nicheId ?? state.profile.id) === state.profile.id);
  const custom = mine.length
    ? `<h3>Deine eigenen Ideen</h3>` +
      mine
        .map(
          (c) =>
            `<a class="card" href="#idee-${c.key}"><span class="badge">Eigene Idee</span><h2>${esc(c.idea.title)}</h2><small class="mute">Thema: ${esc(c.topic)}</small>${progressBar(c.key)}</a>`,
        )
        .join('')
    : '';
  const banner =
    !demoOn && !state.profile.reels.length
      ? '<a class="card banner" href="#profil-vorbilder"><b>Ideen aus echten viralen Reels</b><small class="mute">Trag im Profil Vorbild-Creator ein. Die App holt täglich ihre viralsten Reels mit Aufrufen, Likes, Kommentaren und Shares und macht daraus deine Ideen.</small></a>'
      : '';
  return `<header><div class="row between"><div class="eyebrow">${esc(state.profile.niche)}</div>${demoBtn()}</div><h1 class="display">Heute</h1>
  <div class="stats"><div><b>${streak ? `🔥 ${streak} ${streak === 1 ? 'Tag' : 'Tage'} in Folge` : 'Starte deine Serie'}</b><small class="mute">${streak ? 'Poste heute, damit sie weiterläuft' : 'Poste heute dein erstes Video'}</small></div><div class="week"><div class="dots">${dots}</div><small class="mute">${week} von ${goal} Videos diese Woche</small></div></div></header>
  <div class="carousel">${cards}</div>
  <p class="mute center small">Wisch für die nächste Idee · jeden Morgen um 6 Uhr neu</p>
  ${banner}
  <section class="card static"><h3>Eigene Idee</h3><p class="mute">Tipp ein Thema ein, die KI macht daraus Skript, Shot-Liste und Caption.</p>
  <input id="custom-topic" placeholder="z. B. Meal Prep für die ganze Woche" maxlength="200" aria-label="Eigene Idee"><button class="pri wide" data-custom-create>Idee ausarbeiten</button></section>
  ${custom}`;
}
async function createCustom() {
  const input = document.getElementById('custom-topic') as HTMLInputElement | null;
  const topic = input?.value.trim() ?? '';
  if (topic.length < 3) return toast('Schreib ein Thema mit mindestens 3 Zeichen');
  if (state.custom.filter((c) => c.key.startsWith(`c${dateKey}`)).length >= 3)
    return toast('Für heute hast du alle eigenen Ideen deines Tarifs genutzt.');
  const p = state.profile;
  const [idea] = await new DemoIdeaGenerator().generate({
    profile: {
      displayName: null,
      niche: p.niche || 'Content',
      audienceDescription: p.audience || 'deine Zielgruppe',
      ageMin: null,
      ageMax: null,
      interests: p.interest ? [p.interest] : [],
      painPoints: p.pain ? [p.pain] : [],
      tone: 'locker',
      platforms: p.platforms,
      language: 'de',
    },
    date: dateKey,
    references: [],
    topic,
  });
  const key = `c${dateKey.replaceAll('-', '')}${Date.now().toString(36)}`;
  state.custom.unshift({ key, topic, idea: idea!, nicheId: state.profile.id });
  save();
  openStep = null;
  location.hash = `idee-${key}`;
}
function viewIdea(k: string) {
  if (!hasNiche()) return viewToday();
  const x = ideaByKey(k);
  if (!x) return viewToday();
  const pr = progressOf(k);
  const topic = state.custom.find((c) => c.key === k)?.topic;
  const idx = k.startsWith('c') ? -1 : Number(k.slice(state.profile.id.length + 1)) - 1;
  const src = idx >= 0 ? sourceFor(idx) : undefined;
  const sec = (t: string, b: string, c?: string) =>
    `<section><div class="row between"><h3>${t}</h3>${c ? `<button class="sm" data-copy="${c}">Kopieren</button>` : ''}</div>${b}</section>`;
  const body: Record<Step, string> = {
    prepare:
      (src
        ? sec(
            'Virale Vorlage',
            `<div class="box"><b>@${esc(src.creator)}: „${esc(src.title)}“</b><br><span class="kpis">${kpis(src)}</span><br><small class="mute">${esc(src.why)} Diese Idee übernimmt Hook, Aufbau und Schnitt und überträgt sie auf deine Nische.</small></div>`,
          )
        : '') +
      (topic ? sec('Dein Thema', `<div class="box">${esc(topic)}</div>`) : '') +
      sec('Hook', `<div class="box hookbox">„${esc(x.hook)}“</div>`, `hook:${k}`) +
      sec('Skript', `<div class="box">${esc(x.script)}</div>`, `script:${k}`) +
      sec(
        'Shot-Liste',
        `<div class="box plain">${x.shotList.map((s, n) => `<div class="shot"><em>${n + 1}</em><div><b>${esc(s.shot)}</b><br><small>${esc(s.description)}</small></div><small>${s.durationSeconds ? `${s.durationSeconds} s` : ''}</small></div>`).join('')}</div>`,
      ) +
      sec('Drehumgebung', `<div class="box">${esc(x.environment)}</div>`) +
      sec(
        'Virale Beispiele',
        refs(topic ?? state.profile.niche)
          .map(
            (r) =>
              `<a class="ref" href="${esc(r.url)}" target="_blank" rel="noopener"><span class="dot ${r.cls}">${r.label.slice(0, 2)}</span><span><b>Auf ${r.label} öffnen</b><small>${esc(r.note)}</small></span></a>`,
          )
          .join(''),
      ) +
      (pr.done.prepare ? '' : `<button class="pri wide" data-prepared="${k}">Bin vorbereitet</button>`),
    shoot: `<p class="mute">Dreh die Clips nach deiner Shot-Liste. In der fertigen App mit Teleprompter direkt unter der Frontkamera.</p>${
      pr.proj
        ? `<a class="btn pri wide" href="#projekt-${pr.proj.id}">Weiter im Studio</a>`
        : `<button class="pri wide" data-new-video="${k}">Clips hochladen</button>`
    }`,
    cut: `<p class="mute">Schneide deine Clips, setz Untertitel und render das fertige Video.</p>${pr.proj ? `<a class="btn pri wide" href="#projekt-${pr.proj.id}">Im Studio schneiden</a>` : ''}`,
    post:
      sec('Caption + Hashtags', `<div class="box">${esc(captionOf(x))}</div>`, `caption:${k}`) +
      (pr.proj && pr.proj.rendered ? `<a class="btn pri wide" href="#posten-${pr.proj.id}">Jetzt posten</a>` : ''),
  };
  const open = openStep === null ? pr.current : openStep;
  const steps = STEPS.map((s, i) => {
    const locked = i > pr.count;
    const isOpen = open === s && !locked;
    return `<div class="step ${isOpen ? 'open' : ''} ${locked ? 'locked' : ''}"><button class="stephead" data-step-toggle="${s}" ${locked ? 'disabled' : ''} aria-expanded="${isOpen}"><span class="sn ${pr.done[s] ? 'ok' : ''}">${pr.done[s] ? '✓' : i + 1}</span><b>${STEP_LABEL[s]}</b>${pr.done[s] ? '<span class="badge ok">erledigt</span>' : locked ? '<span class="badge mute">🔒</span>' : ''}</button>${isOpen ? `<div class="stepbody">${body[s]}</div>` : ''}</div>`;
  }).join('');
  return `<button class="back" data-go="">‹ Zurück zu heute</button><header><div class="row">${topic ? '<span class="badge">Eigene Idee</span>' : ''}${x.platforms.map((p) => `<span class="badge mute">${esc(P[p] ?? p)}</span>`).join('')}</div><h1 class="h2">${esc(x.title)}</h1><p class="sub">Beste Posting-Zeit: ${esc(x.bestTime)} Uhr</p>${progressBar(k)}</header>${steps}`;
}

// ---------------- Editor ----------------
const findProject = (id: string) => state.projects.find((p) => p.id === id);
function newProject(ideaKey: string | null) {
  const idea = ideaKey ? ideaByKey(ideaKey) : undefined;
  const p: Project = {
    id: crypto.randomUUID(),
    title: idea?.title ?? '',
    caption: idea ? captionOf(idea) : '',
    timeline: emptyTimeline(),
    ideaKey,
    rendered: false,
    created: Date.now(),
  };
  state.projects.unshift(p);
  if (ideaKey) state.prepared[ideaKey] = true;
  save();
  location.hash = `projekt-${p.id}`;
}
function viewEditorList() {
  const list = state.projects.length
    ? state.projects
        .map(
          (p) =>
            `<a class="card" href="#projekt-${p.id}"><div class="row between"><span class="badge ${videos.has(p.id) ? 'ok' : ''}">${videos.has(p.id) ? 'Fertig' : 'Entwurf'}</span><small class="mute">${new Date(p.created).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}</small></div><h2>${esc(p.title || 'Unbenanntes Video')}</h2></a>`,
        )
        .join('')
    : '<div class="empty"><p><b>Noch keine Videos</b></p><p>Starte ein neues Video, am besten direkt aus einer Tagesidee.</p></div>';
  return `<header><h1>Studio</h1></header><button class="pri wide" data-new-video="">Neues Video</button>${list}`;
}
let busy: { text: string; pct: number } | null = null;
let message: { text: string; error: boolean } | null = null;
function viewProject(id: string) {
  const p = findProject(id);
  if (!p) return viewEditorList();
  const t = p.timeline;
  const f = filesFor(p.id);
  const missing = t.clips.filter((c) => !f.has(c.id));
  const problem = validateTimeline(t);
  const total = totalDuration(t);
  const video = videos.get(p.id);
  const clipRows = t.clips
    .map(
      (
        c,
        i,
      ) => `<div class="card static"><div class="row between"><b class="trunc">${i + 1}. ${esc(c.name)}</b>${f.has(c.id) ? '' : '<span class="badge no">Datei fehlt</span>'}</div>
      <small class="mute">Länge ${formatSeconds(clipLength(c))}</small>
      ${stepper('Start', c.start, `trim:${c.id}:start`)}${stepper('Ende', c.end, `trim:${c.id}:end`)}
      <div class="row"><button class="sm" data-clip="${c.id}:up" ${i === 0 ? 'disabled' : ''}>↑ Nach oben</button><button class="sm" data-clip="${c.id}:down" ${i === t.clips.length - 1 ? 'disabled' : ''}>↓ Nach unten</button><button class="sm danger" data-clip="${c.id}:remove">Entfernen</button></div></div>`,
    )
    .join('');
  const subRows = t.subtitles
    .map(
      (
        s,
        i,
      ) => `<div class="card static"><label>Zeile ${i + 1}<input data-sub="${i}:text" value="${esc(s.text)}" maxlength="200" placeholder="Was wird gesagt?"></label>
      <div class="row"><label class="time">von (s)<input inputmode="decimal" data-sub="${i}:start" value="${s.start}"></label><label class="time">bis (s)<input inputmode="decimal" data-sub="${i}:end" value="${s.end}"></label><button class="sm danger" data-sub-remove="${i}">Entfernen</button></div></div>`,
    )
    .join('');
  return `<button class="back" data-go="editor">‹ Alle Videos</button>
  <label>Titel<input data-field="title" value="${esc(p.title)}" maxlength="200" placeholder="Wie heißt dein Video?"></label>
  <section><h3>Clips</h3><p class="mute">Deine Clips bleiben auf dem Gerät, geschnitten wird direkt hier (max. ${MAX_DURATION} Sekunden).</p>
  ${missing.length ? '<p class="err">Bitte wähle die Clips erneut aus. Nach dem Neuladen der Seite liegen sie nicht mehr im Speicher.</p>' : ''}
  ${clipRows}
  <label class="btn wide">Clips hinzufügen<input type="file" accept="video/*" multiple data-pick hidden></label>
  ${t.clips.length ? `<p class="${problem === 'too_long' ? 'err' : 'mute'}">${problem === 'too_long' ? `Zu lang: bitte auf ${MAX_DURATION} Sekunden kürzen.` : `Gesamt ${formatSeconds(total)} von max. ${formatSeconds(MAX_DURATION)}`}</p>` : ''}</section>
  <section><h3>Untertitel</h3><label class="check"><input type="checkbox" data-subs-on ${t.subtitlesEnabled ? 'checked' : ''}> Untertitel einblenden</label>
  <p class="mute">In der echten App erkennt Max Media AI die Sprache automatisch. Hier tippst du sie selbst ein.</p>
  ${subRows}<button class="sm" data-sub-add>+ Zeile hinzufügen</button></section>
  <label>Caption<textarea data-field="caption" rows="5" maxlength="2200">${esc(p.caption)}</textarea></label>
  <section>${message ? `<p class="${message.error ? 'err' : 'okt'}" role="status">${esc(message.text)}</p>` : ''}
  ${busy ? `<p><b>${esc(busy.text)} … ${busy.pct} %</b></p><div class="bar"><i style="width:${busy.pct}%"></i></div>` : ''}
  <button class="pri wide" data-render ${busy || problem || missing.length ? 'disabled' : ''}>${video ? 'Neu erstellen' : 'Video erstellen'}</button>
  ${video ? `<h3>Vorschau</h3><video src="${video}" controls playsinline></video><button class="pri wide" data-go="posten-${p.id}">Weiter zum Posten</button>` : ''}</section>
  <button class="ghost wide" data-delete="${p.id}">Video löschen</button>`;
}
function stepper(label: string, value: number, key: string) {
  return `<div class="stepper"><span class="mute">${label}</span><button class="sq" data-step="${key}:-0.5" aria-label="${label} früher">−</button><b>${formatSeconds(value)}</b><button class="sq" data-step="${key}:0.5" aria-label="${label} später">+</button></div>`;
}

// ---------------- Posten ----------------
function viewPublishList() {
  const ready = state.projects.filter((p) => videos.has(p.id));
  return (
    `<header><h1>Posten</h1></header><h3>Bereit zum Posten</h3>` +
    (ready.length
      ? ready
          .map(
            (p) =>
              `<a class="card" href="#posten-${p.id}"><h2>${esc(p.title || 'Unbenanntes Video')}</h2><p class="hook">${esc(p.caption.slice(0, 120))}</p></a>`,
          )
          .join('')
      : '<div class="empty"><p><b>Noch keine fertigen Videos</b></p><p>Erstelle im Editor ein Video. Danach postest du es hier.</p></div>') +
    `<h3>Post-Log</h3>` +
    (state.posts.length
      ? state.posts
          .map(
            (x) =>
              `<div class="card static"><div class="row between"><b>${esc(P[x.platform] ?? x.platform)}</b><span class="badge ok">Veröffentlicht</span></div><small class="mute">${esc(x.projectTitle || 'Unbenanntes Video')} · ${new Date(x.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</small></div>`,
          )
          .join('')
      : '<p class="mute">Noch keine Posts.</p>')
  );
}
function viewPost(id: string) {
  const p = findProject(id);
  const video = videos.get(id);
  if (!p || !video) return viewPublishList();
  const card = (pl: string, body: string, action: string) =>
    `<div class="card static"><h3 class="plat">${P[pl]}</h3><p class="mute">${body}</p>${action}<button class="wide" data-mark="${pl}">Als gepostet markieren</button></div>`;
  return `<button class="back" data-go="posten">‹ Veröffentlichen</button><header><h1 class="h2">${esc(p.title || 'Unbenanntes Video')}</h1></header>
  <video src="${video}" controls playsinline></video>
  <label>Caption<textarea data-field="caption" rows="5">${esc(p.caption)}</textarea></label>
  <button class="wide" data-copy-caption>Caption kopieren</button>
  <p class="note">In der Vorschau kannst du das Video ansehen. Direkt posten und Speichern geht in der echten App.</p>
  ${card('instagram', 'In der echten App: einmal Instagram verbinden, dann mit einem Tipp als Reel posten.', '<button class="pri wide" disabled>Jetzt auf Instagram posten</button>')}
  ${card('tiktok', 'In der echten App öffnet sich das Teilen-Menü mit Video und kopierter Caption.', '<button class="pri wide" disabled>Video teilen</button>')}
  ${card('youtube', 'Wie bei TikTok: Teilen-Menü, YouTube wählen, Caption einfügen.', '<button class="pri wide" disabled>Video teilen</button>')}`;
}

// ---------------- Einstellungen ----------------
const row = (href: string, icon: string, title: string, sub: string) =>
  `<a class="menurow" href="#${href}"><span class="mi">${icon}</span><span class="mt"><b>${title}</b><small>${esc(sub)}</small></span><span class="chev">›</span></a>`;
const backTo = (label = 'Profil') => `<button class="back" data-go="einstellungen">‹ ${label}</button>`;
function viewSettings() {
  const niches = state.niches
    .map(
      (n) =>
        `<button class="nichechip ${n.id === state.profile?.id ? 'on' : ''}" data-switch-niche="${n.id}" aria-pressed="${n.id === state.profile?.id}"><b>${esc(n.niche || 'Neue Nische')}</b><small>${n.id === state.profile?.id ? 'Aktiv' : `${Object.values(n.accounts).filter(Boolean).length} Konten`}</small></button>`,
    )
    .join('');
  const pr = state.profile;
  const nicheRows = pr
    ? `<h3 class="eyebrow">Nische · ${esc(pr.niche)}</h3>
  ${row('profil-nische', '✏️', 'Nische bearbeiten', `${pr.audience || 'Zielgruppe ergänzen'}`)}
  ${row(
    'profil-konten',
    '🔗',
    'Konten',
    Object.values(pr.accounts)
      .filter(Boolean)
      .map((h) => `@${h}`)
      .join(' · ') || 'Noch keine Konten verknüpft',
  )}
  ${row('profil-formate', '🔁', 'Formate', pr.formats.length ? `${pr.formats.filter((f) => f.active).length} aktiv` : 'Noch keine Formate')}
  ${row('profil-vorbilder', '🎬', 'Vorbild-Creator', pr.reels.length ? `${pr.reels.length} Vorbilder` : 'Hieraus entstehen deine Ideen')}`
    : '';
  return `<header><h1>Profil</h1></header>
  <section><h3>Deine Nischen</h3>
  ${niches ? `<div class="nichechips">${niches}</div>` : '<p class="mute">Noch keine Nische angelegt.</p>'}
  <a class="btn wide" href="#profil-neu">Neue Nische</a></section>
  <section class="menu">${nicheRows}
  <h3 class="eyebrow">App</h3>
  ${row('profil-verbindungen', '📲', 'Verbindungen und Schlüssel', 'Instagram verbinden, Apify, Gemini')}</section>
  ${demoOn ? '<p class="mute small center">Demo-Modus aktiv: Änderungen werden nicht gespeichert.</p>' : '<button class="ghost wide" data-reset>Vorschau zurücksetzen</button>'}`;
}
function nicheForm(pr: Profile | null) {
  const v = pr ?? blankNiche('');
  const chk = (p: string) =>
    `<label class="check"><input type="checkbox" data-platform="${p}" ${v.platforms.includes(p) ? 'checked' : ''}> ${P[p]}</label>`;
  const freq = [2, 3, 5, 7]
    .map(
      (n) =>
        `<label class="tile"><input type="radio" name="freq" data-frequency value="${n}" ${v.frequency === n ? 'checked' : ''}><b>${n}</b><small>pro Woche</small></label>`,
    )
    .join('');
  return `<label>Nische<input data-profile="niche" value="${esc(v.niche)}" placeholder="z. B. Fitness für Berufstätige" maxlength="120"></label>
  <label>Zielgruppe<input data-profile="audience" value="${esc(v.audience)}" maxlength="300"></label>
  <label>Größtes Problem deiner Zielgruppe<input data-profile="pain" value="${esc(v.pain)}" maxlength="120"></label>
  <label>Interesse deiner Zielgruppe<input data-profile="interest" value="${esc(v.interest)}" maxlength="120"></label>
  <div class="row">${ACCOUNT_PLATFORMS.map(chk).join('')}</div>
  <p class="mute small">Wie oft willst du posten?</p><div class="tiles">${freq}</div>`;
}
function viewProfileSub(sub: string) {
  const pr = state.profile;
  if (sub === 'neu')
    return `${backTo()}<header><h1>Neue Nische</h1></header>${nicheForm(null)}<button class="pri wide" data-create-niche>Nische anlegen</button>`;
  if (sub === 'verbindungen') {
    const key = (name: string, help: string) =>
      `<div class="card static"><div class="row between"><b>${name}</b><span class="badge mute">Nicht hinterlegt</span></div><p class="mute small">${help}</p><input type="password" placeholder="Schlüssel einfügen" disabled></div>`;
    return `${backTo()}<header><h1>Verbindungen</h1></header>
  <div class="card static"><b>Instagram</b><p class="mute">Nicht verbunden. Nur Creator- oder Business-Konten können automatisch posten.</p><button class="wide" disabled>Instagram verbinden</button></div>
  <div class="card static"><b>TikTok und YouTube</b><p class="mute">Bis TikTok und YouTube Max Media AI fürs direkte Posten freigeben, postest du über das Teilen-Menü deines Handys.</p></div>
  <h3>App-Schlüssel</h3><p class="mute small">In der echten App trägst du sie hier ein. In der Vorschau ist das deaktiviert.</p>
  ${key('Apify-API-Token', 'Für virale Instagram-Reels mit Aufrufen, Likes, Kommentaren und Shares. apify.com → Settings → API & Integrations.')}
  ${key('Gemini API-Key', 'Für KI-Ideen und automatische Untertitel. Kostenlos in Google AI Studio.')}`;
  }
  if (!pr) return viewSettings();
  if (sub === 'nische')
    return `${backTo()}<header><h1>Nische bearbeiten</h1></header>${nicheForm(pr)}<button class="pri wide" data-save-profile>Speichern und neue Ideen</button>${demoOn ? '' : '<button class="ghost wide danger" data-delete-niche>Nische löschen</button>'}`;
  if (sub === 'konten')
    return `${backTo()}<header><h1>Konten</h1></header><p class="mute">Wo postest du den Content dieser Nische? Ein Konto pro Plattform.</p>
  ${ACCOUNT_PLATFORMS.map((p) => `<label>${P[p]}<input data-account="${p}" value="${esc(pr.accounts[p] ?? '')}" placeholder="@deinkonto" maxlength="60" autocapitalize="none"></label>${p === 'snapchat' ? '<p class="mute small">Snapchat wird vorerst nur hinterlegt.</p>' : ''}`).join('')}
  <button class="pri wide" data-save-accounts>Konten speichern</button>`;
  if (sub === 'formate')
    return `${backTo()}<header><h1>Formate</h1></header><p class="mute">Wiederkehrende Serien mit gleichem Einstieg und Stil. Jeden Tag ist eine deiner 3 Ideen der nächste Part.</p>
  ${pr.formats.map((f) => `<div class="card static"><div class="row between"><b>${esc(f.name)}</b><span class="badge ${f.active ? 'ok' : 'mute'}">${f.active ? `Als Nächstes Part ${f.next} von ${f.parts}` : 'Pausiert'}</span></div>${f.intro ? `<p class="mute">„${esc(f.intro)}“</p>` : ''}${f.style ? `<p class="mute small">${esc(f.style)}</p>` : ''}<div class="acts"><button class="sm" data-fmt-toggle="${f.id}">${f.active ? 'Pausieren' : 'Fortsetzen'}</button><button class="sm" data-fmt-del="${f.id}">Löschen</button></div></div>`).join('')}
  <details class="card static" ${pr.formats.length ? '' : 'open'}><summary><b>Format hinzufügen</b></summary>
  <label>Name des Formats<input id="fmt-name" placeholder="z. B. Mythos-Montag" maxlength="80"></label>
  <label>Fester Einstieg<input id="fmt-intro" placeholder="z. B. „Stimmt das wirklich? Ich check das für dich.“" maxlength="500"></label>
  <label>Videostil<input id="fmt-style" placeholder="z. B. Green-Screen, schnelle Schnitte" maxlength="1000"></label>
  <label>Anzahl Parts<input id="fmt-parts" type="number" min="1" max="50" value="3" inputmode="numeric"></label>
  <button class="pri wide" data-fmt-add>Format speichern</button></details>`;
  if (sub === 'vorbilder')
    return `${backTo()}<header><h1>Vorbild-Creator</h1></header><p class="mute">Creator aus deiner Nische, deren Reels gut laufen. Die App holt täglich ihre viralsten Reels mit Aufrufen, Likes, Kommentaren und Shares und macht daraus deine Ideen.</p>
  <div class="card static">${pr.reels.map((u, i) => `<div class="row between reelrow"><small class="mute">${esc(u.replace(/^https:\/\/(www\.)?/, ''))}</small><button class="sm" data-reel-del="${i}">Entfernen</button></div>`).join('') || '<p class="mute small">Noch keine Vorbilder.</p>'}
  <label>Creator oder Reel<input id="reel-url" placeholder="@creator oder Link zum Profil oder Reel" autocapitalize="none"></label>
  <button class="pri wide" data-reel-add>Hinzufügen</button></div>`;
  return viewSettings();
}

// ---------------- Routing ----------------
const tabs: [string, string, string][] = [
  ['', 'Heute', 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z'],
  ['editor', 'Studio', 'M4 5h16v14H4zM10 9l5 3-5 3z'],
  ['posten', 'Posten', 'M22 2 11 13M22 2l-7 20-4-9-9-4z'],
  [
    'einstellungen',
    'Profil',
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  ],
];
function route() {
  const h = location.hash.slice(1);
  let tab = '';
  let html: string;
  let m: RegExpMatchArray | null;
  if ((m = h.match(/^idee-(\w+)$/))) html = viewIdea(m[1]!);
  else if ((m = h.match(/^projekt-([\w-]+)$/))) {
    tab = 'editor';
    html = viewProject(m[1]!);
  } else if ((m = h.match(/^posten-([\w-]+)$/))) {
    tab = 'posten';
    html = viewPost(m[1]!);
  } else if (h === 'editor') {
    tab = h;
    html = viewEditorList();
  } else if (h === 'posten') {
    tab = h;
    html = viewPublishList();
  } else if (h === 'einstellungen') {
    tab = h;
    html = viewSettings();
  } else if ((m = h.match(/^profil-(\w+)$/))) {
    tab = 'einstellungen';
    html = viewProfileSub(m[1]!);
  } else html = viewToday();
  return { tab, html };
}
let lastHash = '';
function render(keepScroll = false) {
  if (location.hash !== lastHash) openStep = null;
  const { tab, html } = route();
  const y = window.scrollY;
  app.innerHTML = `<p class="note">Vorschau: läuft komplett auf deinem Handy, ohne Login. Videoschnitt ist echt. Die vollständige App geht online, sobald das Repo steht.</p>${html}`;
  nav.innerHTML = tabs
    .map(
      ([k, l, d]) =>
        `<button data-go="${k}" ${k === tab ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>${l}</button>`,
    )
    .join('');
  if (keepScroll && location.hash === lastHash) window.scrollTo(0, y);
  else window.scrollTo(0, 0);
  lastHash = location.hash;
}
const currentProject = () => {
  const m = location.hash.match(/^#(?:projekt|posten)-([\w-]+)$/);
  return m ? findProject(m[1]!) : undefined;
};
function setTimeline(p: Project, t: Timeline) {
  p.timeline = t;
  save();
  render(true);
}

// ---------------- Events ----------------
let confirmDelete = false;
const readNicheForm = (pr: Profile) => {
  document
    .querySelectorAll<HTMLInputElement>('[data-profile]')
    .forEach((i) => ((pr as Record<string, unknown>)[i.dataset.profile!] = i.value.trim()));
  pr.platforms = [...document.querySelectorAll<HTMLInputElement>('[data-platform]:checked')].map(
    (i) => i.dataset.platform!,
  );
  if (!pr.platforms.length) pr.platforms = ['instagram'];
  const freq = document.querySelector<HTMLInputElement>('[data-frequency]:checked');
  if (freq) pr.frequency = Number(freq.value);
};
const toModelUrl = (input: string): string | null => {
  const v = input.trim();
  if (reelEmbed(v)) return v.split('?')[0]!;
  const profile = v.match(/^https:\/\/(?:www\.)?instagram\.com\/([\w.]{1,30})\/?(?:\?.*)?$/i)?.[1];
  const handle = profile ?? v.match(/^@?([\w.]{1,30})$/)?.[1];
  if (!handle || ['explore', 'reels', 'reel', 'p', 'stories', 'accounts'].includes(handle.toLowerCase())) return null;
  return `https://www.instagram.com/${handle}/`;
};
let asking = false;
function renderModal() {
  document.getElementById('modal')?.remove();
  if (!asking) return;
  const el = document.createElement('div');
  el.id = 'modal';
  el.className = 'modal';
  el.innerHTML = `<div class="modalbox" role="alertdialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt">Bist du sicher?</h2><p class="mute">${demoOn ? 'Die Beispieldaten werden ausgeblendet und du kommst zurück zu deinen eigenen Daten.' : 'Die App wird mit Beispieldaten gefüllt, damit du alles ansehen und testen kannst. Deine eigenen Daten bleiben unverändert.'}</p><div class="acts"><button data-demo-cancel>Abbrechen</button><button class="pri" data-demo-confirm>${demoOn ? 'Demo beenden' : 'Demo starten'}</button></div></div>`;
  document.body.appendChild(el);
}

document.addEventListener('click', async (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('button,[data-go]');
  if (!el || (el as HTMLButtonElement).disabled) return;
  const d = el.dataset;
  if (d.go !== undefined) {
    location.hash = d.go;
    if (!d.go) render();
    return;
  }
  if (d.copy) {
    const [what, k] = d.copy.split(':');
    const x = ideaByKey(k!)!;
    return copy(what === 'caption' ? captionOf(x) : what === 'hook' ? x.hook : x.script);
  }
  if (d.prepared) {
    state.prepared[d.prepared] = true;
    save();
    toast('Vorbereitung erledigt');
    openStep = null;
    render(true);
    return;
  }
  if (d.stepToggle) {
    openStep = openStep === d.stepToggle ? '' : d.stepToggle;
    render(true);
    return;
  }
  if (d.customCreate !== undefined) return createCustom();
  if (d.newVideo !== undefined) return newProject(d.newVideo === '' ? null : d.newVideo);
  const p = currentProject();
  if (d.step && p) {
    const [, clip, edge, delta] = d.step.split(':');
    const c = p.timeline.clips.find((x) => x.id === clip)!;
    return setTimeline(
      p,
      trimClip(p.timeline, clip!, edge as 'start', (edge === 'start' ? c.start : c.end) + Number(delta)),
    );
  }
  if (d.clip && p) {
    const [id, op] = d.clip.split(':');
    return setTimeline(
      p,
      op === 'remove' ? removeClip(p.timeline, id!) : moveClip(p.timeline, id!, op === 'up' ? -1 : 1),
    );
  }
  if (d.subAdd !== undefined && p) return setTimeline(p, addSubtitle(p.timeline));
  if (d.subRemove && p) return setTimeline(p, removeSubtitle(p.timeline, Number(d.subRemove)));
  if (d.render !== undefined && p) return renderProject(p);
  if (d.delete) {
    state.projects = state.projects.filter((x) => x.id !== d.delete);
    videos.delete(d.delete);
    save();
    location.hash = 'editor';
    return;
  }
  if (d.copyCaption !== undefined && p) return copy(p.caption);
  if (d.mark && p) {
    state.posts.unshift({
      id: crypto.randomUUID(),
      projectId: p.id,
      projectTitle: p.title,
      platform: d.mark,
      at: Date.now(),
    });
    save();
    toast(`Im Post-Log eingetragen (${P[d.mark]})`);
    return;
  }
  if (d.switchNiche) {
    state.activeId = d.switchNiche;
    state.profile = state.niches.find((n) => n.id === d.switchNiche) ?? state.profile;
    save();
    await loadIdeas();
    toast(`Nische gewechselt: ${state.profile.niche}`);
    render(true);
    return;
  }
  if (d.demoAsk !== undefined) {
    asking = true;
    renderModal();
    return;
  }
  if (d.demoCancel !== undefined) {
    asking = false;
    renderModal();
    return;
  }
  if (d.demoConfirm !== undefined) {
    asking = false;
    renderModal();
    demoOn = !demoOn;
    try {
      localStorage.setItem(DEMO_KEY, demoOn ? '1' : '0');
    } catch {
      /* egal */
    }
    state = demoOn ? makeDemo() : real;
    videos.clear();
    await loadIdeas();
    toast(demoOn ? 'Demo gestartet' : 'Zurück zu deinen Daten');
    location.hash = '';
    render();
    return;
  }
  if (d.createNiche !== undefined) {
    const n = blankNiche('');
    readNicheForm(n);
    if (n.niche.length < 2) return toast('Gib deiner Nische einen Namen');
    state.niches.push(n);
    state.activeId = n.id;
    state.profile = n;
    save();
    await loadIdeas();
    toast('Nische angelegt – deine ersten Ideen sind da');
    location.hash = '';
    render();
    return;
  }
  if (d.deleteNiche !== undefined) {
    if (!confirmDelete) {
      confirmDelete = true;
      el.textContent = 'Wirklich löschen? Nochmal tippen';
      return;
    }
    confirmDelete = false;
    const id = state.profile.id;
    state.niches = state.niches.filter((n) => n.id !== id);
    state.custom = state.custom.filter((c) => c.nicheId !== id);
    relink(state);
    save();
    await loadIdeas();
    toast('Nische gelöscht');
    location.hash = 'einstellungen';
    render();
    return;
  }
  if (d.saveAccounts !== undefined) {
    const pr = state.profile;
    document.querySelectorAll<HTMLInputElement>('[data-account]').forEach((i) => {
      const v = i.value.trim().replace(/^@/, '').replace(/\s+/g, '');
      if (v) pr.accounts[i.dataset.account!] = v;
      else delete pr.accounts[i.dataset.account!];
    });
    save();
    toast('Konten gespeichert');
    location.hash = 'einstellungen';
    return;
  }
  if (d.fmtAdd !== undefined) {
    const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value.trim();
    const parts = Number(val('fmt-parts'));
    if (val('fmt-name').length < 2) return toast('Gib dem Format einen Namen');
    if (!Number.isInteger(parts) || parts < 1 || parts > 50) return toast('Wähle zwischen 1 und 50 Parts');
    state.profile.formats.push({
      id: newId(),
      name: val('fmt-name'),
      intro: val('fmt-intro'),
      style: val('fmt-style'),
      parts,
      next: 1,
      active: true,
      lastDate: dateKey,
    });
    save();
    await loadIdeas();
    toast('Format gespeichert – Idee 1 ist ab jetzt der nächste Part');
    render(true);
    return;
  }
  if (d.fmtToggle || d.fmtDel) {
    const pr = state.profile;
    if (d.fmtDel) pr.formats = pr.formats.filter((f) => f.id !== d.fmtDel);
    else {
      const f = pr.formats.find((x) => x.id === d.fmtToggle);
      if (f) f.active = !f.active;
    }
    save();
    await loadIdeas();
    render(true);
    return;
  }
  if (d.reelAdd !== undefined) {
    const url = toModelUrl((document.getElementById('reel-url') as HTMLInputElement).value);
    if (!url) return toast('Bitte @creator, einen Profil- oder Reel-Link eingeben');
    state.profile.reels.unshift(url);
    save();
    toast('Vorbild hinzugefügt');
    render(true);
    return;
  }
  if (d.reelDel !== undefined) {
    state.profile.reels.splice(Number(d.reelDel), 1);
    save();
    render(true);
    return;
  }
  if (d.saveProfile !== undefined) {
    readNicheForm(state.profile);
    save();
    await loadIdeas();
    toast('Gespeichert – neue Ideen sind da');
    location.hash = 'einstellungen';
    return;
  }
  if (d.reset !== undefined) {
    real = JSON.parse(DEFAULTS_JSON) as State;
    relink(real);
    state = real;
    videos.clear();
    files.clear();
    save();
    await loadIdeas();
    location.hash = '';
    render();
  }
});

document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  const p = currentProject();
  if (!p) return;
  if (el.dataset.field === 'title') p.title = el.value;
  if (el.dataset.field === 'caption') p.caption = el.value;
  if (el.dataset.sub?.endsWith(':text'))
    p.timeline = updateSubtitle(p.timeline, Number(el.dataset.sub.split(':')[0]), { text: el.value });
  save();
});

document.addEventListener('change', async (e) => {
  const el = e.target as HTMLInputElement;
  const p = currentProject();
  if (!p) return;
  if (el.dataset.subsOn !== undefined) return setTimeline(p, { ...p.timeline, subtitlesEnabled: el.checked });
  if (el.dataset.sub && !el.dataset.sub.endsWith(':text')) {
    const [i, k] = el.dataset.sub.split(':');
    const n = Number(el.value.replace(',', '.'));
    if (Number.isFinite(n) && n >= 0) return setTimeline(p, updateSubtitle(p.timeline, Number(i), { [k!]: n }));
    return render(true);
  }
  if (el.dataset.pick !== undefined) {
    const f = filesFor(p.id);
    let t = p.timeline;
    message = null;
    for (const file of Array.from(el.files ?? [])) {
      const match = t.clips.find((c) => !f.has(c.id) && c.name === file.name && c.size === file.size);
      if (match) {
        f.set(match.id, file);
        continue;
      }
      try {
        const duration = await probeDuration(file);
        const id = crypto.randomUUID();
        f.set(id, file);
        t = addClip(t, { id, name: file.name, size: file.size, duration });
      } catch {
        message = { text: `„${file.name}“ konnte nicht gelesen werden.`, error: true };
      }
    }
    setTimeline(p, t);
  }
});

const PHASE: Record<string, string> = {
  audio: 'Ton wird gemischt',
  video: 'Bilder werden geschnitten',
  finalize: 'Datei wird fertiggestellt',
};
async function renderProject(p: Project) {
  message = null;
  busy = { text: PHASE.audio!, pct: 0 };
  render(true);
  let last = 0;
  try {
    const blob = await new BrowserRenderEngine().render(p.timeline, filesFor(p.id), (pr) => {
      const pct = Math.round(pr.ratio * 100);
      if (pct !== last || pr.phase !== 'video') {
        last = pct;
        busy = { text: PHASE[pr.phase] ?? '', pct };
        render(true);
      }
    });
    const old = videos.get(p.id);
    if (old) URL.revokeObjectURL(old);
    videos.set(p.id, URL.createObjectURL(blob));
    p.rendered = true;
    save();
    message = { text: `Fertig! Dein Video ist bereit (${(blob.size / 1024 / 1024).toFixed(1)} MB).`, error: false };
  } catch (err) {
    message = {
      text:
        err instanceof RenderError && err.code === 'unsupported'
          ? 'Dieser Browser kann keine Videos erstellen. Bitte Chrome, Edge oder Safari (ab iOS 17) nutzen.'
          : 'Das Video konnte nicht erstellt werden.',
      error: true,
    };
  } finally {
    busy = null;
    render(true);
  }
}

window.addEventListener('hashchange', () => {
  message = null;
  render();
});
loadIdeas().then(() => render());
