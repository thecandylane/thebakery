// Whether a scope is complete enough to start an outside run, and the date window. Pure: no clock, no network.
// A start before the first day or after the last is the same as no scope. The permission is stored, never fetched.


const HOST = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function today(d = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function realDay(s: string): boolean {
  const m = DAY.exec(s); if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]), t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}
// Exact names only. An address, a wildcard, localhost or a metadata name is not a host a scope may name.
export function hostsOf(v: unknown): string[] | null {
  const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,]+/) : [];
  const hosts = [...new Set(raw.map((x) => String(x).trim().toLowerCase().replace(/\.$/, '')).filter(Boolean))];
  if (!hosts.length || hosts.length > 40) return null;
  if (hosts.some((h) => !HOST.test(h) || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.split('.').every((p) => /^\d+$/.test(p)))) return null;
  return hosts;
}
export interface ScopeFields { permission?: string; hosts?: string[]; forbidden?: string; rate?: number; from?: string; to?: string }
// '' when a start may proceed. Anything else is why it must not. `today` is YYYY-MM-DD, the machine's date.
export function gap(s: ScopeFields, day: string): string {
  if (!s.permission || !/^(https?:\/\/\S+|\/\S+|\.\/\S+)$/.test(s.permission)) return 'A scope needs its permission';
  if (!s.hosts?.length) return 'A scope needs its hosts';
  if (!s.forbidden?.trim()) return 'A scope needs what is forbidden';
  if (typeof s.rate !== 'number' || !Number.isFinite(s.rate) || s.rate <= 0 || s.rate > 100) return 'A scope needs its rate';
  if (!s.from || !s.to || !realDay(s.from) || !realDay(s.to) || s.from > s.to) return 'A scope needs its dates';
  if (!realDay(day)) return 'A scope needs its dates';
  if (day < s.from) return 'This scope has not started';
  if (day > s.to) return 'This scope has ended';
  return '';
}
