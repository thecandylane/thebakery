// What an app is held to at each call, the same wherever it runs: the desk asks here (app-net.ts, app-files.ts), and so does the page of the web version, which has no desk (portal/standin.ts). Nothing of Node in here.
export interface Ask { url: URL; method: string; headers: Record<string, string>; body?: Uint8Array; bytes: boolean }
export interface Answer { status: number; headers: Record<string, string>; body: string }   // body: text, or base64 when bytes were asked for
export const NET = { up: 1_000_000, down: 5_000_000, time: 30_000, hops: 5, once: 6, minute: 120 }, FILES = { read: 5_000_000, write: 1_000_000, list: 2000 };
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'PROPFIND', 'REPORT'];   // the last two: calendars and address books (CalDAV)
// What is the call's own to say. Origin and Referer: a program on this machine may let in by them.
const OURS = /^(host|connection|keep-alive|upgrade|te|trailer|transfer-encoding|content-length|expect|accept-encoding|origin|referer|cookie|proxy-.*|sec-.*)$/;
const no = (why: string): never => { throw new Error(why); };

// ---- the internet
// What an app said, made anew. address: what the owner typed, when the call is to that.
export function readAsk(v: any, address?: string): Ask {
  let url: URL;
  if (address) {
    url = new URL(address);
    if (v?.path !== undefined) { if (typeof v.path !== 'string' || v.path.length > 4000 || /^[a-z][a-z0-9+.-]*:|^[\\/]{2}|[\\\u0000-\u0020]/i.test(v.path)) no('Not a path'); url = new URL(v.path, url); if (url.host !== new URL(address).host) no('Not a path'); }
  } else { if (typeof v?.url !== 'string' || v.url.length > 8000) no('Not an address'); try { url = new URL(v.url); } catch { return no('Not an address'); } }
  if (url.username || url.password) no('No name or password in an address');
  url.hash = '';
  const method = v?.method === undefined ? 'GET' : String(v.method).toUpperCase(); if (!METHODS.includes(method)) no('Not a method');
  const headers: Record<string, string> = {}, given = v?.headers ?? {}; if (typeof given !== 'object' || Array.isArray(given) || Object.keys(given).length > 40) no('Headers are not right');
  for (const [k, x] of Object.entries(given)) { const n = k.toLowerCase(); if (!/^[a-z0-9-]{1,60}$/.test(n) || typeof x !== 'string' || x.length > 8000 || /[^\t\x20-\x7e]/.test(x)) no('Headers are not right'); if (!OURS.test(n)) headers[n] = x as string; }
  if (v?.body !== undefined && v.body !== null && typeof v.body !== 'string') no('A body is text');
  const body = typeof v?.body === 'string' ? new TextEncoder().encode(v.body) : undefined; if (body && (method === 'GET' || method === 'HEAD')) no(`${method} has no body`); if (body && body.length > NET.up) no('Too big to send');
  return { url, method, headers, ...(body ? { body } : {}), bytes: v?.bytes === true };
}
export const portOf = (u: URL): number => Number(u.port || (u.protocol === 'https:' ? 443 : 80));
// A host the manifest names is asked in this way alone.
export const onlyHttps = (u: URL): void => { if (u.protocol !== 'https:' || portOf(u) !== 443) no('Only https'); };
// So many calls of one app at once, and so many in a minute. It gives what to call when this one is over.
export function turns(max: { once: number; minute: number }): (app: string) => () => void {
  const open = new Map<string, number>(), lately = new Map<string, number[]>();
  return (app) => {
    const now = Date.now(), before = (lately.get(app) ?? []).filter((t) => now - t < 60_000); if ((open.get(app) ?? 0) >= max.once || before.length >= max.minute) no('Too many calls at once');
    lately.set(app, [...before, now]); open.set(app, (open.get(app) ?? 0) + 1);
    return () => { const n = (open.get(app) ?? 1) - 1; if (n) open.set(app, n); else open.delete(app); };
  };
}
// Told of each piece of an answer as it comes, unpacked: a small packed answer may be a huge one.
export const room = (most: number): ((n: number) => void) => { let all = 0; return (n) => { if ((all += n) > most) no('The answer is too big'); }; };
// Whether an app hears this header of an answer.
export const told = (name: string): boolean => !['set-cookie', 'connection', 'keep-alive', 'transfer-encoding', 'content-encoding', 'content-length'].includes(name);

// ---- the files the owner picked
// "Trip/one.jpg" as its parts. Hidden ones (.env, .git, .ssh) are not there for an app, and neither is a name with letters nobody sees, which some disks read as if they were not in it.
export function partsOf(v: unknown): string[] {
  if (v === undefined || v === null || v === '') return []; if (typeof v !== 'string' || v.length > 1000) return no('Not a name in it');
  const l = v.split('/'); if (l.length > 32 || !l.every((x) => x && x.length <= 255 && !x.startsWith('.') && !/[\\\p{Cc}\p{Cf}\u2028\u2029]/u.test(x))) no('Not a name in it');
  return l;
}
export const fileOnly = (parts: string[]): void => { if (parts.length) no('Only the file itself'); };
// from, size: a part of a big file. It gives where to read and how much, once the size of the file is known.
export function partOf(q: { from?: unknown; size?: unknown }): (whole: number) => { from: number; n: number } {
  const from = (q.from ?? 0) as number, size = q.size as number | undefined; if (!Number.isSafeInteger(from) || from < 0 || (size !== undefined && !(Number.isSafeInteger(size) && size > 0 && size <= FILES.read))) no('Not a part of a file');
  return (whole) => { const n = Math.max(0, Math.min(whole - from, size ?? Infinity)); if (n > FILES.read) no('Too big at once: read it in parts'); return { from, n }; };
}
