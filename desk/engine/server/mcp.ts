// A small MCP address for the Bakery tools and nothing else. The gate listener knows which chat calls by its credential.
import { TOOL_LIST } from './tools.ts';
// Codex asks the owner before each call of a tool that does not say what it does: a card in Needs You only to show them a picture.
const hintOf = (name: string) => ({ readOnlyHint: name !== 'bakery_start' && name !== 'bakery_tell' && name !== 'bakery_close' && name !== 'bakery_doc' && name !== 'bakery_sheet' && name !== 'bakery_data' && name !== 'bakery_board' && name !== 'bakery_slides' && name !== 'bakery_3d' && name !== 'bakery_design' && name !== 'bakery_jobs' && name !== 'bakery_done' && name !== 'bakery_test', destructiveHint: false, openWorldHint: false });

const WHY = 'Only the Bakery tools are at this address';
export async function mcpReply(raw: unknown, run: (name: string, args: Record<string, unknown>) => Promise<{ text: string; isError?: boolean }>, signal?: AbortSignal): Promise<object | null> {
  const m = raw && typeof raw === 'object' ? raw as { jsonrpc?: string; id?: unknown; method?: string; params?: any } : null;
  if (!m || typeof m.method !== 'string') return { jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32600, message: 'invalid request' } };
  if (m.id === undefined) return null;
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result });
  if (m.method === 'initialize') return reply({ protocolVersion: typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'bakery', version: '1' } });
  if (m.method === 'ping') return reply({});
  if (m.method === 'tools/list') return reply({ tools: TOOL_LIST.map((t) => ({ ...t, annotations: hintOf(t.name) })) });
  if (m.method === 'tools/call') {
    const name = String(m.params?.name ?? '');
    if (!TOOL_LIST.some((t) => t.name === name)) return reply({ isError: true, content: [{ type: 'text', text: WHY }] });
    if (signal?.aborted) return reply({ isError: true, content: [{ type: 'text', text: 'still waiting, call again with the same words' }] });
    const r = await run(name, m.params?.arguments && typeof m.params.arguments === 'object' ? m.params.arguments : {});
    return reply({ content: [{ type: 'text', text: r.text }], ...(r.isError ? { isError: true } : {}) });
  }
  return { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: WHY } };
}
