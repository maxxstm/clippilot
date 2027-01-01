import { webAppUrl } from '@/lib/basePath';

/** Wohin der Server nach der Anmeldung bei der Plattform zurückschickt. */
export const loginReturnUrl = () => webAppUrl();

/** Web: Die Seite geht zur Plattform und kommt über `returnTo` zurück. */
export async function openLogin(url: string): Promise<string | null> {
  window.location.assign(url);
  // Die Seite lädt neu; bis dahin bleibt der Knopf im Ladezustand
  return new Promise(() => undefined);
}
