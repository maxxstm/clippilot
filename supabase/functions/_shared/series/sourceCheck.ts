import type { Fact } from './topic.ts';

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

const MAX_BYTES = 3_000_000;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 4;

/** Nur öffentliche Seiten: keine IP-Adressen, keine internen Namen, kein eigener Port */
export function isPublicUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  return (
    url.protocol === 'https:' &&
    !url.port &&
    !url.username &&
    !host.startsWith('[') &&
    /\.[a-z]{2,}$/.test(host) &&
    !/(^|\.)(localhost|local|internal|localdomain|home|lan|arpa)$/.test(host)
  );
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder(/charset=["']?([\w-]+)/i.exec(res.headers.get('content-type') ?? '')?.[1] ?? 'utf-8');
  let text = '';
  for (let size = 0; size < MAX_BYTES;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  return text;
}

/** Text einer Webseite, null = nicht maschinell lesbar (PDF, gesperrt, nicht erreichbar) */
export async function fetchText(url: string, fetchImpl: FetchLike = fetch): Promise<string | null> {
  try {
    let target = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isPublicUrl(target)) return null;
      const res = await fetchImpl(target, {
        redirect: 'manual',
        headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (compatible; SourceCheck/1.0)' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
      if (next) {
        await res.body?.cancel();
        target = new URL(next, target).href;
        continue;
      }
      if (!res.ok || !/text\/(html|plain)|xhtml/i.test(res.headers.get('content-type') ?? '')) {
        await res.body?.cancel();
        return null;
      }
      return toText(await readLimited(res));
    }
  } catch {
    // Nicht erreichbar zählt wie nicht lesbar: Dann schaut ein Mensch nach
  }
  return null;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  euro: '€',
  pound: '£',
  ndash: '–',
};
export const toText = (html: string): string =>
  html
    .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d{1,6});/g, (_, n: string) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&#x([\da-f]{1,5});/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (all, name: string) => ENTITIES[name.toLowerCase()] ?? all);

const normalize = (t: string) =>
  t
    .toLowerCase()
    .replace(/[\u00a0\u2000-\u200b\u202f\s]+/g, ' ')
    .replace(/per cent|percent|prozent/g, '%')
    .replace(/(\d) (?=[%€])/g, '$1')
    .replace(/€ (?=\d)/g, '€');

/** Steht die Zahl wörtlich im Text? „30 %“ darf nicht in „130 %“ oder „2,30 %“ gefunden werden. */
export function containsValue(text: string, value: string): boolean {
  const hay = normalize(text);
  const needle = normalize(value).trim();
  if (!needle || !/\d/.test(needle)) return false;
  for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + 1)) {
    const before = hay.slice(Math.max(0, at - 2), at);
    const after = hay.slice(at + needle.length, at + needle.length + 2);
    const cutsBefore = /^\d/.test(needle) && /\d[.,]?$/.test(before);
    const cutsAfter = /\d$/.test(needle) && /^[.,]?\d/.test(after);
    if (!cutsBefore && !cutsAfter) return true;
  }
  return false;
}

/** Liest jede Quelle einmal nach und vermerkt je Zahl, ob sie dort wörtlich steht */
export async function checkFacts(facts: Fact[], today: string, fetchImpl?: FetchLike): Promise<Fact[]> {
  const pages = new Map<string, Promise<string | null>>();
  return Promise.all(
    facts.map(async (fact): Promise<Fact> => {
      // „100 %“ für das Ganze ist eine Festlegung, keine Zahl aus der Quelle
      if (fact.role === 'total' && fact.unit === 'percent') return { ...fact, check: 'found', checkedOn: today };
      if (!pages.has(fact.url)) pages.set(fact.url, fetchText(fact.url, fetchImpl));
      const text = await pages.get(fact.url)!;
      const check = text === null ? 'unreadable' : containsValue(text, fact.value) ? 'found' : 'missing';
      return { ...fact, check, checkedOn: today };
    }),
  );
}
