/**
 * YouTube direkt über Google (kostenlos, eigenes Google-Projekt im „Personal mode“).
 * Doku: developers.google.com/youtube/v3 (videos.insert, resumable upload).
 */
import { ConnectError } from './connectError.ts';
import { RemoteVideo, type FetchLike } from './publishState.ts';

export const YT_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
];
/** Muss ein Vielfaches von 256 KB sein. */
const CHUNK = 8 * 1024 * 1024;

type GoogleError = { error?: { message?: string; errors?: { reason?: string }[]; status?: string } | string };
export type GoogleConfig = { clientId: string; clientSecret: string; redirectUri: string };

function apiError(status: number, body: GoogleError): ConnectError {
  const e = typeof body.error === 'object' ? body.error : undefined;
  const reason = e?.errors?.[0]?.reason ?? '';
  const msg = `YouTube: ${e?.message ?? status}`;
  if (reason === 'accessNotConfigured' || /has not been used|is disabled/i.test(e?.message ?? ''))
    return new ConnectError('api_disabled', msg);
  if (reason === 'youtubeSignupRequired') return new ConnectError('no_channel', msg);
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
    await this.fetchImpl(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' });
  }

  private async channel(token: string) {
    const res = await this.fetchImpl('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = (await res.json().catch(() => ({}))) as GoogleError & {
      items?: { id: string; snippet?: { title?: string } }[];
    };
    if (!res.ok) throw apiError(res.status, body);
    const item = body.items?.[0];
    if (!item) throw new ConnectError('no_channel');
    return { id: item.id, title: item.snippet?.title ?? 'YouTube' };
  }

  async upload(p: {
    token: string;
    videoUrl: string;
    title: string;
    caption: string;
    aiGenerated: boolean;
  }): Promise<{ id: string; permalink: string }> {
    const video = new RemoteVideo(p.videoUrl, this.fetchImpl);
    const total = await video.size();
    const start = await this.fetchImpl(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet%2Cstatus',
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
