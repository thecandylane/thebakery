// The owner's calendars, read from Google's secret iCal addresses. Such an address opens the whole calendar to whoever has it: it stands only in DATA/calendar.json,
// no answer of the server and no error holds it, and it can only be read from, never written to.
declare const Temporal: any;   // node has it; the types come with a later TypeScript

export interface Ev { id: string; title: string; at: number; end: number; allDay: boolean; join: string }
interface When { day: number; sec: number | null; zone: string }   // day: days since 1970; sec: null is a whole day
export interface Item { uid: string; title: string; join: string; start: When; days: number; ms: number; rule: Record<string, string> | null; not: Set<number>; hidden: boolean }

// ---- days as numbers
export const DAY = 864e5, HERE = new Intl.DateTimeFormat().resolvedOptions().timeZone, WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const weekday = (d: number) => (((d + 4) % 7) + 7) % 7, parts = (d: number) => { const t = new Date(d * DAY), y = t.getUTCFullYear(), m = t.getUTCMonth(); return { y, m, d: t.getUTCDate(), len: new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), first: Date.UTC(y, m, 1) / DAY }; };
export const instant = (day: number, sec: number, zone: string): number => { const t = new Date(day * DAY + sec * 1000); return Temporal.PlainDateTime.from(t.toISOString().slice(0, 19)).toZonedDateTime(zone).epochMilliseconds; };
const at = (w: When, day = w.day): number => (w.sec === null ? instant(day, 0, HERE) : instant(day, w.sec, w.zone));
const known = new Map<string, boolean>();
export const zoneOk = (z: string): boolean => { if (!known.has(z)) { try { new Intl.DateTimeFormat('en', { timeZone: z }); known.set(z, true); } catch { known.set(z, false); } } return known.get(z)!; };

// ---- the file: lines of NAME;PARAM=x:value, long ones folded
const plain = (s = '') => s.replace(/\\([nN,;\\])/g, (_, c) => (/n/i.test(c) ? '\n' : c));
const CALLS = /(^|\.)(meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|webex\.com)$/;
const joinOf = (...from: (string | undefined)[]): string => {
  for (const u of from.flatMap((s) => plain(s).replace(/&amp;/g, '&').match(/https:\/\/[^\s"'<>\\]+/g) ?? [])) { try { if (CALLS.test(new URL(u).hostname)) return u; } catch { /* no link */ } }
  return '';
};
// Pure. Every event of the file; `me` is the address whose "no" hides an event.
export function parse(ics: string, me = ''): Item[] {
  const out: Item[] = [], moved = new Map<string, Set<number>>(), inside: string[] = [];
  let ev: Record<string, { par: string; v: string }[]> = {}, zone = HERE;
  const when = (p?: { par: string; v: string }): When | null => {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(p?.v.trim() ?? ''); if (!m) return null;
    const z = /;TZID="?([^";:]+)/i.exec(p!.par)?.[1] ?? '';   // ponytail: a zone that is no IANA name (an Outlook invitation) is read in the calendar's own zone; read VTIMEZONE when one shows a wrong hour
    return { day: Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) / DAY, sec: m[4] ? +m[4] * 3600 + +m[5]! * 60 + +m[6]! : null, zone: m[7] ? 'UTC' : z && zoneOk(z) ? z : zone };
  };
  const add = () => {
    const one = (k: string) => ev[k]?.[0], start = when(one('DTSTART')), uid = one('UID')?.v ?? ''; if (!start) return;
    const end = when(one('DTEND')), long = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(one('DURATION')?.v ?? ''), n = (i: number) => Number(long?.[i] ?? 0);
    const was = when(one('RECURRENCE-ID')); if (was) moved.set(uid, (moved.get(uid) ?? new Set()).add(at(was)));   // one of a series that was changed: it stands in the file on its own
    const no = me && (ev.ATTENDEE ?? []).some((a) => a.v.toLowerCase() === `mailto:${me.toLowerCase()}` && /;PARTSTAT=DECLINED/i.test(a.par));
    out.push({ uid, title: plain(one('SUMMARY')?.v).slice(0, 200) || 'Busy', join: joinOf(one('X-GOOGLE-CONFERENCE')?.v, one('URL')?.v, one('LOCATION')?.v, one('DESCRIPTION')?.v), start,
      days: start.sec === null ? Math.max(1, end ? end.day - start.day : n(1) * 7 + n(2)) : 0, ms: start.sec === null ? 0 : end ? Math.max(0, at(end) - at(start)) : ((n(1) * 7 + n(2)) * 86400 + n(3) * 3600 + n(4) * 60 + n(5)) * 1000,
      rule: one('RRULE') && !was ? Object.fromEntries(one('RRULE')!.v.split(';').map((x) => x.split('=') as [string, string])) : null,
      not: new Set((ev.EXDATE ?? []).flatMap((p) => p.v.split(',').map((v) => when({ par: p.par, v }))).filter((w) => w !== null).map((w) => at(w))),
      hidden: no || one('STATUS')?.v === 'CANCELLED' });
  };
  for (const line of ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^":;])*)*):(.*)$/s.exec(line); if (!m) continue;
    const [, name, par, v] = m as unknown as [string, string, string, string];
    if (name === 'BEGIN') { inside.push(v); if (v === 'VEVENT') ev = {}; } else if (name === 'END') { if (inside.pop() === 'VEVENT') add(); }
    else if (inside.at(-1) === 'VEVENT') (ev[name] ??= []).push({ par, v });
    else if (name === 'X-WR-TIMEZONE' && zoneOk(v)) zone = v;
  }
  for (const i of out) if (i.rule) for (const t of moved.get(i.uid) ?? []) i.not.add(t);
  return out.filter((i) => !i.hidden);
}

// Pure. Whether a repeat rule falls on a day. ponytail: what Google's own editor and Outlook write; BYDAY of a yearly rule counts within its month, BYSETPOS within a month, RDATE is not read
function falls(r: Record<string, string>, start: number): (d: number) => boolean {
  const S = parts(start), every = Math.max(1, Number(r.INTERVAL) || 1), nums = (k: string) => r[k]?.split(',').map(Number), months = nums('BYMONTH'), dates = nums('BYMONTHDAY'), pos = nums('BYSETPOS');
  const days = r.BYDAY?.split(',').map((x) => [parseInt(x, 10) || 0, WD.indexOf(x.slice(-2))] as const), wk = Math.max(0, WD.indexOf(r.WKST ?? 'MO')), week = (d: number) => (d - ((weekday(d) - wk + 7) % 7)) / 7;
  const fits = (d: number): boolean => {
    const p = parts(d), monthly = r.FREQ === 'MONTHLY' || r.FREQ === 'YEARLY';
    if (months ? !months.includes(p.m + 1) : r.FREQ === 'YEARLY' && p.m !== S.m) return false;
    if (dates && !dates.includes(p.d) && !dates.includes(p.d - p.len - 1)) return false;
    if (days) return days.some(([nth, w]) => w === weekday(d) && (!nth || !monthly || nth === Math.ceil(p.d / 7) || nth === -Math.ceil((p.len - p.d + 1) / 7)));
    return r.FREQ === 'WEEKLY' ? weekday(d) === weekday(start) : monthly && !dates ? p.d === S.d : true;
  };
  const turn: Record<string, (d: number) => number> = { DAILY: (d) => d - start, WEEKLY: (d) => week(d) - week(start), MONTHLY: (d) => (parts(d).y - S.y) * 12 + parts(d).m - S.m, YEARLY: (d) => parts(d).y - S.y }, of = turn[r.FREQ ?? ''];
  return (d) => {
    if (d === start) return true;
    if (!of || d < start || of(d) % every !== 0 || !fits(d)) return false;
    if (!pos || (r.FREQ !== 'MONTHLY' && r.FREQ !== 'YEARLY')) return true;
    const p = parts(d), all = Array.from({ length: p.len }, (_, i) => p.first + i).filter(fits), i = all.indexOf(d);
    return pos.includes(i + 1) || pos.includes(i - all.length);
  };
}

// Pure. What of these events touches the time from `from` to `to`, whole days first.
export function between(items: Item[], from: number, to: number): Ev[] {
  const out: Ev[] = [];
  for (const i of items) {
    const put = (day: number) => {
      const a = at(i.start, day), end = i.days ? instant(day + i.days, 0, HERE) : a + i.ms;
      if (a < to && (end > from || (a === end && a >= from)) && !i.not.has(a)) out.push({ id: `${i.uid} ${a}`, title: i.title, at: a, end, allDay: i.days > 0, join: i.join });
    };
    if (!i.rule) { put(i.start.day); continue; }
    const r = i.rule, on = falls(r, i.start.day), u = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d))?/.exec(r.UNTIL ?? ''), last = Math.ceil(to / DAY) + 1, count = Number(r.COUNT) || 0;
    const until = !u ? Infinity : u[4] ? Date.UTC(+u[1]!, +u[2]! - 1, +u[3]!, +u[4], +u[5]!, +u[6]!) : instant(Date.UTC(+u[1]!, +u[2]! - 1, +u[3]!) / DAY + 1, 0, i.start.sec === null ? HERE : i.start.zone) - 1;
    let n = 0;
    for (let d = count ? i.start.day : Math.max(i.start.day, Math.floor(from / DAY) - i.days - Math.ceil(i.ms / DAY) - 1); d <= last; d++) {   // a rule with a count is counted from its start
      if (!on(d)) continue;
      if (count && ++n > count) break;
      if (at(i.start, d) > until) break;
      put(d);
    }
  }
  return out.sort((x, y) => Number(y.allDay) - Number(x.allDay) || x.at - y.at || x.end - y.end);
}

// ---- the address
const LINK = /^https:\/\/calendar\.google\.com\/calendar\/ical\/([^/?#]+)\/private-[^/?#]+\/basic\.ics$/, STAND_IN = /^http:\/\/127\.0\.0\.1:\d+\/([^/?#]+)\/basic\.ics$/;   // the second only on a test desk
const ownerOf = (link: string): string | null => { const m = LINK.exec(link) ?? (process.env.DESK_TEST ? STAND_IN.exec(link) : null); try { return m && decodeURIComponent(m[1]!); } catch { return null; } };
export async function read(link: string): Promise<Item[]> {
  const me = ownerOf(link); if (me === null) throw new Error('Not a secret iCal address');
  let r: Response, text = ''; try { r = await fetch(link, { redirect: 'error', signal: AbortSignal.timeout(20000) }); text = await r.text(); } catch { throw new Error('Google did not answer'); }   // what fetch says may hold the address
  if (r.status === 404 || r.status === 403) throw new Error('Google does not know this address');
  if (!r.ok || !text.startsWith('BEGIN:VCALENDAR')) throw new Error('Google did not answer');
  return parse(text, me);
}
