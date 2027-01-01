// What the Baker asks of the desk the owner sits at, when that desk is on another machine than the Baker: something on its screen, the notes, the job search, tickets, the Estate, the Lab, workflows.
// That desk holds one question open at this engine and answers what comes (desk/baker-desk.ts there); nobody goes to it, so no door opens on it. While it sleeps, the Baker hears so at once and goes on.
import { randomUUID } from 'node:crypto';

export interface Hand { id: string; chat: string; kind: 'act' | 'tool'; name: string; args: Record<string, unknown> }
export interface Reply { ok: boolean; text: string }
export const AWAY = 'The desk the owner sits at is away (asleep or closed), and this is done there. Go on with the rest';
interface Open extends Hand { end: (r: Reply) => void }
const queue: Open[] = [], out = new Map<string, Open>(), takers: ((h: Open) => void)[] = [];
let last = -Infinity, listed: unknown[] = [];
const BREATH = 5000;   // between two questions of that desk
const there = () => takers.length > 0 || Date.now() - last < BREATH || out.size > 0;
const give = (h: Open): Hand => { out.set(h.id, h); const { end: _, ...hand } = h; return hand; };

export function nextHand(wait: number, catalog?: unknown[]): Promise<Hand | null> {
  if (catalog) listed = catalog; last = Date.now(); const first = queue.shift(); if (first) return Promise.resolve(give(first));
  return new Promise((done) => {
    const take = (h: Open) => { clearTimeout(t); last = Date.now(); done(give(h)); };
    const t = setTimeout(() => { takers.splice(takers.indexOf(take), 1); last = Date.now(); done(null); }, wait); t.unref?.(); takers.push(take);
  });
}
export const doneHand = (id: string, r: Reply): boolean => { const h = out.get(id); last = Date.now(); h?.end(r); return !!h; };
export function askHand(q: Omit<Hand, 'id'>, wait: number): Promise<Reply> {
  if (!there()) return Promise.resolve({ ok: false, text: AWAY }); if (queue.length + out.size >= 30) return Promise.resolve({ ok: false, text: 'That desk is busy. Try again' });
  return new Promise((done) => {
    const h: Open = { ...q, id: randomUUID(), end: (r) => { clearTimeout(t); out.delete(h.id); const at = queue.indexOf(h); if (at >= 0) queue.splice(at, 1); done(r); } };
    const t = setTimeout(() => h.end({ ok: false, text: queue.includes(h) ? AWAY : 'That desk did not answer in time. Look whether it was done before you try again' }), wait); t.unref?.();
    const desk = takers.pop(); if (desk) desk(h); else queue.push(h);
  });
}
export const handsThere = (): { there: boolean; catalog: unknown[] } => ({ there: there(), catalog: there() ? listed : [] });
