// A desk with made-up chats and the real phone door, line and apps, to try the line to a website: SITE=<http://127.0.0.1:port> node desk/e2e/line-desk.mjs [port]. It says its address, and keeps nothing once it is stopped.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { appsIn } from '../apps.ts';
import { netDoor } from '../app-net.ts';
import { lineOut, siteOf } from '../line.ts';
import { THE_OWNER } from '../may.ts';
import { phoneDoor } from '../phone-door.ts';
import { agents, changes, chats, projects, spaces } from '../../portal/sample.ts';

let busy; const dir = mkdtempSync(join(tmpdir(), 'line-desk-')), data = join(dir, 'data'); mkdirSync(data); const notes = [], did = [], v = {};
const near = createServer((_, a) => { a.writeHead(200); a.end(); }); await new Promise((r) => near.listen(0, '127.0.0.1', r));   // what the Uptime app asks: only a program on this machine gets there
const book = await appsIn({ data, own: join(import.meta.dirname, '../../apps'), log: () => {}, read: { agents: async () => [], projects: async () => [] }, run: { call: async () => null, stop() {} }, net: netDoor({ shut: () => [] }) });
for (const [id, grants] of [['bakery.uptime', ['storage', 'typed:one']], ['bakery.calculator', ['storage']]]) { const a = await book.press({ op: 'look', own: id }); await book.press({ op: 'install', token: a.token, grants }); }
await book.press({ op: 'address', id: 'bakery.uptime', right: 'typed:one', address: `http://127.0.0.1:${near.address().port}/` });

chats.bk = [{ at: 1, item: { type: 'assistant_message', messageId: 'm1', text: 'What shall we bake?' } }]; projects.push({ id: 'baker-home', path: '/work/baker', color: 'yellow' }); const baker = { id: 'bk', project: 'baker-home', title: 'Baker', cwd: '/work', runtime: 'free model', model: '', working: false, made: Date.now(), asks: [] }; agents.push(baker);
const files = createDevServer(new URL('../../client', import.meta.url).pathname), serve = files.listeners('request')[0]; files.removeAllListeners('request');
const add = (id, item) => { const l = chats[id], at = l.at(-1).at + 1; l.push({ at, item: { messageId: `m${at}`, ...item } }); v[id] = (v[id] ?? 0) + 1; };
files.on('request', async (req, res) => {
  const u = new URL(req.url, 'http://x'), act = u.pathname.slice(6), q = u.searchParams; if (!u.pathname.startsWith('/live/')) return serve(req, res);
  const say = (d, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(status === 204 ? undefined : JSON.stringify(d)); }, ok = (d = null) => say({ ok: true, data: d }), parts = []; for await (const c of req) parts.push(c);
  if (act === 'upload') { did.push(['upload', q.get('name'), Buffer.concat(parts).length]); return ok({ path: '/made-up' }); }
  const b = parts.length ? JSON.parse(Buffer.concat(parts).toString() || 'null') : {}, app = /^app\/([\w.-]+)\/([\w.-]+)$/.exec(act), a = agents.find((x) => x.id === (b?.id ?? q.get('id')));
  try {
    if (act === 'state') return say({ pid: 1, baker: 'bk', load: 12, line: true, machines: [{ id: 'laptop', title: 'Night Shift', kind: 'laptop', online: true }], projects: projects.map((p) => ({ ...p, title: p.id, machine: 'laptop' })), agents });
    if (act === 'chat') { if (!a) return say({}, 404); const now = `${v[a.id] ?? 0}|${a.asks.length}`; return now === q.get('v') ? say(null, 204) : say({ v: now, epoch: '1', cwd: a.cwd, working: a.working, asks: a.asks, mode: '', model: '', effort: '', features: [], entries: chats[a.id], usage: null }); }
    if (act === 'line') return ok(await line.act(b));
    if (act === 'apps' && req.method === 'GET') return say(book.list());
    if (app) return ok(await book.call(app[1], app[2], b, THE_OWNER));
    if (act === 'send') { did.push(['send', b.id, b.text]); add(b.id, { type: 'user_message', text: String(b.text) }); setTimeout(() => add(b.id, { type: 'assistant_message', text: 'Heard here.' }), 300); return ok(); }
    if (act === 'answer') { did.push(['answer', b.id, b.ask, b.decision]); a.asks = []; a.working = false; add(b.id, { type: 'assistant_message', text: 'Committed.' }); return ok(); }
    if (act === 'git') return ok(b.op === 'worktrees' ? spaces[b.id] ?? [] : b.op === 'status' ? { branch: 'main', upstream: '', ahead: 0, behind: 0, files: Object.entries(changes[b.id] ?? {}).map(([path, f]) => ({ path, staged: '', unstaged: f.status })) } : { hunks: [] });
    if (act === 'did') { if (q.has('work')) { const a = agents.find((x) => x.id === 'timer'); a.working = q.get('work') === '1'; clearInterval(busy); if (a.working) busy = setInterval(() => add('timer', { type: 'assistant_message', text: 'It counts from the clock and rings when the time is over, with the screen locked too. '.repeat(3) }), 1000); } return ok({ did, notes, passed }); }   // for the walk alone: the door of a phone does not know it
    if (act === 'jobs') return say({ v: '1', jobs: [], asks: [] }); if (act === 'kinds') return say([]); if (act === 'baker') return ok({ id: 'bk' }); if (act === 'can') return say({ mic: false }); if (act === 'power') return say({ battery: false, low: false });
    if (act === 'attention') return ok(); say({ ok: false, error: 'not here' }, 404);
  } catch (e) { say({ ok: false, error: e.message }); }
});
await new Promise((r) => files.listen(Number(process.argv[2]) || 0, '127.0.0.1', r)); const port = files.address().port;
const door = phoneDoor({ data, desk: port, port: 1, tailscale: async () => '{}', pass: () => ({}), docs: true, log: () => {}, note: (e) => { notes.push(e); }, own: {} });
// What passes, counted: packets and bytes to the website and from it.
const passed = { out: 0, outBytes: 0, in: 0, inBytes: 0 };
const dial = (url, headers) => { const w = new WebSocket(url, { headers }), send = w.send.bind(w); w.send = (d) => { passed.out++; passed.outBytes += d.length ?? d.byteLength; send(d); }; w.addEventListener('message', (e) => { passed.in++; passed.inBytes += e.data.length ?? e.data.byteLength; }); return w; };
const line = lineOut({ dial, data, site: siteOf(process.env.SITE), name: 'Night Shift', system: 'macOS', over: door.over, note: (e) => { notes.push(e); } });
process.on('exit', () => rmSync(dir, { recursive: true, force: true })); for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
console.log(`http://127.0.0.1:${port}/`);
