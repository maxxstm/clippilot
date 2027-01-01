import * as WebBrowser from 'expo-web-browser';

/** Eigenes Schema der App; der Server erlaubt genau dieses neben den Web-Adressen (D-130). */
export const loginReturnUrl = () => 'clippilot://';

/** Anmeldung im Anmeldefenster von iOS. Liefert den Pfad in der App, zu dem es weitergeht, oder null. */
export async function openLogin(url: string): Promise<string | null> {
  const result = await WebBrowser.openAuthSessionAsync(url, 'clippilot://');
  return result.type === 'success' ? result.url.replace(/^clippilot:\/\//, '/') : null;
}
