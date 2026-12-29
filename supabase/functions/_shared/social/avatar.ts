import { accessToken, type AccessDeps, instagramClient, tiktokClient, youtubeClient } from './access.ts';
import { ConnectError } from './connectError.ts';
import { igHost } from './instagram.ts';

export type AvatarAccount = { id: string; provider: string; platform: string; external_profile_id: string };

const MAX_BYTES = 2_000_000;

/** Profilbild eines verbundenen Kontos als Data-URL, null wenn das Konto keins hat (D-103). */
export async function accountAvatar(account: AvatarAccount, deps: AccessDeps): Promise<string | null> {
  const token = await accessToken(account, deps, 60_000);
  const url =
    account.platform === 'youtube'
      ? await (await youtubeClient(deps)).avatarUrl(token)
      : account.platform === 'tiktok'
        ? await (await tiktokClient(deps)).avatarUrl(token)
        : await instagramClient(account, deps).avatarUrl(token, account.external_profile_id, igHost(account.provider)!);
  return url ? imageDataUrl(url, deps.fetchImpl) : null;
}

export async function imageDataUrl(url: string, fetchImpl: AccessDeps['fetchImpl']): Promise<string> {
  if (!url.startsWith('https://')) throw new ConnectError('failed');
  const res = await fetchImpl(url);
  const type = res.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
  if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) throw new ConnectError('failed');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new ConnectError('failed');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(binary)}`;
}
