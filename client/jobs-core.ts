// The owner's job search: what a record is, and the sums every view of it shares (the Jobs window, Today, the phone, the desk). No page, no disk.
export const STATES = [['found', 'Found'], ['preparing', 'Preparing'], ['ready', 'Ready'], ['applied', 'Applied'], ['interview', 'Interview'], ['offer', 'Offer'], ['closed', 'Closed']] as const;
export type State = typeof STATES[number][0];
export const stateName = (s: string): string => STATES.find(([id]) => id === s)?.[1] ?? s;
export const REASONS = ['Skipped', 'Rejected', 'Withdrawn', 'Expired', 'No answer', 'Accepted'] as const;
export const PAPERS = [['resume', 'Resume'], ['letter', 'Letter'], ['other', 'Other']] as const;

export interface Day { date: string; time: string; zone: string }   // 2027-01-02, 17:00 or '' (the end of that day), an IANA zone or '' (the desk's own)
export interface Was { at: number; by: string; chat?: string; what: string; from: string; to: string }
export interface Ask { state: State; reason: string; by: string; chat?: string; at: number }   // what a chat proposes and only the owner can say yes to
export interface Job {
  id: string; company: string; title: string; place: string; pay: string; url: string; via: string; state: State; reason: string;
  deadline: Day | null; next: string; nextDay: Day | null; why: string; watch: string; contacts: string; notes: string;
  papers: string[]; ask: Ask | null; score: number; about: string; made: number; at: number; rev: number;
  deadlineAt?: number; nextAt?: number;   // the two days as moments: the desk works them out
  history?: Was[];                        // only when one job is asked for
}
export interface Paper { id: string; kind: string; name: string; for: string; link: string; file: string; size: number; made: number; by: string }
export interface Book { v: string; zone: string; jobs: Job[]; papers: Paper[]; on: string[]; error?: string }

// The words of a record and how long each may be. A url is not here: it has a rule of its own.
export const TEXTS: Record<string, number> = { company: 200, title: 300, place: 200, pay: 200, via: 200, next: 500, why: 6000, watch: 6000, contacts: 6000, notes: 40000 };
export const LABEL: Record<string, string> = { company: 'Company', title: 'Role', place: 'Place', pay: 'Pay', url: 'Link', via: 'Found through', state: 'State', reason: 'Reason', deadline: 'Deadline', next: 'Next step', nextDay: 'When', why: 'Why it fits', watch: 'Watch out', contacts: 'Contacts', notes: 'Notes', papers: 'Papers', ask: 'Proposed', name: 'Name', for: 'What it is for', link: 'Google Docs link' };

export const FIELDS = [...Object.keys(TEXTS), 'url', 'deadline', 'nextDay'];   // what a chat may change with words
// What an answer to many at once says in one line, and which could not be read.
export const addedLine = (l: { id?: string; there?: boolean; error?: string }[]): string => { const bad = l.filter((x) => x.error).map((x) => x.error), there = l.filter((x) => x.there).length; return [`${l.length - bad.length - there} added`, there && `${there} there already`, bad.length && `${bad.length} not: ${bad.slice(0, 10).join('; ')}`].filter(Boolean).join(', '); };

// A link that may stand on the page: https, and no name or password in it. Else ''.
export function safeUrl(v: unknown): string {
  try { const u = new URL(String(v).trim()); return u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 2000 ? u.href : ''; } catch { return ''; }
}
// Two links with the same key are the same job. Only marks that surely say nothing but where the reader came from are left out: a ref or a source may be the number of the job.
const NOISE = /^(utm_.*|gh_src|lever-source|lever-origin|trk|trackingid|fbclid|gclid|mc_[ce]id)$/i;
export function linkKey(url: string): string {
  try {
    const u = new URL(url), own = /(^|\.)linkedin\.com$/.test(u.host), path = u.pathname.replace(/\/+$/, '');
    // Greenhouse shows one posting on two hosts, and gh_jid there only says its number again
    const green = /^(job-)?boards\.greenhouse\.io$/.test(u.host) ? /^\/[^/]+\/jobs\/(\d+)$/.exec(path)?.[1] : undefined;
    const q = [...u.searchParams].filter(([k, v]) => !NOISE.test(k) && !(own && /^refid$/i.test(k)) && !(green && k === 'gh_jid' && v === green)).map(([k, v]) => `${k}=${v}`).sort();
    return `${green ? 'boards.greenhouse.io' : u.host.replace(/^www\./, '')}${path}${q.length ? `?${q.join('&')}` : ''}${/^#[/!]/.test(u.hash) ? u.hash : ''}`;   // some sites name the job behind #/
  } catch { return ''; }
}

// 9:5, 0905, 17.30 or 17:30, as two digits and two digits. null: no time of day.
export function clock(v: string): string | null {
  const t = v.trim(); if (!t) return '';
  const m = /^(\d{1,2})[:.](\d{1,2})$/.exec(t) ?? /^(\d{2})(\d{2})$/.exec(t) ?? /^(\d{1,2})$/.exec(t); if (!m) return null;
  const h = Number(m[1]), n = Number(m[2] ?? 0);
  return h < 24 && n < 60 ? `${two(h)}:${two(n)}` : null;
}
const two = (n: number) => String(n).padStart(2, '0');

// What is due next on a job. A deadline counts until it is sent; a next step until the job is closed.
export interface Due { at: number; what: 'deadline' | 'next' }
type Dated = Pick<Job, 'state' | 'deadlineAt' | 'nextAt'>;
export function dueOf(j: Dated): Due | null {
  if (j.state === 'closed') return null;
  const l: Due[] = [];
  if (j.deadlineAt && ['found', 'preparing', 'ready'].includes(j.state)) l.push({ at: j.deadlineAt, what: 'deadline' });
  if (j.nextAt) l.push({ at: j.nextAt, what: 'next' });
  return l.sort((a, b) => a.at - b.at)[0] ?? null;
}
const midnight = (t: number, add = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add).getTime(); };
// The Due view: soonest first, in groups. What is under way but has no day stands at the end, so it is not forgotten; what was only found does not.
export function dueGroups<T extends Dated>(jobs: T[], now: number): { name: string; list: { job: T; due: Due | null }[] }[] {
  const all = jobs.map((job) => ({ job, due: dueOf(job) })), dated = all.filter((x) => x.due).sort((a, b) => a.due!.at - b.due!.at), from = (a: number, b: number) => dated.filter((x) => x.due!.at >= a && x.due!.at < b);
  return [
    { name: 'Overdue', list: from(-Infinity, now) }, { name: 'Today', list: from(now, midnight(now, 1)) }, { name: 'Next 7 days', list: from(midnight(now, 1), midnight(now, 8)) }, { name: 'Later', list: from(midnight(now, 8), Infinity) },
    { name: 'No date', list: all.filter((x) => !x.due && !['found', 'closed'].includes(x.job.state)) },
  ].filter((g) => g.list.length);
}
export const finds = (j: Job, words: string): boolean => {
  const t = [j.company, j.title, j.place, j.pay, j.via, j.why, j.watch, j.contacts, j.notes, j.next, j.reason, stateName(j.state)].join(' ').toLowerCase();
  return words.toLowerCase().split(/\s+/).every((w) => t.includes(w));
};

// "Fri 2 Jan 17:00", in the reader's own zone; the year when it is half a year away or more.
export const dayTime = (t: number, now = Date.now()): string => {
  const d = new Date(t), y = d.getFullYear(), part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-US', o);
  return `${part({ weekday: 'short' })} ${d.getDate()} ${part({ month: 'short' })}${Math.abs(t - now) < 180 * 864e5 ? '' : ` ${y}`} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
export const showDay = (d: Day | null): string => (d ? [d.date, d.time, d.zone].filter(Boolean).join(' ') : '');
