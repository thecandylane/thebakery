// Once a day: temp folders and work trees that belong to nobody any more, with their sizes. It only lists them, in bakery-fence/leftovers.json. Nothing here removes anything.
// Nobody's: no project, space, work tree or chat has its name; or, of a temp folder, its space is gone from the disk, or all chats of that space have been in the archive for seven days. A chat stays known in the archive for ever:
// without the last two every folder was somebody's. And in each case: nothing is open in it; it holds no chat of Codex, Grok or Oh My Pi; nothing changed in it for seven days.
// When one of the lists cannot be had there is no list at all: a folder is never called nobody's because nobody could say.
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { wrote } from './book.ts';
import { every, git, uncommitted } from './done.ts';
import { readBook, real, scratchOf, wide } from './fence.ts';
import { asAgent, type ToolsPaseo } from './tools.ts';

const DAY = 86_400_000;
export interface Left { path: string; kind: 'temp' | 'tree'; mb: number; open?: number; of?: string; why?: 'gone' | 'archived' }   // open: files in a work tree that are not committed; -1 when git cannot say. of: the space of a temp folder, when it is known, and why it is listed all the same
// What chats made outside their folders, and what nobody knows who made (made.ts). since: last used, or made. goes: it has a mark and goes then by itself.
export interface Thing { kind: string; name: string; on: string; mb: number; since: number; project?: string; goes?: number }
export interface Leftovers { at: number; mb: number; list: Left[]; made?: Thing[] }
interface Deps { temps: string; trees: string; opened(): Promise<string[]>; now: number }
const run = (cmd: string, args: string[], ms = 120_000) => new Promise<{ ok: boolean; out: string }>((done) => { execFile('/usr/bin/nice', ['-n', '10', cmd, ...args], { timeout: ms, maxBuffer: 1 << 28, env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LC_ALL: 'C' } }, (e, out) => done({ ok: !e, out: String(out ?? '') })); });
// Every file and folder that a program of this user has open. lsof ends with 1 also when it found what it was asked for.
export async function openNow(): Promise<string[]> {
  const { out } = await run('/usr/sbin/lsof', ['-nPw', '-Fpn', '-u', String(process.getuid!())]); if (!out.split('\n').includes('p' + process.pid)) throw new Error('nobody could say what is open');
  return [...new Set(out.split('\n').filter((l) => l.startsWith('n/')).map((l) => l.slice(1)))];
}
const dirs = (at: string) => { try { return readdirSync(at, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(at, d.name)); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []; throw e; } };
const within = (p: string, dir: string) => p === dir || p.startsWith(dir + '/');
// A disk that is not plugged in is not gone, nor is what nobody may look at.
const missing = (p: string) => { try { statSync(p); return false; } catch (e) { return (e as NodeJS.ErrnoException).code === 'ENOENT'; } };
export const isGone = (p: string) => { const disk = /^\/Volumes\/[^/]+/.exec(p)?.[0]; return missing(p) && !(disk && missing(disk)); };
const above = (p: string): string[] => (p === '/' || !p.startsWith('/') ? [] : [p, ...above(dirname(p))]);
// true also when find could not read all of it.
export const some = async (at: string, ...test: string[]) => { const r = await run('/usr/bin/find', [at, ...test, '-print', '-quit']); return !r.ok || !!r.out.trim(); };

export async function leftovers(home: string, paseo: ToolsPaseo, o: Partial<Deps> = {}): Promise<Leftovers> {
  const d: Deps = { temps: dirname(scratchOf('/')), trees: join(real(home), 'worktrees'), opened: openNow, now: Date.now(), ...o };
  const [chats, spaces, projects, opened] = await Promise.all([every((x) => paseo.agents.list({ ...x, filter: { includeArchived: true, includeInternal: true, includeBackground: true } }), 'entries', 'agents'), every((x) => paseo.workspaces.list(x), 'entries', 'workspaces'), (paseo as any).projects.list(), d.opened()]);
  if (!Array.isArray(projects?.projects)) throw new Error('No list of projects');
  const roots: string[] = projects.projects.map((p: any) => String(p.projectRootPath ?? '')), book = readBook(home);
  const named = [...roots, ...chats.map((c) => asAgent(c).cwd), ...spaces.map((e) => { const w = e.workspace ?? e; return String(w.workspaceDirectory ?? w.directory ?? w.cwd ?? ''); }), ...Object.keys(book?.spaces ?? {})].filter((p) => p.startsWith('/')).flatMap((p) => [p, real(p)]);
  const trees = dirs(d.trees).flatMap(dirs);
  // git's own word on a project's work trees counts for temp folders. A work tree itself is always in that list, so there it says nothing.
  const known = (await Promise.all([...new Set(roots.filter(Boolean))].map((r) => git(r, 'worktree', 'list', '--porcelain')))).flatMap((t) => (t ?? '').split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9)));
  // A space's temp folder is named after its root, which may lie anywhere above where a chat works.
  const temp = new Map([...new Set([...named, ...trees, ...known, real(homedir())].flatMap(above))].map((p) => [basename(scratchOf(p)), p]));
  const its = chats.map(asAgent).map((c) => ({ cwd: real(c.cwd), rest: c.archivedAt ? d.now - Date.parse(c.archivedAt) : 0 }));
  const whyFree = (p: string): Left['why'] => { if (wide(p)) return; if (isGone(p)) return 'gone'; const l = its.filter((c) => within(c.cwd, p)); return l.length && l.every((c) => c.rest >= 7 * DAY) ? 'archived' : undefined; };
  const free: Pick<Left, 'path' | 'kind' | 'of' | 'why'>[] = [...dirs(d.temps).filter((p) => /^[0-9a-f]{10}$/.test(basename(p))).flatMap((path) => { const of = temp.get(basename(path)), why = of && whyFree(of); return !of || why ? [{ path, kind: 'temp' as const, ...(of && why ? { of, why } : {}) }] : []; }), ...trees.filter((t) => !named.some((p) => within(p, t))).map((path) => ({ path, kind: 'tree' as const }))]
    .filter(({ path }) => !opened.some((p) => within(p, real(path))));
  const list: Left[] = [];
  const worker = async () => {
    for (let x = free.shift(); x; x = free.shift()) {
      const { path, kind } = x; if (await some(path, '-mtime', '-7')) continue;
      const kept = ['codex', 'grok', 'omp-run'].map((n) => join(path, 'c', n)), here = dirs(join(path, 'c')).filter((p) => kept.includes(p));
      if (kind === 'temp' && here.length && (await Promise.all(here.map((p) => some(p, '-type', 'f', '!', '-name', 'config.toml')))).some(Boolean)) continue;   // the Bakery writes Grok's settings there itself
      const mb = Math.round((Number.parseInt((await run('/usr/bin/du', ['-sk', path])).out, 10) || 0) / 1024);
      list.push({ ...x, mb, ...(kind === 'tree' ? { open: (await uncommitted(path))?.length ?? -1 } : {}) });
    }
  };
  await Promise.all([worker(), worker()]);
  list.sort((a, b) => b.mb - a.mb || a.path.localeCompare(b.path)); return { at: d.now, mb: list.reduce((n, l) => n + l.mb, 0), list };
}

const file = (home: string) => join(home, 'bakery-fence', 'leftovers.json');
export const lastLeft = (home: string): Leftovers | null => { try { return JSON.parse(readFileSync(file(home), 'utf8')); } catch { return null; } };
let busy = false;
export async function daily(home: string, paseo: ToolsPaseo, o: Partial<Deps> & { made?: () => Promise<Thing[] | null> } = {}): Promise<void> {
  const now = o.now ?? Date.now(); if (busy || process.platform !== 'darwin' || now - (lastLeft(home)?.at ?? 0) < DAY) return;
  busy = true;
  try {
    const l = await leftovers(home, paseo, { ...o, now }), made = await o.made?.().catch((e: Error) => { console.error('made:', e.message); return null; }); if (made) { l.made = made; l.mb += made.reduce((n, t) => n + t.mb, 0); }
    mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 });
    writeFileSync(file(home) + '.new', JSON.stringify(l, null, 1), { mode: 0o600 }); renameSync(file(home) + '.new', file(home)); wrote('leftovers', { count: l.list.length + (l.made?.length ?? 0), mb: l.mb });
  } finally { busy = false; }
}
