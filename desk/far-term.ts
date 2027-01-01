// The shells of a space on another machine. They run there, in the space's folder, in that machine's own engine (Paseo's terminals), and reach this desk through the route its chats take:
// no second way in, and never a shell of this Mac in their place. The page names a shell by its own id (term-panel's termId); which machine has it and the engine's id for it are kept in
// DATA/far-terms.json, so a restart of this server finds each one again. Output goes out on the pages' stream of this Mac's shells (host-link.ts), behind the same door.
// A shell there goes on while nobody looks. When a page comes, a line comes back or this server starts, the engine's picture of the screen is drawn first, then what follows it.
//   open(b, at) -> {machine}   attach to the shell of that id, made in at.root when there is none; machine: the name of the machine it runs on
//   term(b)                    in, size, kill, replay
//   greet(res)                 a page that comes gets each shell as it is now
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { join } from 'node:path';
import { DATA, tell } from './host-link.ts';
import { levelAt, testDo } from './fence.ts';
import { ask, projectsOf, tapTerminals, tellHost, workspaceAt } from './paseo-link.ts';

const FILE = join(DATA, 'far-terms.json'), WAIT = 20000, KEEP = 2 * 1024 * 1024, RIS = Buffer.from('\x1bc');   // RIS: the screen starts over, then the picture draws it
type Reply = { ok: boolean; data?: any; error?: string };
interface Saved { host: string; tid: string; label: string; kill?: boolean; fence?: string }   // kill: it was closed while its machine was away, so it ends the next time that machine answers
interface Far {
  id: string; host: string; tid: string; label: string;
  sub: string; on: boolean; waiting: boolean;   // sub: the engine's id for the stream; on: attached; waiting: attached, its picture not here yet
  asks: string[]; kept: Buffer[]; size: number; fresh: boolean;   // asks: pages waiting for the picture; kept: the picture and all since, while it is under KEEP
  away: string;                                 // what the pages are told while its machine does not answer
}

let book: Record<string, Saved> | null = null;
const saved = (): Record<string, Saved> => (book ??= (() => { try { const v = JSON.parse(readFileSync(FILE, 'utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } })());
const store = () => { try { mkdirSync(DATA, { recursive: true }); writeFileSync(FILE, JSON.stringify(saved()), { mode: 0o600 }); } catch { /* they are known until this server stops */ } };
const live = new Map<string, Far>(), slots = new Map<string, Map<number, string>>(), early: { host: string; b: Uint8Array; at: number }[] = [];
const awayText = (t: Far) => `${t.label} is away`;
const b64 = (...b: Buffer[]) => Buffer.concat(b).toString('base64');

// ---- what the engine there sends
function heard(host: string, b: Uint8Array) {
  if (b.length < 2) return;
  const id = slots.get(host)?.get(b[1]!), t = id ? live.get(id) : undefined;
  if (!t) { early.push({ host, b, at: Date.now() }); while (early.length > 200 || (early[0] && Date.now() - early[0].at > 5000)) early.shift(); return; }   // its stream's slot is told a moment later
  const data = Buffer.from(b.subarray(2));
  if (b[0] === 0x01) {   // output
    if (t.fresh) { t.kept.push(data); t.size += data.length; if (t.size > KEEP) { t.fresh = false; t.kept = []; t.size = 0; } }
    tell({ id: t.id, d: data.toString('base64') });
  } else if (b[0] === 0x04 || b[0] === 0x05) {   // the picture of the screen as it is: what a page draws first
    t.kept = [data]; t.size = data.length; t.fresh = true; t.waiting = false;
    const asks = t.asks.splice(0);
    for (const rid of asks) tell({ rid, d: data.toString('base64') });
    if (!asks.length) tell({ id: t.id, d: b64(RIS, data) });
    if (t.away) { t.away = ''; tell({ id: t.id, away: '' }); }
  }
}
function lost(host: string) {
  slots.delete(host);
  const mine = [...live.values()].filter((t) => t.host === host);
  for (const t of mine) {
    t.on = false; t.waiting = false; t.fresh = false; t.kept = [];
    for (const rid of t.asks.splice(0)) tell({ rid, d: '' });
    if (!t.away) { t.away = awayText(t); tell({ id: t.id, away: t.away }); }
  }
  if (mine.length) later(host);
}
tapTerminals({
  bytes: heard, lost,
  ended(host, p) {
    const t = [...live.values()].find((x) => x.host === host && x.tid === p?.terminalId);
    if (!t || (p.subscriptionId && t.sub && p.subscriptionId !== t.sub)) return;
    if (p.error) { t.on = false; void attach(t).catch(() => lost(host)); return; }   // the stream fell behind: once more, from a new picture
    end(t.id); tell({ id: t.id, code: 0 });   // the shell there ended
  },
});

// ---- attach, again when the line comes back
async function attach(t: Far): Promise<void> {
  if (t.sub && t.on) await ask({ type: 'subscription.release.request', subscriptionId: t.sub }, WAIT, t.host).catch(() => { /* gone with its line */ });
  t.on = false; t.fresh = false; t.kept = []; t.size = 0; t.waiting = true;
  let p: any;
  try { p = await ask({ type: 'subscribe_terminal_request', terminalId: t.tid }, WAIT, t.host); } catch (e) { t.waiting = false; throw e; }
  const m = slots.get(t.host) ?? new Map<number, string>(); slots.set(t.host, m);
  for (const [k, v] of m) if (v === t.id) m.delete(k);
  m.set(p.slot, t.id); t.sub = String(p.subscriptionId ?? ''); t.on = true;
  for (const e of early.splice(0)) { if (e.host === t.host && e.b[1] === p.slot) heard(e.host, e.b); else early.push(e); }
}
const gone = (e: unknown) => /not found/i.test(e instanceof Error ? e.message : String(e));
const retries = new Map<string, ReturnType<typeof setTimeout>>();
function later(host: string, ms = 3000) {
  if (retries.has(host)) return;
  const t = setTimeout(async () => {
    retries.delete(host);
    for (const f of [...live.values()].filter((x) => x.host === host && x.tid && !x.on && !x.waiting)) {
      try { await attach(f); } catch (e) {
        if (gone(e)) { end(f.id); tell({ id: f.id, code: -1 }); continue; }   // that machine's engine started over: the shell is gone
        if (!f.away) { f.away = awayText(f); tell({ id: f.id, away: f.away }); }
        later(host, Math.min(Math.max(ms, 1500) * 2, 30000)); return;
      }
    }
    void sweep(host);
  }, ms);
  t.unref?.(); retries.set(host, t);
}
// Shells closed while their machine was away end now.
async function sweep(host: string) {
  for (const [id, s] of Object.entries(saved())) {
    if (!s.kill || s.host !== host) continue;
    try { await ask({ type: 'kill_terminal_request', terminalId: s.tid }, WAIT, host); } catch (e) { if (!gone(e)) continue; }
    delete saved()[id]; store();
  }
}
function end(id: string) {
  const t = live.get(id);
  if (t) { live.delete(id); const m = slots.get(t.host); for (const [k, v] of m ?? []) if (v === id) m!.delete(k); }
  if (saved()[id]) { delete saved()[id]; store(); }
}

// ---- what the page asks
const opening = new Map<string, Promise<Reply>>();   // two pages that open one terminal at once get the one shell
export function open(b: any, at: { host: string; root: string; project: string; label: string; test?: string }): Promise<Reply> {
  const id = String(b.id), had = opening.get(id);
  if (had) return had;
  const p = openOne(b, at).finally(() => opening.delete(id));
  opening.set(id, p);
  return p;
}
async function openOne(b: any, at: { host: string; root: string; project: string; label: string; test?: string }): Promise<Reply> {
  const id = String(b.id), size = { rows: b.rows, cols: b.cols }, had = saved()[id];
  let t = live.get(id);
  if (t && t.host !== at.host) { end(id); t = undefined; }   // that id was another machine's
  const yes = (label: string): Reply => ({ ok: true, data: { machine: label, ...(saved()[id]?.fence ? { fence: saved()[id]!.fence } : {}) } });   // fence: how it was started there (fence.ts)
  if (t?.on || t?.waiting) return yes(t.label);
  t ??= { id, host: at.host, tid: had?.host === at.host && !had.kill ? had.tid : '', label: at.label, sub: '', on: false, waiting: false, asks: [], kept: [], size: 0, fresh: false, away: '' };
  t.label = at.label; live.set(id, t);
  try {
    if (t.tid) { try { await attach(t); return yes(t.label); } catch (e) { if (!gone(e)) throw e; t.tid = ''; } }
    if (at.test) await testDo(at.host, at.root, { do: 'tab', id: at.test });   // an engine that knows no test machine would start a plain shell there
    t.tid = await make(at, size);
    const fence = at.test ? '' : await levelAt(at.host, at.root);
    saved()[id] = { host: at.host, tid: t.tid, label: at.label, ...(fence ? { fence } : {}) }; store();
    await attach(t);
    void sweep(at.host);
    return yes(t.label);
  } catch (e) {
    const said = String((e as Error)?.message ?? e), off = /does not answer|did not answer|not running/.test(said);
    if (!t.tid) live.delete(id); else if (off) { t.away = awayText(t); later(at.host); }   // one that is there already comes back by itself
    return { ok: false, error: off ? awayText(t) : said.slice(0, 200) };
  }
}
// A new shell there, in the space's folder. Paseo keeps terminals in workspaces: a folder it has none for gets one, as an agent there would.
async function make(at: { host: string; root: string; project: string; test?: string }, size: { rows: number; cols: number }): Promise<string> {   // test: the way into a test machine there, which the plugin of that engine puts in place of a shell (engine/index.server.ts)
  const mk = async (ws?: string) => String((await ask({ type: 'create_terminal_request', cwd: at.root, size, ...(at.test ? { name: `Test machine ${at.test}` } : {}), ...(ws ? { workspaceId: ws } : {}) }, WAIT, at.host)).terminal?.id ?? '');
  try { const tid = await mk(); if (tid) return tid; } catch (e) { if (!/workspace/i.test(String((e as Error)?.message))) throw e; }
  const p = (await projectsOf(at.host)).find((x) => x.path === at.project);
  if (!p) throw new Error('Paseo there does not know this folder');
  const tid = await mk(await workspaceAt(at.root, p.id, at.host));
  if (!tid) throw new Error('No shell there');
  return tid;
}
const num = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
export function term(b: any): Reply {
  const id = String(b.id), t = live.get(id);
  if (b.op === 'in') { if (t?.on && typeof b.d === 'string') void tellHost({ type: 'terminal_input', terminalId: t.tid, message: { type: 'input', data: b.d } }, t.host).catch(() => { /* its line broke: lost() tells */ }); return t?.on ? { ok: true } : { ok: false, error: t ? t.away || 'not attached' : 'unknown terminal' }; }
  if (b.op === 'size') { if (t?.on && num(b.cols, 2, 1000) && num(b.rows, 1, 500)) void tellHost({ type: 'terminal_input', terminalId: t.tid, message: { type: 'resize', rows: b.rows, cols: b.cols } }, t.host).catch(() => {}); return { ok: true }; }
  if (b.op === 'replay' && typeof b.rid === 'string') {
    const rid = b.rid.slice(0, 80);
    if (!t?.on && !t?.waiting) tell({ rid, d: '' });   // away: the page draws nothing and says so
    else if (t.fresh) tell({ rid, d: b64(...t.kept) });
    else { t.asks.push(rid); if (!t.waiting) void attach(t).catch(() => lost(t.host)); }
    return { ok: true };
  }
  if (b.op === 'kill') {
    const s = saved()[id], host = t?.host ?? s?.host, tid = t?.tid ?? s?.tid;
    end(id);
    if (host && tid) void ask({ type: 'kill_terminal_request', terminalId: tid }, WAIT, host).catch((e) => { if (!gone(e)) { saved()[id] = { host, tid, label: t?.label ?? s?.label ?? '', kill: true }; store(); } });
    return { ok: true };
  }
  return { ok: false, error: 'unknown call' };
}

// ---- a page that comes: each shell as it is now. The first one after a start of this server attaches to every shell it kept.
let resumed = false;
export function greet(res: ServerResponse) {
  if (!resumed) {
    resumed = true;
    const hosts = new Set<string>();
    for (const [id, s] of Object.entries(saved())) {
      if (s.kill) { hosts.add(s.host); continue; }
      if (!live.has(id)) live.set(id, { id, host: s.host, tid: s.tid, label: s.label, sub: '', on: false, waiting: false, asks: [], kept: [], size: 0, fresh: false, away: '' });
      hosts.add(s.host);
    }
    for (const h of hosts) later(h, 0);
  }
  const say = (m: object) => res.write(`data: ${JSON.stringify(m)}\n\n`);
  for (const t of live.values()) { if (t.away) say({ id: t.id, away: t.away }); else if (t.fresh) say({ id: t.id, d: b64(RIS, ...t.kept) }); }
}
