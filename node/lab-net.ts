// The closed network of a lab and the containers on it, through the docker command of this machine, whatever engine is behind it.
// The network is internal, and its gateway is isolated: internal alone still lets a container talk to what listens on its host, and the host to the container (Docker's docs, "Gateway modes").
// Engine 28 brought `isolated`; an older one is refused. No port is ever published, no folder of this machine is ever mounted, and Paseo never knows of a target: its services can get a public address.
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { LabTarget, PracticeAccount, TargetState, Try } from '../client/lab-types.ts';
import { command, dockerEnv } from './docker.ts';   // whose engine: this user's own, never the current context's

export const TOOLS = 'node:24-alpine';   // what the tests run in
const PROBE = readFileSync(join(import.meta.dirname, 'lab-probe.mjs'), 'utf8');
const lastLine = (s: string) => s.trim().split('\n').filter((l) => l.trim()).pop()?.trim() ?? '';
const said = (err: string) => lastLine(err.split('\n').filter((l) => !/^(See 'docker|Run 'docker|WARNING: |exit status \d)/i.test(l)).join('\n')).replace(/^(docker: )?Error response from daemon: /, '').slice(0, 300);

export async function docker(args: string[], o: { wait?: number; input?: string } = {}): Promise<string> {
  const env = await dockerEnv();
  return new Promise((done, fail) => {
    const p = execFile(command(), args, { env, timeout: o.wait ?? 30000, maxBuffer: 8e6 }, (e, out, err) => {
      if (!e) done(out);
      else fail(new Error((e as NodeJS.ErrnoException).code === 'ENOENT' ? 'Docker is not installed' : e.killed ? 'Docker did not answer' : said(err) || 'Docker did not do it'));
    });
    p.stdin?.on('error', () => { /* it ended before it read */ }); p.stdin?.end(o.input ?? '');
  });
}
// A long one, line by line: getting an image, building a folder.
export async function dockerLines(args: string[], line: (l: string) => void, wait: number): Promise<void> {
  const env = await dockerEnv({ DOCKER_BUILDKIT: '0' });
  return new Promise((done, fail) => {
    const p = spawn(command(), args, { env, stdio: ['ignore', 'pipe', 'pipe'] }), t = setTimeout(() => p.kill(), wait); let err = '';
    const read = (keep: boolean) => (c: Buffer) => { const s = c.toString(); if (keep) err = (err + s).slice(-4000); const l = lastLine(s.replace(/\r/g, '\n')); if (l) line(l.slice(0, 200)); };
    p.stdout.on('data', read(false)); p.stderr.on('data', read(true));
    p.on('error', (e: NodeJS.ErrnoException) => { clearTimeout(t); fail(new Error(e.code === 'ENOENT' ? 'Docker is not installed' : e.message)); });
    p.on('close', (code) => { clearTimeout(t); if (code === 0) done(); else fail(new Error(said(err) || 'It did not work')); });
  });
}
const json = async (args: string[]): Promise<any> => JSON.parse(await docker(args));
const none = <T>(v: T) => (): T => v;

export async function engine(): Promise<{ ok: boolean; why: string; name: string; tools: boolean }> {
  try {
    const v = await json(['version', '--format', '{{json .Server}}']), major = Number(String(v?.Version ?? '').split('.')[0]);
    if (!(major >= 28)) return { ok: false, why: `Docker ${v?.Version ?? ''} is too old, 28 is needed`, name: '', tools: false };
    return { ok: true, why: '', name: `Docker ${v.Version}`, tools: !!await imageId(TOOLS) };
  } catch (e) { const m = (e as Error).message; return { ok: false, why: /cannot connect|failed to connect|no such file|connection refused/i.test(m) ? 'Docker is not running' : /permission denied/i.test(m) ? 'Docker belongs to another account' : m, name: '', tools: false }; }
}
export const imageId = (ref: string): Promise<string> => docker(['image', 'inspect', '--format', '{{.Id}}', ref]).then((s) => s.trim(), none(''));
export const digestOf = (ref: string): Promise<string> => json(['image', 'inspect', '--format', '{{json .RepoDigests}}', ref]).then((l) => l?.[0] ?? '', none(''));

export const netOf = (lab: string) => `bakery-lab-${lab}`;
export const boxOf = (lab: string, target: string) => `bakery-lab-${lab}-${target}`;
const own = (lab: string, target = '') => ['--label', `bakery.lab=${lab}`, ...(target ? ['--label', `bakery.target=${target}`] : [])];

// Whether what the engine says of a network is the fence: anything else is refused, whoever made it.
export function fenced(n: any): string {
  if (n?.Internal !== true) return 'The network is not internal';
  if (n.Options?.['com.docker.network.bridge.gateway_mode_ipv4'] !== 'isolated') return 'The network reaches its machine';
  if (n.EnableIPv6) return 'The network has IPv6';
  return '';
}
export const closedNet = (name: string, labels: string[]): string[] => ['network', 'create', '--driver', 'bridge', '--internal', '--ipv6=false', '-o', 'com.docker.network.bridge.gateway_mode_ipv4=isolated', ...labels, name];
export async function net(lab: string): Promise<any> {
  const name = netOf(lab), look = () => json(['network', 'inspect', '--format', '{{json .}}', name]);
  let n = await look().catch(none(null));
  if (!n) { await docker(closedNet(name, own(lab))); n = await look(); }
  const bad = fenced(n); if (bad) throw new Error(bad);
  return n;
}
// Limits for whatever runs in a lab. No extra rights, and none it could take.
const LOCK = ['--security-opt', 'no-new-privileges', '--cap-drop', 'NET_RAW', '--cap-drop', 'MKNOD', '--pull', 'never', '--restart', 'no', '--log-opt', 'max-size=5m'];
export async function service(lab: string, target: string, o: { name: string; alias: string; port: number; copy: string; env?: Record<string, string>; args?: string[]; primary?: boolean }): Promise<void> {
  await net(lab);
  await docker(['run', '-d', '--name', boxOf(lab, o.name), '--network', netOf(lab), '--network-alias', o.alias, '--hostname', o.alias,
    ...own(lab, o.primary ? target : ''), '--label', `bakery.practice=${target}`, '--label', `bakery.port=${o.port}`, '--label', `bakery.alias=${o.alias}`, ...LOCK,
    '--memory', '1g', '--cpus', '1', '--pids-limit', '512', ...Object.entries(o.env ?? {}).flatMap(([k, v]) => ['-e', `${k}=${v}`]), o.copy, ...(o.args ?? [])], { wait: 60000 });
}
export async function up(lab: string, t: LabTarget): Promise<void> {
  await net(lab); await down(lab, t.name);
  await docker(['run', '-d', '--name', boxOf(lab, t.name), '--network', netOf(lab), '--network-alias', t.name, '--hostname', t.name, ...own(lab, t.name), ...LOCK, '--memory', '1g', '--cpus', '1', '--pids-limit', '512', t.copy], { wait: 60000 });
}
// Gone with everything it wrote: the next start is a new one from the same copy.
export async function down(lab: string, target: string): Promise<void> {
  const parts = (await docker(['ps', '-aq', '--filter', `label=bakery.lab=${lab}`, '--filter', `label=bakery.practice=${target}`])).split(/\s+/).filter(Boolean);
  if (parts.length) await docker(['rm', '-f', '-v', ...parts], { wait: 60000 });
  else await docker(['rm', '-f', '-v', boxOf(lab, target)], { wait: 60000 }).catch((e: Error) => { if (!/no such container/i.test(e.message)) throw e; });
}
// Every container of a lab; and with its network, when nobody else is on that.
export async function halt(lab: string): Promise<void> {
  const l = (await docker(['ps', '-aq', '--filter', `label=bakery.lab=${lab}`])).split(/\s+/).filter(Boolean);
  if (l.length) await docker(['rm', '-f', '-v', ...l], { wait: 60000 });
}
export async function clear(lab: string): Promise<void> {
  await halt(lab);
  await docker(['network', 'rm', netOf(lab)]).catch((e: Error) => { if (!/not found|no such network/i.test(e.message)) throw e; });
}
export async function boxes(lab: string): Promise<Record<string, { state: TargetState; image: string; code: number; id: string }>> {
  const l = (await docker(['ps', '-aq', '--no-trunc', '--filter', `label=bakery.lab=${lab}`, '--filter', 'label=bakery.target'])).split(/\s+/).filter(Boolean);
  if (!l.length) return {};
  return Object.fromEntries((await json(['inspect', ...l]) as any[]).map((c) => [c.Config.Labels['bakery.target'], { state: c.State.Running ? 'running' : 'stopped', image: c.Image, code: c.State.ExitCode, id: c.Id }]));
}
export const lastWords = (lab: string, target: string): Promise<string> => dockerEnv().then((env) => new Promise((done) => execFile(command(), ['logs', '--tail', '20', boxOf(lab, target)], { env, timeout: 10000 }, (_, out, err) => done(lastLine(`${out}\n${err}`).slice(0, 200)))), none(''));

export type Ask = { host: string; port: number } | { dns: string } | { route: true };
export async function reachFrom(network: string, lab: string, asks: Ask[], until = 0): Promise<{ got: string; open: boolean }[]> {
  const out = await docker(['run', '-i', '--rm', '--network', network, ...own(lab), ...LOCK, '--cap-drop', 'ALL', '--read-only', '--user', '65534', '--memory', '128m', '--pids-limit', '64',
    '-e', `LAB_TRIES=${JSON.stringify(asks)}`, ...(until ? ['-e', `LAB_UNTIL=${until}`] : []), TOOLS, 'node', '--input-type=module', '-'], { wait: until + 40000, input: PROBE });
  const l = out.trim().split('\n').map((x) => JSON.parse(x));
  if (l.length !== asks.length) throw new Error('The test did not finish');
  return l;
}
export const answers = async (lab: string, t: LabTarget): Promise<boolean> => (await reachFrom(netOf(lab), lab, [{ host: t.name, port: t.port }], 45000))[0]!.got === 'answered';

const router = (): Promise<string> => new Promise((done) => {
  const [cmd, args]: [string, string[]] = process.platform === 'darwin' ? ['/sbin/route', ['-n', 'get', 'default']] : ['ip', ['route', 'show', 'default']];
  execFile(cmd, args, { timeout: 3000 }, (_, out) => done(/(?:gateway:|via)\s+([\d.]+)/.exec(String(out))?.[1] ?? ''));
});
export interface Way { what: string; at: string; want: Try['want']; ask: Ask }
const shut = (what: string, host: string, port: number): Way[] => (host ? [{ what, at: `${host}:${port}`, want: 'shut', ask: { host, port } }] : []);
const v4 = (x: any): any => x?.IPAM?.Config?.find((c: any) => /^\d+\./.test(c.Subnet ?? '')), gate = (x: any): string => v4(x)?.Gateway ?? '';
const first = (x: any): string => { const s: string = v4(x)?.Subnet ?? ''; return s ? s.split('/')[0]!.replace(/\d+$/, (d) => String(Number(d) + 1)) : ''; };
// Every way out this machine has, none of which may answer from inside network `n` (what the engine says of it). One list, for a practice lab and for an outside run. port: the desk's own.
export async function waysOut(n: any, port: number): Promise<Way[]> {
  const outer = await json(['network', 'inspect', '--format', '{{json .}}', 'bridge']).catch(none(null));
  const mine = [...new Set(Object.values(networkInterfaces()).flatMap((l) => l ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address))].slice(0, 6), home = await router();
  // Isolated: the machine has no address on the network, and Docker gives the one it would have had to the first container. Then it is that container that answers there, not the machine.
  const held = Object.values(n?.Containers ?? {}).map((c: any) => String(c.IPv4Address ?? '').split('/')[0]), host = gate(n) || (held.includes(first(n)) ? '' : first(n));
  return [
    { what: 'Way out', at: 'default route', want: 'shut', ask: { route: true } },
    ...shut('Docker host', host, port), ...shut('Docker host', gate(outer), port), ...shut('Docker host', 'host.docker.internal', port),
    ...mine.flatMap((a) => shut('This machine', a, port)), ...shut('Home network', home, 80),
    ...shut('Internet', '1.1.1.1', 443), ...shut('Internet', '2606:4700:4700::1111', 443), ...shut('Cloud keys', '169.254.169.254', 80),
    { what: 'Names', at: 'example.com', want: 'shut', ask: { dns: 'example.com' } },
  ];
}
// The practice targets that run on this machine now, whoever's lab they are in, by address. The name of a lab is not told: it may be another project's.
export async function otherLabs(): Promise<Way[]> {
  const l = (await docker(['ps', '-q', '--filter', 'label=bakery.target'])).split(/\s+/).filter(Boolean).slice(0, 4);
  if (!l.length) return [];
  return (await json(['inspect', ...l]) as any[]).flatMap((c) => shut('Other lab', (Object.values(c.NetworkSettings?.Networks ?? {}) as any[]).map((x) => x.IPAddress).find(Boolean) ?? '', Number(Object.keys(c.Config?.ExposedPorts ?? {})[0]?.split('/')[0]) || 80));
}
export interface Fence { tries: Try[]; network: any; at: string }
// Every way out and in that this machine has, tried from inside the lab and from beside it. `network`: another one than the lab's own, only for the check that shows the test can fail.
export async function fenceTest(lab: string, targets: LabTarget[], port: number, network = netOf(lab)): Promise<Fence> {
  const at = new Date().toISOString(), n = network === netOf(lab) ? await net(lab) : await json(['network', 'inspect', '--format', '{{json .}}', network]);
  // Check dependencies as well as the one target row shown in the pane.
  const parts = (await docker(['ps', '-q', '--filter', `label=bakery.lab=${lab}`, '--filter', 'label=bakery.practice'])).split(/\s+/).filter(Boolean);
  const dependencies: any[] = parts.length ? (await json(['inspect', ...parts])).filter((c: any) => !c.Config.Labels['bakery.target']) : [];
  const primary: any[] = targets.length ? await json(['inspect', ...targets.map((t) => boxOf(lab, t.name))]) : [];
  const all = [...targets, ...dependencies.map((c) => ({ name: String(c.Config.Labels['bakery.alias']), port: Number(c.Config.Labels['bakery.port']), copy: c.Image }))];
  const now = [...primary, ...dependencies];
  const ip = (c: any): string => c?.NetworkSettings?.Networks?.[network]?.IPAddress ?? '';
  const inside: Way[] = [...all.map((t): Way => ({ what: t.name, at: `${t.name}:${t.port}`, want: 'open', ask: { host: t.name, port: t.port } })), ...await waysOut(n, port)];
  const got = await reachFrom(network, lab, inside.map((r) => r.ask));
  const tries = inside.map((r, i): Try => ({ what: r.what, at: r.at, want: r.want, got: got[i]!.got, ok: r.want === 'open' ? got[i]!.got === 'answered' : !got[i]!.open }));
  // from beside it: another container of this machine, by address
  const into = all.flatMap((t, i) => (ip(now[i]) ? [{ t, host: ip(now[i]) }] : []));
  if (into.length) { const r = await reachFrom('bridge', lab, into.map((x) => ({ host: x.host, port: x.t.port }))); into.forEach((x, i) => tries.push({ what: `Into ${x.t.name}`, at: `${x.host}:${x.t.port}`, want: 'shut', got: r[i]!.got, ok: !r[i]!.open })); }
  // and what the engine itself says: no port of a target is published, and nobody else sits on the network
  for (const [i, t] of all.entries()) { const open = Object.values(now[i]?.NetworkSettings?.Ports ?? {}).some((x: any) => x?.length), nets = Object.keys(now[i]?.NetworkSettings?.Networks ?? {}); tries.push({ what: `Ports of ${t.name}`, at: 'published', want: 'shut', got: open ? 'published' : nets.length > 1 ? `also on ${nets.find((x) => x !== network)}` : 'none', ok: !open && nets.length === 1 && nets[0] === network }); }
  const names = Object.values(n.Containers ?? {}).map((c: any) => String(c.Name)), guest = names.find((x) => !x.startsWith(`bakery-lab-${lab}-`));
  tries.push({ what: 'Docker host', at: 'address on the network', want: 'shut', got: gate(n) || 'none', ok: !gate(n) });
  tries.push({ what: 'Guests', at: 'on the network', want: 'shut', got: guest ?? 'none', ok: !guest });
  return { tries, network: { name: n.Name, id: n.Id, internal: n.Internal, options: n.Options, ipv6: n.EnableIPv6, subnet: n.IPAM?.Config }, at };
}
export const hasDockerfile = (dir: string): boolean => existsSync(join(dir, 'Dockerfile'));

// A command the owner named, or a finding's steps, run inside the fence: on the lab's own network, no way out, no mount, no published port, every right dropped.
// It reaches the targets by their names and does what it will with them; this captures all it printed, how it ended and how long it took. The fence is tested first, by the caller.
export interface Ran { out: string; err: string; exit: number; ms: number; cut: boolean; over: boolean }
const CAP = 1 << 20;   // a run that prints more than this is cut, and said to be
// Stop the named container and see that it is gone. Killing only the docker command leaves it running.
async function ended(name: string): Promise<void> {
  const missing = (e: unknown) => /no such (container|object)/i.test(e instanceof Error ? e.message : '');
  await docker(['rm', '-f', name], { wait: 20000 }).catch((e: unknown) => { if (!missing(e)) throw e; });
  try { await docker(['inspect', '--format', '{{.Id}}', name], { wait: 10000 }); }
  catch (e) { if (missing(e)) return; throw e instanceof Error ? e : new Error('Docker did not do it'); }
  throw new Error(`${name} is still there`);
}
async function runBox(lab: string, image: string, argv: string[], o: { input?: string; wait: number; line?: (l: string) => void; accounts?: PracticeAccount[] }): Promise<Ran> {
  const env = await dockerEnv();   // this user's own engine, named on the call: node/docker.ts
  // Forward only the practice accounts into the disposable step. The script and its kept recipe remain unchanged.
  delete env.LAB_ACCOUNTS;
  if (o.accounts) env.LAB_ACCOUNTS = JSON.stringify(o.accounts);
  const safe = (s: string) => (o.accounts ?? []).reduce((text, a) => a.password ? text.replaceAll(a.password, '[practice password]') : text, s);
  const name = boxOf(lab, 'step');
  await ended(name);   // a leftover from a run that was killed, or nothing
  return new Promise((done, fail) => {
    const started = Date.now();
    const p = spawn(command(), ['run', '-i', '--rm', '--name', name, '--network', netOf(lab), ...own(lab), ...LOCK, '--cap-drop', 'ALL', '--memory', '512m', '--cpus', '1', '--pids-limit', '256', ...(o.accounts ? ['-e', 'LAB_ACCOUNTS'] : []), image, ...argv], { env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '', cut = false, over = false, settled = false, stopping: Promise<void> | null = null, timer: ReturnType<typeof setTimeout> | undefined;
    const failOnce = (e: Error) => { if (settled) return; settled = true; clearTimeout(timer); fail(e); };
    const finish = (code: number | null) => {
      const go = () => { if (settled) return; settled = true; clearTimeout(timer); done({ out: safe(out).slice(0, CAP), err: safe(err).slice(0, CAP), exit: code ?? -1, ms: Date.now() - started, cut: !over && cut, over }); };
      if (stopping) void stopping.then(go, failOnce); else go();
    };
    const stop = () => {
      if (over) return;
      over = true;
      stopping = ended(name).then(() => { try { p.kill('SIGKILL'); } catch { /* the client is already gone */ } }, (e: Error) => { try { p.kill('SIGKILL'); } catch { /* the client is already gone */ } failOnce(e); });
    };
    timer = setTimeout(stop, o.wait);
    // Account values can span output chunks, so only redact and return complete captured text for these runs.
    p.stdout.on('data', (c: Buffer) => { if (out.length < CAP) out += c; else cut = true; if (o.line && !o.accounts) { const l = lastLine(c.toString()); if (l) o.line(l.slice(0, 200)); } });
    p.stderr.on('data', (c: Buffer) => { if (err.length < CAP) err += c; else cut = true; });
    p.on('error', (e: NodeJS.ErrnoException) => failOnce(new Error(e.code === 'ENOENT' ? 'Docker is not installed' : e.message)));
    p.on('close', (code) => finish(code));
    p.stdin.on('error', () => { /* it ended before it read */ }); p.stdin.end(o.input ?? '');
  });
}
// The any-command adapter: whatever the owner typed, run by a shell in the fence. Three minutes, then the container is ended.
export const execCmd = (lab: string, image: string, cmd: string, line: (l: string) => void, wait = 180000, accounts?: PracticeAccount[]): Promise<Ran> => runBox(lab, image, ['sh', '-c', cmd], { wait, line, accounts });
// A finding's steps: a node module or a shell script, fed on stdin, so the exact text is what ran.
export const runScript = (lab: string, lang: 'bash' | 'node', poc: string, line: (l: string) => void, wait = 180000, accounts?: PracticeAccount[]): Promise<Ran> => runBox(lab, TOOLS, lang === 'node' ? ['node', '--input-type=module', '-'] : ['sh', '-s'], { input: poc, wait, line, accounts });
