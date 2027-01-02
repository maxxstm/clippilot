/**
 * YouTube direkt über Google (kostenlos, eigenes Google-Projekt im „Personal mode“).
 * Doku: developers.google.com/youtube/v3 (videos.insert, resumable upload).
 */
import { ConnectError } from './connectError.ts';
import { count, NO_STATS, type PlatformVideo } from './insights.ts';
import { RemoteVideo, type FetchLike } from './publishState.ts';

export const YT_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
];
/** Muss ein Vielfaches von 256 KB sein. */
const CHUNK = 8 * 1024 * 1024;
/** Größte Seite, die YouTube liefert */
const PAGE = 50;

type GoogleError = { error?: { message?: string; errors?: { reason?: string }[]; status?: string } | string };
type YouTubeVideo = {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    publishedAt?: string;
    thumbnails?: Record<string, { url?: string } | undefined>;
  };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  status?: { privacyStatus?: string };
};
export type GoogleConfig = { clientId: string; clientSecret: string; redirectUri: string };

const NO_PLAYLIST = 'playlistNotFound';

function apiError(status: number, body: GoogleError): ConnectError {
  const e = typeof body.error === 'object' ? body.error : undefined;
  const reason = e?.errors?.[0]?.reason ?? '';
  const msg = `YouTube: ${e?.message ?? status}`;
  if (reason === 'accessNotConfigured' || /has not been used|is disabled/i.test(e?.message ?? ''))
    return new ConnectError('api_disabled', msg);
  if (reason === 'youtubeSignupRequired') return new ConnectError('no_channel', msg);
  if (reason === NO_PLAYLIST) return new ConnectError('failed', `${msg} (${NO_PLAYLIST})`);
  if (status === 401) return new ConnectError('expired', msg);
  return new ConnectError('failed', msg);
}

/** YouTube erlaubt keine spitzen Klammern in Titel und Beschreibung. */
export function youtubeMeta(title: string, caption: string) {
  const clean = (s: string) => s.replace(/[<>]/g, '').trim();
  const firstLine = clean(caption).split('\n')[0] ?? '';
  return {
    title: [...(clean(title) || firstLine || 'Neues Video')].slice(0, 100).join(''),
    description: clean(caption),
  };
}

export class YouTubeClient {
  constructor(
    private readonly cfg: GoogleConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  authorizeUrl(state: string): string {
    return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: this.cfg.clientId,
      redirect_uri: this.cfg.redirectUri,
      response_type: 'code',
      scope: YT_SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state,
    }).toString()}`;
  }

  private async token(params: Record<string, string>) {
    const res = await this.fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.cfg.clientId,
        client_secret: this.cfg.clientSecret,
        ...params,
      }).toString(),
    });
    const body = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      error?: string;
      error_description?: string;
    };
    return { ok: res.ok, body };
  }

  /**
   * Prüft Client-ID, Secret und Weiterleitungs-URL ohne Anmeldung: Google beantwortet einen
   * erfundenen Code mit invalid_client (Schlüssel falsch) oder redirect_uri_mismatch (URL fehlt).
   */
  async verifyClient(): Promise<void> {
    const { body } = await this.token({
      grant_type: 'authorization_code',
      code: 'clippilot-check',
      redirect_uri: this.cfg.redirectUri,
    });
    if (body.error === 'invalid_client' || body.error === 'unauthorized_client') throw new ConnectError('invalid_key');
    if (body.error === 'redirect_uri_mismatch') throw new ConnectError('redirect_missing');
  }

  async exchangeCode(code: string) {
    const { ok, body } = await this.token({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.cfg.redirectUri,
    });
    if (!ok || !body.access_token || !body.refresh_token)
      throw new ConnectError('failed', `Google: ${body.error_description ?? body.error ?? 'kein Token'}`);
    const granted = (body.scope ?? '').split(' ');
    if (!YT_SCOPES.every((s) => granted.includes(s))) throw new ConnectError('missing_permission');
    const channel = await this.channel(body.access_token);
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token,
      expiresIn: body.expires_in ?? 3600,
      channel,
    };
  }

  async refresh(refreshToken: string) {
    const { ok, body } = await this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
    if (!ok || !body.access_token)
      throw new ConnectError(body.error === 'invalid_grant' ? 'expired' : 'failed', `Google: ${body.error ?? 'Token'}`);
    return { accessToken: body.access_token, expiresIn: body.expires_in ?? 3600 };
  }

  async revoke(token: string): Promise<void> {
    await this.fetchImpl('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
    });
  }

  private async list<T>(resource: string, params: Record<string, string>, token: string): Promise<T[]> {
    const res = await this.fetchImpl(
      `https://www.googleapis.com/youtube/v3/${resource}?${new URLSearchParams(params).toString()}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const body = (await res.json().catch(() => ({}))) as GoogleError & { items?: T[] };
    if (!res.ok) throw apiError(res.status, body);
    return body.items ?? [];
  }

  async avatarUrl(token: string): Promise<string | null> {
    const [channel] = await this.list<{ snippet?: { thumbnails?: { medium?: { url?: string } } } }>(
      'channels',
      { part: 'snippet', mine: 'true' },
      token,
    );
    return channel?.snippet?.thumbnails?.medium?.url ?? null;
  }

  /**
   * Die letzten 50 öffentlichen Uploads mit Zahlen, dazu ältere über ihre bekannten IDs. Kostet drei bis vier der
   * 10.000 kostenlosen Einheiten am Tag. Wie oft geteilt wurde, verrät YouTube hier nicht.
   */
  async videos(token: string, knownIds: string[]): Promise<PlatformVideo[]> {
    const [channel] = await this.list<{ contentDetails?: { relatedPlaylists?: { uploads?: string } } }>(
      'channels',
      { part: 'contentDetails', mine: 'true' },
      token,
    );
    const uploads = channel?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploads) throw new ConnectError('no_channel');
    const recent = await this.list<{ contentDetails?: { videoId?: string } }>(
      'playlistItems',
      { part: 'contentDetails', playlistId: uploads, maxResults: String(PAGE) },
      token,
    ).catch((err) => {
      // Kanal ohne ein einziges Video: YouTube kennt die Liste noch nicht
      if (err instanceof ConnectError && err.message.includes(NO_PLAYLIST)) return [];
      throw err;
    });
    const ids = [...new Set([...recent.flatMap((r) => r.contentDetails?.videoId ?? []), ...knownIds])].slice(
      0,
      2 * PAGE,
    );
    const out: PlatformVideo[] = [];
    for (let i = 0; i < ids.length; i += PAGE) {
      const items = await this.list<YouTubeVideo>(
        'videos',
        { part: 'snippet,statistics,status', id: ids.slice(i, i + PAGE).join(','), maxResults: String(PAGE) },
        token,
      );
      for (const v of items) {
        if (v.status?.privacyStatus !== 'public' || !v.snippet?.publishedAt) continue;
        const thumbs = v.snippet.thumbnails;
        out.push({
          externalId: v.id,
          title: v.snippet.title ?? '',
          caption: v.snippet.description ?? '',
          permalink: `https://www.youtube.com/watch?v=${v.id}`,
          // Nur Größen in 16:9; die anderen haben schwarze Balken
          coverUrl: thumbs?.maxres?.url ?? thumbs?.medium?.url ?? null,
          publishedAt: v.snippet.publishedAt,
          ...NO_STATS,
          views: count(v.statistics?.viewCount),
          likes: count(v.statistics?.likeCount),
          comments: count(v.statistics?.commentCount),
        });
      }
    }
    return out;
  }

  private async channel(token: string) {
    const [item] = await this.list<{ id: string; snippet?: { title?: string } }>(
      'channels',
      { part: 'snippet', mine: 'true' },
      token,
    );
    if (!item) throw new ConnectError('no_channel');
    return { id: item.id, title: item.snippet?.title ?? 'YouTube' };
  }

  async upload(p: {
    token: string;
    videoUrl: string;
    title: string;
    caption: string;
    aiGenerated: boolean;
    /** Bezahlte Werbung: YouTube zeigt dann selbst einen Hinweis (D-150) */
    ad?: boolean;
  }): Promise<{ id: string; permalink: string }> {
    const video = new RemoteVideo(p.videoUrl, this.fetchImpl);
    const total = await video.size();
    const start = await this.fetchImpl(
      `https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet%2Cstatus${p.ad ? '%2CpaidProductPlacementDetails' : ''}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${p.token}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(total),
          'X-Upload-Content-Type': 'video/mp4',
        },
        body: JSON.stringify({
          snippet: { ...youtubeMeta(p.title, p.caption), categoryId: '22' },
          status: { privacyStatus: 'public', selfDeclaredMadeForKids: false, containsSyntheticMedia: p.aiGenerated },
          ...(p.ad ? { paidProductPlacementDetails: { hasPaidProductPlacement: true } } : {}),
        }),
      },
    );
    const session = start.headers.get('Location');
    if (!start.ok || !session) throw apiError(start.status, (await start.json().catch(() => ({}))) as GoogleError);

    for (let from = 0; from < total; from += CHUNK) {
      const to = Math.min(from + CHUNK, total) - 1;
      const res = await this.fetchImpl(session, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${p.token}`,
          'Content-Type': 'video/mp4',
          'Content-Range': `bytes ${from}-${to}/${total}`,
        },
        body: await video.read(from, to),
      });
      if (res.status === 308) continue;
      const body = (await res.json().catch(() => ({}))) as GoogleError & { id?: string };
      if (!res.ok || !body.id) throw apiError(res.status, body);
      return { id: body.id, permalink: `https://www.youtube.com/shorts/${body.id}` };
    }
    throw new ConnectError('failed', 'YouTube: Upload nicht abgeschlossen');
  }
}
