// ClipPilot-Vorschau: läuft komplett im Browser (ohne Login/Server), für die Handy-Demo als Artifact.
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

type Profile = { niche: string; audience: string; pain: string; interest: string; platforms: string[] };
type Project = {
  id: string;
  title: string;
  caption: string;
  timeline: Timeline;
  ideaIndex: number | null;
  rendered: boolean;
  created: number;
};
type Post = { id: string; projectTitle: string; platform: string; at: number };
type State = {
  profile: Profile;
  ideaStatus: Record<string, 'accepted' | 'dismissed'>;
  projects: Project[];
  posts: Post[];
};

const KEY = 'clippilot-preview-v1';
const P: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
const defaults: State = {
  profile: {
    niche: 'Fitness',
    audience: 'Berufstätige zwischen 25 und 40 mit wenig Zeit',
    pain: 'keine Zeit fürs Gym',
    interest: 'Meal Prep',
    platforms: ['instagram', 'tiktok', 'youtube'],
  },
  ideaStatus: {},
  projects: [],
  posts: [],
};
let state: State = defaults;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) state = { ...defaults, ...JSON.parse(raw) };
} catch {
  /* ohne Speicher weiter */
}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* egal */
  }
};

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
const today = new Date();
const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
let ideas: GeneratedIdea[] = [];
async function loadIdeas() {
  const p = state.profile;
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
const ideaId = (i: number) => `${dateKey}:${i}`;
function badge(i: number) {
  const s = state.ideaStatus[ideaId(i)];
  return s === 'accepted'
    ? '<span class="badge ok">Angenommen</span>'
    : s === 'dismissed'
      ? '<span class="badge no">Verworfen</span>'
      : '<span class="badge">Neu</span>';
}
function viewToday() {
  const d = today.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    `<header><div class="brand"><i></i>ClipPilot</div><h1>Deine Ideen für heute</h1><p class="sub">${esc(d)} · jeden Morgen um 6 Uhr neu</p></header>
  <div class="hero"><b>3</b><span>Video-Ideen für „${esc(state.profile.niche)}“ – passend zu deiner Zielgruppe</span></div>` +
    ideas
      .map(
        (x, i) =>
          `<a class="card" href="#idee-${i + 1}"><div class="row">${badge(i)}<span class="badge mute">⏰ ${esc(x.bestTime)}</span></div><h2>${esc(x.title)}</h2><p class="hook">„${esc(x.hook)}“</p></a>`,
      )
      .join('')
  );
}
function viewIdea(i: number) {
  const x = ideas[i];
  if (!x) return viewToday();
  const sec = (t: string, b: string, c?: string) =>
    `<section><div class="row between"><h3>${t}</h3>${c ? `<button class="sm" data-copy="${c}">Kopieren</button>` : ''}</div>${b}</section>`;
  return (
    `<button class="back" data-go="">‹ Zurück zu heute</button><header><div class="row">${badge(i)}${x.platforms.map((p) => `<span class="badge mute">${esc(P[p] ?? p)}</span>`).join('')}</div><h1 class="h2">${esc(x.title)}</h1><p class="sub">Beste Posting-Zeit: ${esc(x.bestTime)} Uhr</p></header>` +
    sec('Hook', `<div class="box">${esc(x.hook)}</div>`, `hook:${i}`) +
    sec('Skript', `<div class="box">${esc(x.script)}</div>`, `script:${i}`) +
    sec(
      'Shot-Liste',
      `<div class="box plain">${x.shotList.map((s, n) => `<div class="shot"><em>${n + 1}</em><div><b>${esc(s.shot)}</b><br><small>${esc(s.description)}</small></div><small>${s.durationSeconds ? `${s.durationSeconds} s` : ''}</small></div>`).join('')}</div>`,
    ) +
    sec('Drehumgebung', `<div class="box">${esc(x.environment)}</div>`) +
    sec('Caption + Hashtags', `<div class="box">${esc(captionOf(x))}</div>`, `caption:${i}`) +
    sec(
      'Virale Beispiele',
      refs(state.profile.niche)
        .map(
          (r) =>
            `<a class="ref" href="${esc(r.url)}" target="_blank" rel="noopener"><span class="dot ${r.cls}">${r.label.slice(0, 2)}</span><span><b>In ${r.label} öffnen</b><small>${esc(r.note)}</small></span></a>`,
        )
        .join(''),
    ) +
    `<button class="pri wide" data-new-video="${i}">Video dazu erstellen</button><div class="acts"><button data-idea="${i}:dismissed">Verwerfen</button><button data-idea="${i}:accepted">Annehmen</button></div>`
  );
}

// ---------------- Editor ----------------
const findProject = (id: string) => state.projects.find((p) => p.id === id);
function newProject(ideaIndex: number | null) {
  const idea = ideaIndex !== null ? ideas[ideaIndex] : undefined;
  const p: Project = {
    id: crypto.randomUUID(),
    title: idea?.title ?? '',
    caption: idea ? captionOf(idea) : '',
    timeline: emptyTimeline(),
    ideaIndex,
    rendered: false,
    created: Date.now(),
  };
  state.projects.unshift(p);
  if (ideaIndex !== null && !state.ideaStatus[ideaId(ideaIndex)]) state.ideaStatus[ideaId(ideaIndex)] = 'accepted';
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
  return `<header><h1>Editor</h1></header><button class="pri wide" data-new-video="">Neues Video</button>${list}`;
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
  <p class="mute">In der echten App erkennt ClipPilot die Sprache automatisch. Hier tippst du sie selbst ein.</p>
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
    `<header><h1>Veröffentlichen</h1></header><h3>Bereit zum Posten</h3>` +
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
function viewSettings() {
  const pr = state.profile;
  const chk = (v: string) =>
    `<label class="check"><input type="checkbox" data-platform="${v}" ${pr.platforms.includes(v) ? 'checked' : ''}> ${P[v]}</label>`;
  const key = (name: string, help: string) =>
    `<div class="card static"><div class="row between"><b>${name}</b><span class="badge mute">Nicht hinterlegt</span></div><p class="mute">${help}</p><input type="password" placeholder="Schlüssel einfügen" disabled></div>`;
  return `<header><h1>Einstellungen</h1></header>
  <section><h3>Dein Profil</h3>
  <label>Nische<input data-profile="niche" value="${esc(pr.niche)}" maxlength="120"></label>
  <label>Zielgruppe<input data-profile="audience" value="${esc(pr.audience)}" maxlength="300"></label>
  <label>Größtes Problem deiner Zielgruppe<input data-profile="pain" value="${esc(pr.pain)}" maxlength="120"></label>
  <label>Interesse deiner Zielgruppe<input data-profile="interest" value="${esc(pr.interest)}" maxlength="120"></label>
  <div class="row">${['instagram', 'tiktok', 'youtube'].map(chk).join('')}</div>
  <button class="pri wide" data-save-profile>Speichern und neue Ideen</button></section>
  <section><h3>Verbindungen</h3>
  <div class="card static"><b>Instagram</b><p class="mute">Nicht verbunden. Nur Creator- oder Business-Konten können automatisch posten.</p><button class="wide" disabled>Instagram verbinden</button></div>
  <div class="card static"><b>TikTok und YouTube</b><p class="mute">Bis TikTok und YouTube ClipPilot fürs direkte Posten freigeben, postest du über das Teilen-Menü deines Handys.</p></div></section>
  <section><h3>App-Schlüssel</h3><p class="mute">In der echten App trägst du sie hier ein. Sie werden verschlüsselt auf dem Server gespeichert und nie wieder angezeigt. In der Vorschau ist das deaktiviert.</p>
  ${key('Gemini API-Key', 'Für KI-Ideen und automatische Untertitel. Kostenlos in Google AI Studio unter „Get API key“.')}
  ${key('YouTube Data API-Key', 'Für aktuelle virale YouTube Shorts als Beispiele.')}
  ${key('Instagram App-ID', 'Aus deiner Meta-App, Bereich Instagram.')}
  ${key('Instagram App-Secret', 'Im selben Bereich wie die App-ID.')}</section>
  <button class="ghost wide" data-reset>Vorschau zurücksetzen</button>`;
}

// ---------------- Routing ----------------
const tabs: [string, string, string][] = [
  ['', 'Heute', 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z'],
  ['editor', 'Editor', 'M4 5h16v14H4zM10 9l5 3-5 3z'],
  ['posten', 'Posten', 'M22 2 11 13M22 2l-7 20-4-9-9-4z'],
  [
    'einstellungen',
    'Einstellungen',
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  ],
];
function route() {
  const h = location.hash.slice(1);
  let tab = '';
  let html: string;
  let m: RegExpMatchArray | null;
  if ((m = h.match(/^idee-(\d)$/))) html = viewIdea(Number(m[1]) - 1);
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
  } else html = viewToday();
  return { tab, html };
}
let lastHash = '';
function render(keepScroll = false) {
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
    const [what, i] = d.copy.split(':');
    const x = ideas[Number(i)]!;
    return copy(what === 'caption' ? captionOf(x) : what === 'hook' ? x.hook : x.script);
  }
  if (d.idea) {
    const [i, s] = d.idea.split(':');
    state.ideaStatus[ideaId(Number(i))] = s as 'accepted';
    save();
    toast(s === 'accepted' ? 'Idee angenommen' : 'Idee verworfen');
    location.hash = '';
    render();
    return;
  }
  if (d.newVideo !== undefined) return newProject(d.newVideo === '' ? null : Number(d.newVideo));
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
    state.posts.unshift({ id: crypto.randomUUID(), projectTitle: p.title, platform: d.mark, at: Date.now() });
    save();
    toast(`Im Post-Log eingetragen (${P[d.mark]})`);
    return;
  }
  if (d.saveProfile !== undefined) {
    const pr = state.profile;
    document
      .querySelectorAll<HTMLInputElement>('[data-profile]')
      .forEach((i) => ((pr as Record<string, unknown>)[i.dataset.profile!] = i.value.trim()));
    pr.platforms = [...document.querySelectorAll<HTMLInputElement>('[data-platform]:checked')].map(
      (i) => i.dataset.platform!,
    );
    if (!pr.platforms.length) pr.platforms = ['instagram'];
    state.ideaStatus = {};
    save();
    await loadIdeas();
    toast('Gespeichert – neue Ideen sind da');
    location.hash = '';
    render();
    return;
  }
  if (d.reset !== undefined) {
    state = structuredClone(defaults);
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
