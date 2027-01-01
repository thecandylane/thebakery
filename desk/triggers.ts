// What starts a workflow by itself: the clock, a ticket that is started, an agent that is done. This holds when each fires, that it ran, and why it did not; the run is started by the desk (server.ts),
// which refuses a second one in a space. A trigger never tries again by itself: the next time is the next ticket, turn or hour.
import { randomUUID } from 'node:crypto';
import type { Trigger } from '../flows/types.ts';

export const DAYS = ['all', 'work', '1', '2', '3', '4', '5', '6', '0'];   // every day, Monday to Friday, or one day of the week as Date counts it
const LATE = 3600000;   // a Mac that slept starts a run up to an hour late; after that the time is missed
// Pure. The last time at or before `now` this clock stood for, in ms; 0 when there is none in a week.
export function lastDue(days: string, time: string, now: number): number {
  const [h, m] = time.split(':').map(Number), d = new Date(now);
  for (let i = 0; i < 8; i++) { const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i, h, m), w = t.getDay(); if (t.getTime() <= now && (days === 'all' || (days === 'work' ? w > 0 && w < 6 : days === String(w)))) return t.getTime(); }
  return 0;
}
// An agent of a trigger's space. asked: when it was last written to; own: a run made it; cut: its last turn was stopped or failed.
export interface Seen { id: string; working: boolean; waits: boolean; asked: number; own: boolean; cut: boolean }
export interface Deps { load(): Promise<unknown>; save(l: Trigger[]): Promise<void>; start(t: Trigger, by: { text?: string; agent?: string }): Promise<{ id: string }>; agents(t: Trigger): Promise<Seen[]>; now?: () => number }

export function triggers({ load, save, start, agents, now = Date.now }: Deps) {
  let list: Trigger[] = [], busy = false;
  const ready = load().then((l) => { if (Array.isArray(l)) list = l; }, () => { /* none yet */ }), keep = () => save(list);
  const fire = async (t: Trigger, by: { text?: string; agent?: string } = {}): Promise<string> => {
    try {
      if (!by.agent && (await agents(t).catch(() => [])).some((a) => !a.own && (a.working || a.waits))) throw new Error('Another agent is at work here');   // the commit at the end would take its changes too
      const { id } = await start(t, by); t.ran = { at: now(), run: id }; delete t.not; await keep(); return id;
    } catch (e) { t.not = { at: now(), why: (e instanceof Error ? e.message : String(e)).slice(0, 200) }; await keep(); return ''; }
  };
  const missed = async (t: Trigger, at: number, why: string) => { t.not = { at, why }; await keep(); };
  async function clock(t: Trigger) {
    const due = lastDue(t.days!, t.time!, now()); if (!due || due <= t.seen) return;
    t.seen = due; await keep();   // written down first: a desk that ends now does not start it twice
    if (now() - due > LATE) await missed(t, due, 'The Mac slept, or the desk was closed'); else await fire(t);
  }
  async function done(t: Trigger) {
    const l = await agents(t), was = t.was, next = Object.entries({ ...was, ...Object.fromEntries(l.map((a) => [a.id, [a.asked, a.working || a.waits] as [number, boolean]])) }).sort((x, y) => y[1][0] - x[1][0]).slice(0, 200);
    // Kept in the file, and before a run starts: a turn that ends while the desk is closed counts at its next look, and none counts twice. One that is not in the list now keeps its place: Paseo may be starting.
    if (JSON.stringify(Object.fromEntries(next)) !== JSON.stringify(was)) { t.was = Object.fromEntries(next); await keep(); }
    if (!was) return;   // the first look only learns how things stand
    for (const a of l) {
      const p = was[a.id]; if (a.own || a.working || a.waits || a.cut || (p && !p[1] && p[0] === a.asked)) continue;
      if (l.some((x) => x.working || x.waits)) { await missed(t, now(), 'Another agent is at work here'); continue; }   // when that one is done, its run takes both
      await fire(t, { agent: a.id });
    }
  }
  return {
    ready,
    list: () => list.map(({ seen: _s, was: _w, ...t }) => t),
    async tick(): Promise<void> {
      await ready; if (busy) return; busy = true;
      try { for (const t of [...list]) if (!t.off) await (t.on === 'clock' ? clock(t) : t.on === 'agent' ? done(t) : null)?.catch(() => { /* Paseo is away: the next look */ }); } finally { busy = false; }
    },
    // A ticket was started: the run that took it, or '' when no trigger is on there. One that can't run says why: a plain agent in its place would work in the files of the run that is there.
    async ticket(project: string, text: string): Promise<string> {
      await ready; const t = list.find((x) => x.on === 'ticket' && !x.off && x.project === project); if (!t) return '';
      const run = await fire(t, { text }); if (!run) throw new Error(t.not!.why); return run;
    },
    async put(o: Omit<Trigger, 'id' | 'seen'>, id = ''): Promise<{ id: string }> {
      await ready; const old = list.find((x) => x.id === id); if (id && !old) throw new Error('no such trigger');
      if (o.on !== 'clock' && list.some((x) => x !== old && x.on === o.on && x.space === o.space)) throw new Error('This space has one');
      const t: Trigger = { ...(old ? { ran: old.ran, not: old.not, off: old.off } : {}), ...o, id: old?.id ?? randomUUID().slice(0, 8), seen: now() };   // a time already past today is not made up for
      list = old ? list.map((x) => (x === old ? t : x)) : [...list, t]; await keep(); return { id: t.id };
    },
    async turn(id: string, on: boolean): Promise<void> { await ready; const t = list.find((x) => x.id === id); if (!t) throw new Error('no such trigger'); if (on) { delete t.off; t.seen = now(); } else t.off = true; delete t.was; await keep(); },
    async drop(id: string): Promise<void> { await ready; list = list.filter((x) => x.id !== id); await keep(); },
  };
}
