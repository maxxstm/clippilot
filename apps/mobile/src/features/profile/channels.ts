/** Kanalnamen aus den verbundenen Konten (D-120): Was für eine Nische eingetragen ist, geht vor. */
export type ConnectedAccount = { id: string; platform: string; display_name: string | null; status: string };

/** Platzhalter, die der Server setzt, wenn die Plattform keinen Namen nennt */
const NAMELESS = ['instagram', 'tiktok', 'youtube'];

/** Name des verbundenen Kontos einer Plattform; bei mehreren zählt der Main-Account, sonst alle. */
export function connectedName(accounts: ConnectedAccount[], platform: string, mainId?: string | null): string | null {
  const own = accounts.filter((a) => a.platform === platform && a.status === 'connected');
  const main = own.filter((a) => a.id === mainId);
  const names = (main.length ? main : own).flatMap((a) => {
    const name = a.display_name?.trim().replace(/^@/, '');
    if (!name || NAMELESS.includes(name.toLowerCase())) return [];
    // Nur Instagram liefert den Benutzernamen; bei YouTube und TikTok ist es der Anzeigename
    return platform === 'instagram' ? `@${name}` : name;
  });
  return names.length ? names.join(', ') : null;
}

/** Die Namen, unter denen die Nische postet, jeder nur einmal. */
export function channelNames(
  platforms: readonly string[],
  manual: { platform: string; handle: string }[],
  accounts: ConnectedAccount[],
  mainId?: string | null,
): string[] {
  const names = platforms.flatMap((platform) => {
    const typed = manual.find((m) => m.platform === platform)?.handle;
    return (typed ? `@${typed.replace(/^@/, '')}` : connectedName(accounts, platform, mainId)) ?? [];
  });
  return [...new Set(names)];
}
