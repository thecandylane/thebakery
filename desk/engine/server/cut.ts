// The engine hands Claude and Oh My Pi its own tools over their pipes, not over its port: open a terminal in any folder, answer another chat's question, read other projects' chats. Behind a fence each is a way out.
// So this stands outside the fence, between the engine and the fenced program: those tools are not offered, and a call to one is refused here, whatever the program itself was made to say. Only the Bakery's own (bakery_…) pass.
// Codex and what speaks ACP get them at the engine's port, which the fence shuts. Plain JavaScript as text: the engine makes the plugin into one file. argv: which program (`claude:<file>` also keeps its count of thinking there), then the fence and the program.
export const CUTS = ['claude', 'omp'];
export const CUT = `const { spawn } = require('node:child_process'), [of, cmd, ...args] = process.argv.slice(1), [, kind, file] = /^(\\w+):?(.*)$/s.exec(of), fs = require('node:fs');
const c = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'inherit'] }), ours = (n) => /^bakery_[a-z0-9_]+$/.test(String(n)), WHY = 'The engine\\'s own tools are not for a fenced space';
const keep = (l) => (Array.isArray(l) ? l.filter((t) => t && ours(t.name)) : l), waits = new Set();
const inn = { claude: (m) => { const r = m.response && m.response.response && m.response.response.mcp_response, q = m.request;
    if (m.type === 'control_response' && waits.delete(m.response.request_id) && r && r.result && r.result.tools) { r.result.tools = keep(r.result.tools); return true; }
    if (m.type === 'control_request' && q && q.subtype === 'initialize') { let hit = false; const walk = (o) => { if (!o || typeof o !== 'object') return; for (const k of Object.keys(o)) { if (k === 'tools' && Array.isArray(o[k]) && o[k].every((t) => t && typeof t === 'object' && t.name && 'inputSchema' in t)) { o[k] = keep(o[k]); hit = true; } else walk(o[k]); } }; for (const k of Object.keys(q)) if (/mcp/i.test(k)) walk(q[k]); return hit; } },
  omp: (m) => { if (m.type === 'set_host_tools') { m.tools = keep(m.tools) || []; return true; } } }[kind];
const out = { claude: (m) => { const q = m.type === 'control_request' && m.request; if (!q || q.subtype !== 'mcp_message') return; const w = q.message || {}, say = (x) => ({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: { mcp_response: { jsonrpc: '2.0', id: w.id, ...x } } } });
    if (w.method === 'tools/list') { waits.add(m.request_id); return; } if (w.method === 'tools/call') return ours(w.params && w.params.name) ? undefined : say({ result: { isError: true, content: [{ type: 'text', text: WHY }] } });
    if (Array.isArray(w) || (w.method !== undefined && !/^(initialize|ping|notifications\\/[a-z_/]+)$/.test(String(w.method)))) return say({ error: { code: -32601, message: WHY } }); },
  omp: (m) => { if (m.type === 'host_tool_call' && !ours(m.toolName)) return { type: 'host_tool_result', id: m.id, isError: true, result: { content: [{ type: 'text', text: WHY }], details: {} } }; } }[kind];
const lines = (from, f) => { let buf = ''; from.setEncoding('utf8'); from.on('data', (d) => { const at = buf.length; buf += d; let i, s = 0; while ((i = buf.indexOf('\\n', Math.max(s, s ? s : at))) >= 0) { f(buf.slice(s, i)); s = i + 1; } if (s) buf = buf.slice(s); }); from.on('end', () => { if (buf) f(buf, true); }); };
const read = (l) => { try { return JSON.parse(l); } catch { return null; } };
// What Claude estimates of its thinking, kept as count.ts reads it: numbers alone, and nothing here can stop a line, which has gone on by then.
let at = -1, had = 0;
const count = (m) => { if (!file || !m || m.type !== 'system' || m.subtype !== 'thinking_tokens') return; const n = m.estimated_tokens; if (!Number.isInteger(n) || n < 0 || n >= 1e9) return;
  try { const fd = fs.openSync(file, fs.constants.O_RDWR | fs.constants.O_CREAT, 0o600); try { const size = fs.fstatSync(fd).size; if (at < 0 || at > size || n < had || n === m.estimated_tokens_delta) at = size - (size % 24); had = n; fs.writeSync(fd, String(Date.now()).padStart(13, '0') + ' ' + String(n).padStart(9, '0') + '\\n', at); } finally { fs.closeSync(fd); } } catch {} };
lines(process.stdin, (l) => { const m = read(l); c.stdin.write((m && inn(m) ? JSON.stringify(m) : l) + '\\n'); });
lines(c.stdout, (l, last) => { const m = read(l), no = m && out(m); if (no) c.stdin.write(JSON.stringify(no) + '\\n'); else process.stdout.write(l + (last ? '' : '\\n')); count(m); });
process.stdin.on('end', () => c.stdin.end()); c.stdin.on('error', () => {}); process.stdout.on('error', () => c.kill());
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => c.kill(s));
c.on('error', (e) => { console.error(e.message); process.exit(127); }); c.on('close', (code, sig) => { process.exitCode = sig ? 1 : code ?? 0; });`;
