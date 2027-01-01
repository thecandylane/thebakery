// Test machines: a throwaway computer beside a chat. A clone of a clean one that is made once and never started, with none of the owner's files, keys or sign-ins. The owner opens one from the + of a space, a chat with bakery_test (testtool.ts).
// This engine alone runs limactl, by lists of words it makes itself. A chat or a page gives a kind from KINDS and nothing else that gets near a command line.
// What is inside is a stranger's: it is root there, so no rule in the machine counts. All its network is dialled on this Mac by `limactl hostagent` (Lima's user-mode network; QEMU is its child), so that stands behind Seatbelt (seat): it may reach one port,
// the machine's own gate (testgate.ts), and its own ssh port. Lima's name server and the house's are switched off; the proxy's address is the one thing the machine is told.
// Lima's folder here is not the owner's ~/.lima: a key of its own, no settings of the owner's (_config/default.yaml, override.yaml), no names that could meet, and no fenced chat can read it.
// A machine lives while its chat or its space does, and this engine: its gate is in here. It ends at once with the archive of its chat, else by the sweep of made.ts, and a small watcher (WATCH) ends it when this engine was killed.
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, release } from 'node:os';
import { join } from 'node:path';
import { real } from './fence.ts';
import { testGate, type TestGate, type Ways } from './testgate.ts';

const MIN = 60_000, NAME = /^t-[0-9a-f]{8}$/, USER = 'tester', HOST = '192.168.5.2', MOST = 2;   // HOST: what Lima's network calls this Mac from inside
interface KindOf { label: string; from: string; args: string[]; memory: number; disk: number; ram: number; room: number; get: string; boot: number }   // memory and disk in GiB, of the machine; ram and room in GB: what must be free here before one starts
export const macosOf = (darwin: string): number => { const n = Number(darwin.split('.')[0]); return n < 27 ? n + 1 : n; };   // Darwin 25 is macOS 26, Darwin 27 is macOS 27
export const KINDS = {
  linux: { label: 'Linux', from: 'template:ubuntu-24.04', args: [], memory: 2, disk: 20, ram: 4, room: 10, get: '600 MB', boot: 10 * MIN },
  'linux-x64': { label: 'Linux x64', from: 'template:ubuntu-24.04', args: ['--arch=x86_64', '--vm-type=qemu'], memory: 2, disk: 20, ram: 4, room: 10, get: '600 MB', boot: 40 * MIN },
  macos: { label: 'macOS', from: `template:macos-${macosOf(release())}`, args: [], memory: 4, disk: 60, ram: 8, room: 80, get: '27 GB', boot: 40 * MIN },   // the same as here: a Mac does not run one that is newer
} satisfies Record<string, KindOf>;
export type Kind = keyof typeof KINDS;
export const isKind = (v: unknown): v is Kind => typeof v === 'string' && Object.hasOwn(KINDS, v);

// how: only for a check, which has no Lima, no Seatbelt inside its own and no public address
export interface How { limactl?: string; seat?: string; ssh?: string; qemu?: string; free?: () => Promise<{ ram: number; room: number }>; ways?: Ways; arm?: boolean }
type Fenced = (cwd: string) => Promise<{ wrap: string[]; env: Record<string, string | undefined> } | null>;
let home = '', how: How = {}, fenced: Fenced = async () => null;
export function bindTests(at: string, f: Fenced = fenced, h: How = {}): void { home = at; fenced = f; how = h; }
export const spaceFence = (cwd: string) => fenced(cwd);

const DIRS = ['/opt/homebrew/bin', '/usr/local/bin'], PATH = [...DIRS, '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':');
const found = (n: string) => DIRS.map((d) => join(d, n)).find((f) => existsSync(f)) ?? '';
const limactl = () => how.limactl ?? found('limactl'), limaHome = () => join(real(home), 'bakery-test'), own = (id = '') => join(real(home), 'bakery-fence', 'test', id), cleanOf = (k: Kind) => `clean-${k}`;
// Never the engine's own surroundings: no token, no proxy and no PASEO_AGENT_ID goes along.
const env = () => ({ PATH, HOME: homedir(), LIMA_HOME: limaHome(), LC_ALL: 'C', TMPDIR: process.env.TMPDIR ?? '/tmp' });

export interface Test { id: string; kind: Kind; root: string; chat: string; ready: boolean; up: Promise<void>; fresh?: true }
interface Live extends Test { gate?: TestGate; port: number; kids: Set<ChildProcess>; over?: Promise<void>; why?: string }
const live = new Map<string, Live>();
const made = new Map<Kind, Promise<void>>();   // clean ones that are being made now

// ---- commands
// One whole command; its error is the last thing it said. m: the machine it is for. It ends with that one, and none starts for one that is over.
function run(cmd: string, args: string[], o: { ms: number; m?: Live; input?: string }): Promise<string> {
  const kids = o.m?.kids;
  return new Promise((done, fail) => {
    if (o.m?.over) { fail(new Error(ENDED)); return; }
    const c = spawn(cmd, args, { cwd: '/', env: env(), detached: !!o.m, stdio: [o.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] }); let out = '', err = '';
    kids?.add(c); const t = setTimeout(() => { err += '\nit took too long'; c.kill('SIGKILL'); }, o.ms);
    c.stdout!.on('data', (d) => { out = (out + d).slice(-100_000); }); c.stderr!.on('data', (d) => { err = (err + d).slice(-20_000); });
    c.stdin?.on('error', () => { /* it went first */ }); if (o.input !== undefined) c.stdin!.end(o.input);
    c.on('error', (e) => { clearTimeout(t); kids?.delete(c); fail(e); });
    // 'exit' and not 'close': the hostagent goes on, and may hold what limactl was given
    c.on('exit', (code) => { clearTimeout(t); kids?.delete(c); if (code === 0) done(out); else fail(new Error(said(err) || `limactl ended with ${code}`)); });
  });
}
const said = (err: string) => { const l = err.trim().split('\n').filter((x) => !/level=(info|debug)/.test(x)).at(-1) ?? '', m = /msg="((?:[^"\\]|\\.)*)"/.exec(l)?.[1] ?? l; return m.replace(/\\(.)/g, '$1').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 200); };
const lima = (args: string[], ms: number, m?: Live) => run(limactl(), ['--tty=false', ...args], { ms, m });
// Ends what runs for a machine, with all that it started, and waits until it is gone: a copy that is still being written would bring back the folder that is taken away next.
const kill = (c: ChildProcess) => { try { process.kill(-c.pid!, 'SIGKILL'); return true; } catch { return false; } };   // its whole group; false when nothing of it is left
const stop = (m: Live) => Promise.all([...m.kids].filter((c) => c.pid).map(async (c) => {
  const over = c.exitCode !== null || c.signalCode !== null ? null : new Promise((done) => c.once('exit', done)); if (!kill(c)) c.kill('SIGKILL'); await over;
  for (let i = 0; i < 40 && kill(c); i++) await new Promise((r) => setTimeout(r, 25));   // one that was just being forked is missed by the first
}));

// ---- the fence around one machine
// limactl start, and all it starts, goes behind this. Seatbelt's "localhost" is every address of this Mac, so a port is allowed and not an address; only the gate listens on its port.
// A bare deny comes first only where no single port is denied after it (fence.ts says why). The names of the house's network lie in resolv.conf, and Lima's network would hand them on. No file of the owner's is read or written: QEMU has let guests out before.
export const PROFILE = ['(version 1)', '(allow default)',
  '(deny network-outbound (remote ip))', '(deny network-outbound (remote unix-socket))', '(deny network-bind)',
  '(allow network-outbound (remote tcp (param "GATE")))', '(allow network-outbound (remote tcp (param "SSH")))', '(allow network-bind (local tcp (param "SSH")))',   // after "(deny network-bind (local ip))" this let only about one port in three through (macOS 27.3); after the bare one, every port of 40
  '(allow network-outbound network-bind (subpath (param "DIR")))',
  '(deny mach-lookup (global-name "com.apple.mDNSResponder"))',
  '(deny file-read-data (literal "/private/etc/resolv.conf") (literal "/private/var/run/resolv.conf"))',
  '(deny file-read-data file-write* (subpath (param "HOME")) (subpath (param "ENGINE")))',
  '(allow file-read-data (subpath (param "LIMA")))', '(allow file-read-data file-write* (subpath (param "DIR")))',   // file-read-data by its name: an allow of file-read* does not lift a deny of file-read-data, wherever it stands
  '(deny process-exec (literal "/usr/bin/security"))', '(deny appleevent-send)', '(deny lsopen)'].join('\n');
const KEYS = '\n(deny mach-lookup (global-name "com.apple.SecurityServer") (global-name-prefix "com.apple.securityd"))';   // not for macOS, which keeps the identity of its machine there
// Seatbelt takes no param inside "remote tcp", so the two ports are written in: both are numbers of our own.
export const seat = (kind: Kind, dir: string, gate: number, ssh: number): string[] => [how.seat ?? '/usr/bin/sandbox-exec', '-p', (PROFILE + (kind === 'macos' ? '' : KEYS)).replaceAll('(param "GATE")', `"localhost:${Math.trunc(gate)}"`).replaceAll('(param "SSH")', `"localhost:${Math.trunc(ssh)}"`),
  ...Object.entries({ DIR: dir, LIMA: limaHome(), HOME: real(homedir()), ENGINE: real(home) }).flatMap(([k, v]) => ['-D', `${k}=${v}`])];

const freePort = () => new Promise<number>((done, fail) => { const s = createServer(); s.on('error', fail); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });

// ---- into the machine
// ssh by its own words and no settings file: no escape character, nothing forwarded, no shared line, no command of this Mac. tty: for the tab.
const sshTo = (m: Live, tty: boolean) => ['-F', '/dev/null', tty ? '-tt' : '-T', '-e', 'none', '-a', '-x', '-i', join(limaHome(), '_config/user'), '-p', String(m.port),
  ...['IdentitiesOnly=yes', 'BatchMode=yes', 'PreferredAuthentications=publickey', 'ForwardAgent=no', 'ForwardX11=no', 'ClearAllForwardings=yes', 'PermitLocalCommand=no', 'ControlMaster=no', 'ControlPath=none', 'UpdateHostKeys=no', 'StrictHostKeyChecking=no', 'UserKnownHostsFile=/dev/null', 'GlobalKnownHostsFile=/dev/null', 'LogLevel=ERROR', 'ConnectTimeout=20', 'ServerAliveInterval=30', 'ServerAliveCountMax=10'].flatMap((o) => ['-o', o]),
  `${USER}@127.0.0.1`];
const sshBin = () => how.ssh ?? '/usr/bin/ssh';
const q = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
const proxyOf = (m: Live) => `http://t:${m.gate!.token}@${HOST}:${m.gate!.port}`;
const vars = (m: Live) => { const p = proxyOf(m), no = 'localhost,127.0.0.1,::1'; return { http_proxy: p, https_proxy: p, all_proxy: p, HTTP_PROXY: p, HTTPS_PROXY: p, ALL_PROXY: p, no_proxy: no, NO_PROXY: no, NODE_USE_ENV_PROXY: '1' }; };
// The proxy's address has its password in it, so it stands in a file in there and never among the words of a command here, which any chat can list.
const TOLD = '. "$HOME/.test-proxy";', TELL = 'umask 077; cat > "$HOME/.test-proxy"', words = (m: Live) => Object.entries(vars(m)).map(([k, v]) => `export ${k}=${q(v)}\n`).join('');
// What a Linux machine is told besides: the proxy for every program and for sudo, its own name, and a name server that answers "nobody" at once instead of after a long wait.
const SETUP = (m: Live) => `set -e
grep -q "$(hostname)" /etc/hosts || echo "127.0.1.1 $(hostname)" >> /etc/hosts
rm -f /etc/resolv.conf; echo 'nameserver 127.0.0.1' > /etc/resolv.conf
cat >> /etc/environment <<'END'
${Object.entries(vars(m)).map(([k, v]) => `${k}="${v}"`).join('\n')}
END
echo 'Acquire::http::Proxy "${proxyOf(m)}"; Acquire::https::Proxy "${proxyOf(m)}";' > /etc/apt/apt.conf.d/95proxy
echo 'Defaults env_keep += "${Object.keys(vars(m)).join(' ')}"' > /etc/sudoers.d/proxy; chmod 440 /etc/sudoers.d/proxy
`;
// A command in the machine, as a child whose output the caller reads. line: shell text that runs there and only there.
export function inside(id: string, line: string, stdin: 'ignore' | 'pipe' = 'ignore'): ChildProcess {
  const m = live.get(id); if (!m?.ready) throw new Error(ENDED);
  const c = spawn(sshBin(), [...sshTo(m, false), `${TOLD} ${line}`], { cwd: '/', env: env(), stdio: [stdin, 'pipe', 'pipe'] }); m.kids.add(c); c.on('exit', () => m.kids.delete(c)); c.on('error', () => m.kids.delete(c)); return c;
}
export const quoted = q;
const ENDED = 'The test machine ended';

// What a tab runs (host-link.ts here, a terminal of that engine on another machine): it waits for the machine, then becomes ssh. So the end of that shell is the end of the tab, and it is never a shell of this Mac. What it is called with is not read.
const TAB = (dir: string, m: Live) => `#!/bin/sh
d=${q(dir)}; last=
while IFS= read -r l 2>/dev/null < "$d/say"; do
  case $l in
    ready) exec /usr/bin/env -i "TERM=\${TERM:-xterm-256color}" LANG=en_US.UTF-8 HOME=/var/empty PATH=/usr/bin:/bin ${[sshBin(), ...sshTo(m, true), `${TOLD} exec "$SHELL" -l`].map(q).join(' ')} ;;
    no*) printf '%s\\n' "\${l#no }"; exit 1 ;;
    "$last") ;;
    *) printf '%s\\n' "$l"; last=$l ;;
  esac
  sleep 1
done
echo ${q(ENDED)}; exit 1
`;
const put = (file: string, text: string, mode = 0o600) => { writeFileSync(file + '.new', text, { mode }); renameSync(file + '.new', file); };
const say = (m: Live, text: string) => { if (existsSync(own(m.id))) put(join(own(m.id), 'say'), text.replace(/\s+/g, ' ') + '\n'); };
// Ends the machine when this engine is gone without a word. In a session of its own, so what ends the engine's does not end it.
const WATCH = 'while kill -0 "$1" 2>/dev/null && [ -d "$2" ]; do sleep 3; done; [ -d "$2" ] || exit 0; i=0; while [ -d "$3/$4" ] && [ $i -lt 20 ]; do "$5" --tty=false delete --force "$4"; i=$((i+1)); [ -d "$3/$4" ] && sleep 3; done; rm -rf "$3/$4" "$2"';
const watch = (m: Live) => spawn('/bin/sh', ['-c', WATCH, 'test-machine', String(process.pid), own(m.id), limaHome(), m.id, limactl()], { cwd: '/', env: env(), detached: true, stdio: 'ignore' }).on('error', () => { /* then the next start of the engine finds it */ }).unref();

// ---- may one start here
async function free(): Promise<{ ram: number; room: number }> {
  if (how.free) return how.free();
  const t = await run('/usr/bin/memory_pressure', ['-Q'], { ms: 10_000 }).catch(() => ''), all = Number(/has (\d+)/.exec(t)?.[1]) || 0, part = Number(/free percentage: (\d+)/.exec(t)?.[1]) || 0, d = statfsSync(home);
  return { ram: all * part / 100 / 1e9, room: d.bavail * d.bsize / 1e9 };
}
// What is missing for that kind on this machine, in the words of its row; '' for nothing. Where the free memory cannot be read nothing starts.
function missing(k: Kind, now: { ram: number; room: number }): string {
  if (process.platform !== 'darwin') return 'Only on a Mac'; if (!limactl()) return 'Needs Lima';
  if (k === 'macos' && !(how.arm ?? process.arch === 'arm64')) return 'Needs an Apple chip'; if (k === 'linux-x64' && !(how.qemu ?? found('qemu-system-x86_64'))) return 'Needs QEMU';
  const { room, ram } = KINDS[k]; if (now.room < (k === 'macos' && isClean(k) ? 20 : room)) return `Needs ${room} GB of free disk`; return now.ram < ram ? `Needs ${ram} GB of free memory` : '';
}
const isClean = (k: Kind) => existsSync(join(own(), `${cleanOf(k)}.ok`)) && existsSync(join(limaHome(), cleanOf(k), 'lima.yaml'));
export interface TestRow { kind: Kind; label: string; note: string; off: boolean }
export interface Tests { rows: TestRow[]; open: { id: string; label: string; ready: boolean }[] }
export async function testsOf(at: string): Promise<Tests> {
  const root = real(at), here = [...live.values()].filter((m) => m.root === root && !m.over); gone(here);
  const now = await free().catch(() => ({ ram: 0, room: 0 })), full = live.size >= MOST ? 'Two run already' : '';
  return { open: [...live.values()].filter((m) => m.root === root && !m.over).map((m) => ({ id: m.id, label: KINDS[m.kind].label, ready: m.ready })),
    rows: (Object.keys(KINDS) as Kind[]).map((kind) => { const why = missing(kind, now) || full; return { kind, label: KINDS[kind].label, note: why || (isClean(kind) ? (kind === 'linux-x64' ? 'Slow' : '') : `${kind === 'linux-x64' ? 'Slow, first ' : 'First '}${KINDS[kind].get}`), off: !!why }; }) };
}

// ---- its life
// The clean one of a kind, made once: downloaded and set up, never started. Half a one, from a run that was killed, is made anew.
function clean(k: Kind): Promise<void> {
  if (isClean(k)) return Promise.resolve();
  const had = made.get(k); if (had) return had;
  const it = KINDS[k] as KindOf, name = cleanOf(k), mac = k === 'macos', p = (async () => {
    await drop(name); const t0 = Date.now();
    const set = [`.user.name="${USER}"`, '.user.comment="Tester"', ...(mac ? [] : ['.user.uid=1000', `.user.home="/home/${USER}"`]), '.timezone="UTC"', '.propagateProxyEnv=false', '.hostResolver.enabled=false', `.dns=["${HOST}"]`, '.ssh.loadDotSSHPubKeys=false', '.ssh.forwardAgent=false'].join(' | ');   // else the Mac's account name, its time zone and the house's name servers go in
    await lima(['create', `--name=${name}`, '--cpus=4', `--memory=${it.memory}`, `--disk=${it.disk}`, '--plain', '--mount-none', '--containerd=none', ...it.args, '--set', set, it.from], 3 * 60 * MIN);
    if (mac) dropInstallers(join(homedir(), 'Library/Caches/lima/download/by-url-sha256'), t0);
    await lima(['network', 'list'], MIN);   // it writes _config/networks.yaml where there is none, which a start behind the fence may not
    put(join(own(), `${name}.ok`), '');
  })().finally(() => made.delete(k));
  made.set(k, p); return p;
}
// What a Mac is installed from is of no use once the clean one is there, and it is 27 GB. Only what this run fetched: an older one may be the owner's own.
export function dropInstallers(cache: string, since: number): void {
  for (const n of existsSync(cache) ? readdirSync(cache) : []) try { const d = join(cache, n); if (readFileSync(join(d, 'url'), 'utf8').trim().endsWith('.ipsw') && statSync(join(d, 'data')).birthtimeMs >= since) rmSync(d, { recursive: true, force: true }); } catch { /* another program is at it, or it is half there: it stays */ }
}
async function drop(name: string): Promise<void> {
  const dir = join(limaHome(), name); if (!existsSync(dir)) return;
  await lima(['delete', '--force', name], 2 * MIN).catch(() => { /* half a copy has no lima.yaml: then only its folder is there */ }); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
// Opens one, or throws with the reason. It is there at once and ready after a while (up). fresh: for one try, and nobody else's.
export async function openTest(o: { root: string; kind: Kind; chat?: string; fresh?: true }): Promise<Test> {
  const root = real(o.root); if (!home || !existsSync(root)) throw new Error('No such space');
  gone([...live.values()]);
  if ([...live.values()].some((m) => m.root === root)) throw new Error('This space has a test machine already'); if (live.size >= MOST) throw new Error('Two test machines run already');
  const m: Live = { id: `t-${randomBytes(4).toString('hex')}`, kind: o.kind, root, chat: o.chat ?? '', ready: false, port: 0, kids: new Set(), up: Promise.resolve(), ...(o.fresh ? { fresh: true as const } : {}) };
  live.set(m.id, m);   // before anything is waited for: two at once do not both pass
  try {
    const why = missing(o.kind, await free()); if (why) throw new Error(why);
    m.port = await freePort(); m.gate = await testGate(how.ways);
    mkdirSync(own(m.id), { recursive: true, mode: 0o700 }); mkdirSync(limaHome(), { recursive: true, mode: 0o700 });
    put(join(own(m.id), 'tab'), TAB(own(m.id), m), 0o700); say(m, 'Starting');
  } catch (e) { live.delete(m.id); m.gate?.close(); rmSync(own(m.id), { recursive: true, force: true }); throw e; }
  m.up = begin(m).catch(async (e: Error) => { const why = m.over ? ENDED : `It did not start: ${e.message}`; m.why = why; say(m, `no ${why}`); void endTest(m.id, true); throw new Error(why); });
  m.up.catch(() => { /* whoever waits hears it; the tab reads it */ });
  return m;
}
const left = (m: Live) => { if (m.over) throw new Error(ENDED); };
async function begin(m: Live): Promise<void> {
  const it = KINDS[m.kind] as KindOf, dir = join(limaHome(), m.id), slow = m.kind === 'linux-x64' ? 'Starting. It is slow' : 'Starting';
  watch(m);
  if (!isClean(m.kind)) { say(m, `First time: downloading ${it.get}`); await clean(m.kind); } left(m);
  const why = missing(m.kind, await free()); if (why) throw new Error(why);   // the download took a while
  say(m, slow);
  await lima(['clone', `--ssh-port=${m.port}`, cleanOf(m.kind), m.id], 10 * MIN, m); left(m);
  const [cmd, ...rest] = seat(m.kind, dir, m.gate!.port, m.port);
  await run(cmd!, [...rest, limactl(), '--tty=false', 'start', `--timeout=${it.boot / MIN}m`, m.id], { ms: it.boot + MIN, m }); left(m);
  await run(sshBin(), [...sshTo(m, false), TELL], { ms: 5 * MIN, m, input: words(m) });
  if (m.kind !== 'macos') await run(sshBin(), [...sshTo(m, false), 'sudo sh'], { ms: 5 * MIN, m, input: SETUP(m) }); left(m);
  m.ready = true; say(m, 'ready');
}
// Whether its hostagent still runs. One that shut itself down is over, as is one whose folder went.
const runs = (m: Live) => { if (!m.ready) return true; try { process.kill(Number(readFileSync(join(limaHome(), m.id, 'ha.pid'), 'utf8').trim()) || -1, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
const gone = (l: Live[]) => { for (const m of l) if (!runs(m)) void endTest(m.id); };
// late: it says why it did not start, for a tab that is still open, and its note goes a little later.
export function endTest(id: string, late = false): Promise<void> {
  const m = live.get(id); if (!m) return Promise.resolve();
  return m.over ??= (async () => {
    m.ready = false; if (!late) say(m, `no ${ENDED}`); m.gate?.close(); await stop(m);
    await drop(m.id).catch((e) => console.error('test machine:', (e as Error).message)); live.delete(id);
    setTimeout(() => rmSync(own(id), { recursive: true, force: true }), late ? 30_000 : 1500).unref();
  })();
}
export const portsOf = (id: string) => { const m = live.get(id); return { gate: m?.gate?.port ?? 0, ssh: m?.port ?? 0 }; };   // only for the trial
export const testIn = (at: string): Test | undefined => { const root = real(at); gone([...live.values()]); return [...live.values()].find((m) => m.root === root && !m.over); };
export const endTestsOf = (chat: string): void => { for (const m of live.values()) if (chat && m.chat === chat) void endTest(m.id); };
export const closeTests = (): Promise<unknown> => Promise.all([...live.keys()].map((id) => endTest(id)));
export const testsByChats = (): { id: string; chat: string }[] => [...live.values()].filter((m) => m.chat && !m.fresh && !m.over).map((m) => ({ id: m.id, chat: m.chat }));
// A terminal of this name is the tab of that machine (index.server.ts); another desk gives it (desk/far-term.ts).
export const TEST_TAB = /^Test machine (t-[0-9a-f]{8})$/;
// The file a tab of that space runs.
export function tabOf(id: string, at: string): string { const m = live.get(id); if (!m || m.root !== real(at) || m.fresh || (m.over && !m.why)) throw new Error(ENDED); return join(own(id), 'tab'); }
// The sweep of made.ts: those whose chat is over or whose space is gone, and what an engine before this one left here. The clean ones stay. Gives the names that went.
export async function sweepTests(at: string, over: (chat: string) => boolean): Promise<{ name: string; chat: string }[]> {
  if (at !== home) return []; const out: { name: string; chat: string }[] = [];
  for (const m of [...live.values()]) if (!m.over && (!runs(m) || !existsSync(m.root) || (m.chat && over(m.chat)))) { await endTest(m.id); out.push({ name: m.id, chat: m.chat }); }
  const names = (d: string) => { try { return readdirSync(d).filter((n) => NAME.test(n) && !live.has(n)); } catch { return []; } };
  for (const n of names(limaHome())) { await drop(n); if (!existsSync(join(limaHome(), n))) out.push({ name: n, chat: '' }); }
  for (const n of names(own())) if (!existsSync(join(limaHome(), n))) rmSync(own(n), { recursive: true, force: true });
  return out;
}
