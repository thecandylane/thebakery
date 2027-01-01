// A program that a chat or a fenced terminal started and that takes the machine's memory is stopped before macOS has to restart: three tests without an end took 90 GB in 100 seconds on a machine with 16.
// One over a third of the machine's memory goes, and of a chat whose programs hold over half together the largest. Whose it is is proven as in sweep.ts. The chat's own agent program and what began with it stay, and virtual machines.
// Every look is one ps. Only when that says that somebody may be over a limit it is asked whose they are.
// ponytail: ps leaves out what macOS has compressed. A growing program is over the limit before that, but on a machine that is already full it may be compressed while still below; top's MEM column has it all, at a much higher cost.
import { totalmem } from 'node:os';
import { basename } from 'node:path';
import { wrote } from './book.ts';
import { HELPER } from './helpers.ts';
import { carriers, cwdsNow, key, moreNow, procsNow, rssNow, safeOf, START, theirs, type More, type Proc } from './sweep.ts';
import { exists, fromChat, markOf, recordReport } from './tell.ts';
import { listOf, projectAt, rootsOf, type ToolAgent, type ToolsPaseo } from './tools.ts';

export const LOOK = 3000;   // at 1 GB a second, as it was, that is 3 GB late
export const VM = /^(?:\S*\/)?(?:qemu-system-\S+|limactl|colima|krunkit|vfkit)(?: |$)|\/(?:OrbStack|Docker)\.app\/|\/Virtualization\.framework\//;
const GB = (n: number) => (n / 2 ** 30).toFixed(1).replace(/\.0$/, '') + ' GB';

// The chat's own program: what hangs right below the engine, and what is in its group and began with it or right below it. It starts its commands in groups of their own.
export function ownOf(all: Proc[], more: Map<number, More>, safe: Set<number>): (p: Proc) => boolean {
  const by = new Map(all.map((p) => [p.pid, p]));
  return (p) => {
    let top = p; while (by.has(top.ppid) && !safe.has(top.ppid)) top = by.get(top.ppid)!;
    if (!safe.has(top.ppid)) return false;   // it no longer hangs below the engine
    const a = more.get(p.pid)?.group, b = more.get(top.pid)?.group;
    return p === top || !a || !b || (a === b && (p.ppid === top.pid || Date.parse(p.born) - Date.parse(top.born) < START));
  };
}
export interface Over { p: Proc; had: number; sum: number }   // sum: what they held together, when that was the reason; else 0
export function tooMuch(found: Proc[], had: (p: Proc) => number, one: number, all: number): { out: Over[]; rest: number } {
  const out: Over[] = []; let rest = found.reduce((s, p) => s + had(p), 0);
  for (const p of [...found].sort((a, b) => had(b) - had(a))) {
    const n = had(p); if (n <= one && rest <= all) break;
    out.push({ p, had: n, sum: n > one ? 0 : rest }); rest -= n;
  }
  return { out, rest };
}

interface Deps { home: string; engine(): number; paseo(): ToolsPaseo | undefined; total: number; rss: typeof rssNow; procs: typeof procsNow; more: typeof moreNow; cwds: typeof cwdsNow; roots(cwd: string): string[]; kill(pid: number): void }
export function memoryGuard(o: Pick<Deps, 'home' | 'engine' | 'paseo'> & Partial<Deps>): () => Promise<void> {
  const d: Deps = { total: totalmem(), rss: rssNow, procs: procsNow, more: moreNow, cwds: cwdsNow, roots: (cwd) => rootsOf(o.home, cwd), kill: (pid) => process.kill(pid, 'SIGKILL'), ...o }, one = d.total / 3, half = d.total / 2;
  // As of the last full look: what each held, the most that one chat's programs held together, and who is large and stays.
  let last = new Map<string, number>(), most = half, known = new Set<string>(), busy = false;
  const look = async () => {
    const engine = d.engine(), paseo = d.paseo(); if (!engine || !paseo) return;
    const now = await d.rss(); let grew = 0; for (const [k, n] of now) grew += Math.max(0, n - (last.get(k) ?? 0));
    if (most + grew <= half && ![...now].some(([k, n]) => n > one && !known.has(k))) return;   // no chat can have passed a limit since
    const [all, more] = await Promise.all([d.procs(), d.more()]), keep = [engine, process.pid], safe = safeOf(all, keep);
    if (!keep.every((pid) => safe.has(pid))) return;   // the engine is not seen: then nothing is proven
    const had = (p: Proc) => now.get(key(p)) ?? 0, own = ownOf(all, more, safe), mayGo = (p: Proc) => !VM.test(more.get(p.pid)?.command ?? '');
    const stop = (x: Over, chat?: ToolAgent) => { try { d.kill(x.p.pid); wrote('guard', { program: basename((more.get(x.p.pid)?.command ?? '').split(' ')[0]!) || 'a program', gb: Math.round(x.had / 2 ** 30 * 10) / 10, ...(chat && { id: chat.id, title: chat.title ?? undefined, project: projectAt(chat.cwd, d.home) }) }); console.log('stopped', x.p.pid, 'with', GB(x.had), 'of memory'); return true; } catch { return false; } };   // it ended by itself
    const below = (l: Proc[], id: string) => theirs(all, l, new Map(l.map((p) => [p.pid, '/'])), ['/'], id, keep);   // before anybody asked where they work
    let top = 0, sure = true; const chats = new Set<number>();
    for (const id of new Set(all.flatMap((p) => (p.ids.length === 1 ? p.ids : [])))) {
      const mine = carriers(all, id, keep), maybe = below(mine, id); for (const p of maybe) chats.add(p.pid);
      const sum = maybe.reduce((s, p) => s + had(p), 0); if (sum <= half && !maybe.some((p) => had(p) > one)) { top = Math.max(top, sum); continue; }
      try {
        const chat = await exists(paseo, id); if (!chat) continue;   // another engine's
        const at = await d.cwds(mine.map((p) => p.pid)); if (!at.size) throw new Error('nobody could say where they work');
        const { out, rest } = tooMuch(theirs(all, mine, at, d.roots(chat.cwd), id, keep).filter((p) => !own(p) && mayGo(p)), had, one, half); top = Math.max(top, rest);
        for (const x of out) if (stop(x, chat)) await say(paseo, chat, x, more.get(x.p.pid)?.command ?? '', d.total).catch((e) => console.error('memory:', e.message));
      } catch (e) { sure = false; console.error('memory:', (e as Error).message); }
    }
    // A fenced terminal: its shell says itself that the program was killed. An engine that was started behind a fence gave the mark to everybody.
    const shells = all.some((p) => safe.has(p.pid) && p.fenced) ? [] : all.filter((p) => p.fenced && !p.ids.length && !chats.has(p.pid) && !safe.has(p.pid));
    if (below(shells, '').some((p) => had(p) > one && !known.has(key(p)))) try {
      const at = await d.cwds(shells.map((p) => p.pid)), roots = listOf<any>(await (paseo as any).terminals.list({}), 'entries', 'terminals').flatMap((t) => (t.cwd ? d.roots(t.cwd) : []));
      for (const p of theirs(all, shells, at, roots, '', keep)) if (had(p) > one && mayGo(p)) stop({ p, had: had(p), sum: 0 });
    } catch (e) { sure = false; console.error('memory:', (e as Error).message); }
    last = now; most = sure ? top : half; known = new Set(sure ? [...now].filter(([, n]) => n > one).map(([k]) => k) : []);
  };
  return async () => { if (busy || process.platform !== 'darwin') return; busy = true; try { await look(); } finally { busy = false; } };
}

// A chat at work hears it in its turn, before it starts the same again. One that ended its turn: its lead hears it, and without a lead the chat itself.
async function say(paseo: ToolsPaseo, chat: ToolAgent, x: Over, command: string, total: number) {
  const words = `Stopped to save this machine's memory: ${command.replace(/\s+/g, ' ').slice(0, 300)}. It had ${GB(x.had)}${x.sum ? `, the largest of this chat's programs, which had ${GB(x.sum)} together` : ''}, of ${GB(total)} in all. Do not start it again without a limit.`;
  const self = fromChat({ ...chat, title: 'The Bakery' }, words), shut = !!chat.archivedAt || !!markOf(chat), report = 'memory:' + key(x.p);
  if (!shut && (chat.activeTurn || chat.status === 'running')) try { await paseo.agents.ref(chat.id).send!(self, { activeTurnBehavior: 'steer' }); return; } catch { /* then as if it had ended */ }
  const lead = chat.metadata?.[HELPER] && chat.parentAgentId ? await exists(paseo, chat.parentAgentId).catch(() => null) : null, to = lead && !lead.archivedAt ? lead.id : shut ? '' : chat.id;
  if (to) recordReport(chat.id, report, { to, from: chat.id, at: Date.now(), report: chat.id + ':' + report, text: to === chat.id ? self : fromChat(chat, words) });
}
