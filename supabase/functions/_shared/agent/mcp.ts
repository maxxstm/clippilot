/**
 * MCP-Server ohne Sitzung (Streamable HTTP, eine JSON-Antwort je Anfrage): mehr braucht es für Werkzeuge nicht.
 * Bewusst ohne SDK, es sind vier Methoden (D-111).
 */
import { z } from 'zod';

import { json } from '../http.ts';
import { inputs, type Result, type Tool } from './api.ts';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];

const DESCRIPTIONS: Record<Tool, string> = {
  list_accounts: 'Verbundene Konten, Nischen und ob Posts erst freigegeben werden müssen (postMode).',
  get_ideas_today: 'Die Video-Ideen von heute mit Hook, Skript und Caption.',
  list_used_footage: 'Namen der Rohdateien, die schon in einem Beitrag stecken. Vor dem Schneiden prüfen.',
  create_video_upload:
    'Upload-Link für ein fertig geschnittenes Video. Danach die Datei per PUT hochladen, dann submit_post.',
  submit_post:
    'Hochgeladenes Video posten oder planen. Mit postMode "review" wartet es auf die Freigabe in der App ' +
    '(state waiting_approval); nicht erneut einreichen.',
  list_posts: 'Was wurde wann auf welcher Plattform gepostet, neueste zuerst, auch aus der App.',
  get_post: 'Stand eines Auftrags: waiting_approval, planned, processing, inbox, published, failed, rejected.',
  cancel_post: 'Eigenen, noch nicht veröffentlichten Auftrag zurückziehen.',
};

export const tools = (Object.keys(inputs) as Tool[]).map((name) => ({
  name,
  description: DESCRIPTIONS[name],
  inputSchema: z.toJSONSchema(inputs[name], { io: 'input' }),
}));

const rpcSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

export async function handleMcp(req: Request, call: (tool: Tool, args: unknown) => Promise<Result>) {
  const parsed = rpcSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }, 400);
  const { id, method, params = {} } = parsed.data;
  if (id === undefined) return new Response(null, { status: 202 });
  const reply = (result: unknown) => json({ jsonrpc: '2.0', id, result });
  const refuse = (code: number, message: string) => json({ jsonrpc: '2.0', id, error: { code, message } });

  if (method === 'initialize') {
    const asked = String(params.protocolVersion);
    return reply({
      protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
      capabilities: { tools: {} },
      serverInfo: { name: 'clippilot', version: '1.0.0' },
      instructions:
        'Ablauf: list_accounts, list_used_footage, Video schneiden, create_video_upload, Datei hochladen, ' +
        'submit_post, später get_post.',
    });
  }
  if (method === 'ping') return reply({});
  if (method === 'tools/list') return reply({ tools });
  if (method === 'tools/call') {
    const name = String(params.name);
    if (!Object.hasOwn(inputs, name)) return refuse(-32602, `Unknown tool: ${name}`);
    const result = await call(name as Tool, params.arguments ?? {});
    return reply({
      content: [{ type: 'text', text: JSON.stringify(result.body) }],
      isError: result.status >= 400,
    });
  }
  return refuse(-32601, 'Method not found');
}
