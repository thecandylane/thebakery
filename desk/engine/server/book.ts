// The book: what this engine saw happen, one line of JSON for each fact, only added to. Nobody has to remember to write it, no model is asked for it, and what is shown of it is made from it (page.ts).
// It lies in bakery-fence, which is shut for every fenced chat. No words of a chat go in but the first line of what a helper said at its end. A line that may hold a key is left out (redact.ts).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { append, machine, safe } from './record.ts';

// began: a helper's first turn. turn: how one ended, and what sort of failure it was (of any chat then). done: it said so. checked: the project's check command ran then (check.ts). cleaned: what was stopped, freed, and what became of its work tree; with names: what a chat had left running and nobody used (strays.ts), or, with how: made, what it had made outside its folder (made.ts). guard: memory.ts stopped a program. engine: it started. leftovers: how many folders belong to nobody (leftovers.ts).
export type Kind = 'began' | 'turn' | 'done' | 'checked' | 'cleaned' | 'archived' | 'guard' | 'engine' | 'leftovers';
export interface Fact {
  at: number; k: Kind; id?: string; title?: string; project?: string; lead?: string; machine?: string; pid?: number;
  tree?: string; branch?: string; commit?: string; open?: number;   // open: files that are not committed
  how?: string; why?: string; said?: string; programs?: number; mb?: number; undone?: number; gb?: number; program?: string; names?: string; passed?: number; failed?: number; skipped?: number; secs?: number; count?: number;
}
const LONG = 200, LONGER = ['project', 'tree', 'names'];
let home = '', known = new Map<string, { title?: string; project?: string }>(), begun = new Set<string>(), pid = 0, all: Fact[] = [];
const file = (old = '') => join(home, 'bakery-fence', `book${old}.jsonl`);
const read = (f: string): Fact[] => { try { return readFileSync(f, 'utf8').split('\n').flatMap((l) => { try { const x = JSON.parse(l); return typeof x?.at === 'number' && typeof x.k === 'string' ? [x] : []; } catch { return []; } }); } catch { return []; } };
export const facts = (): readonly Fact[] => all;

const learn = (f: Fact) => {
  if (f.k === 'engine') pid = f.pid ?? 0;
  if (!f.id) return;
  if (f.k === 'began') begun.add(f.id);
  const had = known.get(f.id); known.set(f.id, { title: f.title ?? had?.title, project: f.project ?? had?.project });
};
export function bindBook(at: string) {
  home = at; known = new Map(); begun = new Set(); pid = 0;
  all = home ? [...read(file('.old')), ...read(file())] : []; for (const f of all) learn(f);
}
export const hasBegun = (id: string) => begun.has(id);

// Never throws: what the book tells of must happen all the same. A chat's name and project, once written, are filled in later: when its work tree is gone nobody can say them.
export function wrote(k: Kind, f: Omit<Fact, 'at' | 'k'>, at = Date.now()) {
  if (!home) return;
  const given = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined));
  const line: Record<string, unknown> = { at, k, ...(f.id ? known.get(f.id) : {}), ...given, ...(k === 'began' || k === 'engine' ? { machine: machine() } : {}) };
  for (const [n, v] of Object.entries(line)) if (typeof v === 'string') { const s = safe(v, LONGER.includes(n) ? 4096 : LONG); if (s) line[n] = s; else delete line[n]; }
  try {
    // The line break in front: a line that a crash cut short does not take this one with it.
    if (append(join(home, 'bakery-fence'), 'book', '\n' + JSON.stringify(line))) all = read(file('.old'));
    all.push(line as unknown as Fact); learn(line as unknown as Fact);
  } catch (e) { console.error('book:', (e as Error).message); }
}
// This plugin is loaded again more often than the engine starts.
export function engineSeen(now: number) { if (now && now !== pid) wrote('engine', { pid: now }); }
