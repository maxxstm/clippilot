export type AgentState =
  'waiting' | 'planned' | 'processing' | 'inbox' | 'published' | 'failed' | 'rejected' | 'cancelled';

const BY_POST: Record<string, AgentState> = {
  planned: 'planned',
  scheduled: 'processing',
  draft: 'inbox',
  published: 'published',
  failed: 'failed',
};

/** Stand eines Auftrags; dieselbe Lesart wie in der Agent-Schnittstelle. */
export function agentState(status: string, postStatus: string | null): AgentState {
  if (status === 'pending') return 'waiting';
  if (status === 'publishing') return 'processing';
  if (status === 'approved') return postStatus ? (BY_POST[postStatus] ?? 'processing') : 'cancelled';
  return status as AgentState;
}

/** Gründe, aus denen eine Freigabe scheitern kann und die der Mensch beheben kann. */
export const DECIDE_ERRORS = ['plan_limit', 'not_connected', 'choose_account', 'no_video'] as const;
export const decideError = (code: string) =>
  (DECIDE_ERRORS as readonly string[]).includes(code) ? (code as (typeof DECIDE_ERRORS)[number]) : 'failed';

/** Eintrag für ~/.hermes/config.yaml; der Schlüssel kommt aus der .env des Agents. */
export const hermesConfig = (url: string) =>
  [
    'mcp_servers:',
    '  clippilot:',
    `    url: "${url}"`,
    '    headers:',
    '      Authorization: "Bearer ${CLIPPILOT_API_KEY}"',
  ].join('\n');
