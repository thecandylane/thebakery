// The first run: whether this Bakery is new, how far its guide came, and what the guide's buttons do on this machine. What it shows: client/first-run.ts.
// It never comes up by itself on a Bakery in use. That is decided once, the first time a desk of this version is asked, and kept in first.json: new is one with no project, no chat and nothing in
// its folder but what a desk lays there by itself (OWN). What is not known counts as in use, so a doubt never shows the guide.
// Whether somebody is signed in, a program says itself by its own status command. No file of a program is opened here, and of the answer only yes or no goes on.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import { mkdir, readFile, readdir, rename, statfs, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { git, init, toplevel } from '../node/git.ts';
import { GetError } from './engine-get.ts';
import type { Own } from './engine-own.ts';

export type Step = 'hello' | 'ai' | 'work' | 'task' | 'done';
const STEPS: Step[] = ['hello', 'ai', 'work', 'task', 'done'];
export interface Book { v: 1; fresh: boolean; open: boolean; step: Step; ai: string; project: string; path: string; practice: boolean; space: string; root: string; base: string; chat: string; title: string; end: '' | 'kept' | 'dropped' | 'looked'; files: number; usage: boolean | null; phone: boolean; asked: boolean; unseen?: boolean }
const EMPTY: Book = { v: 1, fresh: false, open: false, step: 'hello', ai: '', project: '', path: '', practice: false, space: '', root: '', base: '', chat: '', title: '', end: '', files: 0, usage: null, phone: false, asked: false };

// ---- the programs
export type Signed = 'in' | 'out' | 'missing' | 'here' | 'key';   // here: it is there and has no word for whether it is signed in
type Said = { code: number | null; out: string };
interface Known { id: string; label: string; cmd: string; host: string; login: string; page: string; ask?: string[]; read?(s: Said): Signed }
const byCode = (no: RegExp) => (s: Said): Signed => (s.code === 0 ? 'in' : no.test(s.out) ? 'out' : 'here');   // any other trouble is no answer
export const KNOWN: Known[] = [
  { id: 'claude', label: 'Claude Code', cmd: 'claude', host: 'claude.ai', login: 'claude auth login', page: 'https://code.claude.com/docs/en/quickstart', ask: ['auth', 'status'],
    read: (s) => { try { const yes = JSON.parse(s.out).loggedIn; return yes === true ? 'in' : yes === false ? 'out' : 'here'; } catch { return 'here'; } } },
  { id: 'codex', label: 'Codex', cmd: 'codex', host: 'chatgpt.com', login: 'codex login', page: 'https://learn.chatgpt.com/docs/codex/cli', ask: ['login', 'status'], read: byCode(/not logged in/i) },
  { id: 'antigravity', label: 'Antigravity', cmd: 'agy', host: 'antigravity.google', login: 'agy login', page: 'https://antigravity.google/download/', ask: ['login', '--status'], read: byCode(/not (signed|logged) in|not authenticated/i) },
  { id: 'copilot', label: 'Copilot', cmd: 'copilot', host: 'github.com', login: 'copilot login', page: 'https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli' },
];
const PLACES = () => [...(process.env.PATH ?? '').split(delimiter), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin'];
const binOf = (cmd: string): string => (isAbsolute(cmd) ? (existsSync(cmd) ? cmd : '') : PLACES().filter(Boolean).map((d) => join(d, cmd)).find((p) => existsSync(p)) ?? '');
const say = (bin: string, args: string[], ms = 8000): Promise<Said> => new Promise((done) => { const c = execFile(bin, args, { timeout: ms, cwd: homedir(), maxBuffer: 1e6 }, (e, out, err) => done({ code: e ? (typeof e.code === 'number' ? e.code : null) : 0, out: `${out}${out.trim() ? '' : err}` })); c.stdin?.end(); });
export interface Program { id: string; label: string; state: Signed; ready: boolean; sign?: boolean }

// ---- what can be wrong, each in plain words with one way on. go: what its button does (client/first-run.ts)
export interface Trouble { what: string; text: string; go: string; label: string }
export const TROUBLE: Record<string, Omit<Trouble, 'what'>> = {
  engine: { text: 'Paseo is missing. It is the free program that runs your agents. Get it, open it once, then come back.', go: 'page:https://paseo.sh/download', label: 'Get Paseo' },
  start: { text: 'Paseo does not answer.', go: 'paseo', label: 'Open Paseo' },
  file: { text: 'A file of Paseo is not the one it should be. I threw it away.', go: 'engine', label: 'Try again' },
  net: { text: 'No internet. Check your connection.', go: 'again', label: 'Try again' },
  sign: { text: 'The sign-in stopped before it was done.', go: 'sign', label: 'Try again' },
  git: { text: 'Git is missing. It keeps each version of your work, so nothing is lost.', go: 'page:https://git-scm.com/downloads', label: 'Get Git' },
  nogit: { text: 'This folder has no Git yet. With it you can undo what your AI did. It stays on this computer.', go: 'gitstart', label: 'Turn it on' },
  room: { text: 'This disk is almost full. Free 1 GB first.', go: 'again', label: 'Try again' },
  bwrap: { text: 'The fence that keeps your AI in its folder is missing. Install bubblewrap: sudo apt install bubblewrap', go: 'again', label: 'Try again' },
  userns: { text: 'This Linux blocks the fence that keeps your AI in its folder. Allow user namespaces, then try again.', go: 'again', label: 'Try again' },
  fence: { text: 'The fence that keeps your AI in its folder did not start.', go: 'again', label: 'Try again' },
  windows: { text: 'On Windows, The Bakery runs inside WSL2.', go: 'page:https://learn.microsoft.com/windows/wsl/install', label: 'Show me how' },
  address: { text: 'That address could not be fetched. Is it right, and may you read it?', go: 'again', label: 'Try again' },
  big: { text: 'That folder is too large to start with. Pick the folder of one project.', go: 'again', label: 'Pick another' },
  merge: { text: 'Your project changed meanwhile, so I could not add it. The work is safe in its own space.', go: 'looked', label: 'Go on' },
  other: { text: 'That did not work.', go: 'again', label: 'Try again' },
};
export class Stop extends Error { what: string; constructor(what: string, why = '') { super(why || what); this.what = what; } }
// The one that a message of a program or of the system means.
export function whatOf(e: unknown): string {
  if (e instanceof Stop) return e.what; if (e instanceof GetError && e.what !== 'other') return e.what === 'sum' ? 'file' : 'net';
  const t = String((e as Error)?.message ?? e);
  if (/bubblewrap/i.test(t)) return 'bwrap'; if (/user namespaces/i.test(t)) return 'userns'; if (/WSL2/i.test(t)) return 'windows'; if (/^Not started|\bthe fence\b/i.test(t)) return 'fence';
  if (/ENOSPC|no space left/i.test(t)) return 'room';
  if (/cannot run git|git: (command )?not found|xcode-select/i.test(t)) return 'git';
  if (/could not resolve|ENOTFOUND|EAI_AGAIN|network is (unreachable|down)|could not connect/i.test(t)) return 'net';
  if (/commit something first|not a git repository/i.test(t)) return 'nogit';
  return 'other';
}
export const troubleOf = (e: unknown): Trouble => { const what = whatOf(e), t = TROUBLE[what] ?? TROUBLE.other!; return { what, ...t, ...(what === 'other' && (e as Error)?.message ? { text: `${t.text} ${(e as Error).message.slice(0, 160)}` } : {}) }; };

// ---- the practice project: one small page, with things that ask for a hand
export const PRACTICE: Record<string, string> = {
  'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>The Corner Bakery</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>The Corner Bakery</h1>
  <p>Fresh bread every morning.</p>

  <h2>Bread of the day</h2>
  <p>Ask us in the shop.</p>
</body>
</html>
`,
  'style.css': `body { max-width: 40rem; margin: 3rem auto; padding: 0 1rem; font-family: Georgia, serif; color: #3b2412; background: #fff8ec; }
h1 { color: #a34a12; }
`,
  'README.md': '# The Corner Bakery\n\nA small web page to practise on. Open `index.html` in a browser to see it.\n',
};
export const TASKS = {
  practice: [
    { id: 'bread', title: 'Put a bread of the day on the page', text: 'In index.html, replace the line under "Bread of the day" with one bread you invent: its name, one short sentence and a price. Change nothing else.' },
    { id: 'hours', title: 'Add the opening hours', text: 'Add a small section "Opening hours" at the end of index.html: Tuesday to Saturday, 07:00 to 14:00. Change nothing else.' },
    { id: 'night', title: 'Make it easy on the eyes at night', text: 'Add dark colours to style.css for visitors whose system is set to dark (prefers-color-scheme). Change nothing else.' },
  ],
  own: [
    { id: 'explain', title: 'Explain this project to me', text: 'Look at this project and tell me in a few plain sentences what it is, how it is built and where to start reading. Change no files.' },
    { id: 'readme', title: 'Write a short README', text: 'Write a short README.md for this project: what it is and how to run it. If there is one, improve it with small edits. Change no other file.' },
    { id: 'bug', title: 'Find one small mistake and fix it', text: 'Find one small, clear mistake in this project (a typo, a broken link, a simple bug) and fix only that. Say in one sentence what it was.' },
  ],
};

// ---- the desk's side
export interface Agent { id: string; working: boolean; failed?: boolean; asks: unknown[] }
export interface Deps {
  data: string;
  state(): Promise<{ projects: { id: string; path?: string; machine?: string }[]; agents: Agent[] }>;   // throws while the engine does not answer
  installed(): boolean;                                    // the engine's program is on this machine
  own?: Pick<Own, 'mine' | 'start' | 'how'>;                // the engine this app can bring itself (engine-own.ts)
  wake(): void; patience?: number;                         // ms an engine may take before it counts as still starting
  ready(): Promise<{ runtime: string; label: string }[]>;  // what the engine can start now
  keys(): Promise<{ slot: string; held: boolean }[]>; useKey(slot: string, path: string): Promise<unknown>;
  fence(root: string): Promise<void>;                      // set up where it is not yet; throws the sentence that says why not
  add(path: string): Promise<{ id: string } | null>; clone(url: string, into: string): Promise<{ id: string }>; ask(): Promise<string>; dialog: boolean;
  space(project: string, name: string): Promise<{ id: string; path: string }>; unspace(project: string, space: string): Promise<void>;
  start(o: { project: string; space: string; runtime: string; text: string; title: string }): Promise<string>; archive(chat: string): Promise<unknown>;
  slots: Record<string, string>;                           // the key slot of a program: claude is anthropic
  home?: string; say?: typeof say; bin?: typeof binOf; toy?(): { net?: boolean; git?: boolean; room?: boolean; fence?: string };   // what a test says is broken
}
// What a desk lays in its folder by itself. Anything else there is somebody's.
const OWN = /^(first\.json|door\.json|desk\.pid|host\.json|.*\.(sock|key|lock|log|new|pid)|uploads|turns|notes|docs|sheets|data|boards|slides|solids|designs|apps|flows|jobs|record|terms|phone|Baker)$/;
const holds = (dir: string): boolean => { try { return readdirSync(dir, { withFileTypes: true }).some((x) => (x.isDirectory() ? holds(join(dir, x.name)) : !/^\.|\.(sock|key|lock|log|pid)$/.test(x.name))); } catch { return false; } };
// Its list of apps names the Bakery's own from the first start on. One that is somebody else's, or a thing in its Trash, was put there by a person.
const ownApps = (file: string): boolean => { try { const b = JSON.parse(readFileSync(file, 'utf8')); return Object.values(b.apps as Record<string, { own?: boolean }>).every((x) => x.own === true) && !b.trash.length; } catch { return false; } };
// And its book of pictures is there before any chat is in it.
const noPictures = (file: string): boolean => { try { return !Object.keys(JSON.parse(readFileSync(file, 'utf8')).chats).length; } catch { return false; } };
export const looksNew = (data: string): boolean => { try { return readdirSync(data, { withFileTypes: true }).every((x) => x.name.startsWith('.') || (x.name === 'apps.json' ? ownApps(join(data, x.name)) : x.name === 'pictures.json' ? noPictures(join(data, x.name)) : OWN.test(x.name) && (!x.isDirectory() || !holds(join(data, x.name))))); } catch { return true; } };

const ME = ['-c', 'user.name=The Bakery', '-c', 'user.email=bakery@localhost'];
// Who a version is from: the owner's own git name, and on a machine that has none yet the Bakery's, or git would refuse.
const who = async (root: string): Promise<string[]> => ((await git(root, ['config', 'user.email'], { ok: [0, 1] })).out.toString().trim() && (await git(root, ['config', 'user.name'], { ok: [0, 1] })).out.toString().trim() ? [] : ME);
export interface Change { file: string; plus: number; minus: number }
// What the work in a space comes to, against where it began, committed by the agent or not. It stages all of it: the space is a copy, and nobody else's.
export async function changesOf(root: string, base: string): Promise<{ list: Change[]; diff: string }> {
  await git(root, ['add', '-A']);
  const list = (await git(root, ['diff', '--cached', '--no-ext-diff', '--no-textconv', '--numstat', '-z', '--no-renames', base])).out.toString('utf8').split('\0').filter(Boolean).map((l) => { const [plus, minus, ...file] = l.split('\t'); return { file: file.join('\t'), plus: Number(plus) || 0, minus: Number(minus) || 0 }; });
  const diff = list.length ? (await git(root, ['diff', '--cached', '--no-ext-diff', '--no-textconv', '--no-renames', base])).out.toString('utf8').slice(0, 60000) : '';
  return { list, diff };
}
// Into the project: a version in the space, then joined where the owner works. What does not fit is taken back whole, and the space keeps the work.
export async function keepIt(project: string, root: string, title: string): Promise<void> {
  await git(root, ['add', '-A']); const me = await who(project);
  if ((await git(root, ['diff', '--cached', '--quiet'], { ok: [0, 1] })).code === 1) await git(root, [...me, 'commit', '-q', '-m', title]);
  const head = (await git(root, ['rev-parse', 'HEAD'])).out.toString().trim();
  try { await git(project, [...me, 'merge', '--no-edit', '-q', head]); } catch (e) {
    await git(project, ['merge', '--abort']).catch(() => { /* it never began: files of the owner's own stood in the way */ });
    throw new Stop('merge', (e as Error).message);
  }
}
// A folder gets git and its first version, once the owner said so.
export async function startGit(path: string): Promise<void> {
  const top = await toplevel(path).catch(() => ''); if (!top) await git(path, ['init', '-q', '-b', 'main']);
  await git(path, ['add', '-A']); await git(path, [...await who(path), 'commit', '-q', '--allow-empty', '-m', 'Start']);
}
const manyIn = async (dir: string, most = 20000): Promise<boolean> => { let n = 0; const go = async (d: string): Promise<boolean> => { for (const x of await readdir(d, { withFileTypes: true }).catch(() => [])) { if (++n > most) return true; if (x.isDirectory() && x.name !== '.git' && await go(join(d, x.name))) return true; } return false; }; return go(dir); };

export function firstRun(d: Deps) {
  const file = join(d.data, 'first.json'), home = d.home ?? homedir(), hear = d.say ?? say, bin = d.bin ?? binOf, toy = () => d.toy?.() ?? {};
  let line: Promise<unknown> = Promise.resolve();   // one press at a time
  const read = async (): Promise<Book | null> => { try { return { ...EMPTY, ...JSON.parse(await readFile(file, 'utf8')) }; } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; return EMPTY; } };   // one that cannot be read shows nothing
  const write = async (b: Book): Promise<Book> => { await mkdir(d.data, { recursive: true, mode: 0o700 }); await writeFile(file + '.new', JSON.stringify(b), { mode: 0o600 }); await rename(file + '.new', file); return b; };
  const change = async (more: Partial<Book>) => write({ ...(await read() ?? EMPTY), ...more });
  // Whether it is new is seen at its first start, before the desk lays its own things in the folder: on a server the first page comes long after that.
  if (!existsSync(file) && looksNew(d.data)) { mkdirSync(d.data, { recursive: true, mode: 0o700 }); writeFileSync(file, JSON.stringify({ ...EMPTY, open: true, asked: true, unseen: true }), { mode: 0o600 }); }

  const net = async (host: string) => { if (toy().net === false) throw new Stop('net'); if (d.toy) return; try { await Promise.race([lookup(host), new Promise((_, no) => { setTimeout(() => no(new Error('slow')), 5000).unref(); })]); } catch { throw new Stop('net'); } };
  const room = async () => { if (toy().room === false) throw new Stop('room'); const s = await statfs(home).catch(() => null); if (s && s.bavail * s.bsize < 1e9) throw new Stop('room'); };
  // On a Mac without Apple's tools /usr/bin/git is a stand-in that opens a window of Apple's: xcode-select says so without one.
  const hasGit = async () => { if (toy().git === false) throw new Stop('git'); const at = bin('git'); if (!at || (at === '/usr/bin/git' && process.platform === 'darwin' && (await hear('/usr/bin/xcode-select', ['-p'])).code !== 0)) throw new Stop('git'); };
  const fence = async (root: string) => { const no = toy().fence; if (no) throw new Error(no); await d.fence(root); };

  const programs = async (): Promise<Program[]> => {
    const [can, keys] = await Promise.all([d.ready().catch(() => []), d.keys().catch(() => [])]);
    const known = await Promise.all(KNOWN.map(async (k): Promise<Program> => {
      const ready = can.some((x) => x.runtime === k.id), at = bin(k.cmd); let state: Signed = at || ready ? 'here' : 'missing';
      if (at && k.ask && k.read) state = k.read(await hear(at, k.ask));
      if (state !== 'in' && state !== 'missing' && keys.some((x) => x.held && x.slot === d.slots[k.id])) state = 'key';
      return { id: k.id, label: k.label, state, ready, sign: !!at };
    }));
    return [...known, ...can.filter((x) => !KNOWN.some((k) => k.id === x.runtime)).map((x) => ({ id: x.runtime, label: x.label, state: 'here' as const, ready: true }))];
  };
  // The state of the task, from the engine and the space, never from a clock.
  const live = async (b: Book, agents: Agent[]) => {
    if (!b.chat || b.end) return {};
    const a = agents.find((x) => x.id === b.chat);
    if (!a) return { live: 'stopped' };
    if (a.asks.length) return { live: 'asks' }; if (a.working) return { live: 'works' }; if (a.failed) return { live: 'stopped' };
    const c = await changesOf(b.root, b.base).catch(() => ({ list: [], diff: '' }));
    return { live: c.list.length ? 'look' : 'none', changes: c.list, diff: c.diff };
  };

  // An engine that hangs, not one that is away, would keep the page empty for as long.
  const soon = async <T>(p: Promise<T>): Promise<T | null> => { let t: NodeJS.Timeout | undefined; try { return await Promise.race([p.catch(() => null), new Promise<null>((r) => { t = setTimeout(r, d.patience ?? 6000, null); })]); } finally { clearTimeout(t); } };
  async function get(old = false): Promise<Record<string, unknown>> {   // old: this browser has settings of a Bakery that was used before
    let b = await read();
    if (!b || (b.unseen && old)) b = await write(EMPTY); else if (b.unseen) b = await write({ ...b, unseen: false });
    if (!b.fresh && !b.open) return { show: false };
    const s = await soon(d.state()); let engine = s ? 'up' : d.installed() ? 'starting' : 'missing';
    if (!s) d.wake();
    // Its folder was new, and only the engine knows what it holds. Until that answers the look is kept as asked.
    if (s && b.asked) { const fresh = !s.projects.length && !s.agents.length; b = await write({ ...b, asked: false, fresh, open: fresh }); if (!fresh) return { show: false }; }
    const { v: _v, asked: _a, root: _r, base: _b, path: _p, open, phone: _h, ...rest } = b;
    // No engine, and this app can bring one. Nothing is fetched before Start was pressed; one that broke off waits for the next press
    let bring: { of: number; trouble: Trouble | null } | null = null;
    if (engine === 'missing' && d.own) { if (open && b.step !== 'hello' && !d.own.how()) { const no = await room().then(() => null, (e) => e); if (no) bring = { of: 0, trouble: { ...troubleOf(no), go: 'engine' } }; else d.own.start(); } const h = d.own.how(); bring ??= { of: h?.of ?? 0, trouble: h?.error ? { ...troubleOf(h.error), go: 'engine' } : null }; engine = 'fetching'; }
    return { show: open, engine, ...(bring ? { of: bring.of } : {}), mine: !!d.own?.mine(), dialog: d.dialog, tasks: b.practice ? TASKS.practice : TASKS.own, ...rest, ...(s ? await live(b, s.agents) : {}), trouble: bring ? bring.trouble : engine === 'missing' ? { what: 'engine', ...TROUBLE.engine } : null };
  }

  const placed = async (id: string, practice: boolean) => {   // a project is chosen: its folder, its key, and on to the task
    const p = (await d.state()).projects.find((x) => x.id === id); if (!p?.path) throw new Stop('other', 'The project is not on the list.');
    let b = await change({ project: id, path: p.path, practice, space: '', root: '', base: '', chat: '', end: '', files: 0 });
    if ((await programs()).find((x) => x.id === b.ai)?.state === 'key') await d.useKey(d.slots[b.ai]!, p.path);
    await git(p.path, ['rev-parse', '--verify', '-q', 'HEAD^{commit}']).catch(() => { throw new Stop('nogit'); });
    b = await change({ step: b.ai ? 'task' : 'done' }); return { step: b.step };   // no AI was chosen: there is nothing to start
  };
  const acts: Record<string, (q: any) => Promise<unknown>> = {
    step: async (q) => { if (!STEPS.includes(q.step)) throw new Error('unknown step'); await change({ step: q.step }); },
    open: async () => { const b = await read() ?? EMPTY; await change(b.step === 'done' || b.end ? { open: true, step: 'hello', space: '', root: '', base: '', chat: '', end: '', files: 0 } : { open: true }); },
    close: async () => { await change({ open: false }); },
    phone: async () => { await change({ phone: true }); },
    engine: async () => { await room(); d.own?.start(); },   // pressed again after it broke off: it goes on there
    programs: () => programs(),
    use: async (q) => {
      const x = (await programs()).find((p) => p.id === q.ai); if (!x) throw new Error('unknown program');
      if (x.state === 'missing' || x.state === 'out') throw new Stop('sign');
      if (!x.ready) throw new Stop('other', `Paseo does not find ${x.label} yet.`);
      await change({ ai: x.id, step: 'work' });
    },
    login: async (q) => { const k = KNOWN.find((x) => x.id === q.ai); if (!k) throw new Error('unknown program'); await net(k.host); return { run: k.login }; },   // typed into the owner's own terminal, where they see it
    keys: () => fence(''),   // a key is kept by the fence's own part of the engine: it has to be there first
    page: async (q) => { const k = KNOWN.find((x) => x.id === q.ai); if (!k) throw new Error('unknown program'); return { page: k.page }; },
    work: async (q) => {
      await room(); await hasGit(); const into = join(home, 'Bakery');
      if (!toy().fence) await d.fence('').catch(() => { /* the start of the task says it, and there it matters */ });   // before the folder comes: what is new behind a fence is fenced
      if (q.kind === 'practice') {
        const had = await read(); if (had?.practice && had.path && existsSync(had.path) && (await d.state()).projects.some((p) => p.id === had.project)) return placed(had.project, true);   // it was made before the page closed
        await mkdir(into, { recursive: true }); let name = 'corner-bakery'; for (let n = 2; existsSync(join(into, name)); n++) name = `corner-bakery-${n}`;
        const at = await init(into, name); for (const [f, text] of Object.entries(PRACTICE)) await writeFile(join(at, f), text);
        await startGit(at); return placed((await d.add(at))!.id, true);
      }
      if (q.kind === 'address') {
        const url = String(q.url ?? '').trim(); let host = 'github.com'; try { host = new URL(url).hostname || host; } catch { /* owner/repo or git@ */ }
        await net(host); await mkdir(into, { recursive: true });
        try { return await placed((await d.clone(url, into)).id, false); } catch (e) { throw whatOf(e) === 'other' ? new Stop('address') : e; }
      }
      const at = d.dialog ? await d.ask() : String(q.path ?? '').trim(); if (!at) return null;   // cancelled: nothing happened
      const p = await d.add(at); return p && placed(p.id, false);
    },
    getgit: async () => { if (d.say || !process.env.DESK_TEST) await hear('/usr/bin/xcode-select', ['--install']); },   // Apple's own window, which asks before it installs
    gitstart: async () => {
      const b = await read(); if (!b?.path) throw new Error('no project'); await hasGit();
      if (b.path === home || await manyIn(b.path)) throw new Stop('big');
      await startGit(b.path); return placed(b.project, b.practice);
    },
    task: async (q) => {
      const b = await read(); if (!b?.project || !b.ai) throw new Error('Pick an AI and a project first.');
      if (b.chat && !b.end) return;   // pressed twice, or again after a crash: it is on its way
      const text = String(q.text ?? '').trim().slice(0, 20000), title = String(q.title || text).split('\n')[0]!.slice(0, 80); if (!text) throw new Error('Say what it should do.');
      const k = KNOWN.find((x) => x.id === b.ai); await room(); await hasGit(); if (k) await net(k.host); await fence(b.path);
      let sp = b.space ? { id: b.space, path: b.root } : null;   // the space was made and the start failed: the same one again
      for (let n = 1; !sp; n++) try { sp = await d.space(b.project, n === 1 ? 'first-task' : `first-task-${n}`); } catch (e) { if (n > 20 || !/already exists/.test((e as Error).message)) throw e; }
      const base = (await git(sp.path, ['rev-parse', 'HEAD'])).out.toString().trim(); await change({ space: sp.id, root: sp.path, base, title });
      await change({ chat: await d.start({ project: b.project, space: sp.id, runtime: b.ai, text, title }), end: '', files: 0 });
    },
    keep: async () => { const b = await read(); if (!b?.chat || b.end) throw new Error('nothing to keep'); const n = (await changesOf(b.root, b.base)).list.length; await keepIt(b.path, b.root, b.title); await change({ end: 'kept', files: n, step: 'done' }); },
    drop: async () => { const b = await read(); if (!b?.chat || b.end) throw new Error('nothing to throw away'); await d.archive(b.chat).catch(() => {}); await d.unspace(b.project, b.space); await change({ end: 'dropped', step: 'done' }); },
    looked: async () => { await change({ end: 'looked', step: 'done' }); },
    other: async () => { await change({ chat: '', space: '', root: '', base: '', end: '', files: 0, step: 'task' }); },
    usage: async (q) => { await change({ usage: q.yes === true }); },   // the answer alone is kept. Nothing reads it and nothing is sent
  };
  const wrong = (e: unknown): Trouble => { const t = troubleOf(e); return t.what === 'git' && process.platform === 'darwin' ? { ...t, go: 'getgit' } : t; };
  const act = (q: any): Promise<{ ok: boolean; data?: unknown; trouble?: Trouble }> => {
    if (!q || !Object.hasOwn(acts, q.op)) return Promise.resolve({ ok: false, trouble: troubleOf(new Error('unknown')) });
    const run = async () => { try { return { ok: true, data: await acts[q.op]!(q) }; } catch (e) { return { ok: false, trouble: wrong(e) }; } };
    if (q.op === 'programs' || q.op === 'close' || q.op === 'step') return run();   // never behind a folder window that stands open
    const p = line.then(run); line = p; return p;
  };
  // Whether a phone still gets its short hello: on a Bakery that began with the guide, once.
  const hello = async () => { const b = await read(); return !!b?.fresh && !b.phone; };
  return { get: (old?: boolean) => get(old), act, hello };
}
