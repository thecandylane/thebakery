// What any chat started and left running stops by itself once nobody uses it. done.ts looks after the chats that bakery_start made and only in their own folders; this looks after all the rest, every ten minutes.
// A stray: a process of this user that carries exactly one PASEO_AGENT_ID and whose parent is process 1. What hangs below it goes with it. An id that the engine, this plugin or anything above them carries proves nothing.
// A browser that a program drives is looked after too when it carries no id, as Chrome never shows its own: one that hangs below process 1 has lost who drove it. One below the program of a chat that goes on, as the browser tool opens,
// closes ten minutes after the last turn: the tool opens a new one when it needs it. Only one that such a tool opened, never one of a command that the chat still runs.
// It goes when nobody has used it for a while (due). When a list cannot be had nothing stops in that look, and what cannot be judged stays.
// ponytail: macOS only, as sweep.ts is. Linux needs /proc/<pid>/environ, cwd and exe for whose it is and where it works, /proc/net/tcp for who is connected, and the parent there may be a user's systemd and not process 1.
// ponytail: use is what one look every ten minutes sees. A page that is loaded now and then over connections that close at once is not seen, nor is a Unix socket.
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { wrote } from './book.ts';
import { every } from './done.ts';
import { deskOf, readBook, real, scratchOf, wide } from './fence.ts';
import { HELPER } from './helpers.ts';
import { VM } from './memory.ts';
import { HEAVY, key, moreNow, procsNow, rssNow, safeOf, theirs, type More, type Proc } from './sweep.ts';
import { asAgent, listOf, projectAt, type ToolAgent, type ToolsPaseo } from './tools.ts';

const MIN = 60_000, HOUR = 60 * MIN, WORKED = 3, SERVED = 20;   // seconds of processor in a minute that count as work. WORKED: as in done.ts. SERVED: for one that listens. It is used by who is connected to it, and what watches its files works for ever: 4.6 seconds a minute in a dev server that nobody had opened for five days
export const LIMITS = { web: 10 * MIN, short: 30 * MIN, main: 24 * HOUR, most: 72 * HOUR, gap: 20 * MIN };   // gap: longer than this without a look and the time between does not count

// ---- what is there
export interface Files { cwd: Map<number, string>; exe: Map<number, string> }
export interface Sock { pid: number; at: string; to: string }   // to: '' when it listens
// The first `txt` of a process is its program, the others are what it loaded.
export function filesOf(lsof: string): Files {
  const cwd = new Map<number, string>(), exe = new Map<number, string>(); let pid = 0, f = '';
  for (const l of lsof.split('\n')) if (l[0] === 'p') pid = Number(l.slice(1)); else if (l[0] === 'f') f = l.slice(1); else if (l[0] === 'n') { if (f === 'cwd') cwd.set(pid, l.slice(1)); else if (f === 'txt' && !exe.has(pid)) exe.set(pid, l.slice(1)); }
  return { cwd, exe };
}
export function socksOf(lsof: string): Sock[] {
  const out: Sock[] = []; let pid = 0, name = '';
  for (const l of lsof.split('\n')) if (l[0] === 'p') pid = Number(l.slice(1)); else if (l[0] === 'n') name = l.slice(1); else if (l === 'TST=LISTEN') out.push({ pid, at: name, to: '' }); else if (l === 'TST=ESTABLISHED') { const [at, to] = name.split('->'); if (at && to) out.push({ pid, at, to }); }
  return out;
}
// lsof ends with 1 and says nothing when it found none. Any other end is no answer.
const lsof = (...a: string[]) => new Promise<string>((ok, no) => { execFile('/usr/sbin/lsof', ['-nP', '-w', ...a], { timeout: 20_000, maxBuffer: 1 << 28, env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LC_ALL: 'C' } }, (e, out, err) => (!e || (e.code === 1 && !e.killed && !err.trim()) ? ok(out) : no(new Error('nobody could say what is open')))); });
export const filesNow = async (pids?: number[]) => filesOf(await lsof('-a', '-d', 'cwd,txt', ...(pids ? ['-p', pids.join(',')] : ['-u', String(process.getuid!())]), '-Fpfn'));
// The file each of them has open besides its program and its three first ones; for heavy that is the lock it holds or waits for.
export const locksOf = (lsof: string): Map<number, string> => { const out = new Map<number, string>(); let pid = 0; for (const l of lsof.split('\n')) if (l[0] === 'p') pid = Number(l.slice(1)); else if (l[0] === 'n' && l.startsWith('n/') && !out.has(pid)) out.set(pid, l.slice(1)); return out; };
export const locksNow = async (pids: number[]) => locksOf(await lsof('-a', '-d', '3-9', '-p', pids.join(','), '-Fpfn'));
export const socksNow = async () => socksOf(await lsof('-iTCP', '-FpfnT'));

// ---- what it is
const TERMINALS = /^(?:\S*\/)?(?:tmux|screen|SCREEN|herdr\S*|zellij|mosh-server)(?::| |$)|\/node\/host\.ts .*\/shells\.sock$/;   // the last: the desk's own terminals
const VMNET = /^(?:\S*\/)?(?:gvproxy|socket_vmnet)(?: |$)/;   // the network of a virtual machine, a process beside it
const BROWSER = /chrom|headless[-_]shell|brave|edge|vivaldi|opera|firefox|webkit/i;
// A browser that a program drives and no person: without a window, or with the bar that says so. By its program and not by its words alone: a script that is told --headless is no browser, and may be hard at work.
export const driven = (exe: string | undefined, command: string) => { const n = basename(exe ?? ''); return /^(?:chrome-headless-shell|headless_shell)$/.test(n) || (BROWSER.test(n) && /\s--(?:headless(?:=\S*)?|enable-automation)(?:\s|$)/.test(command)); };
// The program whose window stands in front, so that no browser closes under the owner's hands. 0: nobody can say, as with no screen.
export const frontNow = () => new Promise<number>((ok) => { execFile('/bin/sh', ['-c', '/usr/bin/lsappinfo info -only pid "$(/usr/bin/lsappinfo front)"'], { timeout: 5000 }, (_e, out) => ok(Number(/\bpid"?\s*=\s*(\d+)/.exec(String(out ?? ''))?.[1] ?? 0))); });
const inApp = (path: string, home: string) => path.startsWith('/System/') || ['/Applications/', join(home, 'Applications') + '/'].some((a) => path.startsWith(a) && path.slice(a.length).includes('.app/'));

// For the book: the name of the program, or of the script that it runs, and never more of its command line: that may hold a key.
const RUNS = /^(?:node|bun|deno|python[\d.]*|ruby|perl)$/i, TAKES = new Set(['-r', '--require', '--import', '--loader', '--experimental-loader', '-C', '--conditions', '-W', '-X']);
export function nameOf(exe: string | undefined, command: string): string {
  const [first = '', ...words] = command.split(/\s+/), own = basename(exe ?? first), name = /^[\w .@+-]{1,60}$/.test(own) ? own : 'a program'; if (!RUNS.test(name)) return name;
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!; if (TAKES.has(w)) { i++; continue; }
    if (w === '-m' && /^python/i.test(name)) return /^[\w.]{1,60}$/.test(words[i + 1] ?? '') ? `${name} ${words[i + 1]}` : name;
    if (/^(?:-e|-p|-c|--eval|--print)$/.test(w)) return name;
    if (w.startsWith('-') || (/^deno|^bun/.test(name) && w === 'run')) continue;
    const s = basename(w); return /^[\w.@-]{1,60}\.(?:[cm]?[jt]sx?|py|rb|pl)$/.test(s) || (w.includes('/node_modules/') && /^[\w.@-]{1,40}$/.test(s)) ? s : name;
  }
  return name;
}

// ---- who uses it
const port = (a: string) => a.slice(a.lastIndexOf(':') + 1), host = (a: string) => a.slice(0, a.lastIndexOf(':'));
export const portsOf = (socks: Sock[], group: Set<number>) => [...new Set(socks.filter((s) => !s.to && group.has(s.pid)).map((s) => port(s.at)))];
// Somebody is connected to it who is no stray of the same chat (mates). Whose end nobody can see is somebody: another user of this machine, or another machine.
export function usedBy(socks: Sock[], group: Set<number>, mates: Set<number>): boolean {
  const ports = new Set(portsOf(socks, group)), ends = new Map<string, number[]>(); if (!ports.size) return false;
  for (const s of socks) if (s.to) { const k = s.at + '>' + s.to; ends.set(k, [...ends.get(k) ?? [], s.pid]); }
  return socks.some((s) => { if (!s.to) return false;
    if (!group.has(s.pid)) return !mates.has(s.pid) && host(s.at) === host(s.to) && ports.has(port(s.to));   // one that it has not answered yet
    const who = ends.get(s.to + '>' + s.at); return ports.has(port(s.at)) && !(who && who.every((p) => mates.has(p))); });
}

// ---- the clocks: by process id and birth time, in a file, because the engine starts anew several times a day
interface Clock { used: number; cpu: Record<string, number> }   // cpu: what each of its processes had worked at the last look
const RESTS = 'a test browser, and its chat is in no turn';
export interface Clocks { at: number; strays: Record<string, Clock> }
const file = (home: string) => join(home, 'bakery-fence', 'strays.json');
const read = (home: string): Clocks => { try { const c = JSON.parse(readFileSync(file(home), 'utf8')); return Number.isFinite(c?.at) && c.strays && typeof c.strays === 'object' && !Array.isArray(c.strays) ? c : { at: 0, strays: {} }; } catch { return { at: 0, strays: {} }; } };
const keep = (home: string, c: Clocks) => { mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 }); writeFileSync(file(home) + '.new', JSON.stringify(c), { mode: 0o600 }); renameSync(file(home) + '.new', file(home)); };

// ---- the rule
export interface Stray { root: Proc; id: string; group: Proc[]; name: string; ports: string[]; mb: number; cwd: string; chat: ToolAgent | null; stays: string; why: string; used: number; when: number }   // stays: why it is never one, else ''. when: it goes then; Infinity when it does not
export interface Deps { home: string; engine(): number; paseo: ToolsPaseo; me: number; procs: typeof procsNow; more: typeof moreNow; files: typeof filesNow; socks: typeof socksNow; rss: typeof rssNow; front: typeof frontNow; kill(pid: number, how: NodeJS.Signals): void; wait: number; limits: typeof LIMITS; now(): number }
export type Given = Pick<Deps, 'home' | 'engine' | 'paseo'> & Partial<Deps>;
const all = (o: Given): Deps => ({ me: process.pid, procs: procsNow, more: moreNow, files: filesNow, socks: socksNow, rss: rssNow, front: frontNow, kill: (pid, how) => process.kill(pid, how), wait: 5000, limits: LIMITS, now: Date.now, ...o });
const within = (p: string, dir: string) => p === dir || p.startsWith(dir + '/');
const isGone = (dir: string) => { try { statSync(dir); return false; } catch (e) { return ['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? ''); } };   // not allowed to look is not gone
const inTree = (dir: string): boolean => { for (let d = dir; d !== '/'; d = dirname(d)) try { return statSync(join(d, '.git')).isFile(); } catch { /* one up */ } return false; };
function workplace(cwd: string, home: string, projects: string[]): string {
  if (/^\/private\/var\/folders\/[^/]+\/[^/]+\/T(?:\/|$)/.test(cwd) || ['/private/tmp', real(tmpdir()), dirname(scratchOf('/'))].some((d) => within(cwd, d))) return 'a temp folder';
  if (within(cwd, join(real(home), 'worktrees')) || inTree(cwd)) return 'a work tree';
  return projects.some((p) => within(cwd, p)) ? 'a project' : '';
}
const turning = (a: ToolAgent) => !!a.activeTurn || (!a.archivedAt && (a.status === 'running' || a.status === 'initializing'));
const byChat = (a: ToolAgent) => !!(a.parentAgentId || a.metadata?.[HELPER] || a.labels?.['bakery.run']);

// One look: every stray with its reason and its clock, and the clocks as they are now. It changes nothing. null: a list was missing.
export async function judge(o: Given): Promise<{ strays: Stray[]; clocks: Clocks } | null> {
  const d = all(o), engine = d.engine(), user = real(homedir()); if (!engine) return null;
  const [procs, more, files, socks, rss] = await Promise.all([d.procs(), d.more(), d.files(), d.socks(), d.rss()]), held = [engine, ...(d.me ? [d.me] : [])], safe = safeOf(procs, held);
  if (!held.every((p) => safe.has(p)) || !more.size || !files.cwd.has(engine) || !socks.length) return null;   // the engine is not seen, or nobody listens at all, not even it: then nothing is known
  const [chats, projects] = await Promise.all([every((x) => d.paseo.agents.list({ ...x, filter: { includeArchived: true, includeInternal: true, includeBackground: true } }), 'entries', 'agents'), (d.paseo as any).projects.list()]);
  if (!Array.isArray(projects?.projects)) throw new Error('No list of projects');
  const known = new Map(chats.map(asAgent).map((a) => [a.id, a])), roots = projects.projects.map((p: any) => String(p.projectRootPath ?? '')).filter((p: string) => p.startsWith('/') && !wide(p)).map(real);
  const kids = new Map<number, Proc[]>(), bad = new Set(procs.filter((p) => safe.has(p.pid)).flatMap((p) => p.ids)), desk = String(deskOf(readBook(d.home)).port);
  for (const p of procs) kids.set(p.ppid, [...kids.get(p.ppid) ?? [], p]);
  const below = (p: Proc, but: (x: Proc) => boolean = () => false): Proc[] => (but(p) ? [] : [p, ...(kids.get(p.pid) ?? []).flatMap((k) => below(k, but))]);
  // shell: a browser that a program drives. below(…, shell) leaves it out with all that hangs below it, which has no such word itself.
  const command = (p: Proc) => more.get(p.pid)?.command ?? '', shell = (p: Proc) => driven(files.exe.get(p.pid), command(p));
  const staysFor = (root: Proc): string => {
    const line = below(root), cwd = files.cwd.get(root.pid);
    if (!cwd || line.some((p) => !command(p))) return 'nobody could say what it is';
    if (line.some((p) => VM.test(command(p)) || VMNET.test(command(p)))) return 'a virtual machine';
    if (line.some((p) => HEAVY.test(command(p)))) return 'heavy';
    if (line.some((p) => TERMINALS.test(command(p)))) return 'terminals';
    if (line.some((p) => p.keep)) return 'BAKERY_KEEP=1';
    if (below(root, shell).some((p) => inApp(files.exe.get(p.pid) ?? '', user) || inApp(command(p), user))) return 'an app';
    if (!shell(root) && (cwd === '/' || cwd === user)) return 'it works in ' + (cwd === '/' ? '/' : 'the home folder');
    return portsOf(socks, new Set(line.map((p) => p.pid))).includes(desk) ? 'the desk' : '';
  };
  const groupOf = (root: Proc, id: string) => theirs(procs, [root], new Map([[root.pid, '/']]), ['/'], id, [...safe]), none: Proc[] = [];
  const left = procs.filter((p) => p.ppid === 1 && !safe.has(p.pid) && (p.ids.length === 1 ? !bad.has(p.ids[0]!) : !p.ids.length && shell(p))).map((root) => { const id = root.ids[0] ?? ''; return { root, id, group: groupOf(root, id), stays: staysFor(root), up: none }; });
  // What a chat's tools opened. They run in the group of its program, and each command of the chat in one of its own. up: from the tool to the program, which hangs below the engine.
  const by = new Map(procs.map((p) => [p.pid, p])), opened = procs.filter((p) => p.ppid !== 1 && !safe.has(p.pid) && shell(p)).flatMap((root) => {
    const up: Proc[] = []; for (let p = by.get(root.ppid); p && !safe.has(p.pid) && up.length < 50; p = by.get(p.ppid)) up.push(p);
    const ids = [...new Set([root, ...up].flatMap((p) => p.ids))], top = up.at(-1), of = (p: Proc) => more.get(p.pid)?.group;
    return top && safe.has(top.ppid) && ids.length === 1 && !bad.has(ids[0]!) && !up.some(shell) && of(up[0]!) && of(up[0]!) === of(top) ? [{ root, id: ids[0]!, group: groupOf(root, ids[0]!), stays: [root, ...up].some((p) => p.keep) ? 'BAKERY_KEEP=1' : '', up }] : [];
  });
  // A shell or a watch that the chat left running has no hand in its tools; anything else it has at work may.
  const works = async (id: string) => { try { const l = await (d.paseo.agents.ref?.(id) as any)?.backgroundWork?.list?.(); return listOf<any>(l, 'items', 'entries').some((x) => !['shell', 'monitor', 'heartbeat'].includes(x?.kind)); } catch { return true; } };
  const front = opened.length ? await d.front() : 0, hands = new Set<string>(); for (const id of new Set(opened.map((f) => f.id))) if (await works(id)) hands.add(id);
  const found = [...left, ...opened], mates = new Map<string, Set<number>>(); for (const f of left) if (!f.stays) { const m = mates.get(f.id) ?? new Set(); for (const p of f.group) m.add(p.pid); mates.set(f.id, m); }

  // Nobody looked while the machine slept: of that time only as much counts as between two looks.
  const now = d.now(), was = read(d.home), minutes = (now - was.at) / MIN, away = was.at && now - was.at > d.limits.gap ? now - was.at - d.limits.gap / 2 : 0, clocks: Clocks = { at: now, strays: {} };
  const seen = found.map((f) => {
    const { root, id, group, stays } = f, pids = new Set(group.map((p) => p.pid)), cwd = files.cwd.get(root.pid) ?? '', gone = !!cwd && isGone(cwd), old = was.strays[key(root)]; if (stays) return { ...f, pids, cwd, gone, old, cpu: {}, busy: false };
    // A browser works for ever on a page that moves, so its work is nobody's use, also below a script that started it.
    const cpu = Object.fromEntries((gone ? [] : below(root, shell).filter((p) => pids.has(p.pid))).map((p) => [key(p), more.get(p.pid)!.cpu]));
    const work = Object.entries(cpu).reduce((n, [k, s]) => n + Math.max(0, s - (old?.cpu[k] ?? 0)), 0);
    return { ...f, pids, cwd, gone, old, cpu, busy: root.pid === front || usedBy(socks, pids, f.up.length ? new Set([...pids, ...f.up.map((p) => p.pid)]) : mates.get(id)!) || (work > 0 && work >= (portsOf(socks, pids).length ? SERVED : WORKED) * minutes) };
  });
  // The page that somebody looks at stands on a server, and a script at work on a database, often over connections that one look misses. Which one it is nobody can see: all of that chat that listen are used with it.
  const alive = new Set(seen.filter((f) => f.busy).map((f) => f.id));
  const strays = seen.map(({ root, id, group, stays, pids, cwd, gone, old, cpu, busy, up }): Stray => {
    const chat = known.get(id) ?? null, web = shell(root);
    const base = { root, id, group, cwd, chat, stays, name: nameOf(files.exe.get(root.pid), command(root)), ports: portsOf(socks, pids), mb: Math.round(group.reduce((n, p) => n + (rss.get(key(p)) ?? 0), 0) / 2 ** 20) };
    if (stays) return { ...base, why: '', used: now, when: Infinity };
    const used = !old || !(old.used <= now) || busy || (alive.has(id) && !web && !gone && base.ports.length) ? now : Math.min(now, old.used + away);
    clocks.strays[key(root)] = { used, cpu };
    const at = chat ? '' : workplace(cwd, d.home, roots), ended = chat ? Date.parse(chat.updatedAt ?? '') || now : 0;   // updatedAt moves with more than a turn, so it is never before the end of the last one
    const why = gone ? 'its folder is gone' : web ? 'a browser that nobody drives any more' : chat?.archivedAt ? 'its chat is archived' : chat && byChat(chat) ? 'its chat was started by another chat' : at ? `its chat is not known here, and it works in ${at}` : '';
    if (chat && (turning(chat) || (up.length && hands.has(id)))) return { ...base, why: 'its chat is in a turn', used, when: Infinity };
    if (up.length) return chat ? { ...base, why: RESTS, used, when: Math.max(used, ended) + d.limits.web } : { ...base, why: 'its chat is not known here', used, when: Infinity };
    if (why) return { ...base, why, used, when: Math.max(used, ended) + d.limits.short };
    if (!chat) return { ...base, why: 'its chat is not known here, and neither is its folder', used, when: Infinity };
    return { ...base, why: 'left by a main chat', used, when: Math.min(Math.max(used, ended) + d.limits.main, used + d.limits.most) };
  });
  return { strays, clocks };
}

// ---- its end, as in sweep.ts: asked to, and after `wait` made to. Looked at anew before each: a process id may be another program's by then.
let busy = false;
export async function strays(o: Given): Promise<number> {
  if (busy || process.platform !== 'darwin') return 0; busy = true;
  try {
    const d = all(o), seen = await judge(o); if (!seen) return 0;
    keep(d.home, seen.clocks);
    const go = seen.strays.filter((s) => !s.stays && s.when <= d.now()); if (!go.length) return 0;
    const kill = (l: Proc[], how: NodeJS.Signals) => { for (const p of l) try { d.kill(p.pid, how); } catch { /* it ended */ } };
    const still = async (l: Proc[]) => { const k = new Set(l.map(key)); return (await d.procs()).filter((p) => k.has(key(p))); };
    const first = await still(go.flatMap((s) => s.group)); if (!first.length) return 0;
    kill(first, 'SIGTERM'); await new Promise((r) => setTimeout(r, d.wait)); kill(await still(first), 'SIGKILL');
    const were = new Set(first.map(key)), by = Map.groupBy(go.filter((s) => were.has(key(s.root))), (s) => s.id);
    for (const [id, l] of by) {
      const chat = l[0]!.chat, at = l.find((s) => s.why.endsWith('a project'))?.cwd;
      wrote('cleaned', { id: id || undefined, title: chat?.title ?? undefined, project: chat ? projectAt(chat.cwd, d.home) : at && projectAt(at, d.home), how: l.every((s) => s.why === RESTS) ? 'browser' : undefined, programs: l.length, mb: l.reduce((n, s) => n + s.mb, 0), names: l.map((s) => s.name + s.ports.map((p) => ' :' + p).join('')).join(', ') });
      console.log('stopped', l.length, 'left by chat', id || 'nobody knows which');
    }
    return first.length;
  } finally { busy = false; }
}
