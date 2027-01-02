/**
 * Instagram über Metas „Unified Login“ (Facebook Login for Business, D-057): keine Facebook-Seite nötig, aber eine
 * Meta-App im Business-Portfolio. Erfordert ein Creator- oder Business-Konto. Apps, die seit Ende Oktober 2026
 * entstehen, können die frühere Instagram-Anmeldung (graph.instagram.com) nicht mehr einrichten.
 * Doku: developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started
 */
import { ConnectError } from './connectError.ts';
import { redactErrors } from '../redact.ts';
import { count, NO_STATS, percent, type PlatformVideo } from './insights.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const PUBLISH_SCOPE = 'instagram_content_publish';
const VERSION = 'v26.0';

/** configId: gespeicherte Konfiguration im Meta-Dashboard, sie legt Konten und Berechtigungen fest. */
export type IgConfig = { appId: string; appSecret: string; configId: string; redirectUri: string };

export type ContainerStatus = 'EXPIRED' | 'ERROR' | 'FINISHED' | 'IN_PROGRESS' | 'PUBLISHED';

/**
 * Metas Dashboard erzeugt je nach App-Art zwei Sorten Token für dieselbe Aufgabe: neue Apps über Facebooks Graph-API,
 * ältere über graph.instagram.com. Beide kennen dieselben Endpunkte zum Posten.
 */
export type IgHost = 'facebook' | 'instagram';
export const IG_PROVIDERS = { facebook: 'instagram_unified', instagram: 'instagram_token' } as const;
export const igHost = (provider: string): IgHost | null =>
  (Object.keys(IG_PROVIDERS) as IgHost[]).find((h) => IG_PROVIDERS[h] === provider) ?? null;
/** Token von graph.instagram.com gelten 60 Tage und lassen sich verlängern. */
const IG_TOKEN_DAYS = 60;
const DAY_MS = 86_400_000;
/** So viele Beiträge schaut sich Insights an; je Video kommt ein weiterer Aufruf dazu */
const MEDIA_LIMIT = 50;
const PARALLEL = 10;
const MEDIA_FIELDS = 'id,caption,media_type,permalink,thumbnail_url,timestamp,like_count,comments_count';
const INSIGHT_METRICS = 'views,reach,shares,saved,ig_reels_avg_watch_time';

type MetaError = { message?: string; error_user_msg?: string; code?: number };
type TokenInfo = {
  scopes?: string[];
  expires_at?: number;
  granular_scopes?: { scope: string; target_ids?: string[] }[];
};
/** Konto-IDs, für die das Posten freigegeben wurde; leer = Meta macht dazu keine Angabe. */
const publishTargets = (info: TokenInfo) =>
  info.granular_scopes?.find((g) => g.scope === PUBLISH_SCOPE)?.target_ids ?? [];
type Media = {
  id: string;
  caption?: string;
  media_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  timestamp: string;
  like_count?: number;
  comments_count?: number;
};
type Metric = { name: string; values?: { value?: number }[] };
export type IgAccount = { id: string; username?: string };

async function igJson<T>(res: Response, what: string): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: MetaError };
  if (!res.ok || body.error) {
    const msg = `Instagram ${what}: ${body.error?.error_user_msg || body.error?.message || `HTTP ${res.status}`}`;
    // 190: Token ungültig, z. B. App aus dem Portfolio entfernt oder Konto verschoben
    if (body.error?.code === 190) throw new ConnectError('expired', msg);
    // 10 und 200 bis 299: Erlaubnis fehlt
    const code = body.error?.code ?? 0;
    if (code === 10 || (code >= 200 && code < 300)) throw new ConnectError('missing_permission', msg);
    throw new ConnectError('failed', msg);
  }
  return body;
}

export class InstagramClient {
  private readonly graph: string;
  private readonly fetchImpl: FetchLike;
  constructor(
    private readonly cfg: IgConfig,
    fetchImpl: FetchLike = fetch,
    host: IgHost = 'facebook',
  ) {
    this.graph = `https://graph.${host}.com/${VERSION}`;
    // Meta erwartet Token und App-Geheimnis in der Adresse; Fehlermeldungen dürfen sie nicht mitschleppen
    this.fetchImpl = redactErrors(fetchImpl);
  }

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

  /** Adresse des Profilbilds; läuft nach kurzer Zeit ab. */
  async avatarUrl(token: string, externalId: string, host: IgHost): Promise<string | null> {
    const me = await this.get<{ profile_picture_url?: string }>(
      host === 'instagram' ? '/me' : `/${encodeURIComponent(externalId)}`,
      { fields: 'profile_picture_url', access_token: token },
      'Profilbild',
    );
    return me.profile_picture_url ?? null;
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

  /** Code → Token der Business-Integration + alle dafür freigegebenen Instagram-Konten. */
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
    const { data: info } = await this.get<{ data: TokenInfo }>(
      '/debug_token',
      { input_token: token.access_token, access_token: `${this.cfg.appId}|${this.cfg.appSecret}` },
      'Berechtigungen',
    );
    if (info.scopes && !info.scopes.includes(PUBLISH_SCOPE)) throw new ConnectError('missing_permission');
    const accounts = await this.accounts(token.access_token, publishTargets(info));
    return {
      accessToken: token.access_token,
      // 0 = läuft nicht ab (Standard der Konfiguration)
      expiresAt: info.expires_at ? new Date(info.expires_at * 1000) : null,
      accounts: accounts.map((a) => ({ id: a.id, username: a.username || 'Instagram' })),
    };
  }

  /** Meta liefert die Kontenliste gelegentlich leer; dann hilft die Konto-ID aus den Berechtigungen. */
  private async accounts(token: string, targets: string[]): Promise<IgAccount[]> {
    const fields = { fields: 'id,username', access_token: token };
    const { data } = await this.get<{ data?: IgAccount[] }>('/me/assigned_instagram_accounts', fields, 'Konto');
    if (data?.length) {
      const allowed = data.filter((a) => targets.includes(a.id));
      return allowed.length ? allowed : data;
    }
    if (!targets.length) throw new ConnectError('no_instagram');
    return Promise.all(targets.map((id) => this.get<IgAccount>(`/${encodeURIComponent(id)}`, fields, 'Konto')));
  }

  /** Alle Konten zu einem Token aus dem Meta-Dashboard. */
  private async tokenAccounts(token: string, host: IgHost): Promise<IgAccount[]> {
    if (host === 'facebook') return this.accounts(token, publishTargets(await this.debug(token)));
    const me = await this.get<{ user_id: string; username?: string }>(
      '/me',
      { fields: 'user_id,username', access_token: token },
      'Konto',
    );
    return [{ id: String(me.user_id), username: me.username }];
  }

  /**
   * Eigenes Konto mit einem Token aus „Generate access tokens“ verbinden, ganz ohne Weiterleitung (D-067).
   * Gehören mehrere Konten zum Token und ist noch keins gewählt, kommen sie zur Auswahl zurück (D-072).
   */
  static async connectToken(token: string, accountId?: string, fetchImpl: FetchLike = fetch) {
    const order: IgHost[] = token.startsWith('IG') ? ['instagram', 'facebook'] : ['facebook', 'instagram'];
    let failure: unknown;
    for (const host of order) {
      const client = new InstagramClient({ appId: '', appSecret: '', configId: '', redirectUri: '' }, fetchImpl, host);
      try {
        const accounts = await client.tokenAccounts(token, host);
        const account = accountId ? accounts.find((a) => a.id === accountId) : accounts[0];
        if (!account) throw new ConnectError('no_instagram');
        if (!accountId && accounts.length > 1) return { choices: accounts };
        // Echter Aufruf: darf das Token auf diesem Konto posten?
        await client.get(
          `/${encodeURIComponent(account.id)}/content_publishing_limit`,
          { access_token: token },
          'Erlaubnis',
        );
        return {
          provider: IG_PROVIDERS[host],
          userId: account.id,
          username: account.username || 'Instagram',
          expiresAt: host === 'instagram' ? new Date(Date.now() + IG_TOKEN_DAYS * DAY_MS) : await client.expiry(token),
        };
      } catch (err) {
        // Die passende Schnittstelle nennt den genauen Grund, die andere kennt das Token gar nicht
        const specific = err instanceof ConnectError && err.code !== 'expired' && err.code !== 'failed';
        if (specific) throw err;
        failure ??= err;
      }
    }
    if (failure instanceof ConnectError && failure.code === 'expired')
      throw new ConnectError('invalid_key', failure.message);
    throw failure;
  }

  /** Angaben zum Token (Ablauf, Berechtigungen), soweit Meta sie ihm selbst verrät. */
  private async debug(token: string): Promise<TokenInfo> {
    return this.get<{ data: TokenInfo }>('/debug_token', { input_token: token, access_token: token }, 'Token')
      .then((r) => r.data)
      .catch(() => ({}));
  }

  private async expiry(token: string): Promise<Date | null> {
    const { expires_at } = await this.debug(token);
    // 0 oder keine Angabe: läuft nicht ab
    return expires_at ? new Date(expires_at * 1000) : null;
  }

  /** Verlängert ein Token von graph.instagram.com um weitere 60 Tage (frühestens 24 Stunden nach dem Erstellen). */
  static async refreshToken(token: string, fetchImpl: FetchLike = fetch) {
    const q = new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token });
    const r = await igJson<{ access_token: string; expires_in: number }>(
      await redactErrors(fetchImpl)(`https://graph.instagram.com/refresh_access_token?${q}`),
      'Verlängern',
    );
    return { accessToken: r.access_token, expiresIn: r.expires_in };
  }

  async createReelContainer(
    igUserId: string,
    token: string,
    reel: { videoUrl: string; caption: string; aiGenerated: boolean; trial?: boolean; coverMs?: number },
  ) {
    const r = await igJson<{ id: string }>(
      await this.fetchImpl(`${this.graph}/${encodeURIComponent(igUserId)}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          media_type: 'REELS',
          video_url: reel.videoUrl,
          caption: reel.caption,
          // Testreels sehen nur Nicht-Follower; für alle freigeben geht danach nur in der Instagram-App (D-148)
          ...(reel.trial ? { trial_params: { graduation_strategy: 'MANUAL' } } : { share_to_feed: true }),
          // Stelle des Titelbilds in Millisekunden; ohne Angabe nimmt Instagram das erste Bild
          ...(reel.coverMs ? { thumb_offset: reel.coverMs } : {}),
          // Selbstauskunft gegenüber Instagram, nur setzen, wenn sie zutrifft
          ...(reel.aiGenerated ? { is_ai_generated: true } : {}),
        }),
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

  /**
   * Videos des Kontos mit Zahlen. Likes und Kommentare stehen am Beitrag selbst; Aufrufe, Reichweite, Shares und
   * Gespeichert brauchen die Berechtigung „manage_insights“. Fehlt sie, kommen die Videos ohne diese Zahlen zurück.
   * trialIds: Testreels aus Max Media AI. Ob Instagram sie in der Liste nennt, ist nicht dokumentiert, deshalb einzeln.
   */
  async videos(
    igUserId: string,
    token: string,
    trialIds: string[] = [],
  ): Promise<{ videos: PlatformVideo[]; incomplete: boolean }> {
    const { data } = await this.get<{ data?: Media[] }>(
      `/${encodeURIComponent(igUserId)}/media`,
      {
        fields: MEDIA_FIELDS,
        limit: String(MEDIA_LIMIT),
        access_token: token,
      },
      'Beiträge',
    );
    const listed = (data ?? []).filter((m) => m.media_type === 'VIDEO');
    const missing = trialIds.filter((id) => !listed.some((m) => m.id === id));
    const extra = await Promise.all(
      missing.map((id) =>
        this.get<Media>(`/${encodeURIComponent(id)}`, { fields: MEDIA_FIELDS, access_token: token }, 'Testreel').catch(
          (err) => {
            if (err instanceof ConnectError && err.code === 'expired') throw err;
            // z. B. in der Instagram-App gelöscht
            return null;
          },
        ),
      ),
    );
    const media = [...listed, ...extra.filter((m) => m !== null)];
    const videos: PlatformVideo[] = [];
    let denied = 0;
    for (let i = 0; i < media.length; i += PARALLEL) {
      const batch = media.slice(i, i + PARALLEL).map(async (m): Promise<PlatformVideo> => {
        const metrics = await this.get<{ data?: Metric[] }>(
          `/${encodeURIComponent(m.id)}/insights`,
          { metric: INSIGHT_METRICS, access_token: token },
          'Insights',
        ).catch((err): { data?: Metric[] } => {
          if (err instanceof ConnectError && err.code === 'expired') throw err;
          if (err instanceof ConnectError && err.code === 'missing_permission') denied++;
          return {};
        });
        const trial = trialIds.includes(m.id);
        // Eigener Aufruf: Lehnt Instagram diese Zahl ab, bleiben die anderen erhalten
        const skip = trial
          ? await this.get<{ data?: Metric[] }>(
              `/${encodeURIComponent(m.id)}/insights`,
              { metric: 'reels_skip_rate', access_token: token },
              'Insights',
            ).catch(() => null)
          : null;
        const value = (name: string) => count(metrics.data?.find((x) => x.name === name)?.values?.[0]?.value);
        return {
          externalId: m.id,
          title: '',
          caption: m.caption ?? '',
          permalink: m.permalink ?? null,
          coverUrl: m.thumbnail_url ?? null,
          publishedAt: new Date(m.timestamp.replace(/\+0000$/, 'Z')).toISOString(),
          ...NO_STATS,
          views: value('views'),
          likes: count(m.like_count),
          comments: count(m.comments_count),
          shares: value('shares'),
          saves: value('saved'),
          reach: value('reach'),
          avgWatchMs: value('ig_reels_avg_watch_time'),
          skipRate: percent(skip?.data?.[0]?.values?.[0]?.value),
          trial,
        };
      });
      videos.push(...(await Promise.all(batch)));
    }
    // Einzelne Videos lehnt Instagram auch aus anderen Gründen ab, z. B. weil sie zu alt sind
    return { videos, incomplete: media.length > 0 && denied === media.length };
  }
}
