// The desk's own door. Every /live/* call names a key only the app knows: the server makes a new one at each start, in DATA/door.json, a file of this user alone that every fence shuts
// (fence.ts: the desk's data folder), and the app (app.mjs) reads it fresh for each request, so an update or a restart locks nobody out. The door is shut from the start: no key, no entry.
// Until 2026-12-26 it stayed open until the app had used the key once, for an app from before the door; a new install was open until then. Only a test desk (DESK_TEST) keeps that rule, so the
// checks and trials that drive one need no key; DESK_DOOR=shut shuts a test desk too (door.check.ts).
// The file is written by hold(), which the server calls once the port is its own: only loading the server's code (a check does) must not put a key there that nobody answers to. That locked the owner out
// on 2026-12-23. Should another program still write its key there, the server that holds the port puts its own back at the next refused call.
// What it is not: a wall against an agent with no fence. That one runs as the owner and can read the file, as it can read everything of the owner's.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';

export const HEADER = 'x-bakery-door';
// The key between the two halves of the mini's phone service: 64 hex figures in a file of the reader alone. Each half has a copy of its own (the steps are in phone-pack.ts).
export function backKey(file: string): string {
  let s; try { s = lstatSync(file); } catch { throw new Error(`There is no key at ${file}`); }
  if (!s.isFile() || s.uid !== process.getuid!() || s.mode & 0o077) throw new Error(`The key at ${file} is not a file of this account alone`);
  const key = readFileSync(file, 'utf8').trim(); if (!/^[0-9a-f]{64}$/.test(key)) throw new Error(`The key at ${file} is not 64 hex figures`);
  return key;
}
export interface Door { hold(): void; shut(): boolean; lets(req: Pick<IncomingMessage, 'headers'>): boolean; pass(): Record<string, string> }
// given: the key the owner put down for the phone's front on the mini (phone-front.ts). No app comes there, so it opens to that key alone, and writes no file.
// open: a test desk, open until a key has come once (above).
export function makeDoor(data: string, given = '', open = false): Door {
  const file = join(data, 'door.json'), key = given || randomBytes(32).toString('base64url'), mine = Buffer.from(key);
  const read = (): { key?: string; shut?: boolean } => { try { return JSON.parse(readFileSync(file, 'utf8')) ?? {}; } catch { return {}; } };   // {}: the first start
  let shut = !!given || !open || read().shut === true, held = false;
  const put = () => { mkdirSync(data, { recursive: true, mode: 0o700 }); writeFileSync(file + '.new', JSON.stringify({ key, shut }), { mode: 0o600 }); renameSync(file + '.new', file); };
  return {
    hold() { if (given) return; held = true; put(); },
    shut: () => shut,
    pass: () => Object.fromEntries(shut ? [[HEADER, key]] : []),   // what a server of this same process says at the door (phone-door.ts). While a test desk is open nothing: that would shut it
    lets(req) {
      const said = req.headers[HEADER]; if (said === undefined && !shut) return true;
      const his = Buffer.from(String(said ?? '')), ok = his.length === mine.length && timingSafeEqual(his, mine);
      if (ok && !shut) { shut = true; put(); } else if (!ok && held && read().key !== key) put();
      return ok;   // a wrong key is never let in, also while the door is open
    },
  };
}
