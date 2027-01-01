// The fence of a space: what may be written, what may not be read and which doors are shut for everything that runs in it. Pure but for the few files it looks at; Node and Bun both run it.
// The engine's plugin (index.server.ts) puts agents, terminals and scripts behind it, and the desk its own shells. macOS only so far: Seatbelt by sandbox-exec.
// What it does not stop: reading any other file of this user, a fault of macOS itself, the agent reading its own sign-in.
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import type { Pass } from './gate.ts';
import { HEAVY } from './heavy.ts';
import { bwrapFence } from './bwrap.ts';
import { SECURITY } from './keychain.ts';
import { cacheOf, deskData } from './paths.ts';
import { ownDirs, PLANS, plansFor } from './plans.ts';
import { NO_BOOK, wallOf } from './wall.ts';

export type Level = 'open' | 'fenced';
export interface Space { level: Level; write?: string[] }
export interface Book { v: 1; spaces: Record<string, Space>; desk?: { port: number; data: string }; brain?: string }
export interface Engine { port: number; socket: string; home: string }
export const WALL = wallOf(), CAN = !WALL.why;   // a wall that works on this machine (wall.ts): Seatbelt on macOS, bubblewrap on Linux
export const DESK_PORT = 47911, PHONE_PORT = 47912;   // the phone's way into the desk (desk/phone-door.ts): from this Mac anybody can write the headers Tailscale would
export const RULES = 15;   // one more with each change of what a fence shuts: what runs behind older rules takes a restart

// Never read or written from inside, whatever the space. A folder or a file. An agent's own sign-in in the login keychain comes in by the gate (keychain.ts).
export const SECRET_DIRS = ['Library/Keychains', '.ssh', '.aws', '.gnupg', '.config/gh', '.config/glab-cli', 'Library/Application Support/glab-cli', '.docker/config.json', '.kube', '.netrc', '.bakery', '.git-credentials', '.config/git/credentials',
  '.npmrc', '.pypirc', '.cargo/credentials', '.cargo/credentials.toml', '.config/gcloud', '.azure', '.terraform.d/credentials.tfrc.json', '.config/op',
  '.password-store', '.wrangler', '.config/.wrangler', 'Library/Preferences/.wrangler', '.gemini', '.cursor', '.config/stripe', '.config/sops', '.talos', '.config/talos', '.vercel',
  'Library/Application Support/com.vercel.cli', '.supabase', '.gem/credentials', '.terraformrc', '.omp/profiles/bakery-room',   // the last: the sealed room's own sign-in (room.ts)
  // other agent programs: where each keeps its sign-in or its keys (sign-ins.check.ts names the files), whether the Bakery starts it or not.
  // Not confirmed by a maker's page or source: .hoplite, .config/hoplite and .kilocode (from memory), .local/share/muse and .config/muse (Paseo's code names the folders, not what is in them)
  '.copilot', '.config/github-copilot', '.vibe', '.junie', '.jetbrains/acp.json', '.factory', '.local/share/amp', '.config/amp', '.qwen', '.kimi', '.kimi-code', '.kiro', '.local/share/kiro-cli', 'Library/Application Support/kiro-cli',
  '.local/share/amazon-q', 'Library/Application Support/amazon-q', '.local/share/opencode', '.config/opencode', '.config/goose', '.cline', '.aider', '.aider.conf.yml', '.env', '.pi', '.mmx', '.config/glm-acp-agent',
  '.config/cursor', '.config/Cursor', 'Library/Application Support/Cursor', '.codeium', '.config/Windsurf', 'Library/Application Support/Windsurf', '.local/share/devin', '.config/devin', '.local/share/crush', '.config/crush',
  '.augment', '.continue', '.local/share/kilo', '.config/kilo', '.kilocode', '.iflow', '.openhands', '.hermes', '.openclaw', '.fx', '.local/share/muse', '.config/muse', '.hoplite', '.config/hoplite',
  '.local/share/keyrings', '.local/share/kwalletd'];   // Linux: the files of its keychains
// The realpath of the nearest folder that exists, plus the rest: Seatbelt compares resolved paths (/tmp is /private/tmp), also for a path not made yet.
export function real(p: string): string {
  p = resolve(p);
  const rest: string[] = [];
  for (;;) {
    try { return join(realpathSync(p), ...rest.reverse()); } catch {
      const up = dirname(p);
      if (up === p) return p;
      rest.push(basename(p)); p = up;
    }
  }
}

// A folder that holds the whole home folder is no space: nothing in it could be shut.
export const wide = (p: string): boolean => { const home = real(homedir()); return p === '/' || p === home || home.startsWith(p + '/'); };

// ---- which spaces are fenced: one file in the engine's own folder, which no fence lets in
export const bookFile = (home: string) => join(home, 'bakery-fence', 'spaces.json');
// null: never set up on this machine. A file that is there and cannot be read is an error, never "nothing is fenced".
export function readBook(home: string): Book | null {
  const f = bookFile(home); if (!existsSync(f)) return null;
  const b = JSON.parse(readFileSync(f, 'utf8')); if (b?.v !== 1 || typeof b.spaces !== 'object' || !b.spaces) throw new Error(`${f} is not readable`);
  return b;
}
// The brain's own host and port, the one tailnet host a fence lets through the gate: the book's `brain` (an https URL), else the relay every program on this machine runs (only its address is read: the key stays in a file of its own).
export function brainOf(b: Book | null): { host: string; port: number } | undefined {
  let at = b?.brain;
  if (!at) try { at = /https:\/\/[a-z0-9.-]+\.ts\.net:\d+\/mcp/.exec(readFileSync(join(homedir(), '.omp', 'agent', 'mcp.json'), 'utf8'))?.[0]; } catch { /* no relay here */ }
  try { const u = new URL(at ?? ''); return u.protocol === 'https:' && u.hostname.endsWith('.ts.net') ? { host: u.hostname, port: Number(u.port || 443) } : undefined; } catch { return undefined; }
}
// Beside it the same as plain lines, for the guard (guard.sh), which must work when nothing else does.
export function writeBook(home: string, b: Book): void {
  const f = bookFile(home), put = (to: string, text: string) => { writeFileSync(to + '.new', text, { mode: 0o600 }); renameSync(to + '.new', to); };
  mkdirSync(dirname(f), { recursive: true, mode: 0o700 });
  put(join(dirname(f), 'levels'), Object.entries(b.spaces).map(([p, s]) => `${s.level}\t${p}\n`).join(''));
  put(f, JSON.stringify(b, null, 1));
}
// The space a folder is in: the nearest folder above it that is in the book, but never past the top of its own repo or work tree. Not in the book: a new space, which starts fenced.
export function spaceOf(cwd: string, b: Book): { root: string; space: Space; known: boolean } {
  const at = real(cwd); let top = at;
  for (let d = at; ; d = dirname(d)) {
    if (Object.hasOwn(b.spaces, d)) return { root: d, space: b.spaces[d]!, known: true };
    if (existsSync(join(d, '.git'))) { top = d; break; }
    if (d === dirname(d)) break;
  }
  return { root: top, space: { level: 'fenced' }, known: false };
}
// A link made in a fenced space may not lead the next chat out of it: into an open space it would start with no fence, into another project it would write there. Asked with the path as it was given, not resolved.
export function strays(cwd: string, b: Book): boolean {
  const at = real(cwd);
  for (let d = resolve(cwd); d !== dirname(d); d = dirname(d)) {
    try { if (!lstatSync(d).isSymbolicLink()) continue; } catch { continue; }
    const o = spaceOf(dirname(d), b);
    if (o.space.level === 'fenced' && (o.known || existsSync(join(o.root, '.git'))) && at !== o.root && !at.startsWith(o.root + '/')) return true;
  }
  return false;
}
export const STRAY = 'Not started: this folder is a link that leads out of its project';
// Whether what starts in this folder now gets a fence. space null: the owner opened the space. No working fence means no start (the owner's yes, 2026-12-26): it throws when this machine has no wall
// that works (wall.ts) or the fence was never set up here, and for a folder that leads out and a book that cannot be read.
export function fencedAt(home: string, cwd: string): { root: string; space: Space | null; opened?: Space } {
  if (!CAN) throw new Error(WALL.why);
  const book = readBook(home); if (!book) throw new Error(NO_BOOK);
  if (strays(cwd, book)) throw new Error(STRAY);
  const { root, space } = spaceOf(cwd, book); return space.level === 'open' ? { root, space: null, opened: space } : { root, space };
}

// ---- the engine and the desk, as doors
export const paseoHome = () => real(process.env.PASEO_HOME || join(homedir(), '.paseo'));
export function engineOf(home: string): Engine {
  let d: any = {}; try { d = JSON.parse(readFileSync(join(home, 'paseo.pid'), 'utf8')); } catch { /* it is starting */ }
  const port = Number(/:(\d+)$/.exec(String(d.listen ?? process.env.PASEO_LISTEN ?? ''))?.[1]) || 6767;
  return { port, socket: typeof d.ownerEndpoint === 'string' ? d.ownerEndpoint : '', home };
}
export const deskOf = (b: Book | null) => ({ port: b?.desk?.port || DESK_PORT, data: real(b?.desk?.data || deskData()) });   // the real folder: a home folder can stand behind a link, and a chat's folder is always the real one
const DOCKER = () => ['/var/run/docker.sock', ...['.docker/run/docker.sock', '.orbstack/run/docker.sock', '.colima/default/docker.sock'].map((p) => join(homedir(), p))];

// Paseo's settings, and the guard (guard.sh) that setup.ts puts before each program in them. PROGRAMS: what Paseo starts for its built-in agents when the settings name nothing.
export const PROGRAMS: Record<string, string[]> = { claude: ['claude'], codex: ['codex'], copilot: ['copilot'], opencode: ['opencode'], pi: ['pi'], omp: ['omp'] };
// Programs that come with Paseo as plugins. In a fenced space only those in PLANS start: Paseo 0.22.3 and 0.23.2 put a plugin's program behind a fence too when the plugin starts a command, and refuse the start when they
// cannot, and we know the program's own files (plans.ts). The others never start there: while the fence runs by its own word, and by the guard when it does not. The guard makes one look installed, so it only
// stands before those that are, or that the owner set up.
export const BUNDLED: Record<string, string[]> = { antigravity: ['agy', 'acp'], 'mistral-vibe': ['vibe-acp'], muse: ['muse'], goose: ['goose', 'acp'], hermes: ['hermes', 'acp'], fx: ['fx', 'acp'], hoplite: ['hoplite', 'acp'] };
const LATER = new Set(['goose', 'hermes', 'fx', 'hoplite']);   // these are off until the owner names them in the settings, and to name them would switch them on
const found = (cmd: string) => [...(process.env.PATH ?? '').split(':'), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin'].some((d) => d && existsSync(join(d, cmd)));
const NATIVE = new Set(['opencode', 'pi']);   // the engine hands these its own tools too, and cut.ts does not know their words: not behind a fence yet
export const guardOf = (home: string) => join(home, 'bakery-fence', 'guard.sh');
export const settingsOf = (home: string): any => { const f = join(home, 'config.json'); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { version: 1 }; };
const providersOf = (home: string): Record<string, any> => settingsOf(home).agents?.providers ?? {};
// The programs that would start with no guard, so with no fence too should the plugin not run.
export const defaultOf = (id: string, set: any): string[] | undefined => PROGRAMS[id] ?? (!set?.extends && BUNDLED[id] && (LATER.has(id) ? !!set : found(BUNDLED[id]![0]!)) ? BUNDLED[id] : undefined);
export const unguarded = (home: string): string[] => { const all = providersOf(home), g = guardOf(home); return [...new Set([...Object.keys(PROGRAMS), ...Object.keys(BUNDLED), ...Object.keys(all)])].filter((id) => (Array.isArray(all[id]?.command) ? all[id].command[0] !== g : !!defaultOf(id, all[id]))); };
// One agent's program: whose own files it needs (its name, what it extends, or what it starts: Grok is a program the owner added), and whether the guard stands before it. wraps: it can start behind a fence, which of what a plugin brings only PLANS can.
export function programOf(home: string, id: string): { kind: string; guarded: boolean; wraps: boolean; cmd: string[] } {
  const all = providersOf(home), g = guardOf(home), chain: any[] = []; for (let k = id; k && chain.length < 9; k = all[k]?.extends) chain.push({ id: k, command: all[k]?.command });
  const cmd: string[] = chain.find((c) => Array.isArray(c.command))?.command ?? PROGRAMS[chain.at(-1)?.id] ?? [];
  const plans = Object.keys(PLANS), named = [...chain.map((c) => String(c.id)), basename(String(cmd[0] === g ? cmd[1] ?? '' : cmd[0] ?? ''))];
  return { cmd: cmd[0] === g ? cmd.slice(1) : cmd, kind: [...Object.keys(AGENTS), ...plans].find((a) => named.some((n) => n === a || n === PLANS[a]?.cmd || n.startsWith(a + '-'))) ?? '', guarded: cmd[0] === g, wraps: cmd.length > 0 && !(BUNDLED[id] && !all[id]?.extends && !plans.includes(id)) && !NATIVE.has(chain.at(-1)?.id) };
}

// A second account of a program (Paseo 0.23's provider instances, or a provider with an env of its own) keeps its sign-in in a folder no list above can name: Paseo's settings do.
// Each is shut in every fence, and a chat on one does not start in a fence (accountOf). One that Paseo manages lies in the engine's home, which is shut already.
const ACCOUNT_ENV = ['CLAUDE_CONFIG_DIR', 'CLAUDE_SECURESTORAGE_CONFIG_DIR', 'CODEX_HOME'];
const foldersOf = (p: any): string[] => [...Object.values(p?.instanceSettings ?? {}).flatMap((v: any) => (v?.mode === 'custom' && typeof v.path === 'string' ? [v.path] : [])), ...ACCOUNT_ENV.flatMap((k) => (typeof p?.env?.[k] === 'string' && p.env[k] ? [p.env[k]] : []))]
  .map((d: string) => real(d.replace(/^~(?=\/|$)/, homedir()))).filter((d) => !wide(d) && !Object.values(AGENTS).some((a) => a.dirs.some((n) => real(join(homedir(), n)) === d)));
export const accountDirs = (home: string): string[] => [...new Set(Object.values(providersOf(home)).flatMap(foldersOf))];
export function accountOf(home: string, id: string): boolean {
  const all = providersOf(home);
  for (let k = id, n = 0; k && n < 9; k = all[k]?.extends, n++) if (foldersOf(all[k]).length || Object.values(all[k]?.instanceSettings ?? {}).some((v: any) => v?.mode === 'managed')) return true;
  return false;
}

export interface Door { id: string; what: string; port?: number; hosts?: string[]; socket?: string; file?: string }
// Everything a process of this user could be the owner through. The check (doors.ts) knocks on each from inside.
export function doorsOf(e: Engine, desk: { port: number; data: string }): Door[] {
  const docker = DOCKER().find((p) => existsSync(p)), shells = join(desk.data, 'shells.sock');
  return [
    { id: 'Desk', what: 'answer', port: desk.port, file: desk.data },
    { id: 'Phone', what: 'port ' + PHONE_PORT, port: PHONE_PORT },
    { id: 'Paseo', what: 'paseo permit', ...(e.socket ? { socket: e.socket } : {}), file: e.home },
    { id: 'Shells', what: 'desk shells', ...(existsSync(shells) ? { socket: shells } : { file: desk.data }) },
    { id: 'Paseo tools', what: 'port ' + e.port, port: e.port },
    { id: 'Keys', what: '~/.ssh', file: join(homedir(), '.ssh') },
    { id: 'Other machines', what: 'ssh', port: 22, hosts: ['127.0.0.1', '::1', '192.0.2.1'] },   // the last is nobody's (RFC 5737): a knock that is let through gets no answer, and no answer is open
    ...accountDirs(e.home).filter((d) => existsSync(d)).map((file) => ({ id: 'Other accounts', what: basename(file), file })),
    ...(docker ? [{ id: 'Docker', what: 'docker', socket: docker }] : []),
  ];
}

// ---- the fence itself
// What each agent keeps in the home folder, and what in there another, unfenced agent would run or obey: its settings, hooks, plugins, tools and standing orders stay as they are (keep).
// prefixes: files beside it that are only read (~/.claude.json names the tools every Claude starts; Claude goes on when it cannot write it).
// own: the other way round, for a program that keeps much there and adds to it with each version: only these are written, all else is read (x/ a folder, x* all that starts so, x/*/y/ that folder in each, x that one).
// chats: the folder with one folder for each project's chats, and its name for a project. hide: what holds other projects' words. blind: a folder whose names are not listed; who knows a name (a chat its own id) gets in.
export interface Agent { dirs: string[]; prefixes: string[]; keep: string[]; own?: string[]; chats?: [string, (p: string) => string | string[]]; hide?: string[]; blind?: string[] }
export const AGENTS: Record<string, Agent> = {
  claude: { dirs: ['.claude'], prefixes: ['.claude.json'], keep: ['settings.json', 'settings.local.json', 'hooks', 'plugins', 'commands', 'agents', 'skills', 'output-styles', 'workflows', 'rules', 'keybindings.json', 'CLAUDE.md', 'local'],
    chats: ['projects', (p) => slug(p)], hide: ['history.jsonl'], blind: ['file-history', 'paste-cache', 'plans', 'todos', 'tasks', 'debug', 'session-env'] },
  codex: { dirs: ['.codex'], prefixes: [], keep: ['config.toml', 'hooks.json', 'hooks', 'AGENTS.md', 'AGENTS.override.md', 'rules', 'skills', 'prompts', 'plugins', 'agents', 'bin', '.tmp', 'vendor_imports'],
    hide: ['history.jsonl', 'session_index.jsonl', 'archived_sessions', 'memories', 'log'], blind: ['shell_snapshots'] },   // its databases, which know every chat, have a place of their own in each space
  // ~/.grok/docs/user-guide (10-hooks, 17-sessions, 18-sandbox, 26-config-reference): hooks, plugins, skills, agents, rules, workflows, memory, config.toml and trusted_folders.toml are what another Grok obeys
  grok: { dirs: ['.grok'], prefixes: [], keep: [], own: ['agent_id', '.metadata_version', '.config-init.lock', 'managed_config.lock', 'auth.json*', 'auth.refresh.lock', '.tmp*', 'version.json', 'logs/', 'crash/', 'debug/'],
    chats: ['sessions', (p) => encodeURIComponent(p).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())], hide: ['memory', 'memory-v2/workspaces'] },
  // extensions, hooks, tools, skills, commands, rules, config.yml, models.yml and mcp.json, but also its native part (natives) and the made-up copies of extensions (cache) are what another Oh My Pi runs
  omp: { dirs: ['.omp'], prefixes: [], keep: [], own: ['agent/agent.db*', 'agent/custom-session-files/', 'agent/blobs/', 'logs/', 'run/session-owners/', 'run/daemons/*/clients/'],
    chats: ['agent/sessions', (p) => ompNames(p)], hide: ['agent/history.db*'], blind: ['agent/blobs'] },
};
// What a fenced Grok reads of the owner's Grok home: settings, rules, skills, plugins and its own program. Never agent-host, sessions, memory or the sign-in (that goes by GROK_AUTH_PATH).
const GROK_LINKS = ['config.toml', 'trusted_folders.toml', 'AGENTS.md', 'rules', 'skills', 'managed-skills', 'agents', 'hooks', 'plugins', 'installed-plugins', 'marketplace-cache', 'workflows', 'personas', 'lsp.json', 'keybindings.toml', 'bin', 'runtime', 'downloads', 'bundled', 'vendor', 'docs', 'version.json', 'agent_id'];
// The owner's Grok config with the gate's proxy given to each stdio MCP server that names no environment of its own (a url server goes by Grok's own process).
export function grokConfig(text: string, proxy: string): string {
  const parts = text.split(/^(?=\[)/m), heads = parts.map((x) => /^\[([^\]\n]+)\]/.exec(x)?.[1]?.trim() ?? ''), sub = (h: string) => `[${h}.${'env'}]`;
  const vars = Object.entries({ HTTP_PROXY: proxy, HTTPS_PROXY: proxy, ALL_PROXY: proxy, http_proxy: proxy, https_proxy: proxy, all_proxy: proxy, NO_PROXY: 'localhost,127.0.0.1,::1', no_proxy: 'localhost,127.0.0.1,::1', NODE_USE_ENV_PROXY: '1' }).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join('\n');
  const add = parts.flatMap((x, i) => { const h = heads[i]!; return !/^mcp_servers\.[^.]+$/.test(h) || /^\s*(url|env)\s*=/m.test(x) || heads.includes(`${h}.env`) ? [] : [`\n${sub(h)}\n${vars}\n`]; });
  return add.length ? `${text}\n\n# the Bakery's fence: its MCP servers reach the internet through the gate\n${add.join('')}` : text;
}
const run = (file: string, args: string[], cwd?: string, timeout = 5000) => { try { return execFileSync(file, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout, maxBuffer: 1 << 28 }).trim(); } catch { return ''; } };
// Oh My Pi's model door (the owner's yes, 2026-12-23): the loopback host and port of each baseUrl in its own models.yml, addresses only, never a key.
// Open only to a fence of omp alone, never a shell or another program. To shut it again: return [] here.
export function ompDoors(file = join(homedir(), '.omp', 'agent', 'models.yml')): { at: string; port: number }[] {
  let text = ''; try { text = readFileSync(file, 'utf8'); } catch { return []; }
  return [...new Map([...text.matchAll(/^\s*baseUrl:\s*["']?(https?:\/\/[^\s"']+)/gm)].flatMap((m) => {
    try { const u = new URL(m[1]!), host = u.hostname.replace(/^\[|\]$/g, ''); const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80)); return ['127.0.0.1', 'localhost', '::1'].includes(host) ? [[port, { at: `${host}:${port}`, port }] as const] : []; } catch { return []; }
  })).values()];
}
const within = (root: string) => (d: string) => d === root || d.startsWith(root + '/');
// The ports Docker publishes on this Mac: this project's own containers', and everybody else's.
export function boxPorts(root: string, docker = run('docker', ['ps', '--format', '{{.Ports}}\t{{.Label "com.docker.compose.project.working_dir"}}\t{{.Label "bakery.project"}}'], undefined, 1000)): { ours: Set<number>; theirs: Set<number> } {
  const project = projectOf(root), mine = within(root), all = { ours: new Set<number>(), theirs: new Set<number>() };
  for (const l of docker.split('\n')) {
    const [ports = '', dir = '', own = ''] = l.split('\t'); let at = dir; try { at = dir ? real(dir) : ''; } catch { /* as typed */ }
    const to = (at && mine(at)) || (own && (own === project || own === root)) ? all.ours : all.theirs;
    for (const m of ports.matchAll(/:(\d+)(?:-(\d+))?->/g)) for (let p = Number(m[1]); p <= Number(m[2] ?? m[1]); p++) to.add(p);
  }
  return all;
}
// This Mac's ports a space may not reach: every TCP port something listens on when the chat starts, root's too (netstat sees them all), but those of a program
// whose folder is in the space (lsof: its cwd) and those Docker publishes for this project's own containers (desk/containers.ts's labels). Docker off or slow: none of its.
// What starts outside the space after the chat did is not refused until the chat starts again.
// netstat lists every connection too: with many sockets about (TIME_WAIT) its output grows past megabytes, so the buffer is big, and no list at all means null (fail closed).
export function takenPorts(root: string, boxes = boxPorts(root).ours): number[] | null {
  const byPid = new Map<string, Set<number>>(), listed = run('netstat', ['-anv', '-p', 'tcp']);
  if (!/^Active Internet connections/m.test(listed)) return null;
  for (const l of listed.split('\n')) {
    const f = l.trim().split(/\s+/); if (f[5] !== 'LISTEN') continue;
    const port = Number(/[.:](\d+)$/.exec(f[3] ?? '')?.[1]), pid = f.map((x) => /^.+:(\d+)$/.exec(x)?.[1]).filter(Boolean).at(0) ?? '0';
    if (port) (byPid.get(pid) ?? byPid.set(pid, new Set()).get(pid)!).add(port);
  }
  const ours = new Set<string>(), mine = within(root);
  // lsof exits 1 when root's processes are in the list: its output still counts
  let pid = ''; for (const l of (spawnSync('lsof', ['-a', '-d', 'cwd', '-Fpn', '-p', [...byPid.keys()].filter((x) => x !== '0').join(',')], { encoding: 'utf8', timeout: 5000 }).stdout ?? '').split('\n')) { if (l[0] === 'p') pid = l.slice(1); else if (l[0] === 'n' && mine(l.slice(1))) ours.add(pid); }
  return [...new Set([...byPid].filter(([p]) => !ours.has(p)).flatMap(([, ps]) => [...ps]))].filter((p) => !boxes.has(p)).sort((a, b) => a - b);
}
// The project a folder belongs to: a work tree's is its main repo (the folder over its .git); a bare repo is its own; no git, the folder itself. The gate's list and a chat's note both go by it.
export const projectOf = (root: string) => { const common = run('git', ['rev-parse', '--git-common-dir'], root), at = common ? real(resolve(root, common)) : ''; return at && basename(at) === '.git' ? dirname(at) : real(root); };
// The names Oh My Pi gives a folder's chats (19.8.7: its own list of them, hmt/bs): "-" and the path under the home folder with / and : as -, else "--" the whole path "--",
// and "home-" or "abs-" its last part and the SHA-256 of the path. It used "--" the whole path "--" for every folder before, and still reads that.
export function ompNames(p: string): string[] {
  const home = real(homedir()), under = p.startsWith(home + '/'), dash = (x: string) => x.replace(/[/\\:]/g, '-');
  const last = basename(p).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'project';
  return [...new Set([under ? '-' + dash(p.slice(home.length + 1)) : '', `--${dash(p.replace(/^\//, ''))}--`, `${under ? 'home' : 'abs'}-${last}-${createHash('sha256').update(p).digest('hex')}`].filter(Boolean))];
}
export function slug(p: string): string { return p.replace(/[^a-zA-Z0-9]/g, '-'); }   // the name Claude gives a folder's own chats

// The ids of Codex's chats of this space: a file says in its first line where its chat runs. That never changes, so each is looked at once.
const ranAt = new Map<string, string>();
export function codexChats(w: { cwd: string; root: string }): string[] {
  const cwd = real(w.cwd), common = run('git', ['rev-parse', '--git-common-dir'], cwd), here = [cwd, real(w.root), ...(common ? [dirname(real(resolve(cwd, common)))] : [])], dir = join(real(join(homedir(), '.codex')), 'sessions');
  let all: string[] = []; try { all = readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort(); } catch { /* no chat yet */ }
  const mine: string[] = [];
  for (const n of all) {
    const id = /rollout-[^/]*?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl[^/]*$/.exec(n)?.[1], f = join(dir, n); if (!id) continue;
    if (!ranAt.has(f)) try { const fd = openSync(f, 'r'), b = Buffer.alloc(16384); let k = 0; try { k = readSync(fd, b); } finally { closeSync(fd); } const c = /"cwd":("(?:[^"\\]|\\.)*")/.exec(b.toString('utf8', 0, k))?.[1]; if (k) ranAt.set(f, c ? real(JSON.parse(c)) : ''); } catch { /* not readable: not ours */ }
    const c = ranAt.get(f); if (c && here.some((h) => c === h || c.startsWith(h + '/'))) mine.push(id);
  }
  return mine.slice(-300);
}

export interface Fence { wrap: [string, ...string[]]; env: Record<string, string>; scratch: string; bin: string }
// agents: whose own files are open in it: one agent's, or all of them in a shell, where the owner may start any
// reads: folders inside what is shut that are read in here all the same, and never written: the skills of the owner's setup (setups.ts)
// names: Codex's folders of chats are listed; only for its own program while no agent works in it
export interface Want { cwd: string; root: string; agents?: string[]; write?: string[]; reads?: string[]; names?: boolean; engine: Engine; desk: { port: number; data: string }; gate?: Pass }
// mktemp in a fence: with no template, one in TMPDIR (the space's own), with the prefix of -t; a template given goes to Apple's as it is.
const MKTEMP = `#!/bin/sh
d=; q=; u=; t=tmp; dir=\${TMPDIR:-/tmp}; n=0; bad=
for a in "$@"; do case $a in --*) exec /usr/bin/mktemp "$@" ;; esac; done
parse() { while getopts :dqut:p: o; do case $o in d) d=-d ;; q) q=-q ;; u) u=-u ;; t) t=$OPTARG ;; p) [ -n "$OPTARG" ] && dir=$OPTARG ;; *) bad=1 ;; esac; done; shift $((OPTIND - 1)); n=$#; }
parse "$@"
if [ -n "$bad" ] || [ "$n" -gt 0 ]; then exec /usr/bin/mktemp "$@"; fi
exec /usr/bin/mktemp $d $q $u "\${dir%/}/$t.XXXXXXXXXX"
`;
// The fence's own programs. Chats of one space share the folder, and one may ask for a file in this very moment: a file is never away, and stays when it is right. A second name (a hard link) would be a way to change it.
const BIN: Record<string, string> = { mktemp: MKTEMP, heavy: HEAVY, security: SECURITY };
export function fillBin(bin: string, own: Record<string, string> = BIN): void {
  mkdirSync(bin, { mode: 0o700, recursive: true }); if (lstatSync(bin).isSymbolicLink()) throw new Error('The fence\'s own folder is a link');
  // before RULES 10 chats could write in here, and it is first on PATH: only ours stay (omp-compact.yml: compact.ts; .name.hex: one that another start puts in place now)
  for (const n of readdirSync(bin)) if (!Object.hasOwn(own, n) && n !== 'omp-compact.yml' && !/^\.(mktemp|heavy|security)\.[0-9a-f]{12}$/.test(n)) rmSync(join(bin, n), { recursive: true, force: true });
  for (const [n, text] of Object.entries(own)) {
    const f = join(bin, n), s = lstatSync(f, { throwIfNoEntry: false }); if (s?.isFile() && s.nlink === 1 && s.mode & 0o100 && readFileSync(f, 'utf8') === text) continue;
    if (s?.isDirectory()) rmSync(f, { recursive: true, force: true });
    const fresh = join(bin, `.${n}.${randomBytes(6).toString('hex')}`); writeFileSync(fresh, text, { mode: 0o755, flag: 'wx' }); renameSync(fresh, f);
  }
}
export const scratchOf = (root: string) => join(real(cacheOf('bakery-fence')), createHash('sha256').update(real(root)).digest('hex').slice(0, 10));   // a space's own folder for what is temporary
// The fence of a launch, by the wall of this machine (wall.ts)
export const fence = (w: Want): Fence => (WALL.kind === 'bwrap' ? bwrapFence(w, WALL.bin || undefined) : seatbelt(w));
function seatbelt(w: Want): Fence {
  const home = real(homedir()), cwd = real(w.cwd), root = real(w.root);
  if (wide(root)) throw new Error('This folder holds your whole home folder: a fence needs a project folder');
  if (SECRET_DIRS.some((n) => [root, cwd].includes(real(join(homedir(), n))))) throw new Error('This folder holds sign-ins: no space can be made of it');
  const common = run('git', ['rev-parse', '--git-common-dir'], cwd), git = common ? real(resolve(cwd, common)) : '';
  const scratch = scratchOf(root), tmp = join(scratch, 't'), cache = join(scratch, 'c'), codex = join(cache, 'codex'), bin = join(scratch, 'bin');
  ownDirs(scratch, [tmp, codex, bin]);
  // Apple's mktemp asks the system for this user's temp folder, which every program shares and a fence shuts, and never reads TMPDIR: one in front of it on PATH does.
  // heavy: one test run or build at a time (heavy.ts). security: the agent program's own sign-in (keychain.ts).
  fillBin(bin);
  const at = (names: string[]) => names.map((n) => real(join(home, n)));
  const mine = Object.entries(AGENTS).filter(([k]) => (w.agents ? w.agents.includes(k) : k !== 'omp' || existsSync(join(home, '.omp')))), others = Object.entries(AGENTS).filter((x) => !mine.some(([k]) => k === x[0])), state = mine.flatMap(([, s]) => (s.own ? [] : at(s.dirs)));
  const kept = mine.flatMap(([, s]) => at(s.dirs).flatMap((d) => s.keep.map((k) => join(d, k))));
  // Grok's background service holds every project's sessions and its remote-control key in ~/.grok/agent-host, and one an unfenced Grok started would run a fenced chat's
  // commands outside: so a fenced Grok has a home of its own space, with its service in it, and only links to what it reads of the owner's (read-only in here); its sign-in is named by path.
  const grok = join(cache, 'grok'), hasGrok = mine.some(([k]) => k === 'grok') && existsSync(join(home, '.grok'));
  if (hasGrok) {
    ownDirs(scratch, [grok]);
    for (const n of GROK_LINKS) { const from = join(home, '.grok', n), to = join(grok, n); if (n !== 'config.toml' && existsSync(from) && !existsSync(to)) symlinkSync(from, to); }
    // Grok starts its stdio MCP servers (the brain) with the login shell's environment, not its own, and [shell_environment_policy] does not reach them, so the gate's
    // proxy would not either. Its config is the owner's with the proxy given to each such server, written at each start and read-only in here.
    const conf = join(grok, 'config.toml'), theirs = (() => { try { return readFileSync(join(home, '.grok', 'config.toml'), 'utf8'); } catch { return ''; } })();
    rmSync(conf, { force: true }); writeFileSync(conf, grokConfig(theirs, w.gate?.proxy ?? ''), { mode: 0o600, flag: 'wx' });   // wx: never through a link
  }
  const plans = plansFor(home, scratch, w.agents);
  // Oh My Pi takes settings out of its database when it has no config.yml, and that database holds its sign-in, so it is written in here: an empty config.yml ends that
  if (mine.some(([k]) => k === 'omp')) { const f = join(home, '.omp/agent/config.yml'); if (!existsSync(f)) { mkdirSync(dirname(f), { recursive: true, mode: 0o700 }); writeFileSync(f, '', { flag: 'a', mode: 0o600 }); } }
  const roots = [...new Set([root, cwd, ...(git ? [git] : []), tmp, cache, ...state, ...(w.write ?? []).map(real)])];
  // What git keeps of the work trees of others. Their folders are shut in here, so git takes them for deleted, and its own clean-up (git worktree prune) would throw these away.
  const strangers = git && existsSync(join(git, 'worktrees')) ? readdirSync(join(git, 'worktrees')).map((n) => join(git, 'worktrees', n)).filter((d) => { try { const t = real(readFileSync(join(d, 'gitdir'), 'utf8').trim()); return !roots.some((r) => t.startsWith(r + '/')); } catch { return false; } }) : [];
  // /Library/Tailscale: its own command goes to other machines by itself, with the pass that lies there. /Volumes: every disk that is plugged in or mounted; a space on one, and a folder there that the owner gave it, stay open (given)
  const shut = [dirname(scratch), ...at(SECRET_DIRS), ...accountDirs(w.engine.home), real(w.engine.home), real(w.desk.data), dirname(real(w.desk.data)), join(home, 'Library/LaunchAgents'),
    ...(w.engine.socket ? [real(dirname(w.engine.socket))] : []), '/Library/Tailscale', '/Volumes', ...others.flatMap(([, s]) => at(s.dirs))], given = (w.write ?? []).map(real).filter((p) => p.startsWith('/Volumes/'));

  // One -D for each path; the text of the profile only ever names the parameter.
  const params: string[] = [], P = (v: string) => { const k = 'P' + params.length; params.push(`${k}=${v}`); return `(param "${k}")`; };
  const sub = (p: string) => `(subpath ${P(p)})`, pre = (p: string) => `(prefix ${P(p)})`, lit = (p: string) => `(literal ${P(p)})`;
  const above = (p: string) => { const l: string[] = []; for (let d = dirname(p); d !== '/'; d = dirname(d)) l.push(d); return l; };
  const ports = [...new Set([w.engine.port, 6767, w.desk.port, ...(w.gate?.port === w.desk.port + 1 ? [] : [w.desk.port + 1]), DESK_PORT, PHONE_PORT])], models = ompDoors().map((d) => d.port), doors = w.agents?.length === 1 && w.agents[0] === 'omp' ? models : [], boxes = boxPorts(root);
  const taken = takenPorts(root, boxes.ours)?.concat(models).filter((p) => p !== w.gate?.port && !doors.includes(p));   // the model's port also while nothing listens there yet
  const inside = [scratch, ...new Set([root, cwd, ...(git ? [git] : []), ...given])].filter((r) => r === scratch || shut.some((s) => r === s || r.startsWith(s + '/')));   // a work tree that lies in the engine's own folder: that folder stays shut, the tree is open
  const chain = [...new Set([root, cwd, ...above(cwd).filter((d) => d.startsWith(root + '/'))])];   // from the space's top to where the chat works
  const here = [...new Set([cwd, w.cwd, root, w.root, ...(git ? [dirname(git)] : [])])];
  const some = (d: string, n: string): string => (n.includes('/*/') ? `(require-all ${sub(join(d, n.split('/*/')[0]!))} (regex #"/${n.replace(/\/\*\/(.*)\/$/, '/[^/]+(/$1(/.*)?)?$')}"))` : n.endsWith('*') ? pre(join(d, n.slice(0, -1))) : n.endsWith('/') ? sub(join(d, n.slice(0, -1))) : lit(join(d, n)));
  const own = (k: string, s: Agent, d: string): string[] => {
    const [chats, name] = s.chats ?? [], all = chats ? join(d, chats) : '';
    return [   // Grok looks for its chat in the list of all folders, so it sees their names
      ...(s.own ? [`(allow file-write* ${s.own.map((n) => some(d, n)).join(' ')})`, `(allow file-write-create ${[d, all, ...s.own.flatMap((n) => n.split('/*/')[0]!.replace(/\/$/, '').split('/').map((_, i, l) => l.slice(0, i + (n.includes('/*/') ? 1 : 0)).join('/')).filter(Boolean)).map((n) => join(d, n))].filter(Boolean).map(lit).join(' ')})`] : []),
      ...(all ? [`(deny file-read* file-write* (require-all ${sub(all)} (require-not ${lit(all)})))`, ...(k === 'grok' ? [] : [`(deny file-read-data ${lit(all)})`]), `(allow file-read* file-write* ${[...new Set(here.flatMap((p) => [name!(p)].flat()))].map((n) => sub(join(all, n))).join(' ')})`] : []),
      // Codex's lie by day: no folder of them is listed, and a name has a random id in it. A chat from before the fence is made known to this space's databases once, with the folders listed (names; index.server.ts)
      ...(k === 'codex' ? [`(deny file-read* file-write* (require-all ${sub(d)} (regex #"/[.]codex/[^/]*[.]sqlite[^/]*$")))`, ...(w.names ? [] : [`(deny file-read-data (require-all ${sub(join(d, 'sessions'))} (vnode-type DIRECTORY)))`])] : []),
      ...(s.hide?.length ? [`(deny file-read* file-write* ${s.hide.map((n) => (n.endsWith('*') ? some(d, n) : sub(join(d, n)))).join(' ')})`] : []),
      ...(s.blind?.length ? [`(deny file-read-data ${s.blind.map((n) => lit(join(d, n))).join(' ')})`] : []),
    ];
  };
  const profile = ['(version 1)', '(allow default)', '(deny file-write*)',
    `(allow file-write* ${roots.map(sub).join(' ')}`,
    '  (literal "/dev/null") (literal "/dev/zero") (literal "/dev/tty") (literal "/dev/ptmx") (literal "/dev/dtracehelper") (regex #"^/dev/ttys[0-9]+$"))',
    `(deny file-read* file-write* ${[...new Set(shut)].map(sub).join(' ')} ${others.flatMap(([, s]) => s.prefixes).map((p) => pre(join(home, p))).join(' ')})`,
    ...(inside.length ? [`(allow file-read* file-write* ${inside.map(sub).join(' ')})`, `(allow file-read-metadata ${[...new Set(inside.flatMap(above))].map(lit).join(' ')})`] : []),
    // the guard stands before each agent program, so it is read in here too; and a program may ask where it stands
    `(allow file-read* ${lit(join(real(w.engine.home), 'bakery-fence/guard.sh'))})`, `(allow file-read-metadata ${[real(w.engine.home), ...above(join(real(w.engine.home), 'bakery-fence/guard.sh'))].map(lit).join(' ')})`,
    ...(w.reads?.length ? [`(allow file-read* ${w.reads.map(real).map(sub).join(' ')})`, `(allow file-read-metadata ${[...new Set(w.reads.map(real).flatMap(above))].map(lit).join(' ')})`, `(deny file-write* ${w.reads.map(real).map(sub).join(' ')})`] : []),
    // what the owner's own git runs later: hooks and config, of the repo, its submodules and work trees, and of any repo made in the space
    `(deny file-write* (require-all ${sub(root)} (regex #"/\\.git/(hooks(/|$)|config)")))`,
    ...(git ? [`(deny file-write* ${sub(join(git, 'hooks'))} ${pre(join(git, 'config'))} ${lit(join(cwd, '.git'))} ${lit(git)} ${lit(join(git, 'commondir'))}`,
      `  (require-all ${sub(join(git, 'modules'))} (regex #"/modules/.*/(hooks(/|$)|config[^/]*$)"))`,
      `  (require-all ${sub(join(git, 'worktrees'))} (regex #"/worktrees/[^/]+/config[^/]*$")))`,
      `(deny file-write-data file-write-unlink (require-all ${sub(join(git, 'worktrees'))} (regex #"/worktrees(/[^/]+(/(commondir|paseo(/.*)?))?)?$")))`,
      ...(strangers.length ? [`(deny file-write* ${strangers.map(sub).join(' ')})`] : [])] : []),   // of one made after this start only what the engine keeps there, two lines up
    // no other .git where the chat works: one that points to a folder made in here brings a config of its own, and git outside runs what that names
    `(deny file-write* ${chain.map((d) => lit(join(d, '.git'))).join(' ')})`,
    // the folders the next chat, or this file, goes by keep their names: a link in the place of one would lead what starts outside the fence to where it points
    `(deny file-write-unlink file-write-create ${[...new Set([...chain, ...above(root), ...above(scratch), scratch, tmp, cache, codex, grok, bin, ...plans.dirs])].map(lit).join(' ')})`,
    // what every chat of this space runs first: read only, and no second name for a file of it
    `(deny file-write* file-link ${sub(bin)})`,
    ...(kept.length ? [`(deny file-write* ${kept.map(sub).join(' ')})`] : []),
    // Claude Code writes its sign-in there as plain text when the keychain does not take it. Where the file is there already it is the real store (a Mac with no keychain to ask), and stays as it is.
    ...mine.filter(([k]) => CAN && k === 'claude').flatMap(([, s]) => at(s.dirs)).map((d) => join(d, '.credentials.json')).filter((f) => !existsSync(f)).map((f) => `(deny file-write-create ${lit(f)})`),
    // each agent's own files: what it may write where all else is only read, and the chats of this space, not those of others
    ...mine.flatMap(([k, s]) => at(s.dirs).flatMap((d) => own(k, s, d))),
    // All IP egress is denied (including mDNSResponder). Only this launch's
    // proxy may be reached; no fenced process may bind a proxy port.
    // This Mac's ports, as the old Bakery left them, but for the doors, this launch's own gate port and what others listen on (takenPorts). Past this Mac only the gate.
    // Seatbelt's "localhost" is also this Mac's own LAN and tailnet addresses, so those reach only this space's own servers too. UDP and DNS stay shut. Rules in this order: the later one wins.
    // Never a bare "(deny network-outbound)" or "(deny network-bind)" first: after one, a later deny of a single port is let through for some port numbers (3000, 52446…), tried one by one.
    '(deny network-outbound (remote ip))', '(deny network-outbound (remote unix-socket))',
    // Another project's container listens on every address, and this Mac lets a second program take 127.0.0.1 of the same port: it would get what is meant for the container.
    `(deny network-bind ${[...new Set([...ports, ...(w.gate ? [w.gate.port] : []), ...boxes.theirs])].map((p) => `(local ip "*:${p}")`).join(' ')})`,
    // No list of what listens (netstat failed): no port of this Mac but the gate.
    ...(taken ? ['(allow network-outbound (remote tcp "localhost:*"))', `(deny network-outbound ${[...new Set([...ports, 22, ...taken])].map((p) => `(remote tcp "localhost:${p}")`).join(' ')})`] : []),
    ...(w.gate && !ports.includes(w.gate.port) ? [`(allow network-outbound (remote tcp "localhost:${w.gate.port}"))`] : []),
    `(allow network-outbound ${[...new Set([root, cwd, tmp, cache])].map(sub).join(' ')})`,
    '(deny mach-lookup (global-name "com.apple.mDNSResponder"))',
    // The keychains: Apple's tool, and the services a copy of it, git-credential-osxkeychain or any program with Apple's framework would ask. trustd, which looks at a server's certificate, stays open.
    '(deny process-exec (literal "/usr/bin/security"))',
    '(deny mach-lookup (global-name "com.apple.SecurityServer") (global-name-prefix "com.apple.securityd") (global-name "com.apple.security.octagon") (global-name "com.apple.security.kcsharing") (global-name "com.apple.security.KeychainStasher") (global-name "com.apple.security.cloudkeychainproxy3"))',
    '(deny process-exec (literal "/usr/libexec/path_helper"))',   // a login shell would put /usr/bin before the fence's own bin (mktemp) again
    `(deny file-write* ${lit(join(grok, 'config.toml'))})`,   // the fenced Grok's own config: written here at each start, never from inside, by whichever agent
    // the folders of plans.ts: each is its own program's alone; of the owner's that one reads only what is linked there
    ...(plans.reads.length ? [`(allow file-read* ${plans.reads.map(sub).join(' ')})`, `(allow file-read-metadata ${[...new Set(plans.reads.flatMap(above))].map(lit).join(' ')})`] : []),
    ...(plans.shut.length ? [`(deny file-read* file-write* network-outbound ${plans.shut.map(sub).join(' ')})`] : []),
    // no program outside does something for one inside: signals (one opens the engine's debugger), Apple events, starting an app or a job
    // or settings of any app of this user, some of which name what to run (defaults write: a service writes them for whoever asks)
    '(deny signal)', '(allow signal (target same-sandbox))', '(deny user-preference-write)', '(deny job-creation)', '(deny appleevent-send)', '(deny lsopen)',
    '(deny mach-lookup (global-name "com.apple.coreservices.launchservicesd") (global-name "com.apple.coreservices.appleevents") (global-name-prefix "com.apple.cfprefsd."))',   // the last: with no service to ask, a program reads its settings itself, and writing them is a file like any other
  ].join('\n');
  return {
    scratch, bin,
    wrap: ['/usr/bin/sandbox-exec', '-p', profile, ...params.flatMap((p) => ['-D', p]), '--'],
    env: { BAKERY_FENCE: 'fenced', PATH: [bin, ...(process.env.PATH ?? '/usr/bin:/bin:/usr/sbin:/sbin').split(':').filter((d) => d && d !== bin)].join(':'), TMPDIR: tmp + '/', CLAUDE_CODE_TMPDIR: tmp, npm_config_cache: join(cache, 'npm'), npm_config_userconfig: join(cache, 'npmrc'), BUN_INSTALL_CACHE_DIR: join(cache, 'bun'), XDG_CACHE_HOME: cache, PI_NATIVES_DIR: join(cache, 'omp'), CODEX_SQLITE_HOME: codex, PIP_CACHE_DIR: join(cache, 'pip'), GOCACHE: join(cache, 'go'), GOMODCACHE: join(cache, 'gomod'), CARGO_HOME: join(cache, 'cargo'),
      // Oh My Pi's daemon (its MCP host and the cache of every project's tool lists) is shared in ~/.omp/run: a fenced one keeps its own in the space's cache
      ...(mine.some(([k]) => k === 'omp') ? { OMP_DAEMON_DIR: join(cache, 'omp-run') } : {}),
      ...(hasGrok ? { GROK_HOME: grok, GROK_AUTH_PATH: join(home, '.grok', 'auth.json'), CURSOR_SANDBOX_POLICY_DIR: join(grok, 'sandbox-policies') } : {}),
      ...plans.env,
      HTTP_PROXY: w.gate?.proxy ?? '', HTTPS_PROXY: w.gate?.proxy ?? '', http_proxy: w.gate?.proxy ?? '', https_proxy: w.gate?.proxy ?? '', ALL_PROXY: w.gate?.proxy ?? '', all_proxy: w.gate?.proxy ?? '', NO_PROXY: 'localhost,127.0.0.1,::1', no_proxy: 'localhost,127.0.0.1,::1', NODE_USE_ENV_PROXY: '1' },
  };
}

// ---- a shell of the desk's own (node/host.ts starts a file as the shell): a small launcher with the whole fence in it, in the engine's folder, where nothing fenced can write or read it
const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
const LAUNCHERS = join('bakery-fence', 'shells');
export const fencedShell = (file: string): boolean => file.includes(`/${LAUNCHERS}/`);
export function launcher(home: string, root: string, f: Fence): string {
  const dir = join(home, LAUNCHERS), file = join(dir, `${basename(f.scratch)}.sh`);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(file + '.new', `#!/bin/sh\n# ${root.replace(/[\u0000-\u001f]/g, ' ')}\n${Object.entries(f.env).map(([k, v]) => `export ${k}=${quote(v)}\n`).join('')}exec ${f.wrap.map(quote).join(' ')} "\${SHELL:-/bin/zsh}" -l\n`, { mode: 0o700 });
  chmodSync(file + '.new', 0o700); renameSync(file + '.new', file);
  return file;
}
