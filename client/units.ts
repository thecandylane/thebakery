// Sizes, ages and clock times as the owner reads them: one copy, for the page and the desk. Times are 24-hour, in this machine's zone.

// unit: 1024 for memory, 1000 for disk and Trash, as macOS counts each.
export function size(bytes: number, unit = 1000): string {
  const round = (x: number) => (x < 10 ? Math.round(x * 10) / 10 : Math.round(x));
  let n = bytes, i = 0;
  while (i < 4 && round(n) >= unit) { n /= unit; i++; }
  return `${round(n)} ${['B', 'KB', 'MB', 'GB', 'TB'][i]}`;
}

export const ago = (ms: number, now = Date.now()): string => { const m = Math.max(0, Math.floor((now - ms) / 60000)); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`; };

// How long something took or takes: seconds, then minutes. Under a second there is nothing to say.
export function span(ms: number): string {
  const s = Math.floor(ms / 1000), m = Math.floor(s / 60);
  return !(s > 0) ? '' : m < 1 ? `${s}s` : m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

// By calendar day, not by 24 hours: what was done last night is yesterday.
export function daysAgo(t: number, now = Date.now()): string {
  const day = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
  const n = day(now) - day(t);
  return n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}

const two = (n: number) => String(n).padStart(2, '0');
export const hhmm = (t: number = Date.now()): string => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };

export const when = (t: number, now = Date.now()): string => (Math.abs(t - now) > 20 * 36e5 ? `${new Date(t).toLocaleDateString('en-US', { weekday: 'short' })} ${hhmm(t)}` : hhmm(t));

// How long the owner's proof holds, in the Lab pane.
export const openUntil = (iso: string): string => `Open until ${hhmm(Date.parse(iso))}`;
