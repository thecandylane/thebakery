import { usageOf } from './cost.ts';
import { originKey } from '../node/git.ts';
import type { Repository } from '../node/git.ts';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { open as openFile } from 'node:fs/promises';
import { dial } from './unix-socket.ts';
import type { Line } from './unix-socket.ts';
import { outOf } from './outputs.ts';
import { sawPictures } from './attachments.ts';
import type { Turn, TurnFile } from './turns.ts';
// The Paseo daemon over its own socket: one agent with the exact requests that wait on it, the end of its chat, its settings, and the answers to what it asks.
// The CLI lists a waiting request by tool name only and cannot answer a question; Allow must show what it allows, so all of that goes through here.
type Payload = { agent?: any; entries?: any[]; epoch?: string; error?: string | null; hasOlder?: boolean };
// Which daemon. A test must never reach the owner's by a slip: what is no port number ends the desk at its start, and a test that names none gets one where nobody listens (not 1: Node refuses that so early that the answer is missed).
export const portOf = (env: Record<string, string | undefined>): number => { const ws = env.PASEO_WS; if (!ws) return env.DESK_TEST ? 2 : 6767; if (!/^[1-9]\d{0,4}$/.test(ws)) throw new Error('PASEO_WS is the number of a port'); return Number(ws); };
const PORT = portOf(process.env), WAIT = 8000, MAX = 20000;

// With a password on it the daemon's port shuts this desk out too. Its owner socket, a file only this user can open, never asks; its name can be another one after a start of the daemon, so it is looked up for each new link.
// The port says which daemon is meant: a status that tells of another one (a check without its own PASEO_HOME) is not used. An older Paseo has no such socket: then it is the port.
const line = async (): Promise<Line | WebSocket> => {
  const d = await new Promise<any>((done) => { execFile(process.env.PASEO_BIN || 'paseo', ['daemon', 'status', '--json'], { timeout: 10000 }, (_e, out) => { try { done(JSON.parse(out)); } catch { done(null); } }); });
  return typeof d?.ownerEndpoint === 'string' && d.ownerEndpoint.startsWith('/') && String(d.listen).endsWith(`:${PORT}`) ? dial(d.ownerEndpoint, '/ws') : new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
};
// Each machine has a line of its own: '' is this Mac's engine, any other goes through it. A line lives until it breaks; the next call makes a new one.
const socks = new Map<string, Promise<Line | WebSocket>>(), infos = new Map<string, any>();
let n = 0;
const hears = new Map<string, (m: any) => void>();   // dictation talks by its own id, not by request
const open = new Map<string, { host: string; asked: number; done(p: Payload): void; fail(e: Error): void }>();
const OFF = 'That machine does not answer';
export class NoAnswer extends Error {}   // nobody answered, which is not the same as a no
const heardAt = new Map<string, number>();   // when each line last said anything at all
// ---- another machine's engine, through this Mac's (Paseo's connected hosts, asked for by server id): a whole session of its own, carried inside the messages of this one. One step only: that machine's own hosts are not reached.
const routes = new Map<string, Line>();
function route(host: string): Line {
  let id = '', over = false;
  const say = (m: object) => { socket().then((ws) => ws.send(JSON.stringify({ type: 'session', message: { requestId: `desk-${++n}`, ...m } })), () => { /* the line to this Mac's engine is gone, and this one with it */ }); };
  const end = () => { if (over) return; over = true; routes.delete(id); line.onclose?.(); };
  // bytes go as a frame of the route: 0x30, the length of the route's id, the id, then the bytes for the other machine
  const raw = (b: Uint8Array) => { const r = Buffer.from(id), head = Buffer.from([0x30, r.length >> 8, r.length & 255]); socket().then((ws) => ws.send(Buffer.concat([head, r, b])), () => { /* gone with the line */ }); };
  const line: Line = { onopen: null, onclose: null, onmessage: null, send: (data) => (typeof data === 'string' ? say({ type: 'hosts.route.frame.request', routeId: id, data, binary: false }) : raw(data)), close: () => { if (id && !over) say({ type: 'hosts.route.close.request', routeId: id }); end(); } };
  const scopeId = `desk-${host}-${++n}`;
  ask({ type: 'hosts.route.open.request', serverId: host, scopeId }, 15000, '').then((p) => { id = p.routeId; if (over) { over = false; line.close(); return; } routes.set(id, line); line.onopen?.(); }, () => { say({ type: 'hosts.route.close.request', scopeId }); end(); });   // it may open after all, and then nobody here would know its id to close it
  return line;
}
function socket(host = ''): Promise<Line | WebSocket> {
  const has = socks.get(host); if (has) return has;
  const mine: Promise<Line | WebSocket> = (host ? Promise.resolve(route(host)) : line()).then((ws) => new Promise((done, fail) => {
    const gone = () => {
      if (socks.get(host) === mine) socks.delete(host);
      const e = new NoAnswer(host ? OFF : 'Paseo is not running');
      for (const [k, w] of open) if (w.host === host) { open.delete(k); w.fail(e); }
      if (!host) for (const r of [...routes.values()]) r.close();
      else tap?.lost(host);
      fail(e);
    };
    const t = setTimeout(() => ws.close(), host ? 2 * WAIT : WAIT);
    if ('binaryType' in ws) ws.binaryType = 'arraybuffer';   // the output of a terminal of another machine comes as bytes
    // owned_subscriptions: without it Paseo takes this for a client of the old kind and lets it have one route at a time. The route to a second machine then ends the first, and says nothing.
    ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', clientId: 'bakery-desk', clientType: 'cli', protocolVersion: 1, capabilities: { all_providers: true, projected_subagent_timeline: true, owned_subscriptions: true, timeline_provider_switches: true } }));
    ws.onclose = () => { clearTimeout(t); gone(); };
    ws.onmessage = (e: { data: unknown }) => {
      heardAt.set(host, Date.now());
      if (typeof e.data !== 'string') { const b = e.data instanceof Uint8Array ? e.data : e.data instanceof ArrayBuffer ? new Uint8Array(e.data) : null; if (b) bytes(host, b); return; }
      let m: any; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'ping') { ws.send('{"type":"pong"}'); return; }
      const x = m.message ?? m, p = x.payload;
      if (p?.status === 'server_info') { clearTimeout(t); infos.set(host, p); done(ws); return; }
      if (x.type === 'hosts.route.frame') { routes.get(p.subscriptionId)?.onmessage?.({ data: p.data }); return; }
      if (x.type === 'hosts.route.closed') { routes.get(p.subscriptionId)?.close(); return; }
      if (x.type === 'terminal_stream_exit') { if (host) tap?.ended(host, p); return; }
      if (p?.dictationId) { hears.get(p.dictationId)?.({ type: x.type, ...p }); return; }
      if (pushed(x.type, p)) return;
      const w = open.get(p?.requestId ?? x.requestId);
      if (!w && TOLD.has(x.type) && typeof p?.subscriptionId === 'string') { release(host, [p.subscriptionId]); return; }   // it came too late: nobody here knows of it
      if (!w || w.host !== host) return;
      open.delete(p?.requestId ?? x.requestId);
      if (x.type === 'rpc_error' || p?.error || p?.accepted === false) w.fail(new Error(String(p?.error?.message ?? p?.error ?? p?.message ?? 'Paseo refused'))); else w.done(p);
    };
  }));
  socks.set(host, mine); mine.catch(() => {});
  return mine;
}
// Bytes. From this Mac's engine: a frame of a route (0x30, the length of the route's id, the id, then what the other machine sent). From another machine: a frame of one of its terminals.
function bytes(host: string, b: Uint8Array) {
  if (b[0]! >= 0x10 && b[0]! <= 0x12) { piece(host, b); return; }
  if (host) { tap?.bytes(host, b); return; }
  const len = b.length > 3 && b[0] === 0x30 ? (b[1]! << 8) | b[2]! : 0;
  if (len && b.length >= 3 + len) routes.get(new TextDecoder().decode(b.subarray(3, 3 + len)))?.onmessage?.({ data: b.subarray(3 + len) });
}
// ---- the terminals of another machine (far-term.ts): their output comes as bytes, the end of one as a message nobody asked for, and a line that breaks takes their streams with it
export interface Tap { bytes(host: string, b: Uint8Array): void; ended(host: string, p: any): void; lost(host: string): void }
let tap: Tap | null = null;
export const tapTerminals = (t: Tap) => { tap = t; };
// A message with no answer (what is typed into a terminal): it goes at once, in the order it came, and nothing waits on it.
export const tellHost = async (message: object, host: string): Promise<void> => { (await socket(host)).send(JSON.stringify({ type: 'session', message })); };
// Which machine an agent lives on: every message that names an agent goes to its machine by itself. Told by each list that is read (board, archived) and each start.
const homes = new Map<string, string>();
export const homeOf = (agentId: string): string => homes.get(agentId) ?? '';
export const live = (agentId: string, host: string): void => { if (host) homes.set(agentId, host); };
// Asked before each new agent and terminal the desk starts, on whichever machine, with its folder: it throws to refuse (desk/fence.ts, mayStart)
let starts: ((host: string, cwd: string) => Promise<void>) | null = null;
export const startsWhen = (f: (host: string, cwd: string) => Promise<void>): void => { starts = f; };
// then: what goes after the request and before its answer (the bytes of a file), given the line and the request's id
export async function ask(message: Record<string, any>, wait = WAIT, host = homeOf(message.agentId ?? message.parentAgentId ?? message.args?.agentId ?? ''), then?: (ws: Line | WebSocket, requestId: string) => Promise<void>): Promise<any> {
  if (starts && (message.type === 'create_agent_request' || message.type === 'create_terminal_request')) await starts(host, String(message.config?.cwd ?? message.cwd ?? ''));
  const ws = await socket(host), requestId = `desk-${++n}`, asked = Date.now();
  return new Promise((done, fail) => {
    // a line that said nothing the whole time is dead, whatever it says of itself: the next call dials anew
    const t = setTimeout(() => { open.delete(requestId); fail(new NoAnswer(host ? OFF : 'Paseo did not answer')); if ((heardAt.get(host) ?? 0) < asked) ws.close(); }, wait);
    open.set(requestId, { host, asked, done: (p) => { clearTimeout(t); done(p); }, fail: (e) => { clearTimeout(t); fail(e); } });
    ws.send(JSON.stringify({ type: 'session', message: { ...message, requestId } }));
    then?.(ws, requestId).catch((e) => { const w = open.get(requestId); open.delete(requestId); w?.fail(e instanceof Error ? e : new Error(String(e))); });
  });
}
// ---- what an engine tells by itself of the chats that are open. A part of a chat is asked for again only when its engine said that part changed, or after NET.
// That holds on the line where the engine confirmed all of it. On any other (it broke, the engine started again, it refused, it is an older one) each read asks, until it is confirmed there anew.
// With owned_subscriptions a new subscription stands beside the older ones: it never replaces one, so each is released by its id.
type Part = 'chat' | 'queue' | 'subs';
interface Got { turn: number; at: number; v: Promise<any> }
interface Open { used: number; moved: number; on?: Promise<Line | WebSocket>; ids: string[]; trying: boolean; no?: Promise<Line | WebSocket>; next: number; turn: Record<Part, number>; got: Map<string, Got> }
const NET = 20000, LEFT = 30000, AGAIN = 30000, SILENT = 2500, TOLD = new Set(['session.events.set_subscription.response', 'agent.timeline.set_subscription.response', 'fetch_agents_response', 'agent.queue.sync.response']);
// queues: which chat a queue's subscription is of; its messages do not say. wide: what is told of a whole machine
const opens = new Map<string, Open>(), queues = new Map<string, string>(), wide = new Map<string, { on: Promise<Line | WebSocket>; ids: Promise<string[]> }>();
function mark(id: string | undefined, ...parts: Part[]): void { const c = id && opens.get(id); if (c) { c.moved = Date.now(); for (const p of parts) c.turn[p]++; } }
// Something was done to this chat here: the next read asks, and does not wait to be told.
export const changed = (id: string): void => mark(id, 'chat', 'queue', 'subs');
function pushed(type: unknown, p: any): boolean {
  switch (type) {
    case 'agent_stream': case 'agent.timeline.replacement': case 'agent.timeline.rewind': mark(p?.agentId, 'chat'); return true;
    case 'agent_update': mark(p?.agent?.id ?? p?.agentId, 'chat'); return true;
    case 'agent.queue.update': mark(queues.get(p?.subscriptionId), 'queue'); return true;
    case 'agent.provider_subagents.update': if (p?.kind !== 'timeline') mark(p?.subagent?.parentAgentId ?? p?.parentAgentId, 'subs'); return true;   // what a subagent says is not in its parent's list
    case 'agent.background_work.update': mark(p?.agentId, 'subs'); return true;
    default: return false;
  }
}
const release = (host: string, ids: string[]): void => { for (const subscriptionId of ids) ask({ type: 'subscription.release.request', subscriptionId }, WAIT, host).catch(() => { /* gone with its line */ }); };
// All of them on this line, or none. A no is of that line alone: a new one is asked at once.
async function subscribe(host: string, on: Promise<Line | WebSocket>, messages: Record<string, any>[]): Promise<string[]> {
  const l = await Promise.allSettled(messages.map((m) => ask(m, NET, host))), ids = l.flatMap((r) => (r.status === 'fulfilled' && typeof r.value?.subscriptionId === 'string' ? [r.value.subscriptionId as string] : []));
  if (socks.get(host) !== on) throw new Error('that line is gone');
  if (ids.length < messages.length) { release(host, ids); throw new Error('Paseo does not tell'); }
  return ids;
}
function wideOf(host: string, on: Promise<Line | WebSocket>): Promise<string[]> {
  const has = wide.get(host); if (has?.on === on) return has.ids;
  const mine = { on, ids: subscribe(host, on, [{ type: 'session.events.set_subscription.request', events: ['agent.provider_subagents.update', 'agent.background_work.update'] }, { type: 'fetch_agents_request', page: { limit: 1 }, subscribe: {} }]) };
  wide.set(host, mine); mine.ids.catch(() => { if (wide.get(host) === mine) wide.delete(host); });
  return mine.ids;
}
async function attend(id: string, c: Open, host: string, on: Promise<Line | WebSocket>): Promise<void> {
  c.trying = true;
  try {
    await wideOf(host, on);
    const ids = await subscribe(host, on, [{ type: 'agent.timeline.set_subscription.request', agentIds: [id] }, { type: 'agent.queue.sync.request', args: { agentId: id }, subscribe: {} }]);
    if (opens.get(id) !== c) { release(host, ids); return; }   // no page shows it any more
    for (const x of c.ids) queues.delete(x);
    c.ids = ids; queues.set(ids[1]!, id); c.on = on; changed(id);   // what was read before this may have missed something
  } catch { c.no = on; c.next = Date.now() + AGAIN; } finally { c.trying = false; }
}
// A question that waits, and not one word on that line since it was asked: the line may be dead, and then nothing is told on it either.
const silent = (host: string): boolean => [...open.values()].some((w) => w.host === host && Date.now() - w.asked > SILENT && (heardAt.get(host) ?? 0) < w.asked);
// One part of an open chat. at: when it was asked for. calm: its engine tells, and told nothing of it for ten seconds. key: a read of another size is another read.
export async function held<T>(id: string, part: Part, make: () => Promise<T>, key = ''): Promise<{ v: T; at: number; calm: boolean }> {
  let c = opens.get(id); if (!c) opens.set(id, c = { used: 0, moved: 0, ids: [], trying: false, next: 0, turn: { chat: 0, queue: 0, subs: 0 }, got: new Map() });
  const now = c.used = Date.now(), host = homeOf(id), on = socks.get(host), told = !!on && c.on === on, sure = told && !silent(host), k = `${part} ${key}`, has = c.got.get(k), calm = sure && now - c.moved > 10000;
  if (on && !told && !c.trying && (c.no !== on || now >= c.next)) void attend(id, c, host, on);
  if (sure && has && has.turn === c.turn[part] && now - has.at < NET) return { v: await has.v, at: has.at, calm };
  const mine: Got = { turn: c.turn[part], at: now, v: make() };
  c.got.set(k, mine); mine.v.catch(() => { if (c.got.get(k) === mine) c.got.delete(k); });
  return { v: await mine.v, at: now, calm };
}
// A chat no page reads any more is told of no longer, and a machine with none of them neither.
setInterval(() => {
  for (const [id, c] of opens) if (Date.now() - c.used > LEFT) { opens.delete(id); for (const x of c.ids) queues.delete(x); if (c.on && socks.get(homeOf(id)) === c.on) release(homeOf(id), c.ids); }
  for (const [host, w] of wide) if (![...opens.keys()].some((id) => homeOf(id) === host)) { wide.delete(host); w.ids.then((ids) => { if (socks.get(host) === w.on) release(host, ids); }, () => { /* there was none */ }); }
}, 10000).unref();
// A file of this Mac carried to another machine, as Paseo's own app sends one: the request, then its bytes in frames (0x10 begin, 0x11 a piece, 0x12 the end; each with the
// request's id). Each MiB waits for a pong from there, so nothing piles up in the route and the request is there before its bytes. That machine's engine keeps the file in its own uploads.
// The file is read as it goes, a piece at a time. Paseo 0.22.3 and 0.23.2 have no limit of its own for one; should another version have one, its own words are in the error.
const PIECE = 128 * 1024, ft = (op: number, id: string, body: Uint8Array = new Uint8Array()) => { const r = Buffer.from(id); return Buffer.concat([Buffer.from([op, r.length]), r, body]); };
export async function sendFile(host: string, f: { fileName: string; mimeType: string; path: string }): Promise<Record<string, unknown>> {
  const file = await openFile(f.path, 'r'); let over = false;
  try {
    const { size } = await file.stat(), modifiedAt = new Date().toISOString(), meta = Buffer.from(JSON.stringify({ mime: f.mimeType, size, encoding: 'binary', modifiedAt, fileName: f.fileName }));
    const p = await ask({ type: 'file.upload.request', fileName: f.fileName, mimeType: f.mimeType, size, modifiedAt }, Math.min(2 ** 31 - 1, 60000 + size / 20), host, async (ws, id) => {
      const there = () => ask({ type: 'ping', clientSentAt: Date.now() }, 30000, host), piece = Buffer.alloc(PIECE);
      await there();
      const len = Buffer.alloc(2); len.writeUInt16BE(meta.length);
      ws.send(ft(0x10, id, Buffer.concat([len, meta])));
      try {
        for (let n = 1; !over; n++) { const { bytesRead } = await file.read(piece, 0, PIECE); if (!bytesRead) break; ws.send(ft(0x11, id, piece.subarray(0, bytesRead))); if (n % 8 === 0) await there(); }   // over: that machine said no meanwhile
      } finally { if (!over) ws.send(ft(0x12, id)); }   // the end before all of it came: that machine removes its part
    });
    if (!p.file?.path) throw new Error('it did not keep the file');
    return p.file;
  } catch (e) { throw e instanceof NoAnswer ? e : new Error(`${f.fileName} did not get to that machine: ${(e as Error).message}`); } finally { over = true; await file.close(); }
}
// A file of a machine, whole. Only as bytes in the same frames does an engine give one that is neither a text nor a picture: asked without them it names such a file and leaves its bytes out.
const taking = new Map<string, { host: string; parts: Buffer[]; size: number; most: number }>();
function piece(host: string, b: Uint8Array): void {
  const id = Buffer.from(b.subarray(2, 2 + (b[1] ?? 0))).toString(), t = taking.get(id), w = open.get(id); if (!t || !w || t.host !== host) return;
  if (b[0] === 0x11) { t.size += b.length - 2 - b[1]!; if (t.size > t.most) { taking.delete(id); open.delete(id); w.fail(new Error('File is too large to display')); return; } t.parts.push(Buffer.from(b.subarray(2 + b[1]!))); }   // a copy: the frame's own memory goes
  if (b[0] === 0x12) { open.delete(id); w.done({ data: Buffer.concat(t.parts) }); }
}
export async function takeFile(host: string, cwd: string, path: string, most: number): Promise<Buffer | null> {
  let mine = '';
  try {
    const p = await ask({ type: 'file_explorer_request', cwd, path, mode: 'file', maxBytes: most, acceptBinary: true }, 60000, host, async (_ws, id) => { mine = id; taking.set(id, { host, parts: [], size: 0, most }); });
    return p.data instanceof Buffer ? p.data : typeof p.file?.content === 'string' ? Buffer.from(p.file.content, p.file.encoding === 'base64' ? 'base64' : 'utf8') : null;
  } finally { taking.delete(mine); }
}
// The machines this Mac's engine is connected to, as its owner set them up in Paseo; self: this Mac. kindOf: what its engine found it to be (laptop, mini, cloud, ...), known once it was spoken to.
export interface Host { id: string; label: string; online: boolean }
export const versionAt = (host: string): string => String(infos.get(host)?.version ?? '');   // of its Paseo, once it was asked anything
export const kindOf = (host: string): string => String(infos.get(host)?.machineKind ?? '');
// The IANA zone of a machine. This Mac: Intl. Another: one Node read there, kept. Unknown: this Mac's. server_info has no zone.
const zones = new Map<string, string>(), HERE_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const zoneName = (z: string): boolean => { try { return !!z && (new Intl.DateTimeFormat('en', { timeZone: z }), true); } catch { return false; } };
// What a short script says in a terminal of that machine: the first thing found in its lines within 8 seconds.
export async function shellSays<T>(host: string, cwd: string, name: string, args: string[], found: (lines: string[]) => T | null | undefined): Promise<T | undefined> {
  const id = (await ask({ type: 'create_terminal_request', cwd, name, command: '/bin/sh', args, size: { rows: 8, cols: 80 } }, 20000, host)).terminal?.id;
  if (!id) throw new Error('no shell');
  try {
    for (const end = Date.now() + 8000; Date.now() < end;) {
      await new Promise((r) => setTimeout(r, 200));
      const v = found(((await ask({ type: 'capture_terminal_request', terminalId: id, start: 0, stripAnsi: true }, 15000, host)).lines ?? []).map(String)); if (v) return v;
    }
  } finally { void ask({ type: 'kill_terminal_request', terminalId: id }, 15000, host).catch(() => { /* it ended by itself */ }); }
}
export async function zoneOf(host = ''): Promise<string> {
  if (!host) return HERE_ZONE;
  const had = zones.get(host); if (had) return had;
  let z = '';
  try {
    const cwd = (await projectsOf(host))[0]?.path; if (!cwd) throw new Error('no folder');
    z = await shellSays(host, cwd, 'Zone', ['-lc', 'node -p "Intl.DateTimeFormat().resolvedOptions().timeZone"'], (l) => l.map((x) => x.trim()).find(zoneName)) ?? '';
  } catch { /* that machine did not say: this Mac's zone */ }
  if (zoneName(z)) { zones.set(host, z); return z; }
  return HERE_ZONE;
}
export async function hosts(): Promise<{ self: Host; list: Host[]; own: string }> {   // own: the id by which other machines know this one
  await socket();
  const here = infos.get('');
  const d = here?.features?.connectedHosts ? (await ask({ type: 'hosts.list.request' })).directory : { self: { serverId: here?.serverId, label: here?.hostname }, hosts: [] };   // an older Paseo knows no other machines
  const self: Host = { id: '', label: kindOf('') === 'laptop' && process.platform === 'darwin' ? 'MacBook' : String(d.self?.label || 'This Mac'), online: true }, seen = new Set([self.label]), list: Host[] = [];
  for (const h of d.hosts) {
    if (!h.serverId || !h.enabled || h.serverId === d.self?.serverId || list.some((x) => x.id === h.serverId)) continue;   // one never reached has no id yet; one switched off in Paseo is not wanted
    let label = bare(String(h.label || h.serverId)).slice(0, 60); if (seen.has(label)) label = `${label} ${h.serverId.slice(-4)}`;
    seen.add(label); list.push({ id: String(h.serverId), label, online: h.status === 'online' });
  }
  return { self, list, own: String(d.self?.serverId ?? here?.serverId ?? '') };
}
export interface Project { id: string; name: string; path: string }
export function projectHit<T extends { path: string; id?: string; name?: string; title?: string }>(cwd: string, projects: T[], projectId = '', named = ''): T | undefined {
  const sep = cwd.includes('\\') && !cwd.includes('/') ? '\\' : '/';
  const byPath = projects.filter((p) => { const root = p.path.endsWith(sep) ? p.path.slice(0, -1) : p.path; return !!root && (cwd === root || cwd.startsWith(root + sep)); }).sort((a, b) => b.path.length - a.path.length)[0];
  return byPath ?? projects.find((p) => !!projectId && p.id === projectId) ?? projects.find((p) => !!named && (p.name === named || p.title === named));
}
export const projectsOf = async (host = ''): Promise<Project[]> => ((await ask({ type: 'project.list.request' }, WAIT, host)).projects ?? []).map((p: any) => ({ id: String(p.projectId), name: String(p.projectCustomName || p.projectDisplayName), path: String(p.projectRootPath) }));
// A project comes onto a machine's list by a folder it has, by a clone, or by a new folder. The answer is Paseo's id for it.
const newProject = async (m: object, host: string, wait = 60000): Promise<string> => { const p = (await ask(m as any, wait, host)).project; if (!p) throw new Error('Paseo did not add it'); return String(p.projectId); };
export const addFolder = (cwd: string, host: string) => newProject({ type: 'project.add.request', cwd }, host);
export const makeFolder = (parentPath: string, name: string, host: string) => newProject({ type: 'project.create_directory.request', parentPath, name }, host);
export const cloneInto = (targetDirectory: string, repo: string, host: string) => newProject({ type: 'project.github.clone.request', repo, cloneProtocol: 'https', targetDirectory }, host, 330000);   // Paseo gives git five minutes
// An agent in a worktree goes into a Paseo workspace of the project the worktree is of. Without one Paseo takes the worktree for a project of its own.
export const workspaceAt = async (cwd: string, projectId: string, host: string): Promise<string> => {
  const l: any[] = (await ask({ type: 'fetch_workspaces_request', filter: { projectId }, page: { limit: 200 } }, 15000, host)).entries ?? [], has = l.find((w) => w.projectId === projectId && w.workspaceDirectory === cwd && !w.archivingAt);
  const id = has?.id ?? (await ask({ type: 'workspace.create.request', source: { kind: 'directory', path: cwd, projectId } }, 60000, host)).workspace?.id; if (!id) throw new Error('Paseo did not open the space');
  return String(id);
};
// Folders of a machine that fit what is typed: words, or a path. Paseo looks under the home folder only; for a path outside it the folder it names so far is read instead.
export const folders = async (query: string, host: string): Promise<string[]> => {
  const look = async (m: object): Promise<string[]> => ((await ask({ type: 'directory_suggestions_request', ...m } as any, 15000, host)).directories ?? []).map(String), home = await look({ query, limit: 8 });
  const cut = query.lastIndexOf('/') + 1, cwd = query.slice(0, cut), rest = query.slice(cut).toLowerCase();
  if (home.length || !query.startsWith('/')) return home;
  return (await look({ cwd, query: '', limit: 100 })).filter((p) => !p.includes('/') && p.toLowerCase().startsWith(rest)).slice(0, 8).map((p) => cwd + p);
};
// The git worktrees of a project on another machine, the project's own folder first. This Mac's are read by git itself (host-link.ts).
export const treesAt = async (cwd: string, host: string): Promise<{ path: string; branch: string; main: boolean }[]> =>
  ((await ask({ type: 'checkout.worktrees.list.request', cwd }, 15000, host)).worktrees ?? []).map((w: any) => ({ path: String(w.path), branch: String(w.branchName ?? ''), main: w.containsCwd === true })).sort((a: any, b: any) => +b.main - +a.main);
export const branchesAt = async (cwd: string, host: string): Promise<string[]> => {
  const [l, s] = await Promise.all([ask({ type: 'branch_suggestions_request', cwd, limit: 200 }, 15000, host), ask({ type: 'checkout_status_request', cwd }, 15000, host)]), now = String(s.currentBranch ?? '');
  return [...new Set([...(now ? [now] : []), ...(l.branches ?? []).map(String)])];
};
export const addTree = async (cwd: string, name: string, base: string, host: string): Promise<string> => String((await ask({ type: 'create_paseo_worktree_request', cwd, worktreeSlug: name, action: 'branch-off', ...(base ? { refName: base } : {}) }, 120000, host)).workspace?.workspaceDirectory ?? '');
// Paseo tells this desk nothing about unsaved work before it deletes a worktree (an older client's way), so it is looked at here first.
export const dirtyAt = async (path: string, host: string): Promise<boolean> => {
  if ((await ask({ type: 'checkout.refresh.request', cwd: path }, 30000, host)).success !== true) throw new Error('Paseo did not look at it');   // the status alone can be an old one
  return (await ask({ type: 'checkout_status_request', cwd: path }, 15000, host)).isDirty !== false;
};
export const dropTree = async (path: string, repoRoot: string, force: boolean, host: string): Promise<void> => {
  if (!force && await dirtyAt(path, host)) throw new Error('has changes');
  await ask({ type: 'paseo_worktree_archive_request', worktreePath: path, repoRoot, scope: 'worktree', force }, 120000, host);
};
// Every agent of a machine that is not put away, with what waits on it, newest first.
export async function agentsOf(host = ''): Promise<any[]> {
  const out: any[] = []; let cursor: string | undefined;
  do {
    const p = await ask({ type: 'fetch_agents_request', sort: [{ key: 'created_at', direction: 'desc' }], page: { limit: 200, ...(cursor ? { cursor } : {}) } }, 20000, host);
    for (const e of p.entries ?? []) { const a = e.agent; if (a.archivedAt || a.labels?.['bakery.job']) continue; live(a.id, host); out.push({ ...a, projectName: e.project?.projectName, projectId: e.project?.projectKey }); }
    cursor = p.pageInfo?.nextCursor ?? undefined;
  } while (cursor);
  return out;
}
export const stop = async (agentId: string): Promise<void> => { if ((await agentOf(agentId))?.status === 'running') await ask({ type: 'cancel_agent_request', agentId }, 20000); };
export const archive = (agentId: string): Promise<unknown> => ask({ type: 'archive_agent_request', agentId }, 30000);
export const agentOf = (agentId: string): Promise<any> => ask({ type: 'fetch_agent_request', agentId }).then((p) => p.agent);
// The end of a chat, or the page of it that ends before a row the reader has.
export const chatOf = (agentId: string, limit = 200, before?: { epoch: string; seq: number }, host?: string): Promise<Payload> => ask({ type: 'fetch_agent_timeline_request', agentId, ...(before ? { direction: 'before', cursor: before } : { direction: 'tail' }), limit, projection: 'projected' }, WAIT, host);

// The messages that wait for the running turn to end. files: things attached to one, which only Paseo holds.
export interface Queued { id: string; text: string; files: number }
export const HANDED = 'Earlier work of this chat';   // the title of what handover.ts puts with a switch: nothing the owner attached
const attached = (m: any): any[] => (m.attachments ?? []).filter((a: any) => a?.title !== HANDED);
const noQueue = (e: unknown): boolean => /unknown|not support|unrecognized|no such type|invalid request/i.test(e instanceof Error ? e.message : String(e));   // an older Paseo has none; a machine that is away is not an empty queue
export async function queueOf(agentId: string): Promise<{ held: boolean; list: Queued[] }> {
  let p: any;
  try { p = await ask({ type: 'agent.queue.sync.request', args: { agentId } }); }
  catch (e) { if (noQueue(e)) return { held: false, list: [] }; throw e; }
  const l: any[] = p?.snapshot?.items ?? [];
  return { held: p?.snapshot?.meta?.held === true, list: l.map((x) => x.value).filter((m) => m?.state === 'queued').map((m) => ({ id: String(m.id), text: String(m.text ?? ''), files: attached(m).length })) };
}
// One that waits, whole: its words, what is attached and the program it moves the chat to. It stays in the queue.
export async function queuedOne(agentId: string, messageId: string): Promise<{ text: string; attachments: any[]; providerSwitch?: any }> {
  const p = await ask({ type: 'agent.queue.sync.request', args: { agentId } }), m = (p?.snapshot?.items ?? []).map((x: any) => x.value).find((x: any) => x?.id === messageId && x.state === 'queued');
  if (!m) throw new Error('It is not in the queue any more');
  return { text: String(m.text ?? ''), attachments: attached(m), providerSwitch: m.providerSwitch };
}
// How a message goes in while a turn runs, when the sender did not say: it joins the turn. Behind a switch that waits, it waits too: Paseo gives what joins to the program that runs now, past its queue.
// While the chat asks something the words are the answer, and go to the one that asked.
export async function waysIn(a: any, said: unknown): Promise<'queue' | 'steer' | 'interrupt'> {
  if (said === 'queue' || said === 'interrupt' || said === 'steer') return said;
  if (a.pendingPermissions?.length) return 'steer';
  let p: any;
  try { p = await ask({ type: 'agent.queue.sync.request', args: { agentId: a.id } }); } catch (e) { if (noQueue(e)) return 'steer'; throw e; }
  return (p?.snapshot?.items ?? []).some((x: any) => x.value?.state === 'queued' && x.value.providerSwitch) ? 'queue' : 'steer';
}
// A picture attached to it, for the message box to show (/live/pic).
export const queuedPic = (agentId: string, key: string, a: { mimeType: string; path: string }): string => hold(key, { type: String(a.mimeType), path: String(a.path), host: homeOf(agentId) });
const moved = (p: any, ok: unknown) => { if (!ok) throw new Error(p?.reason === 'already_dispatching' ? 'It is on its way already' : 'It is not in the queue any more'); };
export const promote = async (agentId: string, messageId: string, now: 'steer' | 'interrupt') => { const p = await ask({ type: 'agent.queue.promote.request', agentId, messageId, activeTurnBehavior: now }, 20000); moved(p, p.promoted); };
export const withdraw = async (agentId: string, messageId: string) => { const p = await ask({ type: 'agent.queue.withdraw.request', agentId, messageId }, 20000); moved(p, p.withdrawn); };

// Back to before one of the owner's messages: the chat, the files, or both. It cannot be undone.
export const rewind = async (agentId: string, messageId: string, mode: string) => { const p = await ask({ type: 'agent.rewind.request', agentId, messageId, mode }, 60000); if (!p.ok) throw new Error(p.error ?? 'It did not go back'); };
// The chat up to one message, as something a new agent's first message can carry.
export const chatSoFar = async (agentId: string, messageId: string): Promise<object> => { const p = await ask({ type: 'agent.fork_context.request', agentId, ...(messageId ? { boundaryMessageId: messageId } : {}) }, 20000); if (p.error || !p.attachment) throw new Error(p.error ?? 'There is no chat to take along'); return p.attachment; };

// ---- what an agent has going beside its own turn: the subagents its program started, and what it left running (shells, watches). Newest first.
export interface Sub { id: string; kind: 'agent' | 'shell' | 'monitor' | 'other'; title: string; note: string; state: string; at: number; end: number; stop?: boolean }
const time = (v: unknown): number => Date.parse(String(v)) || 0, few = (v: unknown, max = 200): string => String(v ?? '').split('\n')[0]!.trim().slice(0, max);
export const workOf = async (agentId: string): Promise<any[]> => (await ask({ type: 'agent.background_work.list.request', agentId }).catch(() => null))?.items ?? [];   // an agent that is closed has none to tell
export const subList = (subs: any[], work: any[]): Sub[] => [
  ...subs.filter((x) => !x.archivedAt).map((x): Sub => ({ id: String(x.id), kind: 'agent', title: few(x.description) || few(x.title) || 'Subagent', note: few(x.subtitle) || (few(x.description) ? few(x.title) : ''), state: String(x.status), at: time(x.createdAt), end: time(x.updatedAt) })),
  ...work.filter((x) => x.kind !== 'heartbeat').map((x): Sub => ({ id: String(x.id), kind: ['shell', 'monitor'].includes(x.kind) ? x.kind : 'other', title: few(x.description) || few(x.command) || String(x.kind), note: few(x.description) ? few(x.command) : '', state: 'running', at: time(x.startedAt), end: 0, ...(x.canStop && x.stopToken ? { stop: true } : {}) })),
].sort((a, b) => +(b.state === 'running') - +(a.state === 'running') || b.at - a.at).slice(0, 60).sort((a, b) => b.at - a.at);   // the cut never drops one still at work, however long ago it began
const no = (e: unknown): null => { if (e instanceof NoAnswer) throw e; return null; };   // a no is an empty list; no answer is not, and is never kept as one
export const subsOf = async (agentId: string): Promise<Sub[]> => { const [s, w] = await Promise.all([ask({ type: 'agent.provider_subagents.list.request', parentAgentId: agentId }).catch(no), ask({ type: 'agent.background_work.list.request', agentId }).catch(no)]); return subList(s?.subagents ?? [], w?.items ?? []); };
export async function stopWork(agentId: string, itemId: string): Promise<void> {
  const x = (await workOf(agentId)).find((w) => w.id === itemId);
  if (!x?.canStop || !x.stopToken) throw new Error('Not running');
  await ask({ type: 'agent.background_work.stop.request', agentId, itemId, stopToken: x.stopToken }, 30000);
}
export async function clearSubs(agentId: string): Promise<void> {   // the finished ones leave the list
  const l = (await ask({ type: 'agent.provider_subagents.list.request', parentAgentId: agentId })).subagents ?? [], ids = l.filter((x: any) => x.status !== 'running' && !x.archivedAt).map((x: any) => x.id);
  if (ids.length) await ask({ type: 'agent.provider_subagents.archive.request', parentAgentId: agentId, subagentIds: ids }, 20000);
}
export async function subChat(agentId: string, subagentId: string) {
  const p = await ask({ type: 'agent.provider_subagents.timeline.get.request', parentAgentId: agentId, subagentId, direction: 'tail', limit: 200 }, 20000), rows: any[] = p.rows ?? [], state = String(p.descriptor?.status ?? '');
  return { v: [p.epoch, Math.max(0, ...rows.map((r) => r.seqEnd ?? r.seq)), rows.length, state].join('|'), epoch: String(p.epoch ?? ''), cwd: String(p.descriptor?.cwd ?? ''), working: state === 'running', entries: rows.map((r) => ({ at: r.seqStart ?? r.seq, item: cut(withPics(r.item, agentId), /message$/.test(r.item?.type) ? 200000 : MAX) })) };
}

// ---- what a waiting request shows, and its answer
export interface Question { q: string; head: string; options: { label: string; note?: string; preview?: string }[]; many: boolean; text: boolean; empty: boolean; hint?: string }
export interface Ask { id: string; kind: 'command' | 'edit' | 'network' | 'other' | 'plan' | 'question' | 'paper'; title: string; command?: string; file?: string; questions?: Question[]; actions?: { id: string; label: string; ok: boolean }[]; paper?: { kind: string; id: string } }   // paper: the one a change waits in (papers-agent.ts)
const KIND: Record<string, Ask['kind']> = { shell: 'command', edit: 'edit', write: 'edit', fetch: 'network' };
// Text can hide itself: a character that turns the line around, takes no room or moves the cursor is written out.
export const bare = (s: string): string => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const text = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v, null, 1) ?? '');
const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
// Questions in one shape. Programs differ: a question may stand alone, have no header, or give its choices as bare words. null: there is none to be found in it.
function asked(input: unknown): { questions: any[] } | null {
  if (!isObj(input)) return null;
  const say = (q: any) => [q.question, q.prompt, q.message, q.text, q.title].find((x) => typeof x === 'string' && x.trim()), raw = Array.isArray(input.questions) ? input.questions : [input];
  const questions = raw.map((r: any, i: number) => {
    const q = typeof r === 'string' ? { question: r } : isObj(r) ? r : {}, text = say(q), l = [q.options, q.choices, q.enum].find(Array.isArray) ?? [];
    return text === undefined ? null : { ...q, question: text, header: typeof q.header === 'string' && q.header ? q.header : raw.length > 1 ? `Question ${i + 1}` : 'Question', multiSelect: q.multiSelect === true || q.multiple === true,
      options: l.map((o: any) => (isObj(o) ? { ...o, label: String(o.label ?? o.title ?? o.name ?? o.value ?? JSON.stringify(o)) } : { label: String(o) })) };
  });
  return questions.length && questions.every(Boolean) ? { questions } : null;
}
// The questions of a request as the card shows them, or null when it holds none.
export function questionsOf(input: unknown): Question[] | null {
  const out = (asked(input)?.questions ?? []).map((q: any): Question => ({
    q: bare(q.question), head: bare(q.header), many: q.multiSelect === true, empty: q.allowEmpty === true, text: !q.options.length || q.allowOther === true || q.isOther === true,
    options: q.options.map((o: any) => ({ label: bare(o.label), ...(typeof o.description === 'string' ? { note: bare(o.description) } : {}), ...(typeof o.preview === 'string' ? { preview: bare(o.preview) } : {}) })),
    ...(typeof q.placeholder === 'string' ? { hint: bare(q.placeholder) } : {}),
  }));
  return out.length ? out : null;
}
// Everything the request would do is in it: what is not known by name is written out as it came.
export function askOf(p: any): Ask {
  const id = String(p?.id), name = bare(String(p?.title || p?.name || 'tool')).slice(0, 500), input = isObj(p?.input) ? p.input : {}, d = isObj(p?.detail) ? p.detail : {};
  const actions = Array.isArray(p?.actions) && p.actions.length ? { actions: p.actions.map((a: any) => ({ id: String(a.id), label: bare(String(a.label)), ok: a.behavior === 'allow' })) } : {};
  const questions = p?.kind === 'question' ? questionsOf(input) : null;
  if (questions) return { id, kind: 'question', title: '', questions };
  if (p?.kind === 'question') return { id, kind: 'question', title: name, questions: [{ q: bare(text(p.description ?? (Object.keys(input).length ? input : p.detail ?? name))), head: 'Answer', options: [], many: false, text: true, empty: false }] };   // a question in no known shape: whole, with room for an answer
  const plan = p?.kind === 'plan' ? (typeof input.plan === 'string' ? input.plan : d.type === 'plan' ? text(d.text) : '') : '', run = typeof input.command === 'string' ? input.command : d.type === 'shell' && typeof d.command === 'string' ? d.command : '';
  const rest = Object.entries(input).filter(([k, v]) => !(run && (k === 'command' || k === 'description')) && !(plan && v === plan));
  const said = [...(plan ? [plan] : run ? [run] : []), ...rest.map(([k, v]) => `${k}: ${text(v)}`)].join('\n');
  const file = typeof d.filePath === 'string' ? bare(d.filePath) : '';
  return { id, kind: plan ? 'plan' : run ? 'command' : KIND[d.type] ?? 'other', title: plan ? '' : name, command: bare(said.trim() ? said : text({ kind: p?.kind, name: p?.name, title: p?.title, description: p?.description, detail: p?.detail })), ...(file ? { file } : {}), ...actions };
}
// The person's answer in Paseo's words. decision: allow, deny, or action:<id>. A question comes with what was picked: {picks: number[][], texts: string[]}.
export function answerOf(p: any, decision: unknown, said?: unknown): Record<string, unknown> {
  const act = typeof decision === 'string' && decision.startsWith('action:') ? (p.actions ?? []).find((a: any) => `action:${a.id}` === decision) : null;
  if (act) return { behavior: act.behavior === 'allow' ? 'allow' : 'deny', selectedActionId: act.id };
  if (decision === 'deny') return { behavior: 'deny', ...(p.kind === 'question' ? { message: 'Dismissed by user' } : {}) };
  if (decision !== 'allow') throw new Error('unknown answer');
  const qs = p.kind === 'question' ? questionsOf(p.input) : null;
  let a: any; try { a = JSON.parse(String(said)); } catch { a = null; }
  if (!qs && p.kind === 'question') { const own = String(a?.texts?.[0] ?? '').trim(); if (!own) throw new Error('No answer'); return { behavior: 'allow', updatedInput: { ...p.input, answer: own, answers: { Answer: own } } }; }
  if (!qs) return { behavior: 'allow' };
  const answers: Record<string, string> = {};
  asked(p.input)!.questions.forEach((raw: any, i: number) => {
    const q = qs[i]!, picks: number[] = Array.isArray(a?.picks?.[i]) ? [...new Set<number>(a.picks[i])].filter((n) => Number.isInteger(n) && raw.options[n]) : [], own = q.text && typeof a?.texts?.[i] === 'string' ? a.texts[i].trim() : '';
    const labels = picks.slice(0, q.many ? picks.length : 1).map((n) => raw.options[n].label), v = own ? (q.many ? [...labels, own] : [own]).join(', ') : labels.join(', ');
    if (!v && !q.empty) throw new Error(`No answer to: ${q.head}`);
    answers[raw.header] = v; answers[raw.question] = v;
  });
  return { behavior: 'allow', updatedInput: { ...p.input, answers } };
}
// Paseo sends no reply to an answer: it took it when the request is gone. That request is given back.
export async function answer(agentId: string, askId: string, decision: unknown, said?: unknown): Promise<any> {
  const find = async () => ((await agentOf(agentId)).pendingPermissions ?? []).find((q: any) => q.id === askId), p = await find();
  if (!p) throw new Error('that request is gone');
  const response = answerOf(p, decision, said);
  (await socket(homeOf(agentId))).send(JSON.stringify({ type: 'session', message: { type: 'agent_permission_response', agentId, requestId: askId, response } }));
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 125)); if (!await find()) return p; }
  throw new Error('Paseo did not take the answer');
}
// A question that holds nothing up (Codex, request_user_input_async) and is over: it is only marked dismissed, and its program is told nothing. Never for any other request: there a deny is an answer (answered.ts).
export async function dropLater(agentId: string, askId: string): Promise<void> {
  if (((await agentOf(agentId)).pendingPermissions ?? []).find((q: any) => q.id === askId)?.name !== 'request_user_input_async') return;
  (await socket(homeOf(agentId))).send(JSON.stringify({ type: 'session', message: { type: 'agent_permission_response', agentId, requestId: askId, response: { behavior: 'deny' } } }));
}

// ---- pictures of a chat: the page gets an address, the bytes stay here. What a tool gave back is kept by its hash, what a person sent by the file Paseo named.
const pics = new Map<string, { type: string; data?: Buffer; path?: string; host?: string }>(), PIC = /^image\/(png|jpeg|gif|webp)$/;
export const picOf = (key: string) => pics.get(key);
const hold = (key: string, p: { type: string; data?: Buffer; path?: string; host?: string }): string => { pics.delete(key); pics.set(key, p); if (pics.size > 120) pics.delete(pics.keys().next().value!); return `/live/pic?key=${key}`; };
function picsIn(v: any, out: { src: string; name: string }[] = [], depth = 0): { src: string; name: string }[] {
  if (depth > 6 || out.length >= 12 || !v || typeof v !== 'object') return out;
  const s = v.type === 'image' ? (isObj(v.source) ? v.source : v) : null, type = String(s?.mimeType ?? s?.media_type ?? '');
  if (s && typeof s.data === 'string' && PIC.test(type)) { const data = Buffer.from(s.data, 'base64'); out.push({ src: hold(createHash('sha1').update(data).digest('hex'), { type, data }), name: 'Picture' }); return out; }
  for (const x of Array.isArray(v) ? v : Object.values(v)) picsIn(typeof x === 'string' && x.length > 60 && x.includes('"image"') && /^\s*[[{]/.test(x) ? parsed(x) : x, out, depth + 1);
  return out;
}
const parsed = (s: string): any => { try { return JSON.parse(s); } catch { return null; } };
export function withPics(item: any, id: string, saw = ''): any {   // saw: Paseo's copy of what a Read of a picture saw (attachments.ts)
  if (item?.type === 'user_message' && item.images?.length) return { ...item, images: item.images.map((x: any) => ({ fileName: x.fileName, src: hold(`${id}.${x.id}`, { type: String(x.mimeType), path: String(x.path), host: homeOf(id) }) })) };
  if (item?.type !== 'tool_call') return item;
  const d = item.detail ?? {}, own = picsIn(d.type === 'unknown' ? d.output : d), file = d.type === 'read' && item.status === 'completed' && /\.(png|jpe?g|gif|webp|svg)$/i.test(d.filePath ?? '') ? [{ src: `/live/pic?id=${encodeURIComponent(id)}&path=${encodeURIComponent(saw || d.filePath)}`, name: String(d.filePath).split('/').pop()! }] : [];
  const textOf = (v: any): string => v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? v.map(textOf).filter(Boolean).join('\n') : typeof v === 'object' ? textOf(v.text ?? v.output ?? v.content ?? v.result ?? '') : String(v);
  const name = String(item.name ?? ''), out = textOf(d.type === 'unknown' ? d.output ?? d.text : d.output ?? d.text ?? item.error?.content);
  const shown = /bakery_show/.test(name) && item.status === 'completed' ? /(show-[0-9a-f]{16})(?:\s+(\S+))?/.exec(out.trim()) : null;
  if (shown && !shown[2]) return { ...item, pics: [{ src: '/live/show?id=' + encodeURIComponent(id) + '&k=' + encodeURIComponent(shown[1]!), name: 'Picture' }] };
  if (shown && shown[2]) return { ...item, page: shown[2] };
  // some programs (ACP) name no tool, only what it was given; some wrap what it said in JSON
  const gave = d.type === 'unknown' && typeof d.input?.file === 'string' && typeof d.input?.text === 'string', handed = (gave || /bakery_output/.test(name)) && item.status === 'completed' ? outOf(id, /^[[{]/.test(out) ? textOf(parsed(out)) : out) : null;
  if (handed) return { ...item, out: handed };
  return own.length || file.length ? { ...item, pics: own.length ? own : file } : item;
}

// ---- the chat, cut to a size a page can take
const cut = (v: any, max: number): any => typeof v === 'string' ? (v.length > max ? `${v.slice(0, max)}\n…` : v) : Array.isArray(v) ? v.map((x) => cut(x, max)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cut(x, max)])) : v;
// turns: what each turn changed beside the edit tools (turns.ts), a card after the turn's last entry; one before what is shown is left out, and
// so is one that stands on the page after it (before: the row this page ends at)
const turnCard = (t: Turn, id: string) => {
  const src = (f: TurnFile, sha = '') => (f.secret || f.bin ? {} : { src: `/live/turn?id=${encodeURIComponent(id)}&k=${t.k}&path=${encodeURIComponent(f.path)}${sha ? `&sha=${sha}` : ''}` });
  return { type: 'turn_changes', turn: t.k, shared: t.shared, files: t.files.map((f) => ({ ...f, ...src(f) })), commits: t.commits.map((c) => ({ short: c.short, subject: c.subject, files: c.files.map((f) => ({ ...f, ...src(f, c.sha) })) })) };
};
// How long each stretch of thinking and each compaction took, and how long the one that runs now has. Paseo gives an entry one time, that of its last piece, so thinking began where
// the entry before it ended. One whose entry before is not here, or is of another turn, has no time: nobody knows when it began.
const withTime = (l: any[], e: any, item: any, counts: Counts): any => { const i = l.indexOf(e), ms = took(l, i), tokens = item?.type === 'reasoning' ? thought(counts, begun(l, i), timeOf(e)) : undefined; return ms ? { ...item, ms, ...(tokens ? { tokens } : {}) } : item; };
const timeOf = (e: any): number => Date.parse(e?.timestamp ?? '');
const begun = (l: any[], i: number): number => (i > 0 && (l[i - 1].item?.type === 'user_message' || l[i - 1].turnId === l[i].turnId) ? timeOf(l[i - 1]) : NaN);
// What Claude said it thought between two moments, by its own estimate (engine/server/count.ts): [time of its last word, count] of each block, by the clock Paseo's times are from. A block's
// last count may come just after its last words, so both ends are half a second later.
export type Counts = [number, number][];
export const thought = (counts: Counts, from: number, to = Infinity): number | undefined => counts.reduce((n, [at, c]) => (at > from + 500 && at <= to + 500 ? n + c : n), 0) || undefined;
export function took(l: any[], i: number): number | undefined {
  const type = l[i]?.item?.type; let from = NaN;
  if (type === 'reasoning') from = begun(l, i);
  else if (type === 'compaction' && l[i].item.status === 'completed') { const s = l.findLastIndex((e, n) => n < i && e.item?.type === 'compaction'); if (s >= 0 && l[s].item.status === 'loading') from = timeOf(l[s]); }
  const ms = timeOf(l[i]) - from; return ms > 0 ? ms : undefined;
}
export function sofar(l: any[], working: boolean, now = Date.now()): number | undefined { const from = since(l, working); return Number.isFinite(from) ? Math.max(0, now - from) : undefined; }
function since(l: any[], working: boolean): number {
  if (!working || !l.length) return NaN;
  const c = l.findLast((e) => e.item?.type === 'compaction'), end = l.length - 1; return c?.item.status === 'loading' ? timeOf(c) : l[end].item?.type === 'reasoning' ? begun(l, end) : timeOf(l[end]);
}
export function chatView(p: Payload, queue: { held: boolean; list: Queued[] } = { held: false, list: [] }, turns: Turn[] = [], lines: { at: number; item: any }[] = [], before = Infinity, counts: Counts = []) {
  const seen = sawPictures(p.entries ?? [], p.hasOlder === true), id = String(p.agent?.id ?? ''), here = (at: number) => at < before && (!p.hasOlder || (!!entries[0] && entries[0].at <= at));
  const a = p.agent ?? {}, all = p.entries ?? [], entries = seen.keep.map((e) => ({ at: e.seqStart, item: withTime(all, e, cut(withPics(e.item, String(a.id ?? ''), seen.saw.get(e.item)), /message$/.test(e.item?.type) ? 200000 : MAX), counts) })), asks = (a.pendingPermissions ?? []).map(askOf), effort = a.effectiveThinkingOptionId ?? a.thinkingOptionId ?? '';
  const features = (a.features ?? []).map((f: any) => ({ id: String(f.id), label: String(f.label), value: f.value, ...(f.type === 'select' ? { options: (f.options ?? []).map((o: any) => [String(o.id), String(o.label)]) } : {}) }));
  const u = a.lastUsage ?? {}, mode = a.currentModeId ?? '', working = a.status === 'running', failed = a.status === 'error', shown = turns.filter((t) => t.epoch === String(p.epoch ?? '') && here(t.after));
  for (const t of shown) { let i = entries.length; while (i > 0 && entries[i - 1]!.at > t.after) i--; entries.splice(i, 0, { at: t.after + 0.5, item: turnCard(t, id) }); }
  for (const x of lines) if (here(x.at)) { let i = entries.length; while (i > 0 && entries[i - 1]!.at > x.at) i--; entries.splice(i, 0, x); }   // where another chat answered (answered.ts)
  const tokens = thought(counts, since(all, working));
  return {
    v: [p.epoch, Math.max(0, ...(p.entries ?? []).map((e) => e.seqEnd ?? 0)), a.status, shown.map((t) => t.k).join(' '), a.updatedAt, a.provider, a.model, effort, mode, JSON.stringify(features), queue.held, ...queue.list.map((q) => q.id), ...asks.map((q: Ask) => q.id), ...lines.map((x) => x.item.id), ...(counts.length ? [tokens, ...entries.map((x) => x.item?.tokens ?? '')] : [])].join('|'),
    epoch: String(p.epoch ?? ''), cwd: String(a.cwd ?? ''), working, failed, asks, mode, model: a.model ?? '', effort, features, entries, queue,
    rewind: ([['conversation', 'Conversation'], ['files', 'Files'], ['both', 'Both']] as const).filter(([, n]) => a.capabilities?.[`supportsRewind${n}`] === true).map(([m]) => m),   // what of a chat its program can take back
    usage: usageOf(String(a.id ?? ''), u), since: sofar(all, working), ...(tokens ? { tokens } : {}),
  };
}

// ---- models the owner added themselves: Paseo keeps Claude's own list in its code, so a new one is told here and needs no new Paseo. Only this one list is read or written.
export interface Added { id: string; label: string }
const listOf = async (runtime: string): Promise<any[]> => (await ask({ type: 'get_daemon_config_request' })).config?.providers?.[runtime]?.additionalModels ?? [];
// Paseo gives a Claude model it does not know a short list of efforts, without Extra High. Such a model takes the efforts of its family's current one; a model Paseo knows (it has a context size) keeps its own.
export function withEfforts(list: any[], known: any[]): any[] {
  return list.map((m) => {
    if (m.thinkingOptions || known.some((k) => k.id === m.id && k.contextWindowMaxTokens)) return m;
    const family = /^claude-([a-z]+)-/.exec(m.id)?.[1], like = family && known.find((k) => k.contextWindowMaxTokens && !k.legacy && k.id.startsWith(`claude-${family}-`) && k.thinkingOptions?.length);
    return like ? { ...m, thinkingOptions: like.thinkingOptions.filter((o: any) => o.id !== 'off').map((o: any) => ({ id: o.id, label: o.label, ...(o.id === 'high' ? { isDefault: true } : {}) })) } : m;   // Paseo refuses Off for a model it does not know
  });
}
const setList = async (runtime: string, list: any[]) => {
  const known = runtime === 'claude' ? ((await ask({ type: 'get_providers_snapshot_request' })).entries ?? []).find((e: any) => e.provider === runtime)?.models ?? [] : [];
  await ask({ type: 'set_daemon_config_request', config: { providers: { [runtime]: { additionalModels: withEfforts(list, known) } } } }, 20000);
};
export const addedModels = async (runtime: string): Promise<Added[]> => (await listOf(runtime)).map((m) => ({ id: String(m.id), label: String(m.label) }));
export async function setAdded(runtime: string, list: Added[]): Promise<void> {
  const had = await listOf(runtime);
  await setList(runtime, list.map((m) => ({ ...had.find((x) => x.id === m.id), ...m })));
}
// The model new agents of this program start with.
export async function setFirst(runtime: string, id: string, label: string): Promise<void> {
  const had = await listOf(runtime), rest = had.map(({ isDefault: _was, ...m }) => m);
  await setList(runtime, rest.some((m) => m.id === id) ? rest.map((m) => (m.id === id ? { ...m, isDefault: true } : m)) : [...rest, { id, label, isDefault: true }]);
}

// ---- the programs that can work here, with their modes, models and efforts
const provided = async (host: string): Promise<any[]> => ((await ask({ type: 'get_providers_snapshot_request' }, 20000, host)).entries ?? []).filter((e: any) => e.enabled !== false), loads = (l: any[]): boolean => l.some((e) => e.status === 'loading');
export const searching = async (host: string): Promise<boolean> => loads(await provided(host));   // it still looks for some of them
export async function programs(host = '') {
  let entries: any[] = [];
  for (let i = 0; i < 12; i++) {   // Paseo looks for them after it starts
    entries = await provided(host);
    if (!loads(entries)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  return entries.filter((e) => e.status === 'ready').map((e) => {
    const all = (e.models ?? []).filter((m: any) => m.isSelectable !== false && (!e.shownModels || e.shownModels.includes(m.id))), models = [...all.filter((m: any) => !m.legacy), ...all.filter((m: any) => m.legacy)];
    return {
      runtime: String(e.provider), label: String(e.label ?? e.provider), ok: true, mode: e.defaultModeId ?? '', model: (models.find((m) => m.isDefault) ?? models[0])?.id ?? '',
      modes: (e.modes ?? []).map((m: any) => String(m.id)), models: models.map((m) => String(m.id)),
      names: Object.fromEntries([...(e.modes ?? []), ...models].map((m: any) => [m.id, String(m.label)])),
      efforts: Object.fromEntries(models.map((m) => [m.id, { list: (m.thinkingOptions ?? []).map((o: any) => [String(o.id), String(o.label)]), now: m.defaultThinkingOptionId ?? '' }])),
    };
  });
}

// How many tokens each model holds, by program/model, where Paseo knows it. program/ alone is the one it starts with.
export async function rooms(host = ''): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const e of (await ask({ type: 'get_providers_snapshot_request' }, WAIT, host)).entries ?? []) for (const m of e.models ?? []) if (m.contextWindowMaxTokens > 0) { out[`${e.provider}/${m.id}`] = m.contextWindowMaxTokens; if (m.isDefault) out[`${e.provider}/`] = m.contextWindowMaxTokens; }
  return out;
}

// ---- the rest of a chat bar
export const mic = async (): Promise<boolean> => { await socket(); return infos.get('')?.capabilities?.voice?.dictation?.enabled === true; };
export const commandsOf = async (agentId: string) => ((await ask({ type: 'list_commands_request', agentId }, 20000)).commands ?? []).map((c: any) => ({ name: String(c.name), note: String(c.description ?? '').slice(0, 200), hint: String(c.argumentHint ?? '').slice(0, 80), skill: c.kind === 'skill' }));
// Issues and pull requests of the folder's own repo. What a message carries of one is what Paseo's search said, never what a page says.
const found = new Map<string, any>();
export async function issues(cwd: string, query: string, host = '') {
  const r = await ask({ type: 'forge.search.request', cwd, query, limit: 20, kinds: ['issue', 'change_request'] }, 20000, host);
  return (r.items ?? []).map((i: any) => { const pr = i.kind !== 'issue'; found.set(i.url, i); return { id: String(i.url), number: i.number, title: String(i.title), state: String(i.state ?? ''), pr }; });
}
export const issueOf = (id: unknown) => {
  const i = found.get(String(id));
  if (!i) throw new Error('that issue is not known any more');
  const pr = i.kind !== 'issue';
  return { type: pr ? 'forge_change_request' : 'forge_issue', mimeType: pr ? 'application/paseo-forge-change-request' : 'application/paseo-forge-issue', forge: i.forge ?? 'github', number: i.number, title: i.title, url: i.url, body: i.body ?? null, ...(i.projectPath ? { projectPath: i.projectPath } : {}), ...(pr ? { baseRefName: i.baseRefName ?? null, headRefName: i.headRefName ?? null } : {}) };
};
// For the open pull requests of a project (pulls.ts): where its origin is, what its host lists, and which kind of host Paseo takes it for.
export const remoteOf = async (cwd: string, host = ''): Promise<string> => String((await ask({ type: 'checkout_status_request', cwd }, 12000, host)).remoteUrl ?? '');
export const openPulls = (cwd: string, host = '') => ask({ type: 'forge.search.request', cwd, query: '', limit: 50, kinds: ['change_request'] }, 40000, host);
export const forgeOf = async (cwd: string, host = ''): Promise<string> => String((await ask({ type: 'checkout_pr_status_request', cwd }, 40000, host)).forge ?? 'github');
// Agents put away, newest first. One comes back with its whole chat.
// Only agents with a saved session: the engine takes any other out of the archive and then fails to load it.
export async function archived(host = '') {
  const r = await ask({ type: 'fetch_agent_history_request', filter: { archivedOnly: true, excludeSubagents: true }, sort: [{ key: 'archived_at', direction: 'desc' }], page: { limit: 100 } }, 20000, host);
  return (r.entries ?? []).map((e: any) => ({ ...(e.agent ?? e), projectName: e.project?.projectName })).filter((a: any) => a.archivedAt && a.persistence).map((a: any) => (live(a.id, host), { id: String(a.id), title: String(a.title || 'New agent'), cwd: String(a.cwd ?? ''), runtime: String(a.provider ?? ''), at: Date.parse(a.archivedAt) || 0, projectName: a.projectName }));
}
export const unarchive = (agentId: string) => ask({ type: 'refresh_agent_request', agentId }, 60000);
// A file of a folder, and a save that never writes over a change it has not seen.
export async function readFile(cwd: string, path: string, ifRevision?: string, host = '') {
  const r = await ask({ type: 'file_explorer_request', cwd, path, mode: 'file', maxBytes: 3_000_000, acceptBinary: false, ...(ifRevision ? { ifRevision } : {}) }, 20000, host);
  if (r.notModified) return { same: true };
  const f = r.file;
  if (!f) throw new Error('no such file');
  if (f.kind === 'binary' || (f.kind === 'text' && typeof f.content !== 'string')) throw new Error('This file is not text');
  return { kind: f.kind, text: f.content ?? '', type: f.mimeType ?? '', at: f.modifiedAt, rev: f.revision ?? '' };
}
export async function writeFile(cwd: string, path: string, content: string, at: string, rev?: string, host = '') {
  const r = (await ask({ type: 'fs.file.write.request', cwd, path, content, expectedModifiedAt: at, ...(rev ? { expectedRevision: rev } : {}) }, 20000, host)).result;
  if (r?.status === 'conflict') return { conflict: true };
  if (r?.status !== 'written') throw new Error(r?.error ?? 'not saved');
  return { at: r.modifiedAt, rev: r.revision ?? '' };
}
// A folder of another machine as its engine sees it: its branch, what changed in it, and the entries of one of its folders.
// Paseo tells all that changed since the last commit as one, staged or not; a folder is listed as it is on disk, ignored files too.
// ahead and behind count against the branch's upstream; with none they are 0 (aheadBehind counts against the branch a worktree came from: told as behindMain when that is main).
export async function statusAt(cwd: string, host: string) {
  const r = await ask({ type: 'checkout_status_request', cwd }, 20000, host), up = typeof r.upstreamRef === 'string' ? r.upstreamRef.replace(/^refs\/remotes\//, '') : '';
  return { git: r.isGit === true, branch: String(r.currentBranch ?? ''), upstream: up, ahead: up ? Number(r.aheadOfOrigin) || 0 : 0, behind: up ? Number(r.behindOfOrigin) || 0 : 0, behindMain: /^(refs\/heads\/|refs\/remotes\/)?(origin\/)?main$/.test(String(r.baseRef ?? '')) ? Number(r.aheadBehind?.behind) || 0 : 0 };
}
// A commit of every change there, and a push of its branch, by that machine's own git and its own sign-in. A message is needed: Paseo would write one itself.
// A failure says what git said there.
const gitSaid = (e: unknown): string => { const m = e instanceof Error ? e.message : String(e); return (m.startsWith('Git command failed') && m.includes('\n') ? m.slice(m.indexOf('\n') + 1) : m).trim().slice(-2000); };
export async function commitAt(cwd: string, message: string, host: string): Promise<string> {
  try { await ask({ type: 'checkout_commit_request', cwd, message, addAll: true }, 60000, host); return ''; } catch (e) { return gitSaid(e); }
}
export async function pushAt(cwd: string, host: string): Promise<string> {
  try { await ask({ type: 'checkout_push_request', cwd }, 130000, host); return ''; } catch (e) { return gitSaid(e); }   // Paseo gives git 120 s
}
export interface FarHunk { id: string; header: string; lines: { k: ' ' | '+' | '-'; t: string }[]; plus: number; minus: number }
export interface FarChange { path: string; letter: 'A' | 'D' | 'R' | 'M'; hunks: FarHunk[]; whole: boolean }   // whole: false when the engine left the lines out (too large, binary)
export async function changesAt(cwd: string, host: string): Promise<FarChange[]> {
  const r = await ask({ type: 'checkout.diff.get.request', cwd, compare: { mode: 'uncommitted' } }, 30000, host), K: Record<string, ' ' | '+' | '-'> = { add: '+', remove: '-', context: ' ' };
  return (Array.isArray(r.files) ? r.files : []).filter((f: any) => typeof f?.path === 'string').map((f: any): FarChange => ({
    path: f.path, letter: f.isNew ? 'A' : f.isDeleted ? 'D' : f.oldPath && f.oldPath !== f.path ? 'R' : 'M', whole: !f.status || f.status === 'ok',
    hunks: (Array.isArray(f.hunks) ? f.hunks : []).map((x: any, i: number): FarHunk => {
      const lines = (Array.isArray(x.lines) ? x.lines : []).flatMap((l: any) => (K[l?.type] ? [{ k: K[l.type]!, t: String(l.content ?? '') }] : []));
      const header = String((x.lines ?? []).find((l: any) => l?.type === 'header')?.content ?? `@@ -${x.oldStart},${x.oldCount} +${x.newStart},${x.newCount} @@`);
      return { id: String(i), header, lines, plus: lines.filter((l: { k: string }) => l.k === '+').length, minus: lines.filter((l: { k: string }) => l.k === '-').length };
    }),
  }));
}
// Files of a folder there whose path is like what was typed, as Paseo searches a workspace (what git ignores is left out): at most 100. Nothing typed: the top folder's.
export async function findAt(cwd: string, q: string, host: string): Promise<string[]> {
  const r = await ask({ type: 'directory_suggestions_request', cwd, query: q, includeFiles: true, includeDirectories: false, limit: 100 }, 20000, host);
  return (Array.isArray(r.entries) ? r.entries : []).filter((e: any) => e?.kind === 'file' && typeof e.path === 'string').map((e: any) => String(e.path));
}
export async function folderAt(cwd: string, path: string, host: string): Promise<{ name: string; path: string; dir: boolean }[]> {
  const r = await ask({ type: 'file_explorer_request', cwd, path: path || '.', mode: 'list' }, 20000, host);
  return (Array.isArray(r.directory?.entries) ? r.directory.entries : []).filter((e: any) => typeof e?.name === 'string' && e.name !== '.git' && typeof e.path === 'string')
    .map((e: any) => ({ name: e.name, path: String(e.path).replace(/^\.\//, ''), dir: e.kind === 'directory' }));
}
// Speech to text on this Mac, by Paseo: 16 kHz, 16 bit, one channel.
export async function dictate(audio: Buffer): Promise<string> {
  const ws = await socket(), dictationId = `desk-${Date.now()}-${++n}`, format = 'audio/pcm;rate=16000;bits=16', say = (m: object) => ws.send(JSON.stringify({ type: 'session', message: { dictationId, ...m } }));
  try {
    return await new Promise<string>((done, fail) => {
      const t = setTimeout(() => fail(new Error('Paseo did not write it down')), 90000);
      let sent = false;
      hears.set(dictationId, (m) => {
        if (m.type === 'dictation_stream_error') { clearTimeout(t); fail(new Error(String(m.error))); }
        else if (m.type === 'dictation_stream_final') { clearTimeout(t); done(String(m.text ?? '')); }
        else if (!sent && m.type === 'dictation_stream_ack') {
          sent = true;
          let seq = 0;
          for (let i = 0; i < audio.length; i += 32000) say({ type: 'dictation_stream_chunk', seq: seq++, audio: audio.subarray(i, i + 32000).toString('base64'), format });
          say({ type: 'dictation_stream_finish', finalSeq: seq - 1 });
        }
      });
      say({ type: 'dictation_stream_start', format });
    });
  } finally { hears.delete(dictationId); }
}

// Checkout status gives the main checkout only for a linked worktree. Use the main
// checkout path as a common key on this host. Nothing from this call goes to the page.
export async function repositoryAt(cwd: string, host: string): Promise<Repository> {
  const r = await ask({ type: 'checkout_status_request', cwd }, 12000, host);
  if (r.isGit === false) return {};
  if (!r.repoRoot) throw new Error('Cannot identify repository');
  return { common: r.mainRepoRoot || r.repoRoot, worktree: !!r.mainRepoRoot && r.mainRepoRoot !== r.repoRoot, origin: originKey(r.remoteUrl) };
}
