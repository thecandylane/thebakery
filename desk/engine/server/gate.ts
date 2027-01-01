// One HTTP proxy listener and signed credential per launch. The Seatbelt
// profile grants access to that listener alone. Resolution and dialing occur
// in this process, outside the sandbox.
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { lookup, Resolver } from 'node:dns/promises';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { BlockList, connect, isIPv4, isIP, type Socket } from 'node:net';
import { networkInterfaces } from 'node:os';
import { ask, pack, unpack } from './keychain.ts';
import { helloWhy, sniOf } from './tls.ts';
import { SLOTS, through, type Slot } from './model-door.ts';
import { join } from 'node:path';
import { PLANS } from './plans.ts';

// Each agent program's model hosts, seen by running it through the gate on 2026-12-23: Claude api.anthropic.com; Codex chatgpt.com;
// Grok api2/api3.cursor.sh; Gemini (agy) daily-cloudcode-pa and aicode.googleapis.com. The rest from the old Bakery's list.
export const DEFAULTS = ['api.anthropic.com', 'console.anthropic.com', 'platform.claude.com', 'claude.ai', 'statsig.anthropic.com',
  'chatgpt.com', 'api2.cursor.sh', 'api3.cursor.sh', 'daily-cloudcode-pa.googleapis.com', 'aicode.googleapis.com',
  'api.x.ai', 'generativelanguage.googleapis.com', 'api.openai.com', 'crates.io', 'index.crates.io', 'static.crates.io',
  'registry.npmjs.org', 'github.com', 'codeload.github.com', '*.githubusercontent.com', 'pypi.org', 'files.pythonhosted.org',
  'proxy.golang.org', 'sum.golang.org'];
export const TELEMETRY = ['*.datadoghq.com'];
const SHARED = ['storage.googleapis.com', 's3.amazonaws.com', 'blob.core.windows.net', 'web.app', 'firebaseapp.com', 'firebaseio.com',
  'cloudfunctions.net', 'appspot.com', 'r2.dev', 'pages.dev', 'workers.dev', 'vercel.app', 'netlify.app', 'github.io', 'herokuapp.com', 'supabase.co'];
const under = (host: string, domain: string) => host === domain || host.endsWith('.' + domain);
const covers = (entry: string, host: string) => entry === host || (entry.startsWith('*.') && host.endsWith(entry.slice(1)));
export function hostname(value: string): string {
  const host = value.trim().toLowerCase().replace(/\.$/, '');
  if (host.length > 253 || !host.includes('.') || isIP(host) || !/[a-z]/.test(host.split('.').at(-1)!) ||
      !host.split('.').every((l) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) throw new Error('A named internet host is required');
  return host;
}
export function publicAddress(ip: string): boolean {
  // No IPv6 yet, including mapped and transition addresses. Also exclude
  // directly attached networks with public numbering.
  if (!isIPv4(ip)) return false;
  const [a, b, c] = ip.split('.').map(Number);
  if (a === 0 || a === 10 || a === 127 || a! >= 224 || (a === 100 && b! >= 64 && b! <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)) return false;
  const local = new BlockList();
  for (const list of Object.values(networkInterfaces())) for (const n of list ?? []) if (n.family === 'IPv4') {
    local.addSubnet(n.address, Number(n.cidr?.split('/')[1] ?? 32), 'ipv4');
  }
  return !local.check(ip, 'ipv4');
}

// The first bytes a program sends in a tunnel: one whole TLS record (its hello), or what came in 10 seconds, at most 16 KB. The socket is left paused.
function firstRecord(socket: Socket, head: Buffer): Promise<Buffer> {
  return new Promise((done) => {
    let buf = head;
    const whole = () => buf.length >= 16384 || (buf.length >= 5 && (buf[0] !== 0x16 || buf.length >= 5 + buf.readUInt16BE(3)));
    const end = () => { clearTimeout(timer); socket.off('data', more); socket.off('close', end); socket.pause(); done(buf); };
    const more = (d: Buffer) => { buf = Buffer.concat([buf, d]); if (whole()) end(); };
    const timer = setTimeout(end, 10000);
    if (whole()) return end();
    socket.on('data', more); socket.once('close', end);
  });
}

export const tailnet = (ip: string) => isIPv4(ip) && ip.startsWith('100.') && Number(ip.split('.')[1]) >= 64 && Number(ip.split('.')[1]) <= 127;

export interface Pass { port: number; proxy: string; token: string }
// start: stands first in the command of the process the pass is for, outside the fence, and writes down that it started and its process id
export interface Offer extends Pass { id: string; start: [string, ...string[]] }
// marked: its process says that it started (Offer.start). One from before 2026-12-24 does not, nor do terminals and commands.
// agents: whose items of the keychain it may ask for (keychain.ts). kind: the program, as the fence knows it (plans.ts)
interface Launch { agents?: string[]; id: string; chat: string; project: string; root: string; port: number; once?: string[]; ended?: number; engine?: number; marked?: true; kind?: string }
const SHELLS = ['Terminal', 'Command'];
const alive = (pid: number) => { try { return process.kill(pid, 0); } catch { return false; } };
interface Reached { chat: string; host: string; at: number; count: number; refused: boolean }
export interface Question { id: string; chat: string; project: string; host: string; at: number }
export const NETWORK_ACTIONS = [{ id: 'allow', label: 'Allow', ok: true }, { id: 'everywhere', label: 'Everywhere', ok: true }, { id: 'once', label: 'Once', ok: true }, { id: 'refuse', label: 'Refuse', ok: false }];
type Answer = 'allow' | 'everywhere' | 'once' | 'refuse';
interface Pending extends Question { from: Launch; finish: (answer: Answer) => void; result: Promise<Answer> }
interface Saved { launches: Launch[]; answers: Record<string, Record<string, boolean>>; reached: Record<string, Reached[]>; everywhere: string[] }
// git (libcurl) sends the credential only after a 407 that names the scheme.
const DAY = 86400000, CHALLENGE = 'Proxy-Authenticate';
// One request that goes wrong ends itself. An error nobody catches would end the whole plugin, and with it the network of every fenced chat.
const stray = (end: { destroy(): unknown }) => (e: unknown) => { console.error('gate:', e instanceof Error ? e.message : String(e)); end.destroy(); };
// The machine's own name server first. A home router whose name server hangs would stop every chat, and each hanging lookup holds a thread of the engine:
// after 2.5 seconds a public one is asked, and for a minute it is asked at once.
let hangs = 0;
type Find = (h: string) => Promise<{ address: string }[]>;
const own: Find = (h) => lookup(h, { family: 4, all: true });
const far: Find = async (h) => { const r = new Resolver({ timeout: 2000, tries: 2 }); r.setServers(['1.1.1.1', '9.9.9.9']); return (await r.resolve4(h)).map((address) => ({ address })); };
export async function names(host: string, mine: Find = own, other: Find = far, patience = 2500): Promise<{ address: string }[]> {
  if (Date.now() < hangs) return other(host);
  const first = mine(host); first.catch(() => { /* too late to matter */ });
  let t: ReturnType<typeof setTimeout> | undefined;
  const got = await Promise.race([first, new Promise<null>((done) => { t = setTimeout(() => done(null), patience); })]).finally(() => clearTimeout(t));
  if (got) return got;
  hangs = Date.now() + 60000;
  return other(host);
}
// After the Mac slept its names cannot be looked up for some seconds. A chat that hears "refused" in that moment ends its turn, so the name is tried again first.
export async function addressesOf(host: string, find: (h: string) => Promise<{ address: string }[]> = names, pause = 1000, tries = 8): Promise<{ address: string }[]> {
  for (let i = 1; ; i++) try { return await find(host); } catch (e) {
    if (i >= tries) throw Object.assign(new Error(`No network, or no such name: ${host}`), { code: 'NONAME' });
    await new Promise((r) => setTimeout(r, pause));
  }
}

export class Gate {
  private key: Buffer;
  private file: string;
  private marks: string;
  private saved: Saved;
  private servers = new Map<string, Server>();
  private sockets = new Map<string, Set<Socket>>();
  private pending = new Map<string, Pending>();
  private closed = false;
  private wait: number;
  private engine: number;
  private timer: ReturnType<typeof setInterval>;
  private brain?: { host: string; port: number; address?: string };
  private security: string;
  // told of each refusal, for the security record (record.ts)
  refused?: (chat: string, host: string, why: string) => void;
  // whose items a launch from before the keychain was shut may ask for: `security` is in its bin too, as soon as another chat of its space starts
  agentsOf?: (chat: string) => Promise<string[]>;
  mcpOf?: (chat: string, body: unknown, signal?: AbortSignal) => Promise<object | null>;
  // the model door (model-door.ts): a project's own key for a slot, or none. None given: no chat has a door.
  keyOf?: (project: string, slot: string) => Promise<string | undefined>;
  // a chat of a project on its own key may not reach the plan's sign-in hosts: the hosts, and what the program is told
  planOf?: (project: string) => { hosts: string[]; says: string } | undefined;
  slots: Record<string, Slot> = SLOTS;
  // brain: its host and port; address only to pin it in a check, else it is looked up and must be on the tailnet.
  // engine: the engine's process id. Chats of an engine that is gone never come back to be revoked: they end when a gate of another engine starts.
  constructor(home: string, brain?: { host: string; port: number; address?: string }, wait = 30000, engine = 0, security = '/usr/bin/security') {
    this.security = security; this.brain = brain; this.wait = wait; this.engine = engine;
    const dir = join(home, 'bakery-fence');
    this.marks = join(dir, 'started');
    mkdirSync(this.marks, { recursive: true, mode: 0o700 });
    const keyPath = join(dir, 'gate.key');
    try { writeFileSync(keyPath, randomBytes(32), { mode: 0o600, flag: 'wx' }); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
    this.key = readFileSync(keyPath);
    if (this.key.length !== 32) throw new Error('The gate signing key is invalid');
    this.file = join(dir, 'gate.json');
    this.saved = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : { launches: [], answers: {}, reached: {}, everywhere: [] };
    this.saved.everywhere ??= [];
    for (const l of this.saved.launches) if (!l.ended && l.engine !== engine) { l.chat = ''; l.ended = Date.now(); delete l.once; }
    this.prune();
    for (const l of this.saved.launches) this.listen(l);
    this.timer = setInterval(() => {
      for (const l of this.saved.launches) if (!this.servers.has(l.id)) this.listen(l);
      this.settle(); this.prune();
    }, 1000);
    this.timer.unref();
  }
  private save() {
    writeFileSync(this.file + '.new', JSON.stringify(this.saved), { mode: 0o600 });
    renameSync(this.file + '.new', this.file);
  }
  private prune() {
    // A chat that ended a day ago runs nothing any more: its listener goes, and its port may be given again (a new credential guards it).
    const old = this.saved.launches.filter((l) => l.ended && l.ended < Date.now() - DAY);
    let changed = old.length > 0;
    for (const l of old) { this.servers.get(l.id)?.close(); this.servers.delete(l.id); this.sockets.delete(l.id); rmSync(join(this.marks, l.id), { force: true }); }
    if (changed) this.saved.launches = this.saved.launches.filter((l) => !old.includes(l));
    for (const [project, rows] of Object.entries(this.saved.reached)) {
      const keep = rows.filter((r) => r.at > Date.now() - 30 * DAY);
      if (keep.length !== rows.length) { this.saved.reached[project] = keep; changed = true; }
    }
    if (changed) this.save();
  }
  private signature(id: string) { return createHmac('sha256', this.key).update(id).digest('hex'); }
  private token(l: Launch) { return l.id + ':' + this.signature(l.id); }
  private authorized(l: Launch, req: IncomingMessage) {
    const got = Buffer.from(req.headers['proxy-authorization'] ?? '');
    const want = Buffer.from('Basic ' + Buffer.from(this.token(l)).toString('base64'));
    return got.length === want.length && timingSafeEqual(got, want);
  }
  private bearer(l: Launch, req: IncomingMessage) {
    const raw = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '') || String(req.headers['x-api-key'] ?? '');
    const a = Buffer.from(raw), b = Buffer.from(this.token(l));
    return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
  }
  private offer(l: Launch): Offer {
    return { id: l.id, port: l.port, proxy: 'http://' + this.token(l) + '@127.0.0.1:' + l.port, token: this.token(l), start: ['/bin/sh', '-c', 'echo $$ >> "$0" && exec "$@"', join(this.marks, l.id)] };
  }
  // agents: whose items of the keychain it may ask for (keychain.ts). kind: the program, as the fence knows it (plans.ts)
  async launch(chat: string, project: string, root: string, agents: string[] = [], kind = '', again = 5): Promise<Offer | undefined> {
    // Keep ports reserved across plugin reloads; an old sandbox's listener may
    // never be assigned to a different launch.
    // Terminals and commands of a space share one launch, so each command does not leave a listener behind. A chat's is one process's: only one that waits for its process is given again.
    const shell = SHELLS.includes(chat);
    const same = this.saved.launches.find((l) => l.chat === chat && l.root === root && (shell || (l.marked && !this.started(l.id))) && this.servers.get(l.id)?.listening);
    if (same) { if (String(same.agents ?? []) !== String(agents) || (same.kind ?? '') !== kind) { same.agents = agents; same.kind = kind; this.save(); } return this.offer(same); }
    const id = randomBytes(16).toString('hex');
    if (this.saved.launches.length >= 16384) throw new Error('The gate has no unused ports');
    let port: number;
    do { port = randomInt(49152, 65536); } while (this.saved.launches.some((l) => l.port === port));
    const l: Launch = { id, chat, project, root, port, agents, engine: this.engine, ...(shell ? {} : { marked: true }), ...(kind ? { kind } : {}) };
    this.saved.launches.push(l); this.save(); this.listen(l);
    // Never grant a port that was not successfully bound. This is a bounded
    // local bind, independent of DNS, upstream connections and owner answers.
    const server = this.servers.get(id);
    if (server && !server.listening) await new Promise<void>((done) => { server.once('listening', done); server.once('error', done); });   // a local bind always ends one way or the other
    // Another program may hold the port: then the next one is tried, a chat without a listener would have no network at all.
    if (!server?.listening) { l.chat = ''; l.ended = Date.now(); this.save(); return again && !this.closed ? this.launch(chat, project, root, agents, kind, again - 1) : undefined; }
    return this.offer(l);
  }
  private end(gone: Launch[]) {
    if (!gone.length) return;
    for (const l of gone) {
      delete l.once;
      l.chat = ''; l.ended = Date.now();
      for (const s of this.sockets.get(l.id) ?? []) s.destroy();
    }
    for (const p of this.pending.values()) if (gone.includes(p.from)) p.finish('refuse');
    this.save();
  }
  // The chat closed: all its passes end.
  revoke(chat: string) { this.end(this.saved.launches.filter((l) => l.chat === chat)); }
  // The engine asks for a chat's open also while its process goes on (this plugin was restarted), and before it closes the old process of one it starts anew: the request does not say which. So an open ends only
  // the passes no process ever got. The one in use ends when a later one's process has started and its own is gone (settle).
  unused(chat: string) { this.settle(); this.end(this.saved.launches.filter((l) => l.chat === chat && l.marked && !this.started(l.id))); }
  has(chat: string) { return this.saved.launches.some((l) => l.chat === chat); }
  started(id: string) { return existsSync(join(this.marks, id)); }
  private runs(l: Launch) { try { return readFileSync(join(this.marks, l.id), 'utf8').split('\n').some((pid) => Number(pid) > 0 && alive(Number(pid))); } catch { return false; } }
  private settle() {
    const live = this.saved.launches.filter((l) => l.chat && !SHELLS.includes(l.chat));   // in the order they were made
    this.end(live.filter((l, i) => live.some((n, j) => j > i && n.chat === l.chat && this.started(n.id)) && !this.runs(l)));
  }
  // The gate runs, and for a space: every listener of its chats that have not ended is bound. One taken port marks only its own space.
  up(root?: string) { return !this.closed && this.saved.launches.filter((l) => !l.ended && (root === undefined || l.root === root)).every((l) => this.servers.get(l.id)?.listening); }
  questions(chat?: string): Question[] { return [...this.pending.values()].filter((p) => !chat || p.chat === chat).map(({ id, chat, project, host, at }) => ({ id, chat, project, host, at })); }
  list(project: string, root: string) {
    this.prune();
    const answers = this.saved.answers[project] ?? {};
    return { up: this.up(root), project, hosts: [...new Set([...DEFAULTS, ...TELEMETRY, ...this.saved.everywhere, ...Object.keys(answers), ...(this.brain ? [this.brain.host] : [])])].sort()
      .map((host) => {
        const everywhere = this.saved.everywhere.includes(host);
        return { host, everywhere, answer: Object.hasOwn(answers, host) ? (answers[host] ? 'allow' : 'refuse') : everywhere ? 'everywhere' : TELEMETRY.includes(host) ? 'default-refuse' : 'default' };
      }), reached: this.saved.reached[project] ?? [] };
  }
  answer(id: string, chat: string, answer: Answer) {
    const p = [...this.pending.values()].find((p) => p.id === id && p.chat === chat);
    if (!p) throw new Error('That network question has ended');
    if (!NETWORK_ACTIONS.some((a) => a.id === answer)) throw new Error('Unknown network answer');
    if (answer === 'everywhere') {
      const host = hostname(p.host);
      this.saveEverywhere([...new Set([...this.saved.everywhere, host])]);
      const answered = [...this.pending.values()].filter((q) => q.host === host);
      for (const q of answered) q.finish(answer);
      return answered.map((q) => q.id);
    }
    if (answer === 'once') {
      p.from.once = [...new Set([...(p.from.once ?? []), p.host])];   // the process that asked, not one that comes after it
      this.save();
    }
    else this.set(p.project, p.host, answer);
    p.finish(answer);
    return [p.id];
  }
  set(project: string, entry: string, answer: 'allow' | 'refuse' | 'forget') {
    const host = entry.startsWith('*.') ? '*.' + hostname(entry.slice(2)) : hostname(entry);
    if (answer !== 'allow' && answer !== 'refuse' && answer !== 'forget') throw new Error('Unknown project answer');
    const list = this.saved.answers[project] ??= {};
    if (answer === 'forget') delete list[host]; else list[host] = answer === 'allow';
    this.save();
  }
  forgetEverywhere(entry: string) {
    const host = hostname(entry);
    this.saveEverywhere(this.saved.everywhere.filter((h) => h !== host));
  }
  private saveEverywhere(hosts: string[]) {
    const before = this.saved.everywhere;
    this.saved.everywhere = hosts;
    try { this.save(); } catch (e) { this.saved.everywhere = before; throw e; }
  }
  private allowed(l: Launch, host: string): boolean | undefined {
    const answers = this.saved.answers[l.project] ?? {};
    if (Object.hasOwn(answers, host)) return answers[host];
    const shared = SHARED.some((d) => under(host, d));
    const pattern = Object.keys(answers).filter((e) => covers(e, host)).sort((a, b) => b.length - a.length)[0];
    if (pattern && (!answers[pattern] || !shared)) return answers[pattern];
    if (this.saved.everywhere.includes(host)) return true;
    const own = l.kind && Object.hasOwn(PLANS, l.kind) ? PLANS[l.kind] : undefined;
    if (own?.allow.some((e) => covers(e, host))) return true;
    if (own?.refuse.some((e) => covers(e, host)) || TELEMETRY.some((e) => covers(e, host))) return false;
    if (l.once?.includes(host) || (!shared && DEFAULTS.some((e) => covers(e, host)))) return true;
  }
  // Throws what the program is told. No answer is not the owner's answer: the program is refused after a while, nothing is stored, and the question
  // stays in the chat and in Needs You until the owner answers it or the chat ends. While it is open, another try of that host is refused at once.
  private async verdict(l: Launch, host: string): Promise<void> {
    const plan = SHELLS.includes(l.chat) ? undefined : this.planOf?.(l.project);
    if (plan?.hosts.some((d) => under(host, d))) throw new Error(plan.says);   // before any answer of the owner: a chat on its own key never goes on the plan
    const no = new Error(`The owner did not allow ${host} for this project`), allowed = this.allowed(l, host);
    if (allowed === true) return;
    if (allowed === false) throw no;
    const k = JSON.stringify([l.project, host]);
    if (this.pending.has(k)) throw new Error(`${host} was asked; the owner has not answered yet`);
    // made-up names must not bury the owner in questions: more than this is refused without one, and shows under Reached
    const open = [...this.pending.values()];
    if (open.filter((q) => q.chat === l.chat).length >= 5 || open.filter((q) => q.project === l.project).length >= 20) throw new Error(`Too many open network questions; ${host} was not asked`);
    let finish!: (a: Answer) => void;
    const result = new Promise<Answer>((r) => { finish = r; });
    const p: Pending = { id: 'gate-' + randomBytes(16).toString('hex'), chat: l.chat, project: l.project, host, at: Date.now(), from: l, result, finish: (a) => { this.pending.delete(k); finish(a); } };
    this.pending.set(k, p);
    // a terminal is no chat: nothing shows its question but the Fence pane, so it is told so at once and does not wait
    if (l.chat === 'Terminal' || l.chat === 'Command') throw new Error(`${host} is asked in the Fence pane of this space: answer it there and try again`);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const a = await Promise.race([result, new Promise<'wait'>((r) => { timer = setTimeout(() => r('wait'), this.wait); timer.unref(); })]);
    clearTimeout(timer);
    if (a === 'allow' || (a === 'once' && l.once?.includes(host)) || (a === 'everywhere' && this.allowed(l, host) === true)) return;
    if (a === 'wait') throw new Error(`No answer from the owner yet about ${host}; the question stays open in the chat`);
    throw no;
  }
  private record(l: Launch, host: string, refused: boolean) {
    const rows = this.saved.reached[l.project] ??= [], at = Date.now();
    const row = rows.find((r) => r.chat === l.chat && r.host === host && r.refused === refused && Math.floor(r.at / DAY) === Math.floor(at / DAY));
    if (row) { row.at = at; row.count++; } else rows.push({ chat: l.chat, host, at, count: 1, refused });
    if (rows.length > 500) rows.sort((x, y) => x.at - y.at).splice(0, rows.length - 500);   // each row is written to gate.json: the oldest go
    this.save();
  }
  private async target(l: Launch, authority: string): Promise<{ address: string; port: number; host: string }> {
    const m = /^([^:]+):(\d+)$/.exec(authority);
    if (!m) { this.refused?.(l.chat, '', 'A named host and port are required'); throw new Error('A named host and port are required'); }
    const port = Number(m[2]), raw = m[1]!.toLowerCase(), brain = this.brain && raw === this.brain.host && port === this.brain.port ? this.brain : undefined;
    let host = raw; if (!brain) try { host = hostname(raw); } catch (e) { this.refused?.(l.chat, isIP(raw) ? raw : '', (e as Error).message); throw e; }
    try {
      if (!l.chat) throw new Error('This chat has ended');
      if (!brain && port !== 80 && port !== 443) throw new Error('Only web ports are allowed');
      if (!brain) await this.verdict(l, host);
      if (!l.chat || this.closed) throw new Error('The gate is closed');
      const address = brain?.address ?? (await addressesOf(host, brain ? own : names)).find((a) => brain ? tailnet(a.address) : publicAddress(a.address))?.address;
      if (!address) throw new Error('No permitted public address');
      return { host, address, port };
    } catch (e) { this.record(l, host, true); if ((e as { code?: string }).code !== 'NONAME') this.refused?.(l.chat, host, (e as Error).message); throw e; }
  }
  private listen(l: Launch) {
    if (this.closed || this.servers.has(l.id)) return;
    const sockets = new Set<Socket>(); this.sockets.set(l.id, sockets);
    const server = createServer({ headersTimeout: 10000, requestTimeout: 11 * 60_000 }, (req, res) => { this.forward(l, req, res).catch(stray(res)); });
    server.on('connect', (req, socket, head) => { this.tunnel(l, req, socket as Socket, head).catch(stray(socket)); });
    server.on('connection', (socket) => { this.settle(); sockets.add(socket); socket.on('close', () => sockets.delete(socket)); socket.on('error', () => {}); });
    server.on('error', () => { this.servers.delete(l.id); for (const s of sockets) s.destroy(); });
    server.on('close', () => { if (this.servers.get(l.id) === server) this.servers.delete(l.id); });
    this.servers.set(l.id, server);
    server.listen(l.port, '127.0.0.1'); server.unref();
  }
  private async tunnel(l: Launch, req: IncomingMessage, socket: Socket, head: Buffer) {
    const refuse = (status: number, what: string) => socket.end('HTTP/1.1 ' + status + ' ' + what + '\r\n' + (status === 407 ? CHALLENGE + ': Basic realm="gate"\r\n' : '') + 'Connection: close\r\nContent-Length: 0\r\n\r\n');
    if (!this.authorized(l, req)) return refuse(407, 'Proxy credential required');
    let t: { address: string; port: number; host: string };
    try { t = await this.target(l, req.url ?? ''); } catch (e) { const m = (e as Error).message; return (e as { code?: string }).code === 'NONAME' ? refuse(502, m) : refuse(403, 'Refused: ' + m); }
    if (socket.destroyed) return;
    // The name the program asks for inside TLS must be the host that was allowed: another name would reach another site behind the same front.
    // No name, another one, an encrypted hello or what is not TLS is refused. Only plain port 80 goes without.
    socket.write('HTTP/1.1 200 Connection established\r\n\r\n');
    const hello = await firstRecord(socket, head);
    if (socket.destroyed || socket.readableEnded || !hello.length) { socket.destroy(); return; }   // a tunnel opened ahead and closed unused is no try
    if (t.port !== 80 && helloWhy(sniOf(hello), t.host)) { this.record(l, t.host, true); this.refused?.(l.chat, t.host, 'another name inside TLS, or none'); socket.destroy(); return; }
    const upstream = connect(t.port, t.address);
    socket.on('close', () => upstream.destroy()); upstream.on('close', () => socket.destroy());
    upstream.setTimeout(10000, () => upstream.destroy());
    let open = false;   // an error after the connect is a dropped line, not a refusal
    upstream.once('error', () => { if (!open) this.record(l, t.host, true); socket.destroy(); });
    upstream.once('connect', () => {
      open = true;
      this.record(l, t.host, false);
      upstream.setTimeout(0);
      upstream.write(hello);
      upstream.pipe(socket).pipe(upstream);
      socket.resume();
    });
  }

  private async mcp(l: Launch, req: IncomingMessage, res: ServerResponse) {
    const send = (code: number, body: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json', Connection: 'close' }); res.end(body === undefined ? undefined : JSON.stringify(body)); };
    if (!this.bearer(l, req) && !this.authorized(l, req)) return send(401, { error: 'unauthorized' });
    if (req.method !== 'POST') return send(405, { error: 'method not allowed' });
    if (!l.chat) return send(403, { error: 'This chat has ended' });
    const chunks: Buffer[] = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > 64 * 1024) return send(413, { error: 'too big' }); chunks.push(c as Buffer); }
    let body: unknown; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, { error: 'invalid json' }); }
    const ac = new AbortController(); res.on('close', () => ac.abort());
    const out = this.mcpOf ? await this.mcpOf(l.chat, body, ac.signal) : { jsonrpc: '2.0', id: null, error: { code: -32601, message: 'Only the Bakery tools are at this address' } };
    if (out === null) { res.writeHead(202); res.end(); return; }
    send(200, out);
  }
  // A program's own sign-in, by `security` in the fence's bin
  private async keychain(l: Launch, req: IncomingMessage, res: ServerResponse) {
    const refuse = (code: number) => { res.writeHead(code, { Connection: 'close' }); res.end(); };
    if (!this.bearer(l, req)) return refuse(401);
    if (req.method !== 'POST') return refuse(405);
    if (!l.chat) return refuse(403);
    const chunks: Buffer[] = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > 1024 * 1024) return refuse(413); chunks.push(c as Buffer); }
    const { args, input } = unpack(Buffer.concat(chunks)), out = pack(await ask(l.agents ?? await this.agentsOf?.(l.chat).catch(() => []) ?? [], args, input, this.security));
    res.writeHead(200, { Connection: 'close', 'Content-Type': 'application/octet-stream', 'Content-Length': out.length }); res.end(out);
  }
  // The model door of this launch: /model/<slot>/..., this launch's own credential as a bearer or an x-api-key; the gate takes it off and puts the project's key on.
  private async model(l: Launch, req: IncomingMessage, res: ServerResponse) {
    const say = (code: number, why: string) => { res.writeHead(code, { 'Content-Type': 'text/plain', Connection: 'close' }); res.end(why); };
    if (!this.bearer(l, req)) return say(401, 'Not this chat’s credential');
    if (!l.chat) return say(403, 'This chat has ended');
    const m = /^\/model\/([a-z0-9-]+)(\/.*)?$/.exec(req.url ?? ''), slot = m && Object.hasOwn(this.slots, m[1]!) ? this.slots[m[1]!] : undefined;
    const key = slot && this.keyOf ? await this.keyOf(l.project, m![1]!).catch(() => undefined) : undefined;
    if (!slot || !key) return say(404, 'No key of your own for this model');
    if (!l.chat || this.closed) return say(403, 'This chat has ended');
    await through(req, res, slot, key, m![2] ?? '/', () => this.record(l, new URL(slot.base).hostname, false));   // reached only when it answered: a host that is down is not
  }
  private async forward(l: Launch, req: IncomingMessage, res: ServerResponse) {
    const path = (req.url ?? '').split('?')[0];
    if (path === '/mcp' || path === '/bakery') return this.mcp(l, req, res);
    if (path === '/keychain') return this.keychain(l, req, res);
    if (path?.startsWith('/model/')) return this.model(l, req, res);
    const refuse = (status: number, why: string) => { res.writeHead(status, { 'Connection': 'close', 'Content-Type': 'text/plain', ...(status === 407 ? { [CHALLENGE]: 'Basic realm="gate"' } : {}) }); res.end(why); };
    if (!this.authorized(l, req)) return refuse(407, 'Proxy credential required');
    try {
      const url = new URL(req.url ?? '');
      if (url.protocol !== 'http:' || url.username || url.password) throw new Error('Plain HTTP URL required');
      const t = await this.target(l, url.hostname + ':' + (url.port || '80'));
      if (res.destroyed) return;
      const headers: Record<string, string | string[] | undefined> = { ...req.headers };
      for (const key of ['proxy-authorization', 'proxy-connection', 'upgrade', ...(req.headers.connection ?? '').toLowerCase().split(',').map((s) => s.trim())]) delete headers[key];
      headers.host = url.host; headers.connection = 'close';
      const upstream = request({ host: t.address, port: t.port, path: url.pathname + url.search, method: req.method, headers, agent: false }, (r) => {
        this.record(l, t.host, false);
        try { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); } catch (e) { r.destroy(); stray(res)(e); }   // a status such as 99 is read and cannot be written
      });
      upstream.setTimeout(10000, () => upstream.destroy());
      upstream.on('error', () => { if (!res.headersSent) { this.record(l, t.host, true); refuse(502, 'Could not connect to host'); } else res.destroy(); });
      res.on('close', () => upstream.destroy());
      req.pipe(upstream);
    } catch (e) { refuse(403, 'Refused by the Bakery network gate: ' + (e as Error).message + '\n'); }
  }
  close() {
    this.closed = true; clearInterval(this.timer);
    for (const p of this.pending.values()) p.finish('refuse');
    for (const sockets of this.sockets.values()) for (const s of sockets) s.destroy();
    for (const s of this.servers.values()) s.close();
  }
}
