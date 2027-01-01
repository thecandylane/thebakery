// What a closed helper left running (tests, preview servers) stops with it. Only what provably is that helper's; what cannot be proven stays.
// The proof is two things: Paseo gives each agent's program PASEO_AGENT_ID, which all it starts inherits, and the process works in the helper's own space or its temp folder. The second keeps out what a helper
// may have woken for everybody (a shared daemon, an app of the owner's), which lives elsewhere. A process below a proven one is proven too: macOS hides the environment of Apple's own programs (sh, perl).
// While the chat is still open its own program has to go on, and what that needs (its MCP servers): then only what is provably left over stops (leftovers).
// ponytail: macOS only, as the fence is; on Linux /proc/<pid>/environ and /proc/<pid>/cwd say the same.
import { execFile } from 'node:child_process';

export interface Proc { pid: number; ppid: number; born: string; ids: string[]; fenced?: boolean; keep?: boolean }   // fenced: it began behind a fence, as in a terminal, which has no id. keep: BAKERY_KEEP=1 (strays.ts)
export const key = (p: Proc) => p.pid + ' ' + p.born;
const run = (file: string, args: string[]) => new Promise<string>((done) => { try { execFile(file, args, { env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LC_ALL: 'C' }, timeout: 10_000, maxBuffer: 1 << 28 }, (_e, out) => done(String(out ?? ''))); } catch { done(''); } });   // lsof ends with 1 when one of them is gone. A program that may not start at all throws here: then nothing is seen, and nothing stops

// ps twice, without and with the environment: what the second says after the words of the first is environment. So a command line that only names the id (a grep for it) proves nothing.
const ROW = /^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d+)\s(.*)$/;
export function procsOf(plain: string, full: string): Proc[] {
  const words = new Map<string, string>();
  for (const l of plain.split('\n')) { const m = ROW.exec(l); if (m) words.set(m[1] + ' ' + m[3], m[4]!.trimEnd()); }
  return full.split('\n').flatMap((l) => {
    const m = ROW.exec(l); if (!m) return [];
    const said = words.get(m[1] + ' ' + m[3]), env = said !== undefined && m[4]!.startsWith(said) ? m[4]!.slice(said.length) : '';
    return [{ pid: Number(m[1]), ppid: Number(m[2]), born: m[3]!, ids: [...new Set([...env.matchAll(/ PASEO_AGENT_ID=(\S+)/g)].map((x) => x[1]!))], fenced: / BAKERY_FENCE=fenced(?: |$)/.test(env), ...(/ BAKERY_KEEP=1(?: |$)/.test(env) ? { keep: true } : {}) }];
  });
}
export function cwdsOf(lsof: string): Map<number, string> {
  const at = new Map<number, string>(); let pid = 0;
  for (const l of lsof.split('\n')) if (l[0] === 'p') pid = Number(l.slice(1)); else if (l[0] === 'n') at.set(pid, l.slice(1));
  return at;
}
// The engine and this plugin, with everything above them.
export function safeOf(all: Proc[], keep: number[]): Set<number> {
  const by = new Map(all.map((p) => [p.pid, p])), safe = new Set<number>();
  for (let pid of keep) for (; pid > 1 && by.has(pid) && !safe.has(pid); pid = by.get(pid)!.ppid) safe.add(pid);
  return safe;
}
// Those that carry this id and no other. keep: the engine and this plugin, with everything above them. An engine that was started from this helper's shell gave the id to all its terminals: then it proves nothing.
export function carriers(all: Proc[], id: string, keep: number[]): Proc[] {
  const by = new Map(all.map((p) => [p.pid, p])), safe = new Set<number>();
  for (let pid of keep) for (; pid > 1 && !safe.has(pid); pid = by.get(pid)?.ppid ?? 0) safe.add(pid);
  if ([...safe].some((pid) => by.get(pid)?.ids.includes(id))) return [];
  return all.filter((p) => !safe.has(p.pid) && p.ids.length === 1 && p.ids[0] === id);
}
export function theirs(all: Proc[], mine: Proc[], at: Map<number, string>, roots: string[], id: string, keep: number[]): Proc[] {
  const out = new Map(mine.filter((p) => { const d = at.get(p.pid); return !!d && roots.some((r) => d === r || d.startsWith(r + '/')); }).map((p) => [p.pid, p]));
  for (let more = true; more;) {
    more = false;
    for (const p of all) if (!out.has(p.pid) && out.has(p.ppid) && !keep.includes(p.pid) && p.ids.every((x) => x === id)) { out.set(p.pid, p); more = true; }
  }
  return [...out.values()];
}

// ---- while the chat is open
export interface More { group: number; cpu: number; command: string }   // cpu: seconds it has worked in all
export function moreOf(ps: string): Map<number, More> {
  return new Map(ps.split('\n').flatMap((l) => { const m = /^\s*(\d+)\s+(\d+)\s+([\d:.]+)\s+(.*)$/.exec(l); return m ? [[Number(m[1]), { group: Number(m[2]), cpu: m[3]!.split(':').reduce((s, x) => s * 60 + Number(x), 0), command: m[4]! }] as [number, More]] : []; }));
}
// Left over is what no longer hangs below the engine, and of what does: a process with a group of its own that began a minute or more after the chat's program. The programs start their commands in a group of their own;
// what they need themselves runs in theirs, or began with them. What is neither stays until the chat is in the archive, when all of it stops.
export const START = 60_000;
export function leftovers(all: Proc[], found: Proc[], more: Map<number, More>, keep: number[]): Proc[] {
  const by = new Map(all.map((p) => [p.pid, p])), safe = safeOf(all, keep);
  if (!keep.every((pid) => safe.has(pid))) return [];   // the engine is not seen: then everything would look left over
  const out = new Map<number, Proc>();
  for (const p of found) {
    let top = p; while (by.has(top.ppid) && !safe.has(top.ppid)) top = by.get(top.ppid)!;
    if (!safe.has(top.ppid)) { out.set(p.pid, p); continue; }
    const a = more.get(p.pid)?.group, b = more.get(top.pid)?.group;
    if (a && b && a !== b && Date.parse(p.born) - Date.parse(top.born) >= START) out.set(p.pid, p);
  }
  for (let grew = true; grew;) { grew = false; for (const p of found) if (!out.has(p.pid) && out.has(p.ppid)) { out.set(p.pid, p); grew = true; } }
  return [...out.values()];
}
export const moreNow = async () => moreOf(await run('/bin/ps', ['-xww', '-U', String(process.getuid!()), '-o', 'pid=,pgid=,time=,command=']));
export const HEAVY = /^\S*perl\S* (?:\S*\/)?heavy(?: |$)/;
// What is left over now, for who waits until it is idle: how long each has worked, and whether one is heavy's (heavy.ts), at work or in its queue.
export async function leftNow(id: string, roots: string[], engine: number): Promise<{ cpu: Map<string, number>; heavy: boolean }> {
  if (process.platform !== 'darwin' || !id || !engine) return { cpu: new Map(), heavy: false };
  const keep = [engine, process.pid], { all, found } = await look(id, roots, keep), more = await moreNow();
  return { cpu: new Map(leftovers(all, found, more, keep).map((p) => [key(p), more.get(p.pid)?.cpu ?? 0])), heavy: found.some((p) => HEAVY.test(more.get(p.pid)?.command ?? '')) };
}
// Whether any process works in a folder, whoever started it. null: nobody can say.
export async function worksIn(dir: string): Promise<boolean | null> {
  const at = cwdsOf(await run('/usr/sbin/lsof', ['-a', '-d', 'cwd', '-Fpn', '-u', String(process.getuid!())]));
  return at.size ? [...at.values()].some((d) => d === dir || d.startsWith(dir + '/')) : null;
}

// What each holds in memory now, in bytes.
export const rssOf = (ps: string) => new Map(ps.split('\n').flatMap((l) => { const m = /^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d+)\s*$/.exec(l); return m ? [[m[1] + ' ' + m[3], Number(m[2]) * 1024] as [string, number]] : []; }));
export const rssNow = async () => rssOf(await run('/bin/ps', ['-x', '-U', String(process.getuid!()), '-o', 'pid=,rss=,lstart=']));
export async function procsNow(): Promise<Proc[]> {
  const who = ['-xww', '-U', String(process.getuid!())], cols = 'pid=,ppid=,lstart=,command=';
  const [plain, full] = await Promise.all([run('/bin/ps', [...who, '-o', cols]), run('/bin/ps', [...who, '-E', '-o', cols])]);
  return procsOf(plain, full);
}
export const cwdsNow = async (pids: number[]) => cwdsOf(await run('/usr/sbin/lsof', ['-a', '-d', 'cwd', '-Fpn', '-p', pids.join(',')]));
async function look(id: string, roots: string[], keep: number[]): Promise<{ all: Proc[]; found: Proc[] }> {
  const all = await procsNow(), mine = carriers(all, id, keep); if (!mine.length) return { all, found: [] };
  const at = await cwdsNow(mine.map((p) => p.pid));
  return { all, found: theirs(all, mine, at, roots, id, keep) };
}
// Asked to end, and after `wait` made to. Looked at anew before the second time: a process id may be another program's by then. Gives how many there were.
// open: the chat is still open, so only what is left over.
export async function sweep(id: string, roots: string[], engine: number, wait = 5000, open = false): Promise<number> {
  if (process.platform !== 'darwin' || !id || !engine || process.env.PASEO_AGENT_ID === id) return 0;
  const keep = [engine, process.pid], kill = (l: Proc[], how: NodeJS.Signals) => { for (const p of l) try { process.kill(p.pid, how); } catch { /* it ended */ } };
  const see = async () => { const s = await look(id, roots, keep); return open && s.found.length ? { ...s, found: leftovers(s.all, s.found, await moreNow(), keep) } : s; };
  const { found } = await see(); if (!found.length) return 0;
  kill(found, 'SIGTERM');
  await new Promise((r) => setTimeout(r, wait));
  const again = await see(), first = new Set(found.map(key));
  kill([...new Set([...again.found, ...again.all.filter((p) => first.has(key(p)))])], 'SIGKILL');
  return found.length;
}
