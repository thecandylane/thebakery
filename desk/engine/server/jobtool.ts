// bakery_jobs: a chat works with the owner's job search. The records are the desk's (desk/jobs.ts): what a chat asks waits here until the desk fetches it, and the desk's answer goes back to the chat.
// The desk holds one question open (nextJobs), so nothing is polled. Whether the project may, and what a chat may not do, is decided there and not here.
import { randomBytes } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { copyIn } from './outputs.ts';

const FETCH_MS = 15_000, ANSWER_MS = 60_000, HOLD_MS = 25_000, PDF = 25e6, WORDS = 400_000;
export interface JobCall { id: string; chat: string; by: string; project: string; args: Record<string, unknown>; file: string; name: string }   // file: a copy of what the chat named, for the desk to take

const line: JobCall[] = [], open = new Map<string, { taken: boolean; end: (said: string, bad?: boolean) => void }>();
let swept: Promise<unknown> | undefined;   // the copies a stopped engine left go once
let held: ((l: JobCall[]) => void) | undefined;
const hand = () => { if (!held || !line.length) return; const give = held; held = undefined; const l = line.splice(0); for (const c of l) { const o = open.get(c.id); if (o) o.taken = true; } give(l); };

// The desk asks; it is answered when a chat wants something, or empty after a while. A newer question takes the place of an older one, whose desk is gone.
export function nextJobs(wait = HOLD_MS): Promise<JobCall[]> {
  held?.([]);
  return new Promise((done) => {
    const timer = setTimeout(() => { if (held === give) { held = undefined; done([]); } }, wait); timer.unref?.();
    const give = (l: JobCall[]) => { clearTimeout(timer); done(l); };
    held = give; hand();
  });
}
export const doneJob = (id: string, said: string, bad: boolean): void => open.get(id)?.end(said, bad);

export async function askJobs(home: string, me: { id: string; cwd: string; title?: string | null }, project: string, space: string, args: Record<string, unknown>, o: { signal?: AbortSignal; fetch?: number; answer?: number } = {}): Promise<string> {
  if (JSON.stringify(args).length > WORDS) throw new Error('That is too much at once. Send fewer jobs');
  if (args.dry !== undefined && typeof args.dry !== 'boolean') throw new Error('dry is true or false. Nothing was written');
  if (args.do === 'add') args = { ...args, dry: args.dry === true };   // always said: the desk refuses a list without it, because an engine that does not know dry would write a trial
  const id = randomBytes(8).toString('hex'), dir = join(home, 'bakery-fence', 'jobs'), given = typeof args.file === 'string' ? args.file : '';
  const c: JobCall = { id, chat: me.id, by: String(me.title ?? '').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ').trim().slice(0, 80) || 'A chat', project, args, file: '', name: '' };
  try {
    if (given) { await (swept ??= rm(dir, { recursive: true, force: true })); c.file = join(dir, id); }
    return await new Promise<string>((yes, no) => {
      const timers = [setTimeout(() => { if (!open.get(id)?.taken) end('The desk does not answer. Nothing was changed', true); }, o.fetch ?? FETCH_MS), setTimeout(() => end('No answer from the desk. It may have been done: list before you try again', true), o.answer ?? ANSWER_MS)];
      const stop = () => end('Stopped. It may have been done: list before you try again', true);
      const end = (said: string, bad = false) => { if (!open.delete(id)) return; for (const t of timers) clearTimeout(t); o.signal?.removeEventListener('abort', stop); const i = line.indexOf(c); if (i >= 0) line.splice(i, 1); if (bad) no(new Error(said)); else yes(said); };
      open.set(id, { taken: false, end }); if (o.signal?.aborted) return stop(); o.signal?.addEventListener('abort', stop, { once: true });
      void (given ? copyIn(me, space, given, c.file, PDF).then((f) => { c.name = basename(f.at).slice(0, 200); }) : Promise.resolve()).then(() => { if (open.has(id)) { line.push(c); hand(); } }, (e: Error) => end(e.message, true));
    });
  } finally { if (c.file) await rm(c.file, { force: true }); }
}
