/**
 * Instagram API mit Instagram-Login (kein Facebook-Seiten-Zwang). Erfordert ein Creator- oder Business-Konto.
 * Doku: developers.facebook.com/docs/instagram-platform (Business Login, Content Publishing).
 */
import { ConnectError } from './connectError.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export const IG_SCOPES = ['instagram_business_basic', 'instagram_business_content_publish'];

export type IgConfig = { appId: string; appSecret: string; redirectUri: string; version?: string };

export type ContainerStatus = 'EXPIRED' | 'ERROR' | 'FINISHED' | 'IN_PROGRESS' | 'PUBLISHED';

async function igJson<T>(res: Response, what: string): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; error_user_msg?: string } };
  if (!res.ok || (body as { error?: unknown }).error) {
    const msg = body.error?.error_user_msg || body.error?.message || `HTTP ${res.status}`;
    throw new Error(`Instagram ${what}: ${msg}`);
  }
  return body;
}

export class InstagramClient {
  private readonly graph: string;
  constructor(
    private readonly cfg: IgConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.graph = `https://graph.instagram.com/${cfg.version ?? 'v25.0'}`;
  }

  authorizeUrl(state: string): string {
    const p = new URLSearchParams({
      client_id: this.cfg.appId,
      redirect_uri: this.cfg.redirectUri,
      response_type: 'code',
      scope: IG_SCOPES.join(','),
      state,
    });
    return `https://www.instagram.com/oauth/authorize?${p.toString()}`;
  }

  /**
   * Prüft App-ID und Secret ohne Anmeldung mit einem erfundenen Code. Abgelehnt wird nur, wenn Meta
   * ausdrücklich App oder Secret bemängelt; „ungültiger Code“ heißt, dass die Schlüssel stimmen.
   */
  async verifyClient(): Promise<void> {
    const res = await this.fetchImpl('https://api.instagram.com/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.cfg.appId,
        client_secret: this.cfg.appSecret,
        grant_type: 'authorization_code',
        redirect_uri: this.cfg.redirectUri,
        code: 'clippilot-check',
      }).toString(),
    });
    const text = await res.text();
    if (/client secret|client_secret|platform app|client_id|application/i.test(text))
      throw new ConnectError('invalid_key');
  }

  /** Code → kurzlebiger Token → langlebiger Token (60 Tage) + Profil. */
  async exchangeCode(rawCode: string) {
    const code = rawCode.replace(/#_$/, '');
    const short = await igJson<{
      access_token?: string;
      user_id?: string | number;
      data?: { access_token: string; user_id: string | number }[];
    }>(
      await this.fetchImpl('https://api.instagram.com/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.cfg.appId,
          client_secret: this.cfg.appSecret,
          grant_type: 'authorization_code',
          redirect_uri: this.cfg.redirectUri,
          code,
        }).toString(),
      }),
      'Token',
    );
    const shortToken = short.data?.[0]?.access_token ?? short.access_token;
    if (!shortToken) throw new Error('Instagram Token: keine Antwort');
    const long = await igJson<{ access_token: string; expires_in: number }>(
      await this.fetchImpl(
        `https://graph.instagram.com/access_token?${new URLSearchParams({
          grant_type: 'ig_exchange_token',
          client_secret: this.cfg.appSecret,
          access_token: shortToken,
        }).toString()}`,
      ),
      'Langzeit-Token',
    );
    const me = await this.me(long.access_token);
    return { accessToken: long.access_token, expiresIn: long.expires_in, userId: me.user_id, username: me.username };
  }

  async refresh(token: string) {
    return igJson<{ access_token: string; expires_in: number }>(
      await this.fetchImpl(
        `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({
          grant_type: 'ig_refresh_token',
          access_token: token,
        }).toString()}`,
      ),
      'Token erneuern',
    );
  }

  async me(token: string) {
    return igJson<{ user_id: string; username: string }>(
      await this.fetchImpl(`${this.graph}/me?fields=user_id,username&access_token=${encodeURIComponent(token)}`),
      'Profil',
    );
  }

  async createReelContainer(igUserId: string, token: string, videoUrl: string, caption: string) {
    const r = await igJson<{ id: string }>(
      await this.fetchImpl(`${this.graph}/${encodeURIComponent(igUserId)}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ media_type: 'REELS', video_url: videoUrl, caption, share_to_feed: true }),
      }),
      'Upload',
    );
    return r.id;
  }

  async containerStatus(containerId: string, token: string) {
    const r = await igJson<{ status_code?: ContainerStatus; status?: string }>(
      await this.fetchImpl(`${this.graph}/${encodeURIComponent(containerId)}?fields=status_code,status`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      'Status',
    );
    return { code: r.status_code ?? 'IN_PROGRESS', detail: r.status ?? null };
  }

  async publish(igUserId: string, token: string, containerId: string) {
    const r = await igJson<{ id: string }>(
      await this.fetchImpl(`${this.graph}/${encodeURIComponent(igUserId)}/media_publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ creation_id: containerId }),
      }),
      'Veröffentlichen',
    );
    const m = await igJson<{ permalink?: string }>(
      await this.fetchImpl(`${this.graph}/${encodeURIComponent(r.id)}?fields=permalink`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      'Link',
    ).catch(() => ({ permalink: undefined }));
    return { mediaId: r.id, permalink: m.permalink ?? null };
  }
}

/** Token erneuern, wenn er in weniger als 7 Tagen abläuft (und älter als 24 h ist). */
export function needsRefresh(expiresAt: Date | null, updatedAt: Date, now = new Date()): boolean {
  if (!expiresAt) return false;
  const day = 24 * 60 * 60 * 1000;
  return expiresAt.getTime() - now.getTime() < 7 * day && now.getTime() - updatedAt.getTime() > day;
}
