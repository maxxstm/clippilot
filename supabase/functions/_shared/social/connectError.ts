/** Fehler mit festem Code, den die App in eine verständliche Hilfe übersetzt (i18n: connect.errors.*). */
export const CONNECT_ERROR_CODES = [
  'needs_setup',
  'not_admin',
  'invalid_key',
  'redirect_missing',
  'cancelled',
  'api_disabled',
  'no_channel',
  'no_instagram',
  'missing_permission',
  'expired',
  'failed',
] as const;
export type ConnectErrorCode = (typeof CONNECT_ERROR_CODES)[number];

export class ConnectError extends Error {
  constructor(
    readonly code: ConnectErrorCode,
    message: string = code,
  ) {
    super(message);
    this.name = 'ConnectError';
  }
}

export function connectErrorCode(err: unknown): ConnectErrorCode {
  return err instanceof ConnectError ? err.code : 'failed';
}
