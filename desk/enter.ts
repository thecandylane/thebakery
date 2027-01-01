// The way into the desk for a browser, on a server without a screen (BAKERY_WEB=1, set by desk/linux/bakery.sh). On the Mac the app names the desk's key at each call (door.ts); a browser has no such app.
//   sudo bakery open     makes a link: good once, for ten minutes. The desk still listens on that machine only, so the browser comes through an ssh tunnel.
//   GET /live/enter      takes the code of the link and gives the browser a cookie of its own, for 30 days. The key itself never goes to a browser.
// In DATA, which every fence shuts: enter.json, the hash of the code that is open; browsers.json, the hashes of the cookies. sudo bakery open --shut takes all browsers out.
// What it does not stop: a page of another program on the reader's own 127.0.0.1 gets the cookie too when they open it (a cookie knows no port). Path=/live keeps it from most of them.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

const COOKIE = 'bakery-desk', CODE_MS = 600_000, DAYS = 30, MOST = 20;
export const ENTER = 'On the server, run: sudo bakery open';
const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const read = <T>(f: string, none: T): T => { try { return JSON.parse(readFileSync(f, 'utf8')) ?? none; } catch { return none; } };
const put = (data: string, name: string, v: unknown): void => { mkdirSync(data, { recursive: true, mode: 0o700 }); const f = join(data, name); writeFileSync(f + '.new', JSON.stringify(v), { mode: 0o600 }); renameSync(f + '.new', f); };

// The code of a new link. The one before it is no longer good.
export function openLink(data: string, now = Date.now()): string { const code = randomBytes(24).toString('base64url'); put(data, 'enter.json', { hash: sha(code), until: now + CODE_MS }); return code; }
export function shutAll(data: string): void { for (const f of ['enter.json', 'browsers.json']) rmSync(join(data, f), { force: true }); }

export interface WebDoor { host(h: string): boolean; lets(req: Pick<IncomingMessage, 'headers'>): boolean; enter(req: Pick<IncomingMessage, 'url'>, res: ServerResponse): void }
export function webDoor(data: string, now: () => number = Date.now): WebDoor {
  type One = { hash: string; until: number };
  const known = (): One[] => read<One[]>(join(data, 'browsers.json'), []).filter((b) => b.until > now());
  return {
    // The tunnel may have another port at the reader's end. The name must still be this machine's own, or a site of the web could point here.
    host: (h) => /^(127\.0\.0\.1|localhost):\d{1,5}$/.test(h),
    lets(req) {
      const said = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`).exec(String(req.headers.cookie ?? ''))?.[1];
      return !!said && known().some((b) => same(b.hash, sha(said)));
    },
    enter(req, res) {
      const code = new URL(req.url ?? '/', 'http://localhost').searchParams.get('code') ?? '', open = read<One | null>(join(data, 'enter.json'), null);
      const head = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
      if (!open || !(open.until > now()) || !same(open.hash, sha(code))) { res.writeHead(403, { ...head, 'Content-Type': 'text/plain; charset=utf-8' }); res.end(`This link is used or too old. ${ENTER}\n`); return; }
      rmSync(join(data, 'enter.json'), { force: true });   // good once
      const key = randomBytes(32).toString('base64url');
      put(data, 'browsers.json', [...known(), { hash: sha(key), until: now() + DAYS * 864e5 }].slice(-MOST));
      res.writeHead(303, { ...head, Location: '/', 'Set-Cookie': `${COOKIE}=${key}; Path=/live; HttpOnly; SameSite=Strict; Max-Age=${DAYS * 86400}` }); res.end();
    },
  };
}
// node desk/enter.ts [--shut]: run on the server as the Bakery's own user, by the bakery command
if (import.meta.main) {
  const { DATA } = await import('./host-link.ts');
  if (process.argv.includes('--shut')) shutAll(DATA); else console.log(openLink(DATA));
}
