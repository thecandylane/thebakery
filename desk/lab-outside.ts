// An outside run: the owner's proof, then one command on a closed network whose only other member is the door. The door has a second network, made for that run, with nobody else on it: its way out.
// A practice lab never gets the door. Nothing here is sent anywhere.
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { Scope } from '../client/lab-types.ts';
import { gap, today } from '../node/lab-scope.ts';
import { command, dockerEnv } from '../node/docker.ts';
import { closedNet, fenced, imageId, otherLabs, reachFrom, TOOLS, waysOut } from '../node/lab-net.ts';
import type { Ask, Way } from '../node/lab-net.ts';
import { beating, openDoor } from '../node/lab-out.ts';

export const outNet = (id: string) => `bakery-out-${id}`;
export const outWay = (id: string) => `bakery-out-${id}-way`;
export const outBox = (id: string) => `bakery-out-${id}-run`;
export const outDoor = (id: string) => `bakery-out-${id}-door`;
const DOORFILE = `FROM ${TOOLS}\nRUN apk add --no-cache tzdata\nCOPY lab-door.ts /door.ts\nENTRYPOINT ["node", "/door.ts"]\n`;
export const doorTag = (source: string): string => `bakery-door-${createHash('sha256').update(source).update(DOORFILE).digest('hex').slice(0, 12)}`;
export const BUSY = 'An outside run is going on already. One at a time on this Mac';

export function limitMs(min: number): number {
  if (min !== 15 && min !== 60 && min !== 120) throw new Error('A run is 15 min, 1 h or 2 h');
  return min * 60 * 1000;
}
export function stray(names: string[], id: string): string {
  const ok = new Set([outDoor(id), outBox(id)]);
  const bad = names.find((n) => n && !ok.has(n));
  return bad ? `${bad} is on the outside network` : '';
}
export function outsideFiles(cmd: string, scope: Scope, r: { out: string; err: string; door: string; why?: string; cut?: boolean }): Record<string, string> {
  const nl = (s: string) => (s.endsWith('\n') ? s : `${s}\n`), note = [r.why, r.cut ? 'The output was cut at 1 MB.' : ''].filter(Boolean).join('\n');
  return { 'command.txt': nl(cmd), 'scope.json': `${JSON.stringify(scope, null, 1)}\n`, 'out.txt': r.out || '(nothing was printed)\n', 'err.txt': r.err, 'door.jsonl': nl(r.door), ...(note ? { 'note.txt': nl(note) } : {}) };
}

export function refuseStart(o: { fenced: boolean; scope: Scope; day: string; quiet: boolean; asking: boolean; proved: boolean }): string {
  if (!o.fenced) return 'Only a fenced space can start an outside run';
  const g = gap(o.scope, o.day);
  if (g) return g;
  if (o.asking) return 'A proof is already being asked';
  if (o.quiet) return 'Not you. Ask again in 30 s';
  if (!o.proved) return 'The owner has not proved it';
  return '';
}
export function refusals(log: string): string {
  return log.split('\n').filter((l) => l.includes('"t":"refuse"')).slice(-4).map((l) => { try { const j = JSON.parse(l); return `${j.host} ${j.why}`; } catch { return ''; } }).filter(Boolean).join('\n');
}

export function boxArgs(id: string, image: string, cmd: string): string[] {
  const proxy = 'http://door:8080';
  return ['run', '-i', '--rm', '--name', outBox(id), '--network', outNet(id),
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--memory', '512m', '--cpus', '1', '--pids-limit', '256',
    '--read-only', '--user', '65534', '--restart', 'no', '--pull', 'never',
    '-e', `HTTP_PROXY=${proxy}`, '-e', `HTTPS_PROXY=${proxy}`, '-e', `http_proxy=${proxy}`, '-e', `https_proxy=${proxy}`,
    image, 'sh', '-c', cmd];
}

// A hole is anything but the door that answered, or the door that did not.
export function holes(tries: { what: string; open: boolean; got: string }[]): string {
  const door = tries.find((t) => t.what === 'door');
  if (!door?.open) return 'The door did not answer from inside the run';
  const open = tries.find((t) => t.what !== 'door' && t.open);
  return open ? `${open.what} is open: ${open.got}` : '';
}

// The door, then every way a practice lab's fence test tries (one list: node/lab-net.ts), the tailnet, and a practice lab that runs now. n: the run's network as the engine tells it. way: the door's way out, whose machine's side must not answer either.
export async function probeAsks(n: unknown, port: number, way?: any): Promise<Way[]> {
  return [
    { what: 'door', at: 'door:8080', want: 'open', ask: { host: 'door', port: 8080 } },
    ...await waysOut(n, port),
    ...[...(way?.IPAM?.Config ?? []).map((c: any) => String(c.Gateway ?? '')), ...Object.values(way?.Containers ?? {}).map((c: any) => String(c.IPv4Address ?? '').split('/')[0]!)].filter((a) => /^\d+\./.test(a)).map((host): Way => ({ what: 'The door\'s way out', at: `${host}:8080`, want: 'shut', ask: { host, port: 8080 } })),
    { what: 'Tailnet', at: '100.64.0.1:22', want: 'shut', ask: { host: '100.64.0.1', port: 22 } },
    ...await otherLabs(),
  ];
}

const sh = (args: string[], wait = 60000): Promise<string> => dockerEnv().then((env) => new Promise((done, fail) => {
  const p = spawn(command(), args, { env });
  let out = '', err = '';
  const t = setTimeout(() => { p.kill(); fail(new Error('Docker did not answer')); }, wait);
  p.stdout.on('data', (c) => { out += c; });
  p.stderr.on('data', (c) => { err += c; });
  p.on('error', (e) => { clearTimeout(t); fail(e); });
  p.on('close', (c) => { clearTimeout(t); if (c) fail(new Error(err.trim() || 'Docker did not do it')); else done(out); });
}));

export async function gone(name: string): Promise<void> {
  const s = await sh(['ps', '-aq', '--filter', `name=^${name}$`]).catch(() => '');
  if (s.trim()) throw new Error(`${name} is still there`);
}

// A process of its own that takes the run away when this one stops writing the beat. It ends when the run was seen gone: left alone it would take the next run of the same lab.
export async function watchBeat(file: string, names: string[], nets: string[]): Promise<() => void> {
  const env = await dockerEnv();   // the engine the run is on, not whatever the context says
  const child = spawn(process.execPath, ['-e', `
    const { readFileSync } = require('node:fs');
    const { spawn } = require('node:child_process');
    const file = process.env.BEAT, names = process.env.NAMES.split(',').filter(Boolean), nets = process.env.NETS.split(','), bin = process.env.BIN;
    const run = (args) => new Promise((done) => { const p = spawn(bin, args, { stdio: 'ignore' }); p.on('close', () => done()); p.on('error', () => done()); });
    let last = '', seen = Date.now();
    const arm = setInterval(() => {
      let now = '';
      try { now = readFileSync(file, 'utf8'); } catch { now = ''; }
      if (now && now !== last) { last = now; seen = Date.now(); return; }
      if (Date.now() - seen < 4000) return;
      clearInterval(arm);
      const tidy = (n) => run(names.length ? ['rm', '-f', ...names] : ['version']).then(() => run(['network', 'rm', ...nets])).then(() => { if (n) setTimeout(() => tidy(n - 1), 1000); });
      tidy(8);
    }, 400);
  `], { detached: true, stdio: 'ignore', env: { ...env, BEAT: file, NAMES: names.join(','), NETS: nets.join(','), BIN: command() } });
  child.unref();
  return () => { child.kill(); };
}

// Named by what is in it, so one that is here is the right one: then nothing is built and no network is needed.
export async function buildDoor(source: string): Promise<string> {
  const image = doorTag(source); if (await imageId(image)) return image;
  const dir = mkdtempSync(join(tmpdir(), 'bakery-door-'));
  try {
    writeFileSync(join(dir, 'lab-door.ts'), source);
    writeFileSync(join(dir, 'Dockerfile'), DOORFILE);
    await sh(['build', '-t', image, dir], 180000);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  return image;
}

export interface Ran { out: string; err: string; exit: number; ms: number; over?: boolean; cut?: boolean }
export interface OutIo {
  sh(args: string[], wait?: number): Promise<string>;
  ways(n: unknown, port: number, way?: unknown): Promise<Way[]>;
  reach(network: string, label: string, asks: Ask[]): Promise<{ got: string; open: boolean }[]>;
  open(scope: Scope, day: string, o: { name: string; image: string; front: string; dns?: string; nets?: string[]; practice?: boolean }): Promise<{ name: string; beat: string; stop(): Promise<void>; logs(): Promise<string>; drop(): void }>;
  run(id: string, image: string, cmd: string, wait: number, line: (l: string) => void): Promise<Ran>;
  watch(file: string, names: string[], nets: string[]): Promise<() => void>;
  follow(name: string, text: (t: string) => void, closed: () => void): () => void;
  beating(name: string): boolean;
  now(): number;
}
// why: what ended it, when the command did not end by itself. left: what could not be taken away.
export interface OutEnd extends Ran { door: string; why: string; left: string }
export interface OutRun { stop(why?: string): Promise<void>; done: Promise<OutEnd> }

const CAP = 1 << 20;
export function runOutside(id: string, image: string, cmd: string, wait: number, line: (l: string) => void): Promise<Ran> {
  return dockerEnv().then((env) => new Promise((done, fail) => {
    const started = Date.now(), name = outBox(id);
    const p = spawn(command(), boxArgs(id, image, cmd), { env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '', over = false, cut = false, settled = false;
    const end = (code: number | null) => { if (settled) return; settled = true; clearTimeout(timer); done({ out: out.slice(0, CAP), err: err.slice(0, CAP), exit: code ?? -1, ms: Date.now() - started, over, cut }); };
    const stop = () => { if (over) return; over = true; spawn(command(), ['rm', '-f', name], { env, stdio: 'ignore' }).on('error', () => { /* the caller looks whether it is gone */ }); };
    const timer = setTimeout(stop, wait);
    p.stdout.on('data', (c: Buffer) => { if (out.length < CAP) out += c; else cut = true; const l = c.toString().trim().split('\n').pop(); if (l) line(l.slice(0, 200)); });
    p.stderr.on('data', (c: Buffer) => { if (err.length < CAP) err += c; else cut = true; });
    p.on('error', (e) => { if (!settled) { settled = true; clearTimeout(timer); fail(e); } });
    p.on('close', (code) => end(code));
    p.stdin.on('error', () => { /* it ended before it read */ }); p.stdin.end();
  }));
}
// What the door writes, as it writes it. closed: the door is gone, or Docker let go of it.
function followDoor(name: string, text: (t: string) => void, closed: () => void): () => void {
  let p: ReturnType<typeof spawn> | null = null, off = false;
  dockerEnv().then((env) => {
    if (off) return;
    p = spawn(command(), ['logs', '-f', name], { env, stdio: ['ignore', 'pipe', 'ignore'] });
    p.stdout!.on('data', (c: Buffer) => text(c.toString()));
    let told = false; const end = () => { if (!told && !off) { told = true; closed(); } };
    p.on('error', end); p.on('close', end);
  }, () => { if (!off) closed(); });
  return () => { off = true; p?.kill(); };
}

const realIo = (): OutIo => ({ sh, ways: probeAsks, reach: reachFrom, open: openDoor, run: runOutside, watch: watchBeat, follow: followDoor, beating, now: Date.now });
const rows = (s: string): string[] => s.split('\n').map((x) => x.trim()).filter(Boolean);
const SLEPT = 4000;   // as long as the watcher waits for the beat

// port: the desk's own. practice: the address of a practice target that stands for the outside, and names it; only a check gives one. still: why the run may not go on, asked every second; '' while it may. door: what the door writes, as it comes.
export async function startOutside(o: { id: string; scope: Scope; cmd: string; min: number; day: string; image: string; port: number; box?: string; practice?: string; still?: () => string; line?: (l: string) => void; door?: (text: string) => void }, over: Partial<OutIo> = {}): Promise<OutRun> {
  const io = { ...realIo(), ...over };
  const wait = limitMs(o.min), net = outNet(o.id), way = outWay(o.id), box = outBox(o.id), doorName = outDoor(o.id), still = o.still ?? (() => gap(o.scope, today()));
  const names = async (): Promise<string[]> => rows(await io.sh(['ps', '-a', '--filter', 'name=^bakery-out-', '--format', '{{.Names}}']));
  const nettings = async (): Promise<string[]> => rows(await io.sh(['network', 'ls', '--format', '{{.Name}}']));

  // another desk of this Mac may have one going on; what is left of ours goes first, and nothing starts on a network that was there before
  const here = await names(); if (here.some((n) => n.endsWith('-door') && io.beating(n))) throw new Error(BUSY);
  const old = here.filter((n) => n === box || n === doorName); if (old.length) await io.sh(['rm', '-f', ...old]);
  const both = [net, way], stays = async () => { const now = await nettings(); return both.some((n) => now.includes(n)); };
  if (await stays()) {
    for (const n of both) await io.sh(['network', 'rm', n]).catch(() => { /* looked at next */ });
    if (await stays()) throw new Error('The network of an earlier run is still there');
  }

  let door: Awaited<ReturnType<OutIo['open']>> | null = null, unwatch = () => {}, closing: Promise<string> | null = null;
  // '' when the box, the door and the network were seen gone; only then the watcher is let go
  const finish = (): Promise<string> => (closing ??= (async () => {
    await io.sh(['rm', '-f', box]).catch(() => {});
    await door?.stop().catch(() => {});
    await io.sh(['rm', '-f', doorName]).catch(() => {});
    for (const n of both) await io.sh(['network', 'rm', n]).catch(() => {});
    try {
      if ((await names()).some((n) => n === box || n === doorName)) return 'The run is still there';
      if (await stays()) return 'The network is still there';
    } catch { return 'Docker did not say whether the run is gone'; }
    unwatch(); return '';
  })());
  const look = async (n = net) => JSON.parse(await io.sh(['network', 'inspect', '--format', '{{json .}}', n])), on = (n: any): string[] => Object.values(n.Containers ?? {}).map((c: any) => String(c.Name ?? ''));
  try {
    await io.sh(closedNet(net, ['--label', 'bakery.out=1']));
    const bad = fenced(await look()); if (bad) throw new Error(bad);
    await io.sh(['network', 'create', '--driver', 'bridge', '--ipv6=false', '--label', 'bakery.out=1', way]);
    door = await io.open(o.scope, o.day, { name: doorName, image: o.image, front: net, dns: o.practice, nets: [way], practice: !!o.practice });
    unwatch = await io.watch(door.beat, [box, doorName], both);
    const ways = await io.ways(await look(), o.port, await look(way)), got = await io.reach(net, net, ways.map((w) => w.ask));
    // No answer can be a shut door or an engine that was too slow: such a one is asked again before it counts as shut.
    const quiet = ways.flatMap((w, i) => (w.want === 'shut' && !got[i]?.open && (got[i]?.got ?? 'no answer') === 'no answer' ? [i] : []));
    if (quiet.length) { const more = await io.reach(net, net, quiet.map((i) => ways[i]!.ask)); quiet.forEach((i, k) => { got[i] = more[k]!; }); }
    const hole = holes(ways.map((w, i) => ({ what: w.what, open: !!got[i]?.open, got: got[i]?.got ?? 'no answer' })));
    if (hole) throw new Error(hole);
    const extra = stray(on(await look()), o.id); if (extra) throw new Error(extra);
    const other = on(await look(way)).find((n) => n !== doorName); if (other) throw new Error(`${other} is on the door's way out`);
    const no = still(); if (no) throw new Error(no);
  } catch (e) { const left = await finish(), m = e instanceof Error ? e.message : 'The run did not start'; throw new Error(left ? `${m}. ${left}` : m); }

  let why = '', last = io.now(), log = '', ended = false, busy = false, killing: ReturnType<typeof setInterval> | undefined, unfollow = () => {};
  // asked again and again until the box is gone: it may be asked for before Docker has made it
  const kill = () => { if (busy || ended) return; busy = true; void io.sh(['rm', '-f', box]).catch(() => {}).finally(() => { busy = false; }); };
  const end = (w: string) => { if (ended) return; why ||= w; if (!killing) { killing = setInterval(kill, 500); kill(); } };
  // the clock went on and this process did not: the beat is old by now, and the watcher and the door end the run by it
  const awake = () => { const t = io.now(), slept = t - last > SLEPT; last = t; if (slept) end('The Mac slept'); };
  const tick = setInterval(() => { awake(); const no = still(); if (no) end(no); }, 1000);
  const doorGone = async () => !(await names()).includes(doorName);
  const follow = () => {
    let first = true;   // followed again, it tells all of it anew; a door on its way out tells nothing, and what it had said stays
    unfollow = io.follow(doorName, (t) => { log = first ? t : log + t; first = false; o.door?.(t); }, () => {
      if (ended) return; awake();
      void doorGone().catch(() => false).then((gone) => { if (ended) return; if (gone) end('The door ended'); else setTimeout(() => { if (!ended) follow(); }, 1000); });
    });
  };
  follow();
  const close = () => { ended = true; clearInterval(tick); clearInterval(killing); unfollow(); };
  const done = io.run(o.id, o.box ?? TOOLS, o.cmd, wait, o.line ?? (() => {})).then(async (ran): Promise<OutEnd> => {
    awake();
    if (!why && ran.over) why = 'Time is up';
    // killed, and not from here: the watcher takes the box first and then the door
    for (let i = 0; !why && ran.exit === 137 && i < 5; i++) { if (await doorGone().catch(() => false)) why ||= 'The door ended'; else await new Promise((r) => setTimeout(r, 400)); }
    close();
    const all = await io.sh(['logs', doorName]).catch(() => '');
    return { ...ran, door: all.length >= log.length ? all : log, why, left: await finish() };
  }, async (e) => { close(); const left = await finish(), m = e instanceof Error ? e.message : 'The run did not start'; throw new Error(left ? `${m}. ${left}` : m); });
  done.catch(() => { /* whoever waits for it hears it */ });
  return { stop: async (w = 'Stopped') => { end(w); await done.catch(() => {}); }, done };
}
