/**
 * TikTok direkt über Login Kit und Content Posting API (eigene TikTok-App, D-055).
 * Das Video landet als Entwurf im TikTok-Posteingang und wird dort mit einem Tipp öffentlich gepostet. Das geht
 * schon in der Sandbox (bis zu 10 eigene Konten); vollautomatisches öffentliches Posten braucht das TikTok-Audit.
 * Doku: developers.tiktok.com/docs/en/content-posting-api-reference-upload-video
 */
import { ConnectError } from './connectError.ts';
import { NO_STATS, type PlatformVideo } from './insights.ts';
import { RemoteVideo, type FetchLike, type PublishState } from './publishState.ts';

export const TIKTOK_SCOPES = ['user.info.basic', 'video.upload'];
/** Nur für Insights (D-078). Lehnt man sie ab, klappt das Posten trotzdem. */
const STATS_SCOPE = 'video.list';
const PAGE = 20;
const MAX_VIDEOS = 60;
const API = 'https://open.tiktokapis.com/v2';
/** Erlaubt sind 5 bis 64 MB pro Stück; das letzte nimmt den Rest auf. */
const CHUNK = 10_000_000;

export type TikTokConfig = { clientKey: string; clientSecret: string; redirectUri: string };
type TokenBody = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  open_id?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};
type TikTokVideo = {
  id: string;
  create_time: number;
  title?: string;
  video_description?: string;
  cover_image_url?: string;
  share_url?: string;
  view_count?: number;
  like_count?: number;
  comment_count?: number;
  share_count?: number;
};
type ApiBody<T> = { data?: T; error?: { code?: string; message?: string } };

const FAIL_TEXT: Record<string, string> = {
  spam_risk_too_many_pending_share:
    'In deinem TikTok-Posteingang warten schon zu viele Entwürfe. Poste sie zuerst oder versuch es morgen.',
  file_format_check_failed: 'TikTok unterstützt dieses Videoformat nicht.',
  duration_check_failed: 'Das Video ist für TikTok zu kurz oder zu lang.',
  spam_risk_too_many_posts: 'TikTok erlaubt heute keine weiteren Posts über Apps.',
};

/** Beitrags-IDs sind größer, als JavaScript Zahlen genau darstellt, deshalb vor dem Lesen in Text verwandeln. */
function parseBody<T>(text: string): T {
  try {
    return JSON.parse(
      text.replace(/("public\w*_available_post_id"\s*:\s*)\[([\d\s,]*)\]/g, (_, name: string, ids: string) => {
        const list = ids.split(',').map((id) => id.trim());
        return `${name}[${list
          .filter(Boolean)
          .map((id) => `"${id}"`)
          .join(',')}]`;
      }),
    ) as T;
  } catch {
    return {} as T;
  }
}

export function chunkPlan(total: number): { size: number; count: number } {
  return total < CHUNK ? { size: total, count: 1 } : { size: CHUNK, count: Math.floor(total / CHUNK) };
}

export class TikTokClient {
  constructor(
    private readonly cfg: TikTokConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  authorizeUrl(state: string): string {
    return `https://www.tiktok.com/v2/auth/authorize/?${new URLSearchParams({
      client_key: this.cfg.clientKey,
      scope: [...TIKTOK_SCOPES, STATS_SCOPE].join(','),
      redirect_uri: this.cfg.redirectUri,
      response_type: 'code',
      state,
    }).toString()}`;
  }

  private async token(params: Record<string, string>): Promise<TokenBody> {
    const res = await this.fetchImpl(`${API}/oauth/token/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: this.cfg.clientKey,
        client_secret: this.cfg.clientSecret,
        ...params,
      }).toString(),
    });
    return (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as TokenBody;
  }

  private async api<T>(path: string, token: string, body?: unknown): Promise<T> {
    const res = await this.fetchImpl(`${API}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const json = parseBody<ApiBody<T>>(await res.text());
    const code = json.error?.code;
    if (!res.ok || (code && code !== 'ok') || !json.data) {
      if (code === 'access_token_invalid') throw new ConnectError('expired', 'TikTok: Anmeldung abgelaufen');
      if (code === 'scope_not_authorized') throw new ConnectError('missing_permission', 'TikTok: Erlaubnis fehlt');
      throw new ConnectError(
        'failed',
        FAIL_TEXT[code ?? ''] ?? `TikTok: ${json.error?.message || code || `HTTP ${res.status}`}`,
      );
    }
    return json.data;
  }

  /** Prüft Client-Key und Secret ohne Anmeldung (client_credentials). */
  async verifyClient(): Promise<void> {
    const body = await this.token({ grant_type: 'client_credentials' });
    if (body.error === 'invalid_client') throw new ConnectError('invalid_key');
  }

  private tokens(body: TokenBody) {
    if (!body.access_token || !body.refresh_token) {
      const revoked = body.error === 'invalid_grant';
      throw new ConnectError(revoked ? 'expired' : 'failed', `TikTok: ${body.error_description ?? body.error}`);
    }
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token,
      expiresIn: body.expires_in ?? 86_400,
    };
  }

  async exchangeCode(code: string) {
    const body = await this.token({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.cfg.redirectUri,
    });
    const tokens = this.tokens(body);
    const granted = (body.scope ?? '').split(',');
    if (!TIKTOK_SCOPES.every((s) => granted.includes(s))) throw new ConnectError('missing_permission');
    const { user } = await this.api<{ user: { open_id: string; display_name?: string } }>(
      '/user/info/?fields=open_id,display_name',
      tokens.accessToken,
    );
    return { ...tokens, openId: user.open_id, name: user.display_name || 'TikTok' };
  }

  async avatarUrl(token: string): Promise<string | null> {
    const { user } = await this.api<{ user: { avatar_url?: string } }>('/user/info/?fields=avatar_url', token);
    return user.avatar_url ?? null;
  }

  /** Achtung: TikTok kann dabei ein neues Refresh-Token ausgeben, das alte ist dann ungültig. */
  async refresh(refreshToken: string) {
    return this.tokens(await this.token({ grant_type: 'refresh_token', refresh_token: refreshToken }));
  }

  async revoke(token: string): Promise<void> {
    await this.fetchImpl(`${API}/oauth/revoke/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: this.cfg.clientKey,
        client_secret: this.cfg.clientSecret,
        token,
      }).toString(),
    });
  }

  /** Lädt das Video in den TikTok-Posteingang des Nutzers und liefert die publish_id. */
  async uploadToInbox(token: string, videoUrl: string): Promise<string> {
    const video = new RemoteVideo(videoUrl, this.fetchImpl);
    const total = await video.size();
    const { size, count } = chunkPlan(total);
    const init = await this.api<{ publish_id: string; upload_url: string }>('/post/publish/inbox/video/init/', token, {
      source_info: { source: 'FILE_UPLOAD', video_size: total, chunk_size: size, total_chunk_count: count },
    });
    for (let i = 0; i < count; i++) {
      const from = i * size;
      const to = i === count - 1 ? total - 1 : from + size - 1;
      const res = await this.fetchImpl(init.upload_url, {
        method: 'PUT',
        headers: { 'Content-Type': 'video/mp4', 'Content-Range': `bytes ${from}-${to}/${total}` },
        body: await video.read(from, to),
      });
      if (!res.ok) throw new ConnectError('failed', `TikTok: Upload abgelehnt (${res.status})`);
    }
    return init.publish_id;
  }

  async publishState(token: string, publishId: string): Promise<PublishState> {
    const r = await this.api<{ status: string; fail_reason?: string; publicaly_available_post_id?: string[] }>(
      '/post/publish/status/fetch/',
      token,
      {
        publish_id: publishId,
      },
    );
    if (r.status === 'SEND_TO_USER_INBOX') return { status: 'inbox' };
    // TikTok nennt hier keinen Link, und die Beitrags-ID erst nach der Prüfung des Videos
    if (r.status === 'PUBLISH_COMPLETE')
      return { status: 'published', externalId: r.publicaly_available_post_id?.[0] ?? null, permalink: null };
    if (r.status === 'FAILED')
      return { status: 'failed', message: FAIL_TEXT[r.fail_reason ?? ''] ?? `TikTok: ${r.fail_reason ?? 'Fehler'}` };
    return { status: 'processing' };
  }

  /** Öffentliche Videos des Kontos mit Zahlen, neueste zuerst. */
  async videos(token: string): Promise<PlatformVideo[]> {
    const fields =
      'id,title,video_description,create_time,cover_image_url,share_url,view_count,like_count,comment_count,share_count';
    const out: PlatformVideo[] = [];
    let cursor: number | undefined;
    do {
      const page = await this.api<{ videos?: TikTokVideo[]; cursor?: number; has_more?: boolean }>(
        `/video/list/?fields=${fields}`,
        token,
        { max_count: PAGE, ...(cursor === undefined ? {} : { cursor }) },
      );
      for (const v of page.videos ?? [])
        out.push({
          externalId: v.id,
          title: '',
          caption: v.video_description || v.title || '',
          permalink: v.share_url ?? null,
          coverUrl: v.cover_image_url ?? null,
          publishedAt: new Date(v.create_time * 1000).toISOString(),
          ...NO_STATS,
          views: v.view_count ?? null,
          likes: v.like_count ?? null,
          comments: v.comment_count ?? null,
          shares: v.share_count ?? null,
        });
      cursor = page.has_more ? page.cursor : undefined;
    } while (cursor !== undefined && out.length < MAX_VIDEOS);
    return out;
  }
}
