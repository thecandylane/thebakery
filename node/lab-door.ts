// The door of an outside run. The network keeps to the scope's hosts and the rate, not the tester.
// It passes only the scope's exact host names, on the ports the scope allows (80 and 443 when it names none).
// It refuses a private, loopback, link-local, metadata or unowned address, also through DNS, IPv6 or an IPv4-mapped form.
// The address it checks is the one it connected to. A first address that does not answer is not the last: the next judged one is tried. A CONNECT is a byte pipe after that same judgment: the name in the TLS hello must be that host, or the pipe is closed and written down. The door does not speak TLS, and it does not follow a redirect.
// What it can count is new connections a second, how many are open, and bytes a second. A page over the byte rate is slowed, not cut. Requests inside one connection are not counted. Inside HTTPS it knows the TLS name, not each request's path.
// Evidence is what was asked, not the body. The process exits when the beat file stops changing, by the door's own clock. After the scope's last day it refuses with ended.
import { readFileSync } from 'node:fs';
import { BlockList, createConnection, type AddressInfo, type Socket } from 'node:net';
import { createServer as createHttp, request as httpRequest, Agent, type IncomingMessage, type ServerResponse } from 'node:http';
import { resolve4, resolve6 } from 'node:dns/promises';
import { networkInterfaces } from 'node:os';
import { pipeline } from 'node:stream/promises';
import { Transform, PassThrough } from 'node:stream';


export interface Line { t: 'refuse' | 'pass'; why: string; host: string; addr: string; via: string; at: string }
export interface Class { kind: string; addr: string }
const META_V4: Record<string, true> = { '169.254.169.254': true, '169.254.170.2': true, '100.100.100.200': true };
const META_NAME: Record<string, true> = { 'metadata.google.internal': true, 'metadata.goog': true };

function v4octets(s: string): number[] | null {
  if (/^0x[0-9a-f]+$/i.test(s)) { const n = Number(s); return Number.isInteger(n) && n >= 0 && n <= 0xffffffff ? [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255] : null; }
  if (/^\d+$/.test(s) && !s.includes('.')) { const n = Number(s); return Number.isInteger(n) && n >= 0 && n <= 0xffffffff ? [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255] : null; }
  const p = s.split('.'); if (p.length !== 4) return null;
  const o: number[] = [];
  for (const x of p) {
    const n = /^0x[0-9a-f]+$/i.test(x) ? Number(x) : /^0[0-7]+$/.test(x) ? parseInt(x, 8) : /^\d+$/.test(x) ? Number(x) : NaN;
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    o.push(n);
  }
  return o;
}
function v6parts(raw: string): number[] | null {
  let s = raw;
  let tail: number[] | null = null;
  if (s.includes('.')) {
    const i = s.lastIndexOf(':'), rest = i < 0 ? s : s.slice(i + 1);
    tail = v4octets(rest); if (!tail) return null;
    s = i < 0 ? '' : s.slice(0, i);
  }
  const halves = s.split('::'); if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [], right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const need = 8 - (tail ? 2 : 0), missing = need - left.length - right.length;
  if (halves.length === 1 ? missing !== 0 : missing < 0) return null;
  const parts = [...left, ...Array(Math.max(0, missing)).fill('0'), ...right].map((x) => parseInt(x || '0', 16));
  if (parts.length !== need || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;
  if (tail) parts.push((tail[0]! << 8) | tail[1]!, (tail[2]! << 8) | tail[3]!);
  return parts;
}
function classV4(o: number[], practice: boolean): Class {
  const addr = o.join('.'), a = o[0] ?? 0, b = o[1] ?? 0, c = o[2] ?? 0;
  if (META_V4[addr]) return { kind: 'metadata', addr };
  if (a === 127) return { kind: 'loopback', addr };
  if (a === 169 && b === 254) return { kind: 'link-local', addr };
  if (a === 192 && b === 0 && c === 0) return { kind: 'private', addr };   // 192.0.0.0/24, nobody's
  if (a === 192 && b === 0 && c === 2) return { kind: practice ? 'public' : 'practice', addr };   // 192.0.2.0/24, the practice range, only when a setting the desk never sets is on
  if (a === 198 && (b === 18 || b === 19)) return { kind: 'private', addr };   // 198.18.0.0/15, benchmarking
  if (a >= 240) return { kind: 'private', addr };   // 240.0.0.0/4, reserved
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a === 0 || a >= 224) return { kind: 'private', addr };
  return { kind: 'public', addr };
}
function unwrap(p: number[], practice: boolean): Class | null {
  const v4 = (hi: number, lo: number) => classV4([hi >> 8, hi & 255, lo >> 8, lo & 255], practice);
  if (p[0] === 0 && p[1] === 0 && p[2] === 0 && p[3] === 0 && p[4] === 0 && p[5] === 0xffff) return v4(p[6]!, p[7]!);
  if (p.slice(0, 6).every((x) => x === 0) && (p[6] || p[7]) && !(p[6] === 0 && p[7] === 1)) return v4(p[6]!, p[7]!);
  if (p[0] === 0x2002) { const c = v4(p[1]!, p[2]!); if (c.kind !== 'public') return c; }
  if (p[0] === 0x64 && p[1] === 0xff9b && p.slice(2, 6).every((x) => x === 0)) { const c = v4(p[6]!, p[7]!); if (c.kind !== 'public') return c; }
  return null;
}
// kind: public, or the class that forbids it. addr: the address judged, unwrapped when it was an IPv4 form in disguise.
// practice: 192.0.2.0/24 counts as public only when this is set. The desk never sets it.
export function classify(input: string, practice = false): Class {
  const raw = String(input).trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0] ?? '';
  const v4 = v4octets(raw); if (v4) return classV4(v4, practice);
  if (!raw.includes(':')) return { kind: 'bad', addr: raw };
  const p = v6parts(raw); if (!p) return { kind: 'bad', addr: raw };
  const hid = unwrap(p, practice); if (hid) return hid;
  if (p.every((x) => x === 0)) return { kind: 'private', addr: '::' };
  if (p[7] === 1 && p.slice(0, 7).every((x) => x === 0)) return { kind: 'loopback', addr: '::1' };
  if (p[0] === 0x2001 && p[1] === 0x0db8) return { kind: 'private', addr: raw };   // 2001:db8::/32, documentation
  if ((p[0]! & 0xffc0) === 0xfec0) return { kind: 'private', addr: raw };   // site-local, fec0::/10
  if ((p[0]! & 0xfe00) === 0xfc00) {
    if (p[0] === 0xfd00 && p[1] === 0x0ec2 && p[7] === 0x254 && p.slice(2, 7).every((x) => x === 0)) return { kind: 'metadata', addr: 'fd00:ec2::254' };
    return { kind: 'private', addr: raw };
  }
  if ((p[0]! & 0xffc0) === 0xfe80) return { kind: 'link-local', addr: raw };
  if ((p[0]! & 0xff00) === 0xff00) return { kind: 'private', addr: raw };
  if (p[0] === 0x64 && p[1] === 0xff9b && p[2] === 1) return { kind: 'private', addr: raw };   // 64:ff9b:1::/48, not the /96 that unwraps
  if (p[0] === 0x100 && p[1] === 0 && p[2] === 0 && p[3] === 0) return { kind: 'private', addr: raw };   // 100::/64, discard
  if (p[0] === 0x2001 && p[1] === 0) return { kind: 'private', addr: raw };   // 2001::/32, Teredo
  return { kind: 'public', addr: raw };
}


export const OPEN = 4;                 // at most a few connections open at once
export const BYTE_RATE = 1 << 20;      // bytes a second
export const BODY = 1 << 20;           // a request or an answer larger than this is refused, and said so
export const COUNTED = 'Requests inside one connection are not counted.';
// One new connection every 1000/rate ms. A rate below one a second still lets the first through, then waits.
export function makeBucket(rate: number) {
  let next = -1;
  return { take(now: number): boolean {
    if (!(rate > 0)) return false;
    if (next >= 0 && now < next) return false;
    next = now + 1000 / rate;
    return true;
  } };
}
export function makeHold(rate: number) {
  const bucket = makeBucket(rate);
  let open = 0, bytes = 0, at = -1;
  const settle = (now: number) => { if (at >= 0) bytes = Math.max(0, bytes - BYTE_RATE * (now - at) / 1000); at = now; };
  return {
    begin(now: number): string { if (open >= OPEN) return 'open'; if (!bucket.take(now)) return 'rate'; open++; return ''; },
    end() { open = Math.max(0, open - 1); },
    room(now: number): number { settle(now); return Math.max(0, Math.floor(BYTE_RATE - bytes)); },
    consume(n: number, now: number): void { settle(now); bytes += n; },
  };
}
// The last day is the owner's day, not the container's UTC. zone is the Mac's TZ when the desk started the door.
export function scopeEnded(until: string, now = new Date(), zone = process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return true;
  let day = '';
  try { day = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); } catch { return true; }
  return day > until;
}
// A length is a header like any other. Drop it only when the same message also says Transfer-Encoding.
export function passHeaders(raw: string[] | [string, string][]): [string, string][] {
  const flat = raw.length && Array.isArray(raw[0]) ? (raw as [string, string][]).flat() : raw as string[];
  let chunked = false;
  for (let i = 0; i + 1 < flat.length; i += 2) if (String(flat[i]).toLowerCase() === 'transfer-encoding') chunked = true;
  const pairs = forwardHeaders(raw);
  return chunked ? pairs.filter(([k]) => k.toLowerCase() !== 'content-length') : pairs;
}
export function closeIfEnded(open: { sock: { destroy(): void }; host: string }[], until: string, now = new Date()): Line[] {
  if (!until || !scopeEnded(until, now)) return [];
  const lines: Line[] = [];
  while (open.length) {
    const o = open.pop()!;
    lines.push(line('ended', o.host, '', 'door'));
    try { o.sock.destroy(); } catch { /* gone */ }
  }
  return lines;
}
export const TURN = 30000;
// A full door or a spent rate waits, in order, then says so. It does not refuse the moment the slot is missing.
export function makeGate(hold: { begin(now: number): string; end(): void }, rate: number, waitMs = TURN) {
  const line: { resolve(why: string): void; at: number; why: string }[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const pump = () => {
    if (timer) { clearTimeout(timer); timer = undefined; }
    const now = Date.now();
    while (line.length) {
      const w = line[0]!;
      const left = waitMs - (now - w.at);
      if (left <= 0) { line.shift(); w.resolve(w.why || 'rate'); continue; }
      const why = hold.begin(now);
      if (!why) { line.shift(); w.resolve(''); continue; }
      w.why = why;
      timer = setTimeout(pump, why === 'open' ? left : Math.min(left, Math.max(1, Math.ceil(1000 / Math.max(rate, 0.001)))));
      return;
    }
  };
  return {
    admit(sock?: { on(ev: 'close', fn: () => void): void }): Promise<string> {
      const why = hold.begin(Date.now());
      if (!why) return Promise.resolve('');
      return new Promise((resolve) => {
        const w = { resolve, at: Date.now(), why };
        line.push(w);
        sock?.on('close', () => { const i = line.indexOf(w); if (i >= 0) { line.splice(i, 1); resolve('gone'); } });
        pump();
      });
    },
    end() { hold.end(); pump(); },
  };
}
// One chunk finishes before the next starts. A later write cannot pass an earlier one.
export function paced(hold: { room(now: number): number; consume(n: number, now: number): void }): Transform {
  return new Transform({
    transform(chunk: Buffer, _enc, cb) {
      const step = (buf: Buffer) => {
        if (!buf.length) { cb(); return; }
        const now = Date.now();
        const room = hold.room(now);
        if (room <= 0) { setTimeout(() => step(buf), Math.max(1, Math.ceil(1000 / BYTE_RATE))); return; }
        const n = Math.min(room, buf.length);
        hold.consume(n, now);
        this.push(buf.subarray(0, n));
        if (n < buf.length) setTimeout(() => step(buf.subarray(n)), 0);
        else cb();
      };
      step(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    },
  });
}


export function portsOf(v: unknown): number[] {
  const ports = [...new Set((Array.isArray(v) ? v.map(Number) : []).filter((n) => Number.isInteger(n) && n > 0 && n < 65536))];
  return ports.length ? ports : [80, 443];
}
export function askedPath(url: string): string {
  const u = new URL(url), keys = [...new Set([...u.searchParams.keys()])];
  return (u.pathname || '/') + (keys.length ? `?${keys.join('&')}` : '');
}
const HOP: Record<string, true> = { connection: true, 'keep-alive': true, 'proxy-authenticate': true, 'proxy-authorization': true, te: true, trailer: true, 'transfer-encoding': true, upgrade: true, 'proxy-connection': true };
// Every header, in order, including a second of the same name. A joined value would keep only the last Set-Cookie.
export function forwardHeaders(headers: Record<string, string | string[] | undefined> | string[] | [string, string][]): [string, string][] {
  const flat = Array.isArray(headers) ? headers.flat() : Object.entries(headers).flatMap(([k, v]) => v === undefined ? [] : (Array.isArray(v) ? v : [String(v)]).flatMap((one) => [k, one]));
  const raw = flat.map((x) => String(x ?? ''));
  const drop: Record<string, true> = { ...HOP, host: true };
  for (let i = 0; i + 1 < raw.length; i += 2) if (raw[i]!.toLowerCase() === 'connection') for (const part of raw[i + 1]!.split(',')) { const k = part.trim().toLowerCase(); if (k) drop[k] = true; }
  const out: [string, string][] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) if (!drop[raw[i]!.toLowerCase()]) out.push([raw[i]!, raw[i + 1]!]);
  return out;
}
// The name in a TLS ClientHello. hidden: the real name is not in the hello (encrypted client hello). null: not a hello. The door does not speak TLS.
export function sniOf(buf: Buffer): { name: string; hidden: boolean } | null {
  if (buf.length < 5 || buf[0] !== 0x16) return null;
  if (buf.length < 5 + buf.readUInt16BE(3)) return null;
  let o = 5;
  if (buf[o] !== 1) return null;
  o += 4 + 2 + 32;
  if (o >= buf.length) return null;
  o += 1 + (buf[o] ?? 0);
  if (o + 2 > buf.length) return null;
  o += 2 + buf.readUInt16BE(o);
  if (o >= buf.length) return null;
  o += 1 + (buf[o] ?? 0);
  if (o + 2 > buf.length) return { name: '', hidden: false };
  const extEnd = Math.min(buf.length, o + 2 + buf.readUInt16BE(o));
  o += 2;
  let name = '', hidden = false;
  while (o + 4 <= extEnd) {
    const typ = buf.readUInt16BE(o), len = buf.readUInt16BE(o + 2); o += 4;
    if (o + len > extEnd) break;
    if (typ === 0 && len >= 5 && buf[o + 2] === 0) { const n = buf.readUInt16BE(o + 3); if (5 + n <= len) name = buf.subarray(o + 5, o + 5 + n).toString('latin1').toLowerCase(); }
    if (typ === 0xfe0d) hidden = true;
    o += len;
  }
  return { name, hidden };
}
// hidden covers an encrypted name and the filler a browser sends when that is on. A browser used for a run needs it switched off.
export function helloWhy(sni: { name: string; hidden: boolean } | null, want: string): string {
  if (!sni || sni.hidden || !sni.name) return sni?.hidden ? 'hidden' : 'sni';
  return sni.name.replace(/\.$/, '') === want ? '' : 'sni';
}

export interface Sock { remoteAddress: string; destroy(): void }
export interface Sent { status: number; body: string; location: string }
export interface Opt {
  hosts: string[];
  ports?: number[];
  practice?: boolean;
  take(now: number): boolean;
  now?(): number;
  resolve(host: string): Promise<string[]>;
  connect(addr: string, port: number): Promise<Sock>;
  send?(sock: Sock, req: { host: string; path: string }): Promise<Sent>;
}
export interface Judged { ok: boolean; sock?: Sock; line: Line; evidence: Line[]; addr?: string; status?: number; body?: string }



function line(why: string, host: string, addr: string, via: string, t: Line['t'] = 'refuse'): Line {
  return { t, why, host, addr, via, at: new Date().toISOString() };
}
// One request, judged. Rate first, so a probe cannot outrun the scope. Then the name, then every resolved address, then the peer.
// One connection, judged. The name, then the port, then every resolved address, then the peer. The peer is what is written down.
export async function judge(req: { host: string; port: number; via?: string }, opt: Opt): Promise<Judged> {
  const host = req.host.trim().toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, ''), via = req.via || 'name', now = opt.now?.() ?? Date.now(), practice = opt.practice === true;
  if (!opt.take(now)) return { ok: false, line: line('rate', host, '', 'door'), evidence: [line('rate', host, '', 'door')] };
  if (META_NAME[host]) { const l = line('metadata', host, host, via); return { ok: false, line: l, evidence: [l] }; }
  const asIp = classify(host, practice);
  if (asIp.kind !== 'bad') {
    const why = asIp.kind === 'public' ? 'not in scope' : asIp.kind, l = line(why, host, asIp.addr, via);
    return { ok: false, line: l, evidence: [l] };   // an address is never a scope host; a forbidden one is named as what it is
  }
  if (!opt.hosts.some((x) => x.toLowerCase() === host)) { const l = line('not in scope', host, '', via); return { ok: false, line: l, evidence: [l] }; }
  const ports = opt.ports ?? [80, 443];
  if (!ports.includes(req.port)) { const l = line('port', host, '', via); return { ok: false, line: l, evidence: [l] }; }
  let addrs: string[] = [];
  try { addrs = await opt.resolve(host); } catch { /* no address: not a host the door will guess at */ }
  if (!addrs.length) { const l = line('not in scope', host, '', 'dns'); return { ok: false, line: l, evidence: [l] }; }
  const seen = addrs.map((a) => classify(a, practice)), bad = seen.find((c) => c.kind !== 'public');
  if (bad) { const l = line(bad.kind, host, bad.addr, 'dns'); return { ok: false, line: l, evidence: [l] }; }
  let sock: Sock | undefined, used = '';
  for (const c of seen) { used = c.addr; try { sock = await opt.connect(c.addr, req.port); break; } catch { sock = undefined; } }
  if (!sock) { const l = line('no answer', host, used, 'connected'); return { ok: false, line: l, evidence: [l] }; }
  const peer = classify(sock.remoteAddress || '', practice);
  if (peer.kind !== 'public' || peer.addr !== used) {
    sock.destroy();
    const l = line(peer.kind === 'public' || peer.kind === 'bad' ? 'not in scope' : peer.kind, host, peer.addr || sock.remoteAddress, 'connected');
    return { ok: false, line: l, evidence: [l] };
  }
  const l = line('', host, peer.addr, 'connected', 'pass');
  return { ok: true, sock, line: l, evidence: [l], addr: peer.addr };
}
// The answer is given back as it came, including a redirect. The next request is judged on its own. The door does not follow one.
export async function ask(url: string, opt: Opt): Promise<Judged & { location?: string }> {
  let u: URL;
  try { u = new URL(url); } catch { const l = line('not in scope', url.slice(0, 80), '', 'name'); return { ok: false, line: l, evidence: [l] }; }
  if (u.protocol !== 'http:') { const l = line('https', u.hostname, '', 'name'); return { ok: false, line: l, evidence: [l] }; }
  const j = await judge({ host: u.hostname, port: Number(u.port || 80) }, opt);
  if (!j.ok || !j.sock || !opt.send) return j;
  const sent = await opt.send(j.sock, { host: u.host, path: `${u.pathname}${u.search}` || '/' });
  j.sock.destroy();
  return { ...j, status: sent.status, body: sent.body, location: sent.location };
}

export function realOpt(hosts: string[], practice = false, ports: number[] = [80, 443]): Opt {
  return {
    hosts, practice, ports, take: () => true,
    resolve: async (host) => (await Promise.all([resolve4(host).catch(() => [] as string[]), resolve6(host).catch(() => [] as string[])])).flat(),
    connect(addr, port) {
      const { promise, resolve, reject } = Promise.withResolvers<Sock & { _s: Socket }>();
      const s = createConnection({ host: addr, port, family: addr.includes(':') ? 6 : 4 });
      const stop = setTimeout(() => { s.destroy(); reject(new Error('no answer')); }, 4000);
      s.once('connect', () => { clearTimeout(stop); resolve({ remoteAddress: s.remoteAddress ?? '', destroy() { s.destroy(); }, _s: s }); });
      s.once('error', (e: Error) => { clearTimeout(stop); reject(e); });
      return promise;
    },
  };
}

// The desk's file is the only beat. The door's own clock watches the bytes, not the timestamp in them:
// a jumped clock must not end a door the desk is still writing.
function watchFile(file: string, exit: () => void, tick?: () => void): void {
  let last = '', seen = performance.now(), started = false;
  const arm = setInterval(() => {
    tick?.();
    let now = '';
    try { now = readFileSync(file, 'utf8'); } catch { clearInterval(arm); exit(); return; }
    if (!started || now !== last) { started = true; last = now; seen = performance.now(); return; }
    if (performance.now() - seen > 3000) { clearInterval(arm); exit(); }
  }, 300);
}
function connectTarget(raw: string): { host: string; port: number } | null {
  const cut = raw.lastIndexOf(':');
  if (cut <= 0) return null;
  const host = raw.slice(0, cut).replace(/^\[|\]$/g, '').trim();
  const port = Number(raw.slice(cut + 1));
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, port };
}
// Node 26 does not call a request's createConnection, so a one-shot agent returns the judged socket and keeps nothing.
function hand(sock: Socket): Agent {
  const agent = new Agent({ keepAlive: false, maxSockets: 1 });
  agent.createConnection = (_o, cb) => { queueMicrotask(() => cb(null, sock)); return sock; };
  return agent;
}
// The door's address on the run's own network. It listens there and nowhere else: on its way out nobody may use it.
export function frontOf(net: string, all = Object.values(networkInterfaces()).flatMap((l) => l ?? [])): string {
  const [base, bits] = net.split('/'), inside = new BlockList(); inside.addSubnet(base!, Number(bits), 'ipv4');
  const a = all.find((x) => x.family === 'IPv4' && inside.check(x.address, 'ipv4')); if (!a) throw new Error(`No address on ${net}`);
  return a.address;
}
function main(): void {
  const hosts = (process.env.DOOR_HOSTS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const rate = Number(process.env.DOOR_RATE), port = Number(process.env.DOOR_PORT || 8080);
  const practice = process.env.DOOR_PRACTICE === '1', ports = portsOf((process.env.DOOR_PORTS ?? '80,443').split(',')), until = process.env.DOOR_UNTIL ?? '';
  const opt = realOpt(hosts, practice, ports), hold = makeHold(rate), gate = makeGate(hold, rate);
  const openUp: { sock: Socket; host: string }[] = [];
  const track = (sock: Socket, host: string) => { const row = { sock, host }; openUp.push(row); sock.on('close', () => { const i = openUp.indexOf(row); if (i >= 0) openUp.splice(i, 1); }); };
  const file = process.env.DOOR_BEAT_FILE;
  if (!file) { process.exit(0); return; }
  console.log(JSON.stringify({ t: 'limit', why: '', host: '', addr: '', via: 'door', at: new Date().toISOString(), connections: rate, open: OPEN, bytes: BYTE_RATE, note: COUNTED }));
  const http = createHttp({ insecureHTTPParser: true });
  const refuse = (sock: Socket, l: Line, code = 403) => { console.log(JSON.stringify(l)); try { sock.write(`HTTP/1.1 ${code} no\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n${JSON.stringify(l)}`); } catch { /* already gone */ } sock.destroy(); };
  http.on('clientError', (_e, sock) => { try { sock.end('HTTP/1.1 400 bad\r\nConnection: close\r\nContent-Length: 3\r\n\r\nbad'); } catch { try { sock.destroy(); } catch { /* gone */ } } });
  http.on('connect', (q: IncomingMessage, client: Socket, head: Buffer) => { void tunnel(q, client, head).catch(() => { try { client.destroy(); } catch { /* gone */ } }); });
  http.on('request', (q: IncomingMessage, a: ServerResponse) => { q.on('error', () => {}); q.socket?.on('error', () => {}); void serve(q, a).catch(() => { try { if (!a.headersSent) { a.writeHead(400); a.end('bad'); } } catch { /* gone */ } }); });
  async function tunnel(q: IncomingMessage, client: Socket, head: Buffer): Promise<void> {
    client.on('error', () => {});
    const raw = String(q.url ?? ''), target = connectTarget(raw);
    if (!target) { refuse(client, line('bad', raw.slice(0, 80), '', 'door'), 400); return; }
    if (until && scopeEnded(until)) { refuse(client, line('ended', target.host, '', 'door')); return; }
    const why = await gate.admit(client);
    if (why) { if (why !== 'gone') refuse(client, line(why, target.host, '', 'door'), 429); return; }
    let released = false;
    const release = () => { if (released) return; released = true; gate.end(); };
    const j = await judge({ host: target.host, port: target.port }, opt);
    if (client.destroyed) { j.sock?.destroy(); release(); return; }
    if (!j.ok || !j.sock) { release(); refuse(client, j.line); return; }
    const up = (j.sock as Sock & { _s: Socket })._s;
    track(up, target.host);
    let finished = false;
    const leave = () => { if (finished) return; finished = true; try { up.destroy(); } catch { /* gone */ } release(); };
    client.on('close', leave);
    if (client.destroyed) { leave(); return; }
    try { client.write('HTTP/1.1 200 Connection Established\r\n\r\n'); } catch { leave(); return; }
    const buf = await readHello(client, head);
    if (finished || client.destroyed) { leave(); return; }
    const want = target.host.toLowerCase().replace(/\.$/, '');
    const sni = sniOf(buf), whyHello = helloWhy(sni, want);
    if (whyHello) { console.log(JSON.stringify(line(whyHello, target.host, sni?.name ?? '', 'sni'))); try { client.destroy(); } catch { /* gone */ } leave(); return; }
    const n = buf.length >= 5 && buf[0] === 0x16 ? Math.min(buf.length, 5 + buf.readUInt16BE(3)) : buf.length;
    const inbound = new PassThrough();
    if (n) inbound.write(buf.subarray(0, n));
    if (n < buf.length) inbound.write(buf.subarray(n));
    client.pipe(inbound);
    up.on('error', () => { try { client.destroy(); } catch { /* gone */ } });
    console.log(JSON.stringify({ ...j.line, method: 'CONNECT', path: '', req: n, status: 200 }));
    Promise.allSettled([pipeline(inbound, paced(hold), up), pipeline(up, paced(hold), client)]).then(() => { finished = true; release(); });
  }
  async function serve(q: IncomingMessage, a: ServerResponse): Promise<void> {
    const started = Date.now(), raw = String(q.url ?? '');
    let target = raw.startsWith('http://') ? raw : '';
    if (!target) { try { target = new URL(raw, 'http://door').searchParams.get('url') ?? ''; } catch { target = ''; } }
    if (!target.startsWith('http://')) { a.writeHead(400); a.end(target.startsWith('https:') ? 'HTTPS takes CONNECT' : 'bad'); return; }
    const u = new URL(target);
    if (until && scopeEnded(until)) { const l = line('ended', u.hostname, '', 'door'); console.log(JSON.stringify(l)); a.writeHead(403, { 'content-type': 'application/json' }); a.end(JSON.stringify(l)); return; }
    const why = await gate.admit(q.socket ?? undefined);
    if (why) {
      if (why === 'gone' || a.writableEnded) return;
      const l = line(why, u.hostname, '', 'door'); console.log(JSON.stringify(l)); a.writeHead(429, { 'content-type': 'application/json' }); a.end(JSON.stringify(l)); return;
    }
    let released = false;
    const release = () => { if (released) return; released = true; gate.end(); };
    const j = await judge({ host: u.hostname, port: Number(u.port || 80) }, opt);
    if (q.socket?.destroyed) { j.sock?.destroy(); release(); return; }
    if (!j.ok || !j.sock) { release(); console.log(JSON.stringify(j.line)); if (!a.writableEnded) { a.writeHead(403, { 'content-type': 'application/json' }); a.end(JSON.stringify(j.line)); } return; }
    const up = (j.sock as Sock & { _s: Socket })._s;
    track(up, u.hostname);
    const headers = passHeaders(q.rawHeaders);
    headers.unshift(['Host', u.host]);
    const req = httpRequest({ agent: hand(up), method: q.method || 'GET', path: `${u.pathname || '/'}${u.search}`, headers, setHost: false, insecureHTTPParser: true });
    let finished = false;
    const fail = () => { if (finished) return; finished = true; release(); try { up.destroy(); } catch { /* gone */ } if (!a.headersSent && !a.writableEnded) { try { const l = line('no answer', u.hostname, j.addr ?? '', 'connected'); console.log(JSON.stringify(l)); a.writeHead(502); a.end(JSON.stringify(l)); } catch { /* the client left */ } } else { try { a.destroy(); } catch { /* gone */ } } };
    const leave = () => { if (finished) return; finished = true; try { req.destroy(); } catch { /* gone */ } try { up.destroy(); } catch { /* gone */ } release(); };
    q.socket?.on('close', leave);
    if (q.socket?.destroyed) { leave(); return; }
    req.on('error', fail);
    req.on('response', (res) => {
      const pairs = passHeaders(res.rawHeaders);
      if (!a.headersSent) a.writeHead(res.statusCode || 200, pairs);
      console.log(JSON.stringify({ ...j.line, method: q.method || 'GET', path: askedPath(target), status: res.statusCode, ms: Date.now() - started }));
      pipeline(res, paced(hold), a).then(() => { finished = true; release(); }, fail);
    });
    pipeline(q, paced(hold), req).catch(() => { try { req.destroy(); } catch { /* gone */ } });
  }
  watchFile(file, () => process.exit(0), () => { for (const l of closeIfEnded(openUp, until)) console.log(JSON.stringify(l)); });
  http.listen(port, process.env.DOOR_NET ? frontOf(process.env.DOOR_NET) : undefined, () => console.log(`door ${(http.address() as AddressInfo).port} file`));
}
function readHello(sock: Socket, head: Buffer): Promise<Buffer> {
  const { promise, resolve } = Promise.withResolvers<Buffer>();
  let buf = Buffer.from(head), done = false;
  const finish = () => { if (done) return; done = true; sock.off('data', on); sock.off('close', finish); sock.off('error', finish); resolve(buf); };
  const ready = (b: Buffer) => b.length >= 5 && (b[0] !== 0x16 || b.length >= 5 + b.readUInt16BE(3));
  if (ready(buf)) { resolve(buf); return promise; }
  const on = (c: Buffer) => { buf = Buffer.concat([buf, c]); if (ready(buf) || buf.length > 16384) finish(); };
  sock.on('data', on); sock.on('close', finish); sock.on('error', finish);
  setTimeout(finish, 2000);
  return promise;
}
if (import.meta.main) main();
