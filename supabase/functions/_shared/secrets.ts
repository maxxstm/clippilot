/** Minimaler RPC-Client, damit die Logik ohne supabase-js testbar bleibt. */
export type RpcClient = {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
};

export const APP_SECRET_ENV: Record<string, string> = {
  gemini_api_key: 'GEMINI_API_KEY',
  youtube_api_key: 'YOUTUBE_API_KEY',
  apify_token: 'APIFY_TOKEN',
  pexels_api_key: 'PEXELS_API_KEY',
  instagram_app_id: 'INSTAGRAM_APP_ID',
  instagram_app_secret: 'INSTAGRAM_APP_SECRET',
  instagram_config_id: 'INSTAGRAM_CONFIG_ID',
  google_client_id: 'GOOGLE_CLIENT_ID',
  google_client_secret: 'GOOGLE_CLIENT_SECRET',
  tiktok_client_key: 'TIKTOK_CLIENT_KEY',
  tiktok_client_secret: 'TIKTOK_CLIENT_SECRET',
  stripe_secret_key: 'STRIPE_SECRET_KEY',
  stripe_webhook_secret: 'STRIPE_WEBHOOK_SECRET',
};

/**
 * Liest einen App-Schlüssel: zuerst Umgebungsvariable (Function-Secret), sonst der in der App
 * hinterlegte Wert aus dem Vault (D-035). Fehlt beides → undefined.
 */
export async function getAppSecret(
  client: RpcClient,
  name: keyof typeof APP_SECRET_ENV & string,
  env: (key: string) => string | undefined,
): Promise<string | undefined> {
  const envName = APP_SECRET_ENV[name];
  const fromEnv = envName ? env(envName) : undefined;
  if (fromEnv) return fromEnv;
  const { data, error } = await client.rpc('get_app_secret', { secret_name: name });
  if (error || typeof data !== 'string' || !data) return undefined;
  return data;
}
