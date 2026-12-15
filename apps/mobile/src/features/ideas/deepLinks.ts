export type LinkPlatform = 'instagram' | 'tiktok' | 'youtube';

export type PlatformLinks = { appUrl: string | null; webUrl: string };

/**
 * Baut für einen Beispiel-Link eine App-URL (Deep Link) und den Web-Fallback.
 * Auf iOS/Android öffnen https-Links dieser Plattformen meist schon direkt die App (Universal/App Links);
 * die App-URL ist der zusätzliche, explizite Versuch.
 */
export function buildPlatformLinks(url: string, platform: string): PlatformLinks {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { appUrl: null, webUrl: url };
  }
  if (parsed.protocol !== 'https:') return { appUrl: null, webUrl: url };
  const path = parsed.pathname;

  if (platform === 'instagram') {
    const media = /^\/(reel|reels|p)\/([\w-]+)/.exec(path);
    if (media?.[2]) return { appUrl: `instagram://media?id=${media[2]}`, webUrl: url };
    const tag = /^\/explore\/tags\/([^/]+)/.exec(path);
    if (tag?.[1]) return { appUrl: `instagram://tag?name=${tag[1]}`, webUrl: url };
    const user = /^\/([\w.]+)\/?$/.exec(path);
    if (user?.[1]) return { appUrl: `instagram://user?username=${user[1]}`, webUrl: url };
    return { appUrl: null, webUrl: url };
  }
  if (platform === 'youtube') {
    const short = /^\/shorts\/([\w-]+)/.exec(path);
    const v = parsed.searchParams.get('v');
    const id = short?.[1] ?? v ?? (parsed.hostname === 'youtu.be' ? path.slice(1) : null);
    if (id) return { appUrl: `vnd.youtube://${id}`, webUrl: url };
    return { appUrl: null, webUrl: url };
  }
  if (platform === 'tiktok') {
    // TikTok öffnet https-Links per App Link direkt; ein stabiles eigenes Schema gibt es nicht.
    return { appUrl: null, webUrl: url };
  }
  return { appUrl: null, webUrl: url };
}

type Opener = {
  os: string;
  canOpenURL: (url: string) => Promise<boolean>;
  openURL: (url: string) => Promise<unknown>;
  openWeb: (url: string) => void;
};

/** Öffnet erst die App, sonst den Web-Link (auf dem Web immer neuer Tab). */
export async function openPlatformLink(url: string, platform: string, opener: Opener): Promise<'app' | 'web'> {
  const { appUrl, webUrl } = buildPlatformLinks(url, platform);
  if (opener.os !== 'web' && appUrl) {
    try {
      if (await opener.canOpenURL(appUrl)) {
        await opener.openURL(appUrl);
        return 'app';
      }
    } catch {
      // Fallback auf Web
    }
  }
  if (opener.os === 'web') opener.openWeb(webUrl);
  else await opener.openURL(webUrl);
  return 'web';
}
