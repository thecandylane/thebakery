// The security record: one JSON object on a line for each thing a door refused, each phone that came or went, and each card that was answered. It is for a log reader, so the folder `record` holds these files and no other.
//   doors.jsonl  the desk writes it (server.ts, with the phone's door in it); on the mini its back does. The phone's front there runs as another account and has a `record` folder of its own, under its own data.
//   fence.jsonl  the engine writes it (gate.ts says when)
// One writer for each file. Over 2 MB a file becomes <name>.old.jsonl, and one old one is kept. The folder lies in Bakery Desk, which is shut for every fenced chat (fence.ts).
// Never in a line: a header's value but the Tailscale login, a cookie, a key, a pairing code, a query, a body, a command, words of a chat, a card's title. What looks like a key is left out (redact.ts).
//
// A flood: the same thing from the same source is one line, written when its minute is over, with how often it came. One source has at most LINES different lines a minute, then one that counts the rest; and there are at most
// SOURCES of them for a door, since a program of this Mac can name itself as it likes. What the caller is sure of (a phone let in, a card answered) is written at once and never counted in.
// A door never waits for this and never hears of it: a refusal only adds to a number in memory, and a file that cannot be written loses its lines.
import { appendFileSync, closeSync, fstatSync, mkdirSync, openSync, readSync, renameSync, statSync } from 'node:fs';
import { hostname } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { redact } from './redact.ts';

const MAX = 2 << 20, LONG = 200, PATH = 60, LINES = 30, SOURCES = 20;
export const machine = (): string => hostname().replace(/\.(local|lan)$/, '');
// Asked of the whole text: a key that is cut in two is no longer seen as one.
export const safe = (v: string, most: number): string => (!v || redact(v) !== v ? '' : v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, most));
// The end of a file of lines, for this account alone. True when the file was full and a new one began.
export function append(dir: string, name: string, text: string): boolean {
  const file = join(dir, `${name}.jsonl`); let turned = false;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { if (statSync(file).size > MAX) { renameSync(file, join(dir, `${name}.old.jsonl`)); turned = true; } } catch { /* the first line */ }
  appendFileSync(file, text, { mode: 0o600 }); return turned;
}
// A crash or a full disk can cut a line short: the next one starts on a line of its own.
const cutShort = (file: string): boolean => {
  let f: number; try { f = openSync(file, 'r'); } catch { return false; }
  try { const { size } = fstatSync(f), b = Buffer.alloc(1); return size > 0 && readSync(f, b, 0, 1, size - 1) === 1 && b[0] !== 10; } finally { closeSync(f); }
};

export type Door = 'desk' | 'phone' | 'line' | 'card' | 'fence';   // line: a browser that comes over the line (line.ts)
// who: a phone by its name and the start of its id, or the login of a stranger. chat: the chat a card stood in, or the one the fence refused. by: who answered a card; who is then that phone or that other chat.
export interface Event {
  door: Door; event: 'refused' | 'paired' | 'removed' | 'code-opened' | 'answered'; why?: string; method?: string; path?: string; who?: string;
  host?: string; chat?: string; card?: string; tool?: string; decision?: string; by?: 'owner' | 'phone' | 'chat' | 'unknown';
}
export interface SecurityRecord { note(e: Event, sure?: boolean): void; flush(): void }
const ORDER = ['why', 'method', 'path', 'who', 'host', 'chat', 'card', 'tool', 'decision', 'by'] as const;

// The folder beside `server`, or in a data folder with another name (the front's, a check's).
export const recordAt = (data: string): string => join(basename(data) === 'server' ? dirname(data) : data, 'record');
// A path as it may be written: nothing from a query on, also not an encoded one, and no run that is as long as a key.
export const pathOf = (url = ''): string => { const p = url.slice(0, 2000).split(/[?#;&=]|%(?:3f|23|3b|26|3d)/i)[0]!; return p.startsWith('/') ? p.replace(/[\w-]{32,}/g, '*').slice(0, PATH) : ''; };
export const loginOf = (v: unknown): string => (typeof v === 'string' && /^[^\s@]{1,80}@[^\s@]{1,80}$/.test(v) ? v : '');
export const phoneOf = (p: { id: string; name: string }): string => `${p.name.replace(/[^\w .-]/g, '').slice(0, 60)} ${p.id.slice(0, 8)}`;

export function securityRecord(dir: () => string, name: 'doors' | 'fence', minute = 60_000): SecurityRecord {
  interface Row { at: number; e: Event; count: number }
  interface Source { door: Door; rows: Map<string, Row>; more: Row | null; timer: ReturnType<typeof setTimeout> }
  const sources = new Map<string, Source>();
  const line = ({ at, e, count }: Row): string => {
    const said = ORDER.flatMap((k) => { const v = safe(String(e[k] ?? ''), k === 'path' ? PATH : LONG); return v ? [[k, v]] : []; });
    return JSON.stringify({ time: new Date(at).toISOString(), machine: machine(), door: e.door, event: e.event, ...Object.fromEntries(said), count }) + '\n';
  };
  const write = (rows: Row[]) => {
    if (!rows.length) return;
    try { const at = dir(); append(at, name, (cutShort(join(at, `${name}.jsonl`)) ? '\n' : '') + rows.map(line).join('')); } catch (e) { console.error('record:', (e as NodeJS.ErrnoException).code ?? 'not written'); }
  };
  const rowsOf = (key: string): Row[] => { const s = sources.get(key); if (!s) return []; clearTimeout(s.timer); sources.delete(key); return [...s.rows.values(), ...(s.more ? [s.more] : [])]; };
  return {
    note(e, sure = false) {
      try {
        const at = Date.now(); if (sure) { write([{ at, e, count: 1 }]); return; }
        let whose = JSON.stringify([e.door, e.who || e.chat || '']), s = sources.get(whose);
        if (!s && [...sources.values()].filter((x) => x.door === e.door).length >= SOURCES) { whose = e.door; s = sources.get(whose); }
        if (!s) {
          const timer = setTimeout(() => write(rowsOf(whose)), minute); timer.unref();
          sources.set(whose, s = { door: e.door, rows: new Map(), more: null, timer });
        }
        const key = JSON.stringify([e.event, ...ORDER.map((k) => e[k] ?? '')]), had = s.rows.get(key);
        if (had) had.count++;
        else if (s.rows.size < LINES) s.rows.set(key, { at, e, count: 1 });
        else if (s.more) s.more.count++;
        else s.more = { at, e: { door: e.door, event: 'refused', why: `more than ${LINES} different lines in a minute`, ...(whose === e.door ? {} : e.who ? { who: e.who } : { chat: e.chat }) }, count: 1 };
      } catch { /* the door goes on */ }
    },
    flush() { write([...sources.keys()].flatMap(rowsOf)); },
  };
}
// For a program of its own: what was counted is written when it ends, and it ends as it would have.
export function atEnd(flush: () => void): void {
  process.once('exit', flush);
  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.once(s, () => { flush(); process.kill(process.pid, s); });
}
