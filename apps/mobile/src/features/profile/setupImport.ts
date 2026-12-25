import { joinList, PROFILE_LIMITS, splitList, type Goal, type Platform, type ProfileFormValues } from './schema';

export const IMPORT_MAX = 8000;

type Section = 'niche' | 'pillars' | 'audience' | 'pains' | 'goal' | 'platforms' | 'language' | 'frequency' | 'notes';

/** Überschriften, die wir ohne KI erkennen (deutsch und englisch). Reihenfolge = Vorrang. */
const HEADINGS: [Section, RegExp][] = [
  ['pains', /^(probleme|pain ?points?|schmerzpunkte|problems)\b/i],
  ['audience', /^(zielgruppe|audience|target group)\b/i],
  ['pillars', /^(content[- ]?säulen|säulen|themen|content pillars?)/i],
  ['niche', /^(nische|niche|thema|topic)\b/i],
  ['goal', /^(ziele?|goals?)\b/i],
  ['platforms', /^(plattformen|platforms?|kanäle)\b/i],
  ['language', /^(sprache|language)\b/i],
  ['frequency', /^(posting[- ]?frequenz|frequenz|häufigkeit|posting frequency|frequency)\b/i],
  ['notes', /^(formate?|stil|format|style|call to action|cta|tonalität|tonfall|tone)\b/i],
];

/** "**1. Nische**", "3) Zielgruppe:" oder "Nische: AI für …" → Abschnitt und Rest der Zeile. */
function headingOf(line: string): { section: Section; title: string; rest: string } | null {
  const plain = line
    .replace(/[*#`_]/g, '')
    .replace(/^\s*\d{1,2}[.)]\s*/, '')
    .trim();
  const colon = plain.indexOf(':');
  const title = (colon >= 0 ? plain.slice(0, colon) : plain).trim();
  if (!title || title.length > 40 || /[.,!?]$/.test(title)) return null;
  const hit = HEADINGS.find(([, re]) => re.test(title));
  return hit ? { section: hit[0], title, rest: colon >= 0 ? plain.slice(colon + 1).trim() : '' } : null;
}

const PLATFORM_WORDS: [Platform, RegExp][] = [
  ['instagram', /instagram|insta\b|reels/i],
  ['tiktok', /tik ?tok/i],
  ['youtube', /you ?tube|shorts/i],
  ['snapchat', /snap/i],
  ['facebook', /facebook/i],
  ['linkedin', /linked ?in/i],
];
const GOAL_WORDS: [Goal, RegExp][] = [
  ['followers', /follower|reichweite|reach|wachstum/i],
  ['customers', /kunden|anfragen|termin|leads|clients/i],
  ['sales', /verkauf|umsatz|sales|shop/i],
  ['authority', /expert|marke|bekannt|authority/i],
];

function firstIndex(text: string, re: RegExp): number {
  const i = text.search(re);
  return i < 0 ? Infinity : i;
}

/**
 * Erkennt gegliederte Texte ohne KI (Überschriften wie "1. Nische"). Gibt null zurück, wenn weder Nische
 * noch Zielgruppe gefunden wurden – dann braucht es die KI oder die Schritte von Hand.
 */
export function parseSetupText(input: string): Partial<ProfileFormValues> | null {
  const parts: Partial<Record<Section, string[]>> = {};
  let current: Section | null = null;
  for (const line of input.replace(/\r/g, '').split('\n')) {
    if (/^\s*```/.test(line)) continue;
    const h = headingOf(line);
    if (h) {
      current = h.section;
      const lines = (parts[current] ??= []);
      if (current === 'notes') lines.push(`${h.title}:`);
      if (h.rest) lines.push(h.rest);
    } else if (current && line.trim()) {
      (parts[current] ??= []).push(line.trim());
    }
  }
  const text = (s: Section) => (parts[s] ?? []).join('\n').trim();
  if (!text('niche') && !text('audience')) return null;

  const out: Partial<ProfileFormValues> = {};
  const all = input;
  if (text('niche')) out.niche = text('niche').slice(0, PROFILE_LIMITS.niche);
  if (text('audience')) {
    const audience = text('audience');
    out.audienceDescription = audience.slice(0, PROFILE_LIMITS.audienceDescription);
    const age = /(\d{2})\s*(?:bis|-|–|to)\s*(\d{2})/.exec(audience);
    if (age) {
      out.ageMin = age[1];
      out.ageMax = age[2];
    }
    const intl = /international|weltweit|worldwide|global/i.test(audience);
    const dach = /\bdach\b|deutsch(land|sprachig)|österreich|schweiz/i.test(audience);
    if (intl || dach) out.audienceRegion = intl && dach ? 'both' : intl ? 'international' : 'dach';
  }
  if (text('pains')) out.painPoints = joinList(splitList(text('pains')));
  if (text('pillars')) out.contentPillars = joinList(splitList(text('pillars')));
  const goal = text('goal');
  const goals = GOAL_WORDS.map(([g, re]) => [g, firstIndex(goal, re)] as const).sort((a, b) => a[1] - b[1]);
  if (goals[0] && goals[0][1] !== Infinity) out.goal = goals[0][0];
  const platforms = PLATFORM_WORDS.filter(([, re]) => re.test(text('platforms'))).map(([p]) => p);
  if (platforms.length) out.platforms = platforms;
  const lang = text('language');
  const en = firstIndex(lang, /englisch|english/i);
  const de = firstIndex(lang, /deutsch|german/i);
  if (en !== de) out.language = en < de ? 'en' : 'de';
  const freq = text('frequency');
  const perWeek = /(\d{1,2})\s*(?:x|×|mal|videos?)?\s*(?:pro|\/|per|die)\s*woche/i.exec(freq);
  if (perWeek) out.frequency = String(Math.min(21, Math.max(1, Number(perWeek[1]))));
  else if (/täglich|jeden tag|daily|every day/i.test(freq)) out.frequency = '7';
  const faceless = /faceless|ohne gesicht/i.test(all);
  const face = /(?<!ohne )gesicht|talking head|\bface\b/i.test(all);
  if (faceless || face) out.cameraStyle = faceless && face ? 'both' : faceless ? 'faceless' : 'face';
  // Details, die in kein eigenes Feld passen, gehen nicht verloren
  const notes = [goal && `Ziel: ${goal}`, lang && `Sprache: ${lang}`, text('notes')].filter(Boolean).join('\n');
  if (notes) out.extraNotes = notes.slice(0, PROFILE_LIMITS.extraNotes);
  return out;
}

/** Antwort der Edge Function setup-assistant (Spiegel von SetupImport). */
export type ImportedProfile = {
  goal: ProfileFormValues['goal'] | null;
  niche: string;
  audienceDescription: string;
  audienceGroups: string[];
  audienceRegion: ProfileFormValues['audienceRegion'] | null;
  ageMin: number | null;
  ageMax: number | null;
  painPoints: string[];
  contentPillars: string[];
  cameraStyle: ProfileFormValues['cameraStyle'] | null;
  tone: string;
  platforms: ProfileFormValues['platforms'];
  frequency: number | null;
  language: ProfileFormValues['language'] | null;
  notes: string;
};

export function fromImported(p: ImportedProfile): Partial<ProfileFormValues> {
  const values: Partial<ProfileFormValues> = {
    goal: p.goal ?? undefined,
    niche: p.niche || undefined,
    audienceDescription: p.audienceDescription || undefined,
    audienceGroups: joinList(p.audienceGroups) || undefined,
    audienceRegion: p.audienceRegion ?? undefined,
    ageMin: p.ageMin?.toString(),
    ageMax: p.ageMax?.toString(),
    painPoints: joinList(p.painPoints) || undefined,
    contentPillars: joinList(p.contentPillars) || undefined,
    cameraStyle: p.cameraStyle ?? undefined,
    tone: p.tone || undefined,
    platforms: p.platforms.length ? p.platforms : undefined,
    frequency: p.frequency?.toString(),
    language: p.language ?? undefined,
    extraNotes: p.notes || undefined,
  };
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
}
