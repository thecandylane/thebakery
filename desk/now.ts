// The page of each project (engine/server/page.ts) in the brain, as its note `now`: a chat on any machine reads there who works, waits or is done, and nobody has to write it.
// The owner's desk on the MacBook alone writes it, by the `ref` program, which keeps its own sign-in. Only when the page changed, at most every ten minutes a project, and again until it is saved: the brain is away whenever its machine is.
// ponytail: the brain keeps each earlier version of a note as a note of its own; ten minutes keeps that to some dozens a day.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { redact } from '../node/redact.ts';
import { clock, inMain, pageOf, type Part } from './engine/server/page.ts';

export interface Machine { host: string; label: string; parts: Part[] | null }   // null: it does not answer
export interface Home { name: string; local: string }   // the owner's project in the sidebar that a folder belongs to, and its folder on this machine, '' when it has none here
type Saved = Record<string, { hash: string; at: number }>;
interface Deps { machines(): Promise<Machine[]>; homeOf(host: string, path: string): Home | null; write(project: string, body: string): Promise<void>; load(): Promise<Saved>; save(s: Saved): Promise<unknown>; every?: number; again?: number }

// The brain's own name for a project: small letters, digits and hyphens. ponytail: two projects whose folders have one name share a page.
export const brainName = (path: string) => basename(path).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63);

export function nowPages(d: Deps) {
  const every = d.every ?? 600_000, again = d.again ?? 300_000, last = new Map<string, Part[]>(); let busy = false, rest = 0, off = false;
  const look = async (now: number) => {
    const machines = await d.machines(), away = machines.filter((m) => !m.parts).map((m) => m.label), saved = await d.load(), pages = new Map<string, { local: string; parts: { machine: string; part: Part }[] }>();
    for (const m of machines) {
      if (m.parts) last.set(m.host, m.parts);
      for (const part of last.get(m.host) ?? []) { const at = d.homeOf(m.host, part.project); if (!at?.name) continue; const p = pages.get(at.name) ?? { local: '', parts: [] }; p.local ||= at.local; p.parts.push({ machine: m.label, part }); pages.set(at.name, p); }
    }
    for (const [name, p] of pages) {
      const had = saved[name]; if (had && now - had.at < every) continue;
      // main moves on this machine first: a branch made elsewhere may be in it already, though its own machine does not know.
      if (p.local) for (const x of p.parts) x.part = { ...x.part, done: (await Promise.all(x.part.done.map(async (r) => (await inMain(p.local, r.commit!) ? [] : [r])))).flat() };
      const page = pageOf(p.parts), body = page + (away.length ? `\n\nDoes not answer, so this is what it said last: ${away.join(', ')}.` : ''), hash = createHash('sha256').update(body).digest('hex');
      if (had ? had.hash === hash : !page) continue;
      await d.write(name, `Written by the Bakery itself, ${clock(now)}, from what the engines of ${machines.map((m) => m.label).join(' and ')} saw. It is written again only when something changed. bakery_look gives the same for one machine, as of now.\n\n${body}\n`);
      saved[name] = { hash, at: now }; await d.save(saved);
    }
  };
  return async (now = Date.now()) => {
    if (busy || off || now < rest) return;
    busy = true; try { await look(now); } catch (e) { rest = now + again; if ((e as NodeJS.ErrnoException).code === 'ENOENT') off = true; else console.error('now:', (e as Error).message); } finally { busy = false; }
  };
}

// The body goes in by stdin, so no page stands in the list of programs. Not there at all: ENOENT, and nothing is tried again until the desk starts anew.
export const toBrain = (ref: string, wait = 120_000) => (project: string, body: string): Promise<void> => new Promise((ok, no) => {
  const c = spawn(ref, ['brain', 'note', '--project', project, '--slug', 'now', '--kind', 'note', '--title', `Now in ${project}: who works, what waits for the owner, what is done and not in main, what ended last`, '--tag', 'bakery,now', '--source', 'the Bakery desk'], { stdio: ['pipe', 'ignore', 'pipe'], timeout: wait, killSignal: 'SIGKILL' });
  let err = ''; c.stderr.on('data', (x) => { err = (err + x).slice(0, 4000); }); c.stdin.on('error', () => { /* it ended before it read all */ });
  c.on('error', no); c.on('close', (code, signal) => (code === 0 ? ok() : no(new Error(`the brain did not take the page of ${project}: ${signal ? 'it took too long' : redact(err).trim().split('\n')[0]!.slice(0, 200) || 'exit ' + code}`))));
  c.stdin.end(body);
});

// Does the brain answer now? Only "could not be reached" and no answer in time say no: without the program, or with a sign-in it refuses, nobody can tell.
export const brainAnswers = (ref: string, wait = 20_000): Promise<boolean> => new Promise((ok) => {
  if (!ref) return ok(true);
  const c = spawn(ref, ['brain', 'projects'], { stdio: ['ignore', 'ignore', 'pipe'], timeout: wait, killSignal: 'SIGKILL' });
  let err = ''; c.stderr.on('data', (x) => { err = (err + x).slice(0, 4000); });
  c.on('error', () => ok(true)); c.on('close', (code, signal) => ok(!signal && (code === 0 || !err.includes('could not be reached'))));
});
