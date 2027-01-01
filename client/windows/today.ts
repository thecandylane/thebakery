import { connect, el, on, send } from './window.ts';
import type { Thread } from '../types.ts';
import { gaps, hours, lanes, len, upNext } from './day.ts';
import type { Ev } from './day.ts';
import { hhmm } from '../units.ts';
import { dayTime, dueGroups } from '../jobs-core.ts';
import type { Job } from '../jobs-core.ts';

// The owner's day, what is due on their jobs, and their tickets. The tickets stand by how far they are. On the right of each the one thing to do next: the agent on it, else its pull request, else Start.
interface Pr { n: string; state: string; url: string; comments: number }
interface Ticket { key: string; title: string; url: string; group: string; prs: Pr[] }
const app = document.getElementById('app')!, GROUPS = [['doing', 'In progress'], ['review', 'In review'], ['todo', 'To do']] as const;
const LOOK: Record<string, [string, string]> = { needs: ['needs you', 'bg-red'], working: ['working', 'bg-green'], done: ['done', 'bg-green'], idle: ['idle', 'bg-gray'] };
let list: Ticket[] | null = null, project = '', projects: string[] = [], asking = '', wrong = '', threads: Thread[] = [];
const busy = new Set<string>(), bad = new Map<string, string>();
const box = (cls: string) => el('div', { class: cls }), bar = box('top'), setup = box('cal'), whole = box('ags'), soon = box('soon'), day = box('day'), due = box('due'), tix = box('tks');
app.append(bar, setup, whole, soon, el('div', { class: 'two' }, day, el('div', { class: 'tix' }, due, tix)));
// Draws a part again only when what it shows changed: the desk's state comes often, and nothing moves under the pointer or in a field for nothing.
const drawn = new Map<Element, string>();
const paint = (n: Element, shows: unknown, kids: () => (Node | null)[]) => { const s = JSON.stringify(shows); if (drawn.get(n) !== s) { drawn.set(n, s); n.replaceChildren(...kids().filter((k) => k !== null)); } };

// The agent on a ticket is one whose name has the ticket's key: Start names it so, and the owner can.
const agentOn = (key: string): Thread | undefined => threads.find((t) => t.title.split(/[^A-Za-z0-9_-]+/).includes(key));
const out = (cls: string, href: string, ...kids: (Node | string)[]) => el('a', { class: cls, href, target: '_blank', rel: 'noreferrer' }, ...kids);
function next(t: Ticket): Node {
  const a = agentOn(t.key), pr = t.prs.find((p) => p.state !== 'merged');
  if (a) { const [word, color] = LOOK[a.status] ?? LOOK.idle!; return el('button', { class: `st ${color}`, title: a.title, onclick: () => send({ t: 'nav', kind: 'thread', id: a.id }) }, el('i'), el('span', { class: 'who' }, a.runtime), word); }
  if (pr) return out('k-btn sm', pr.url, 'Open PR');
  if (asking === t.key) return el('select', { class: 'k-sel', 'aria-label': `Project for ${t.key}`, onchange: (e) => { asking = ''; begin(t.key, (e.target as HTMLSelectElement).value); } }, el('option', { value: '' }, 'Project'), projects.map((p) => el('option', { value: p }, p)));
  const b = el('button', { class: 'k-btn sm', onclick: () => { if (project) begin(t.key); else { asking = t.key; draw(); app.querySelector('select')?.focus({ preventScroll: true }); } } }, busy.has(t.key) ? 'Starting' : 'Start');
  b.toggleAttribute('disabled', busy.has(t.key));
  return b;
}
function begin(key: string, named?: string) { busy.add(key); bad.delete(key); send({ t: 'ticket.start', key, ...(named ? { project: named } : {}) }); draw(); }
const row = (t: Ticket) => el('div', { class: 'tk', 'data-key': t.key }, el('div', { class: 'w' }, out('tl', t.url, el('span', { class: 'k' }, t.key), t.title),
  t.prs.length || bad.has(t.key) ? el('div', { class: 'sub' }, t.prs.map((p) => out('pr', p.url, `PR ${p.n} · ${p.state}${p.comments ? ` · ${p.comments} comment${p.comments === 1 ? '' : 's'}` : ''}`)), bad.has(t.key) ? el('span', { class: 'bad', role: 'alert' }, bad.get(t.key)!) : null) : null), next(t));
function draw() {
  paint(tix, [list, project, asking, asking && projects, wrong, [...busy], [...bad], list?.map((t) => { const a = agentOn(t.key); return a && [a.id, a.title, a.status, a.runtime]; })], () => [...(wrong ? [el('p', { class: 'none', role: 'alert' }, wrong)] : []), ...(!list ? (wrong ? [] : [el('p', { class: 'none' }, 'Loading')]) : list.length ? GROUPS.flatMap(([id, name]) => { const l = list!.filter((t) => t.group === id); return l.length ? [el('div', { class: 'g' }, el('h2', null, name), el('span', { class: 'n' }, String(l.length))), ...l.map(row)] : []; }) : [el('p', { class: 'none' }, 'No tickets')])]);
}
const read = async () => {
  try { const r = await fetch('/live/tickets'), d = await r.json(); if (!r.ok) throw new Error(); wrong = String(d.error ?? ''); project = String(d.project ?? ''); if (Array.isArray(d.list)) list = d.list; } catch { wrong = 'No answer'; }
  draw();
};

// ---- what is due on the jobs: overdue, today and the next seven days, soonest first. A press opens the job in its window.
let jobs: Job[] = [], jobsAt = ''; const MOST = 6;
function drawDue() {
  const now = Date.now(), l = dueGroups(jobs, now).filter((g) => ['Overdue', 'Today', 'Next 7 days'].includes(g.name)).flatMap((g) => g.list.map((x) => ({ ...x, group: g.name })));
  paint(due, l.map((x) => [x.job.id, x.job.title, x.job.company, x.job.next, x.due, x.group]), () => (!l.length ? [] : [el('div', { class: 'g' }, el('h2', null, 'Jobs due'), el('span', { class: 'n' }, String(l.length))),
    ...l.slice(0, MOST).map(({ job: j, due: d, group }) => el('button', { class: 'jd', 'data-job': j.id, onclick: () => send({ t: 'nav', kind: 'job', id: j.id }) }, el('span', { class: `t${group === 'Overdue' ? ' bad' : ''}` }, group === 'Today' ? hhmm(d!.at) : dayTime(d!.at)), el('span', { class: 'x' }, [d!.what === 'deadline' ? 'Deadline' : j.next || 'Next step', j.company || j.title].filter(Boolean).join(' · ')))),
    l.length > MOST ? el('button', { class: 'k-btn sm', onclick: () => send({ t: 'nav', kind: 'job', id: '' }) }, `${l.length - MOST} more`) : null]));
}
const readJobs = async () => { try { const r = await fetch(`/live/jobs${jobsAt ? `?v=${jobsAt}` : ''}`); if (r.ok && r.status !== 204) { const d = await r.json(); if (Array.isArray(d?.jobs)) { jobs = d.jobs; jobsAt = String(d.v ?? ''); } } } catch { /* what was read stays */ } drawDue(); };

// ---- the day: only once a calendar is there. Until then one button, which opens the fields for the secret addresses.
const CALS = [['work', 'Work', 'blue'], ['personal', 'Personal', 'magenta']] as const, colorOf = (e: Ev) => `bg-${CALS.find(([id]) => id === e.which)?.[2]}`;
let there = false, cals: string[] = [], evs: Ev[] = [], off = 0, setting = false, calWrong = '';
const range = (): [number, number] => { const d = new Date(), at = (n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); return [at(off), at(off + 1)]; };
const go = (text: string, name: string, run: () => void, on?: boolean) => el('button', { class: 'k-btn sm', 'aria-label': name, 'aria-pressed': on, onclick: run }, text);
const join = (e: Ev, soonest = false) => (e.join ? out(soonest ? 'k-btn go sm' : 'k-btn sm', e.join, 'Join') : null), sq = (e: Ev) => el('span', { class: `sq ${colorOf(e)}` });
const turn = (to: number) => { off = to; evs = []; drawDay(); void readDay(); };
function drawDay() {
  const [from, to] = range(), now = Date.now(), live = off === 0, minute = Math.floor(now / 60000), on = cals.length > 0, all = evs.filter((e) => e.allDay), timed = evs.filter((e) => !e.allDay), rest = live ? timed.filter((e) => e.end > now) : timed, first = live ? upNext(timed, now) : undefined;
  document.body.classList.toggle('on', on);
  paint(bar, [there, on, from, setting, calWrong], () => (!there ? [] : [el('span', { class: 'x' }, on ? new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(from).replace(',', '') : ''), calWrong && el('span', { class: 'bad', role: 'alert' }, calWrong),
    ...(on ? [go('‹', 'Day before', () => turn(off - 1)), go('Today', 'Today', () => turn(0), live), go('›', 'Day after', () => turn(off + 1))] : []), go('Calendar', 'Calendars', () => { setting = !setting; drawDay(); setup.querySelector('input')?.focus({ preventScroll: true }); }, setting)].map((k) => k || null)));
  paint(setup, [setting, cals], () => (setting ? CALS.map(([id, name]) => field(id, name)) : []));
  paint(whole, [on, all], () => all.map((e) => el('div', { class: 'ag' }, sq(e), e.title)));
  paint(soon, [on, evs, live && minute, first?.id], () => (!on ? [] : [
    first ? el('div', { class: 'next' }, el('span', { class: 'big' }, hhmm(first.at)), el('span', { class: 'x' }, el('div', null, first.title), el('div', { class: 'sub' }, first.at > now ? `in ${len(Math.ceil((first.at - now) / 60000))}` : `now, to ${hhmm(first.end)}`)), join(first, true)) : null,
    ...rest.filter((e) => e !== first).map((e) => el('div', { class: 'ag' }, el('span', { class: 't' }, hhmm(e.at)), sq(e), el('span', { class: 'x' }, e.title), join(e))), rest.length ? null : el('p', { class: 'none' }, live && timed.length ? 'No more meetings' : 'No meetings')]));
  paint(day, [on, evs, live && minute, from], () => {
    if (!on) return [];
    const [a, b] = hours(timed, from, to, now), y = (t: number) => `${((Math.min(b, Math.max(a, t)) - a) / (b - a) * 100).toFixed(2)}%`, tall = (s: number, e: number) => `${((Math.min(b, e) - Math.max(a, s)) / (b - a) * 100).toFixed(2)}%`, marks: Node[] = [];
    for (let h = a; h <= b; h += 3600000) marks.push(el('div', { class: 'hr', style: `top:${y(h)}` }, live && Math.abs(h - now) < 25 * 60000 ? null : el('span', null, hhmm(h))));
    return [...marks, ...gaps(timed.filter((e) => e.end > (live ? now : 0)), live ? now : a).map((g) => el('div', { class: 'fr', style: `top:calc((${y(g.at)} + ${y(g.end)}) / 2 - 10px)` }, `${len(Math.round((g.end - g.at) / 60000))} free`)),
      ...lanes(timed).map(({ ev: e, lane, of }) => el('div', { class: `ev ${colorOf(e)}${live && e.end <= now ? ' past' : ''}`, title: `${hhmm(e.at)} to ${hhmm(e.end)} ${e.title}`, style: `top:${y(e.at)};height:${tall(e.at, e.end)};left:calc(50px + (100% - 62px) * ${lane / of});width:calc((100% - 62px) / ${of} - 1px)` }, el('span', { class: 'x' }, e.title), join(e, e === first))),
      live ? el('div', { class: 'now', style: `top:${y(now)}` }, el('span', null, hhmm(now))) : null];
  });
}
// The address goes straight to the desk's server, not through the desk's log of actions, and nothing of it stays on the page.
const keepLink = async (which: string, link: string): Promise<string> => { try { const r = await (await fetch('/live/calendar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ which, link }) })).json(); return r.ok ? '' : String(r.error ?? 'Not saved'); } catch { return 'No answer'; } };
function field(id: string, name: string): Node {
  const says = el('span', { class: 'bad', role: 'alert' });
  if (cals.includes(id)) return el('div', { class: 'fd' }, el('span', { class: 't' }, name), el('span', { class: 'x' }, 'on'), says, go('Remove', `Remove ${name}`, () => { void keepLink(id, '').then((e) => { says.textContent = e; void readDay(); }); }));
  const input = el('input', { type: 'password', class: 'k-find x', autocomplete: 'off', spellcheck: 'false', placeholder: 'Secret address in iCal format', 'aria-label': `${name}: secret address in iCal format` }), save = el('button', { class: 'k-btn sm' }, 'Save');
  return el('form', { class: 'fd', onsubmit: (e) => {
    e.preventDefault(); const link = input.value.trim(); if (!link || save.disabled) return;
    save.disabled = true; says.textContent = ''; save.textContent = 'Checking';
    void keepLink(id, link).then((err) => { save.disabled = false; save.textContent = 'Save'; says.textContent = err; if (!err) { input.value = ''; setting = false; void readDay(); } });
  } }, el('span', { class: 't' }, name), input, says, save);
}
const readDay = async () => {
  const [from, to] = range();
  try { const r = await fetch(`/live/calendar?from=${from}&to=${to}`), d = await r.json(); if (!r.ok || !Array.isArray(d.on)) throw new Error(); if (from !== range()[0]) return; there = true; cals = d.on; evs = d.list; calWrong = String(d.error ?? ''); } catch { if (there) calWrong = 'No answer'; }
  drawDay();
};

on('ticket.started', (m) => { const key = String(m.key); busy.delete(key); if (m.error) bad.set(key, String(m.error)); draw(); });
connect((s) => { threads = s.threads; projects = s.projects.map((p) => p.id); draw(); });
draw(); await Promise.all([read(), readDay(), readJobs()]);
setInterval(() => { if (!document.hidden && !(frameElement as HTMLElement | null)?.closest?.('[hidden]') && innerWidth) { void read(); void readDay(); void readJobs(); } }, 60000);
addEventListener('message', (e) => { if (e.origin === location.origin && e.data?.t === 'reread') { void read(); void readDay(); void readJobs(); } });
