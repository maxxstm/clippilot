/**
 * Eingang der Edge Function `agent`:
 *   /agent/v1/render-jobs/…  Render-Dienst (D-077)
 *   /agent/v1/…              REST für eigene Agents
 *   /agent/mcp               dieselben Werkzeuge als MCP-Server
 *   /agent/app/decide        Freigabe aus der App (angemeldeter Nutzer statt Schlüssel)
 */
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../http.ts';
import { agentApi, inputs, SCOPES, type Caller, type Deps, type Result, type Tool } from './api.ts';
import { handleAgent, sha256Hex } from './handler.ts';
import { handleMcp } from './mcp.ts';

const decideSchema = z.object({
  id: z.uuid(),
  decision: z.enum(['approve', 'reject']),
  caption: z.string().max(2200).optional(),
});

type Route = { tool: Tool; args: (req: Request, id: string, url: URL) => Promise<unknown> | unknown };
const body = (req: Request) => req.json().catch(() => null);
const ROUTES: [method: string, path: RegExp, route: Route][] = [
  ['GET', /^\/accounts$/, { tool: 'list_accounts', args: () => ({}) }],
  ['GET', /^\/ideas\/today$/, { tool: 'get_ideas_today', args: () => ({}) }],
  ['GET', /^\/footage$/, { tool: 'list_used_footage', args: () => ({}) }],
  ['POST', /^\/videos$/, { tool: 'create_video_upload', args: () => ({}) }],
  [
    'POST',
    /^\/posts$/,
    {
      tool: 'submit_post',
      args: async (req) => {
        const key = req.headers.get('Idempotency-Key');
        const sent = (await body(req)) as Record<string, unknown> | null;
        return sent && key ? { idempotencyKey: key, ...sent } : sent;
      },
    },
  ],
  [
    'GET',
    /^\/posts$/,
    {
      tool: 'list_posts',
      args: (_req, _id, url) => {
        const limit = url.searchParams.get('limit');
        return limit ? { limit: Number(limit) } : {};
      },
    },
  ],
  ['GET', /^\/posts\/([^/]+)$/, { tool: 'get_post', args: (_req, id) => ({ id }) }],
  ['DELETE', /^\/posts\/([^/]+)$/, { tool: 'cancel_post', args: (_req, id) => ({ id }) }],
];

export async function routeAgent(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^.*?\/agent(?=\/)/, '');
  if (path.startsWith('/v1/render-jobs/')) return handleAgent(req, deps.admin);

  const { admin } = deps;
  const api = agentApi(deps);
  try {
    const token = bearer(req);

    if (path === '/app/decide' && req.method === 'POST') {
      if (!token) return json({ error: 'unauthorized' }, 401);
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return json({ error: 'unauthorized' }, 401);
      const input = decideSchema.safeParse(await body(req));
      if (!input.success) return json({ error: 'invalid_body' }, 400);
      const result = await api.decide(data.user.id, input.data);
      return json(result.body, result.status);
    }

    const isMcp = path === '/mcp';
    const rest = isMcp ? undefined : ROUTES.find(([m, re]) => m === req.method && re.test(path.replace(/^\/v1/, '')));
    if (!isMcp && (!path.startsWith('/v1/') || !rest)) return json({ error: 'not_found' }, 404);
    if (isMcp && req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!token) return json({ error: 'unauthorized' }, 401);
    const hash = await sha256Hex(token);

    /** Prüft Schlüssel, Recht und Tempo; der Fehlerfall ist schon die fertige Antwort. */
    const authorize = async (scope: string): Promise<Caller | Result> => {
      const { data, error } = await admin.rpc('use_api_key', { p_hash: hash, p_scope: scope });
      if (error) throw new Error(error.message);
      const [found] = (data ?? []) as { key_id: string; owner_id: string; allowed: boolean }[];
      if (!found) return { status: 401, body: { error: 'unauthorized' } };
      if (!found.allowed) return { status: 429, body: { error: 'rate_limited' } };
      const { data: key } = await admin.from('api_keys').select('post_mode').eq('id', found.key_id).maybeSingle();
      return {
        keyId: found.key_id,
        userId: found.owner_id,
        postMode: key?.post_mode === 'direct' ? 'direct' : 'review',
      };
    };

    const call = async (tool: Tool, args: unknown): Promise<Result> => {
      const caller = await authorize(SCOPES[tool]);
      if ('status' in caller) return caller;
      const input = inputs[tool].safeParse(args);
      if (!input.success)
        return {
          status: 400,
          body: { error: 'invalid_input', fields: input.error.issues.map((i) => i.path.join('.')) },
        };
      const run = api.run[tool] as (c: Caller, i: unknown) => Promise<Result>;
      const result = await run(caller, input.data);
      // Protokoll ohne Captions und Links: wer hat wann was getan, mit welchem Ergebnis
      const sent = input.data as { id?: string; videoId?: string; platform?: string };
      const { error } = await admin.from('agent_runs').insert({
        user_id: caller.userId,
        api_key_id: caller.keyId,
        action: `agent.${tool}`,
        payload: { id: sent.id, videoId: sent.videoId, platform: sent.platform },
        result: { status: result.status, state: result.body.state, error: result.body.error },
        created_at: new Date().toISOString(),
      });
      if (error) console.warn('Protokoll fehlgeschlagen', error.message);
      return result;
    };

    if (isMcp) {
      // Auch Verbindungsaufbau und Werkzeugliste nur mit gültigem Schlüssel
      const known = await authorize('posts:read');
      if ('status' in known) return json(known.body, known.status);
      return await handleMcp(req, call);
    }

    const [, re, route] = rest!;
    const id = path.replace(/^\/v1/, '').match(re)?.[1] ?? '';
    const result = await call(route.tool, await route.args(req, id, url));
    return json(result.body, result.status);
  } catch (err) {
    console.error('Agent-Schnittstelle', path, err);
    return json({ error: 'server_error' }, 500);
  }
}
