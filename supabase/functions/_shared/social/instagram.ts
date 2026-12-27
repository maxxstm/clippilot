/**
 * Instagram über Metas „Unified Login“ (Facebook Login for Business, D-057): keine Facebook-Seite nötig, aber eine
 * Meta-App im Business-Portfolio. Erfordert ein Creator- oder Business-Konto. Apps, die seit Ende Oktober 2026
 * entstehen, können die frühere Instagram-Anmeldung (graph.instagram.com) nicht mehr einrichten.
 * Doku: developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started
 */
import { ConnectError } from './connectError.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const PUBLISH_SCOPE = 'instagram_content_publish';
const VERSION = 'v26.0';

/** configId: gespeicherte Konfiguration im Meta-Dashboard, sie legt Konten und Berechtigungen fest. */
export type IgConfig = { appId: string; appSecret: string; configId: string; redirectUri: string };

export type ContainerStatus = 'EXPIRED' | 'ERROR' | 'FINISHED' | 'IN_PROGRESS' | 'PUBLISHED';

type MetaError = { message?: string; error_user_msg?: string; code?: number };
type IgAccount = { id: string; username?: string };

async function igJson<T>(res: Response, what: string): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: MetaError };
  if (!res.ok || body.error) {
    const msg = `Instagram ${what}: ${body.error?.error_user_msg || body.error?.message || `HTTP ${res.status}`}`;
    // 190: Token ungültig, z. B. App aus dem Portfolio entfernt oder Konto verschoben
    if (body.error?.code === 190) throw new ConnectError('expired', msg);
    throw new ConnectError('failed', msg);
  }
  return body;
}

export class InstagramClient {
  private readonly graph = `https://graph.facebook.com/${VERSION}`;
  constructor(
    private readonly cfg: IgConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  authorizeUrl(state: string): string {
    const p = new URLSearchParams({
      client_id: this.cfg.appId,
      config_id: this.cfg.configId,
      redirect_uri: this.cfg.redirectUri,
      response_type: 'code',
      override_default_response_type: 'true',
      // Zeigt immer beide Wege an: mit Instagram oder mit Facebook anmelden
      prompt: 'login',
      state,
    });
    return `https://www.facebook.com/${VERSION}/dialog/oauth?${p.toString()}`;
  }

  private get<T>(path: string, params: Record<string, string>, what: string): Promise<T> {
    return this.fetchImpl(`${this.graph}${path}?${new URLSearchParams(params).toString()}`).then((r) =>
      igJson<T>(r, what),
    );
  }

  /** Prüft App-ID und Secret ohne Anmeldung (App-Token). */
  async verifyClient(): Promise<void> {
    const res = await this.fetchImpl(
      `${this.graph}/oauth/access_token?${new URLSearchParams({
        client_id: this.cfg.appId,
        client_secret: this.cfg.appSecret,
        grant_type: 'client_credentials',
      }).toString()}`,
    );
    await res.body?.cancel();
    if (res.status >= 500) throw new ConnectError('failed');
    if (!res.ok) throw new ConnectError('invalid_key');
  }

  /** Code → Token der Business-Integration + das freigegebene Instagram-Konto. */
  async exchangeCode(code: string) {
    const token = await this.get<{ access_token: string }>(
      '/oauth/access_token',
      {
        client_id: this.cfg.appId,
        client_secret: this.cfg.appSecret,
        // Muss exakt der Adresse aus der Anmeldung entsprechen
        redirect_uri: this.cfg.redirectUri,
        code,
      },
      'Token',
    );
    const { data: info } = await this.get<{
      data: { scopes?: string[]; expires_at?: number; granular_scopes?: { scope: string; target_ids?: string[] }[] };
    }>(
      '/debug_token',
      { input_token: token.access_token, access_token: `${this.cfg.appId}|${this.cfg.appSecret}` },
      'Berechtigungen',
    );
    if (info.scopes && !info.scopes.includes(PUBLISH_SCOPE)) throw new ConnectError('missing_permission');
    const granted = info.granular_scopes?.find((g) => g.scope === PUBLISH_SCOPE)?.target_ids ?? [];
    const account = await this.account(token.access_token, granted[0]);
    return {
      accessToken: token.access_token,
      // 0 = läuft nicht ab (Standard der Konfiguration)
      expiresAt: info.expires_at ? new Date(info.expires_at * 1000) : null,
      userId: account.id,
      username: account.username || 'Instagram',
    };
  }

  /** Meta liefert die Kontenliste gelegentlich leer; dann hilft die Konto-ID aus den Berechtigungen. */
  private async account(token: string, fallbackId?: string): Promise<IgAccount> {
    const fields = { fields: 'id,username', access_token: token };
    const { data } = await this.get<{ data?: IgAccount[] }>('/me/assigned_instagram_accounts', fields, 'Konto');
    if (data?.[0]) return data[0];
    if (!fallbackId) throw new ConnectError('no_instagram');
    return this.get<IgAccount>(`/${encodeURIComponent(fallbackId)}`, fields, 'Konto');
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
