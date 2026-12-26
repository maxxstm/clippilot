import { requireSupabase } from './supabase';

/** Fehler einer Edge Function mit ihrem Code aus {error: '…'}. */
export class FunctionError extends Error {
  constructor(
    readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'FunctionError';
  }
}

/** Ruft eine Edge Function auf und macht aus Fehlerantworten einen FunctionError. */
export async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().functions.invoke<T>(name, { body });
  if (error) {
    const detail = (await (error as { context?: Response }).context?.json?.().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;
    throw new FunctionError(detail?.error ?? 'failed', detail?.message);
  }
  return data as T;
}
