// What each chat of this machine holds now: tests (heavy.ts), servers, browsers that a program drives, and its branch. For the Agents window; it changes nothing but what the owner ends there.
// Whose a process is: the nearest one above it with an id, itself first, else the only id below it: macOS hides the environment of Apple's own programs, and heavy is one. An id that the engine carries proves nothing (sweep.ts).
// A name is never the command line, which may hold a key: only the program or script, and for a few runners the word behind it.
// ponytail: macOS only, as sweep.ts is. A list that cannot be had leaves its part out.
import { basename } from 'node:path';
import { facts } from './book.ts';
import { git } from './done.ts';
import { driven, filesNow, locksNow, nameOf, socksNow, type Files, type Sock } from './strays.ts';
import { HEAVY, key, leftovers, moreNow, procsNow, safeOf, type More, type Proc } from './sweep.ts';

export interface Test { chat: string; key: string; name: string; since: number; runs: boolean; limit: number; line: string }   // since: it runs, or waits, from then. limit: heavy ends it after so many seconds. line: the name of its lock file, for each has a line of its own; '' when nobody can say
export interface Server { chat: string; key: string; name: string; since: number; port: number }
export interface Browser { chat: string; key: string; name: string; since: number }
export interface Branch { chats: string[]; name: string; ahead: number; joined: boolean }   // ahead: commits that main does not have
export interface Holds { tests: Test[]; servers: Server[]; browsers: Browser[]; branches: Branch[] }
type Held = Omit<Holds, 'branches'>;

const WORD = /^[a-z][\w:.-]{0,24}$/, RUNNER = /^(?:npm|pnpm|yarn|bun|cargo|go|make|just|swift|xcodebuild|gradle|mvn)$/;
// The words of a command after heavy and its seconds, as a name.
export function jobOf(command: string): { name: string; limit: number } {
  const words = command.trim().split(/\s+/).slice(2), limit = /^[1-9]\d*$/.test(words[0] ?? '') ? Number(words.shift()) : 1800;
  if (/^(?:\S*\/)?env$/.test(words[0] ?? '')) words.shift();
  while (/^\w+=/.test(words[0] ?? '')) words.shift();
  const last = (w = '') => w.split('/').at(-1)!, first = last(words[0]), script = /^(?:ba|z|da)?sh$/.test(first) ? last(words.slice(1).find((w) => !w.startsWith('-'))) : '';
  if (/^[\w.@-]{1,60}\.sh$/.test(script)) return { name: script, limit };
  if (RUNNER.test(first)) { const [a = '', b = ''] = words.slice(1); return { name: [first, ...(WORD.test(a) ? [a, ...(a === 'run' && WORD.test(b) ? [b] : [])] : [])].join(' '), limit }; }
  return { name: first ? nameOf(undefined, words.join(' ')) : 'heavy', limit };
}

const grouped = <T, K>(l: T[], of: (x: T) => K): Map<K, T[]> => { const out = new Map<K, T[]>(); for (const x of l) { const k = of(x), had = out.get(k); if (had) had.push(x); else out.set(k, [x]); } return out; };

export function holdsOf(all: Proc[], more: Map<number, More>, files: Files, socks: Sock[], keep: number[], locks = new Map<number, string>()): Held {
  const by = new Map(all.map((p) => [p.pid, p])), kids = grouped(all, (p) => p.ppid), safe = safeOf(all, keep), bad = new Set([...safe].flatMap((pid) => by.get(pid)?.ids ?? []));
  const own = (p: Proc) => (p.ids.length === 1 && !bad.has(p.ids[0]!) ? p.ids[0]! : ''), command = (p: Proc) => more.get(p.pid)?.command ?? '', born = (p: Proc) => Date.parse(p.born) || 0;
  const above = (p: Proc): Proc[] => { const out: Proc[] = []; for (let x = by.get(p.ppid); x && !safe.has(x.pid) && !out.includes(x); x = by.get(x.ppid)) out.push(x); return out; };
  const below = (p: Proc): Proc[] => (kids.get(p.pid) ?? []).flatMap((k) => [k, ...below(k)]);
  const chatOf = (p: Proc): string => { for (const x of [p, ...above(p)]) if (x.ids.length) return own(x); const ids = [...new Set(below(p).map(own).filter(Boolean))]; return ids.length === 1 ? ids[0]! : ''; };
  const heavy = (p: Proc) => HEAVY.test(command(p)), shell = (p: Proc) => driven(files.exe.get(p.pid), command(p)), top = (p: Proc, is: (x: Proc) => boolean) => !safe.has(p.pid) && is(p) && !above(p).some(is);

  // heavy's second process and a heavy job inside another hang below the first: one entry for all. One without a child waits for its turn.
  const tests = all.filter((p) => top(p, heavy)).map((p): Test => { const job = (kids.get(p.pid) ?? []).map(born); return { chat: chatOf(p), key: key(p), ...jobOf(command(p)), since: job.length ? Math.min(...job) : born(p), runs: job.length > 0, line: basename(locks.get(p.pid) ?? '') }; })
    .sort((a, b) => Number(b.runs) - Number(a.runs) || a.since - b.since);
  const browsers = all.filter((p) => top(p, shell)).flatMap((p): Browser[] => { const chat = chatOf(p); return chat ? [{ chat, key: key(p), name: nameOf(files.exe.get(p.pid), command(p)), since: born(p) }] : []; });
  // What a chat's own program needs for itself listens too (its MCP servers): only what is left over counts.
  const ports = new Map<number, number[]>(); for (const s of socks) if (!s.to) { const n = Number(s.at.slice(s.at.lastIndexOf(':') + 1)); if (n) ports.set(s.pid, [...new Set([...ports.get(s.pid) ?? [], n])]); }
  const whose = grouped([...ports.keys()].flatMap((pid) => { const p = by.get(pid); return p && !safe.has(pid) && ![p, ...above(p)].some(shell) ? [p] : []; }), chatOf);
  const servers = [...whose].flatMap(([chat, l]) => (chat ? leftovers(all, l, more, keep) : []).flatMap((p) => ports.get(p.pid)!.map((port): Server => ({ chat, key: key(p), name: nameOf(files.exe.get(p.pid), command(p)), since: born(p), port }))));
  const once = new Set<string>();   // two processes of one server share its port
  return { tests, browsers, servers: servers.sort((a, b) => a.since - b.since).filter((s) => { const k = `${s.chat} ${s.port}`; return !once.has(k) && !!once.add(k); }) };
}

// ---- the branches: a folder's is asked of git at most every 20 seconds, and once for all chats that work in it
interface Tree { name: string; ahead: number; tip: string }
const trees = new Map<string, { at: number; v: Promise<Tree | null> }>();
async function treeOf(cwd: string): Promise<Tree | null> {
  const ref = async (r: string) => (await git(cwd, 'rev-parse', '--verify', '-q', r))?.trim();
  const name = (await git(cwd, 'symbolic-ref', '--short', '-q', 'HEAD'))?.trim(); if (!name || /^(?:main|master)$/.test(name)) return null;
  const main = await ref('refs/heads/main') ?? await ref('refs/heads/master'), tip = await ref('HEAD'); if (!main || !tip) return null;
  const n = Number((await git(cwd, 'rev-list', '--count', `${main}..${tip}`))?.trim() || NaN); return Number.isFinite(n) ? { name, ahead: n, tip } : null;
}
export async function branchesOf(chats: { id: string; cwd: string }[], now = Date.now()): Promise<Branch[]> {
  const began = new Map(facts().flatMap((f) => (f.k === 'began' && f.id && f.commit ? [[f.id, f.commit] as const] : []))), at = grouped(chats.filter((c) => c.cwd.startsWith('/')), (c) => c.cwd);
  for (const k of trees.keys()) if (!at.has(k)) trees.delete(k);
  const found = await Promise.all([...at].map(async ([cwd, l]) => {
    let had = trees.get(cwd); if (!had || now - had.at >= 20_000) trees.set(cwd, had = { at: now, v: treeOf(cwd).catch(() => null) });
    const t = await had.v; if (!t) return [];
    // A branch with nothing of its own is joined only when it had work: the commit its helper began with is another one. Of any other nobody can say it, so that is left out.
    const joined = !t.ahead && l.some((c) => began.has(c.id) && began.get(c.id) !== t.tip);
    return t.ahead || joined ? [{ chats: l.map((c) => c.id), name: t.name.slice(0, 200), ahead: t.ahead, joined }] : [];
  }));
  return found.flat().sort((a, b) => Number(a.joined) - Number(b.joined) || a.name.localeCompare(b.name));
}

// ---- now
async function look(engine: number): Promise<Held> {
  const none = { tests: [], servers: [], browsers: [] }; if (process.platform !== 'darwin' || !engine) return none;
  const [all, more, socks] = await Promise.all([procsNow(), moreNow(), socksNow().catch((): Sock[] => [])]); if (!all.length || !more.size) return none;
  const heavy = all.filter((p) => HEAVY.test(more.get(p.pid)?.command ?? '')).map((p) => p.pid), ask = new Set([...all.filter((p) => /headless|enable-automation/.test(more.get(p.pid)?.command ?? '')).map((p) => p.pid), ...socks.flatMap((s) => (s.to ? [] : [s.pid]))]), nothing: Files = { cwd: new Map(), exe: new Map() };
  const [files, locks] = await Promise.all([ask.size ? filesNow([...ask]).catch(() => nothing) : nothing, heavy.length ? locksNow(heavy).catch(() => new Map<number, string>()) : new Map<number, string>()]);
  return holdsOf(all, more, files, socks, [engine, process.pid], locks);
}
// One look serves all who ask within three seconds.
let at = 0, seen: Promise<Held> | null = null;
export async function holds(engine: number, chats: { id: string; cwd: string }[]): Promise<Holds> {
  if (!seen || Date.now() - at > 3000) { at = Date.now(); seen = look(engine); }
  const [now, branches] = await Promise.all([seen, branchesOf(chats)]); return { ...now, branches };
}
// The owner ends one of them. Looked at anew: a process id may be another program's by now. heavy gives its job the same word, and the next in the line has its turn.
export async function endHold(engine: number, chat: string, which: string, kill = (pid: number) => { process.kill(pid, 'SIGTERM'); }, now = look): Promise<boolean> {
  const s = await now(engine), it = [...s.tests, ...s.servers, ...s.browsers].find((x) => x.chat === chat && x.key === which); if (!it || !chat) return false;
  try { kill(Number(which.split(' ')[0])); } catch { return false; }
  seen = null; return true;
}
