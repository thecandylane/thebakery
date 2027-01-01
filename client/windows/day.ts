// The sums of the day line, without a page: times in ms, lengths in minutes.
export interface Ev { id: string; title: string; at: number; end: number; allDay: boolean; join: string; which: string }
const MIN = 60000, HOUR = 60 * MIN;
export const len = (m: number): string => [Math.floor(m / 60) ? `${Math.floor(m / 60)}h` : '', m % 60 ? `${m % 60}m` : ''].filter(Boolean).join(' ') || '0m';

// The hours on show: nine to six, and further when something is earlier or later.
export function hours(evs: Ev[], from: number, to: number, now: number): [number, number] {
  const nine = new Date(from).setHours(9), six = new Date(from).setHours(18), seen = now >= from && now < to ? [now] : [];
  const a = Math.min(nine, ...evs.map((e) => Math.max(from, e.at)), ...seen), b = Math.max(six, ...evs.map((e) => Math.min(to, e.end)), ...seen);
  return [from + Math.floor((a - from) / HOUR) * HOUR, Math.min(to, from + Math.ceil((b - from) / HOUR) * HOUR)];
}
// Events at the same time stand side by side: each gets a lane, of as many as its bunch needs.
export function lanes(evs: Ev[]): { ev: Ev; lane: number; of: number }[] {
  const out: { ev: Ev; lane: number; of: number }[] = []; let bunch: typeof out = [], ends: number[] = [];
  const close = () => { for (const x of bunch) x.of = ends.length; bunch = []; ends = []; };
  for (const ev of [...evs].sort((x, y) => x.at - y.at || y.end - x.end)) {
    if (ends.every((t) => t <= ev.at)) close();
    let lane = ends.findIndex((t) => t <= ev.at); if (lane < 0) lane = ends.length;
    ends[lane] = Math.max(ev.end, ev.at + MIN);
    const x = { ev, lane, of: 1 }; bunch.push(x); out.push(x);
  }
  close();
  return out;
}
// The free time before each event to come, when it is 45 minutes or more.
export function gaps(evs: Ev[], from: number): { at: number; end: number }[] {
  const out: { at: number; end: number }[] = []; let t = from;
  for (const e of [...evs].sort((x, y) => x.at - y.at)) { if (e.at - t >= 45 * MIN) out.push({ at: t, end: e.at }); t = Math.max(t, e.end); }
  return out;
}
// The meeting to go to: one that is about to start or began in the last ten minutes, else the one that still runs.
export const upNext = (evs: Ev[], now: number): Ev | undefined => { const l = evs.filter((e) => e.end > now); return l.find((e) => e.at > now - 10 * MIN) ?? l[0]; };
