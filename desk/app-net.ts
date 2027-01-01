// The one way an app reaches the internet: the desk makes the call for it. Neither its page nor its server part ever has a socket; both ask here (apps.ts), and each hop of each call is looked at anew.
//   named   a host its manifest names: https, port 443, an address of the public internet
//   typed   the address the owner typed for it: that host and port alone. A private or local address only when the owner typed that very number (or "localhost"); a name that leads to one is refused
// The address a name leads to is looked up once for each hop, checked, and then dialled as a number: a name that changes in between changes nothing.
import { request as plain } from 'node:http';
import type { IncomingMessage, RequestOptions } from 'node:http';
import { request as secure } from 'node:https';
import { isIP, isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { addressesOf, publicAddress } from './engine/server/gate.ts';
import { NET, onlyHttps, portOf, room, told, turns } from './app-rules.ts';
import type { Answer, Ask } from './app-rules.ts';

export { readAsk } from './app-rules.ts';
export const LIMITS = NET;
const no = (why: string): never => { throw new Error(why); };

// What the owner typed, as an address to keep; or why it is not one.
export function readAddress(v: unknown): string {
  const t = typeof v === 'string' ? v.trim().replace(/^webcals?:/i, 'https:') : ''; if (!t || t.length > 2000) no('Not an address');
  let u: URL; try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`); } catch { return no('Not an address'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') no('Only http and https'); if (u.username || u.password) no('No name or password in an address');
  if (u.hostname.startsWith('[')) no('Not an IPv6 address yet'); if (isIPv4(u.hostname) && !typedNumber(u.hostname)) no('Not an address of one machine');
  u.hash = ''; return u.href;
}
const typedNumber = (ip: string): boolean => { const a = Number(ip.split('.')[0]); return a > 0 && a < 224; };
// A call, or where one was sent on to, is still to what the owner typed: the same host and port; from plain http also to https of the same host.
export const fits = (u: URL, typed: string): boolean => { const t = new URL(typed); return u.hostname === t.hostname && (u.protocol === t.protocol && portOf(u) === portOf(t) || t.protocol === 'http:' && portOf(t) === 80 && u.protocol === 'https:' && portOf(u) === 443); };

const mine = (ip: string): boolean => ip.startsWith('127.') || Object.values(networkInterfaces()).some((l) => l?.some((n) => n.address === ip));
export interface Dial { host: string; port: number; tls: boolean; ca?: string }
// find, dial: the checks' own names and wire. shut: ports of this machine no app reaches, typed or not: the desk's, the engine's and the phone's.
export interface Deps { shut: () => number[]; find?: (host: string) => Promise<{ address: string }[]>; dial?: (address: string, port: number, u: URL) => Dial; limits?: Partial<typeof LIMITS> }
export function netDoor(o: Deps) {
  const max = { ...LIMITS, ...o.limits }, find = o.find ?? ((h: string) => addressesOf(h, undefined, 300, 2)), start = turns(max);

  async function addressOf(u: URL, typed: boolean): Promise<string> {
    const h = u.hostname;
    if (typed && (isIPv4(h) || h === 'localhost')) { const ip = h === 'localhost' ? '127.0.0.1' : h; if (!typedNumber(ip)) no('Not an address of one machine'); if (mine(ip) && o.shut().includes(portOf(u))) no('This port is the desk’s own'); return ip; }
    if (isIP(h.replace(/^\[|\]$/g, '')) || h === 'localhost' || !h.includes('.')) no('A named internet host is required');
    const all = await find(h), at = all.find((a) => publicAddress(a.address))?.address;
    return at ?? no(all.length ? 'This name leads into a private network' : 'No such name');
  }
  function hop(a: Ask, address: string, signal: AbortSignal, more: Record<string, string>): Promise<IncomingMessage> {
    return new Promise((done, fail) => {
      const u = a.url, d = o.dial?.(address, portOf(u), u) ?? { host: address, port: portOf(u), tls: u.protocol === 'https:' }, opt: RequestOptions & { servername?: string; ca?: string } = {
        host: d.host, port: d.port, path: u.pathname + u.search, method: a.method, agent: false, signal, maxHeaderSize: 32_768, ...(d.tls ? { servername: isIPv4(u.hostname) ? '' : u.hostname, ...(d.ca ? { ca: d.ca } : {}) } : {}),
        headers: { 'user-agent': 'Bakery', ...a.headers, ...more, host: u.host, connection: 'close', 'accept-encoding': 'gzip, deflate, br', ...(a.body ? { 'content-length': String(a.body.length) } : {}) },
      };
      const q = (d.tls ? secure : plain)(opt, done); q.on('error', fail); q.end(a.body);
    });
  }
  // Its text or bytes, unpacked, and never more than the limit: a small packed answer may be a huge one.
  function whole(r: IncomingMessage, signal: AbortSignal): Promise<Buffer> {
    const how = String(r.headers['content-encoding'] ?? '').toLowerCase().trim(), un = how === 'gzip' || how === 'x-gzip' ? createGunzip() : how === 'br' ? createBrotliDecompress() : how === 'deflate' ? createInflate() : !how || how === 'identity' ? null : undefined;
    if (un === undefined) { r.destroy(); return Promise.reject(new Error('The answer could not be read')); }
    return new Promise((done, fail) => {
      const parts: Buffer[] = [], from = un ?? r, put = room(max.down), end = (e: Error) => { fail(e); r.destroy(); un?.destroy(); };
      signal.addEventListener('abort', () => end(signal.reason as Error), { once: true }); r.on('error', end); r.on('aborted', () => end(new Error('The answer broke off'))); un?.on('error', () => end(new Error('The answer could not be read')));
      from.on('data', (c: Buffer) => { try { put(c.length); parts.push(c); } catch (e) { end(e as Error); } }); from.on('end', () => done(Buffer.concat(parts))); if (un) r.pipe(un);
    });
  }

  return {
    // lets: asked before each hop with where it goes; throws when that is not granted. on: what the desk adds for a hop (a sign-in), never heard by the app. hide: what must not come back to it. ended: the right was taken back.
    async fetch(app: string, ask: Ask, way: { typed: boolean; lets: (u: URL) => void; on?: (u: URL) => Record<string, string>; hide?: string[] }, ended: AbortSignal): Promise<Answer> {
      way.lets(ask.url); const over = start(app);
      const late = new AbortController(), t = setTimeout(() => late.abort(new Error('It took too long')), max.time), signal = AbortSignal.any([ended, late.signal]);
      const cut = new Promise<never>((_y, n) => { signal.addEventListener('abort', () => n(signal.reason), { once: true }); }); cut.catch(() => { /* its race hears it */ });
      const go = async (): Promise<Answer> => {
        for (let a = ask, i = 0; ; i++) {
          way.lets(a.url); if (!way.typed) onlyHttps(a.url);
          const address = await addressOf(a.url, way.typed); signal.throwIfAborted(); way.lets(a.url);
          const r = await hop(a, address, signal, way.on?.(a.url) ?? {}), code = r.statusCode ?? 0, to = r.headers.location;
          if (![301, 302, 303, 307, 308].includes(code) || !to) {
            const veil = veiler(way.hide ?? []), body = veil(a.method === 'HEAD' ? (r.destroy(), Buffer.alloc(0)) : await whole(r, signal)), headers: Record<string, string> = {};
            for (const [k, v] of Object.entries(r.headers)) if (typeof v === 'string' && told(k)) headers[k] = veil(Buffer.from(v)).toString();
            return { status: code, headers, body: body.toString(a.bytes ? 'base64' : 'utf8') };
          }
          r.destroy(); if (i >= max.hops) no('Sent on too often');
          let url: URL; try { url = new URL(to, a.url); } catch { return no('Sent on to what is no address'); }
          if (url.username || url.password) no('No name or password in an address'); url.hash = '';
          const drop = code === 303 && a.method !== 'HEAD' || code < 303 && a.method === 'POST', { authorization: _, ...rest } = a.headers, { body: __, ...bare } = a;
          a = { ...(drop ? { ...bare, method: 'GET' } : a), url, headers: url.origin === a.url.origin ? a.headers : rest };
        }
      };
      const run = go(); run.catch(() => { /* its race hears it */ });
      try { return await Promise.race([run, cut]); } catch (e) { throw plainly(e as NodeJS.ErrnoException, signal); } finally { clearTimeout(t); late.abort(new Error('It is over')); over(); }
    },
  };
}
// A host may send back what it was sent (an echo, an error page): the sign-in is made stars there, as it is and in the forms such pages write it in. A host that changes it some other way is not seen through.
export function veiler(hide: string[]): (b: Buffer) => Buffer {
  const forms = [...new Set(hide.flatMap((h) => { const b = Buffer.from(h); return [h, encodeURIComponent(h), JSON.stringify(h).slice(1, -1), h.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), b.toString('base64'), b.toString('base64').replace(/=+$/, ''), b.toString('base64url'), b.toString('hex')]; }))].filter((x) => x.length >= 4).sort((a, b) => b.length - a.length).map((x) => Buffer.from(x));
  return (b) => { for (const f of forms) if (b.includes(f)) { const parts: Buffer[] = []; let at = 0; for (let i = b.indexOf(f); i >= 0; i = b.indexOf(f, at)) { parts.push(b.subarray(at, i), Buffer.from('***')); at = i + f.length; } b = Buffer.concat([...parts, b.subarray(at)]); } return b; };
}
// The desk's own words. A fault of the wire names the number that was dialled, and an app must not learn where a name leads.
function plainly(e: NodeJS.ErrnoException, signal: AbortSignal): Error {
  if (signal.aborted && signal.reason instanceof Error) return signal.reason;
  if (!e.code) return e;
  return new Error(e.code === 'NONAME' ? 'No such name, or no network' : /CERT|TLS|SSL|SIGNATURE|ISSUER/.test(e.code) ? 'Its certificate is not right' : 'It does not answer');
}
export type Net = ReturnType<typeof netDoor>;
