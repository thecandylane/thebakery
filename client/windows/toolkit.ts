import { bake, hasBake } from '../bake-icons.ts';
import { pill, toggleBar } from '../kit.ts';
import type { State } from '../types.ts';
import { connect, el } from './window.ts';

// What the agent programs really have: connectors, plugins and skills, on a machine or in one project of it. Read only. The server (desk/toolkit.ts) answers names and one word for how each is.
interface Item { kind: string; name: string; by: string; state: string; version?: string; note?: string; from?: string; built?: boolean; here?: boolean }
interface Gap { by: string; kind: string; why: string }
interface Kit { at: number; items: Item[]; gaps: Gap[] }
interface Place { machine: string; project: string; name: string; on: boolean }

const KINDS = [['connector', 'Connectors'], ['plugin', 'Plugins'], ['skill', 'Skills']] as const;
const WHO: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', grok: 'Grok', omp: 'oh-my-pi', paseo: 'Paseo' };
// how it is -> what the row says, whether that is good or bad, and what the owner can do about it
const SAYS: Record<string, [string, string, string?]> = {
  ready: ['Connected', 'good'], on: ['On', 'good'], off: ['Off', ''], 'sign in': ['Sign in', 'bad', 'Sign in from its program: /mcp in Claude Code, codex mcp login in Codex'],
  waits: ['Not approved', 'bad', 'Open Claude Code in this project once and approve it'], failed: ['No answer', 'bad', 'It did not start or did not answer'], 'not checked': ['Not checked', '', 'Claude Code starts it only in a folder it trusts: open it here once'], unknown: ['Unknown', ''],
};
const app = document.getElementById('app')!, who = (by: string) => WHO[by] ?? by, key = (p: Place) => `${p.machine}\n${p.project}`;
let places: Place[] = [], at = '', show = '', open = '', kit: Kit | null = null, wrong = '', busy = false, asked = 0, chosen = false;

const sel = pill('tk-place', 'Place', (v) => go(v));
const nums = new Map(KINDS.map(([k]) => [k, el('i')])), seg = toggleBar('Show', 'f-', [['', 'All'], ...KINDS.map(([k, name]) => [k, [name, nums.get(k)!]] as const)], show, (k) => { show = k; paint(); }), again = el('button', { class: 'cb-i sm', type: 'button', 'aria-label': 'Read again', title: 'Read again', onclick: () => { void read(true); } }, bake('reload', 1.6));
const rail = el('nav', { class: 'tk-rail', 'aria-label': 'Machines and projects' }), list = el('section', { class: 'tk-list', 'aria-live': 'polite' });
app.append(el('div', { class: 'tk-bar' }, sel.el, seg.el, again), el('div', { class: 'tk-two' }, rail, list));

async function read(fresh = false) {
  const p = places.find((x) => key(x) === at), mine = ++asked; if (!p) return;
  wrong = p.on ? '' : `${places.find((x) => x.machine === p.machine && !x.project)?.name ?? 'That machine'} is away`; busy = p.on; paint(); if (!p.on) return;
  const r = await fetch(`/live/toolkit?${new URLSearchParams({ machine: p.machine, project: p.project, ...(fresh ? { fresh: '1' } : {}) })}`).then((x) => x.json()).catch(() => ({ error: 'The desk did not answer' }));
  if (mine !== asked) return;   // another place was chosen since: this answer is not for it
  busy = false; if (Array.isArray(r?.items)) kit = r; else wrong = String(r?.error || 'The desk did not answer');
  paint();
}
function go(to: string) { if (to === at) return; at = to; chosen = true; kit = null; open = ''; void read(); }

// The same name in more than one program is one row.
interface Row { id: string; kind: string; name: string; of: Item[] }
function rows(): Row[] {
  const m = new Map<string, Row>();
  for (const i of kit?.items ?? []) { if (i.built) continue; const id = `${i.kind}\n${i.name}`, r = m.get(id); if (r) r.of.push(i); else m.set(id, { id, kind: i.kind, name: i.name, of: [i] }); }
  return [...m.values()];
}
const mark = (by: string) => { const b = hasBake(by) ? bake(by, 1.4) : el('span', { class: 'cap' }, who(by)); b.setAttribute('aria-label', who(by)); return b; };
const says = (s: string) => SAYS[s] ?? SAYS.unknown!;
function row(r: Row) {
  const worst = r.of.find((i) => says(i.state)[1] === 'bad') ?? r.of.find((i) => i.state !== 'off') ?? r.of[0]!, [word, tone] = says(worst.state), on = open === r.id, note = r.of.find((i) => i.note)?.note;
  const b = el('button', { type: 'button', 'data-k': r.id, 'aria-expanded': on, onclick: () => { open = on ? '' : r.id; paint(); } },
    el('span', { class: 'nm' }, r.name), r.of.every((i) => i.here) && el('span', { class: 'own' }, 'Project'), el('span', { class: 'ms' }, r.of.map((i) => mark(i.by))), r.kind !== 'skill' && el('span', { class: `st ${tone}` }, word));
  return el('div', { class: 'tk-row', 'data-open': on || null }, b, on && el('div', { class: 'tk-in' }, note && el('p', null, note),
    r.of.map((i) => { const [w, t, help] = says(i.state); return el('div', null, mark(i.by), who(i.by), el('span', { class: t }, w), i.version && el('span', { class: 'v' }, i.version), i.from && i.from !== 'project' && el('span', { class: 'v' }, i.from), i.here && el('span', { class: 'v' }, 'this project only'), help && el('p', null, help)); })));
}
// What is part of a program itself: one line for each program, its names inside.
function built(kind: string) {
  const all = (kit?.items ?? []).filter((i) => i.kind === kind && i.built);
  return [...new Set(all.map((i) => i.by))].map((by) => {
    const l = all.filter((i) => i.by === by), id = `built\n${kind}\n${by}`, on = open === id;
    return el('div', { class: 'tk-row', 'data-open': on || null }, el('button', { type: 'button', 'data-k': id, 'aria-expanded': on, onclick: () => { open = on ? '' : id; paint(); } }, el('span', { class: 'nm' }, `Built into ${who(by)}`), el('span', { class: 'ms' }, mark(by)), el('span', { class: 'st' }, String(l.length))),
      on && el('div', { class: 'tk-in' }, el('p', null, l.map((i) => (i.state === 'off' ? `${i.name} (off)` : i.name)).join(', '))));
  });
}
const gap = (g: Gap) => { const what = `${who(g.by)} ${KINDS.find(([k]) => k === g.kind)?.[1].toLowerCase() ?? g.kind}`; return el('p', { class: 'tk-say' }, g.why === 'no list' ? `${what} can't be listed` : g.why === 'slow' ? `${what}: took too long` : `${what}: could not be read`); };

function paint() {
  const keep = (document.activeElement as HTMLElement | null)?.dataset?.k, all = rows(), n = (k: string) => all.filter((r) => r.kind === k).length;
  sel.set(places.map((p) => [key(p), p.project ? `· ${p.name}` : p.name] as const), at, 'No machine');
  seg.set(show); for (const [k, i] of nums) i.textContent = kit ? String(n(k)) : '';
  rail.replaceChildren(...places.map((p) => el('button', { type: 'button', 'data-k': key(p), class: `${p.project ? '' : 'mc'}${p.on ? '' : ' off'}`, 'aria-current': key(p) === at, onclick: () => go(key(p)) }, p.name)));
  (again as HTMLButtonElement).disabled = busy;
  const groups = KINDS.filter(([k]) => !show || show === k).map(([k, name]) => [k, name, all.filter((r) => r.kind === k)] as const), gaps = (kit?.gaps ?? []).filter((g) => !show || g.kind === show);
  list.replaceChildren(...[
    wrong && el('p', { class: 'tk-say bad', role: 'alert' }, wrong), busy && el('p', { class: 'tk-say' }, 'Asking the programs'),
    ...(kit ? groups.flatMap(([k, name, l]) => [show ? null : el('h2', { class: 'cap' }, name), ...(l.length ? l.map(row) : [el('p', { class: 'tk-say' }, `No ${name.toLowerCase()}`)]), ...built(k)]) : []),
    gaps.length > 0 && el('div', { class: 'tk-gaps' }, gaps.map(gap)),
  ].filter((x) => x instanceof Node));
  if (keep) [...document.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === keep)?.focus({ preventScroll: true });
}

connect((s: State) => {
  const next = s.machines.flatMap((m, i) => [{ machine: m.id, project: '', name: m.title ?? m.id, on: m.online !== false }, ...s.projects.filter((p) => (p.machine ? p.machine === m.id : i === 0)).map((p) => ({ machine: m.id, project: p.id, name: p.title ?? p.id, on: m.online !== false }))]);
  const front = s.threads.find((t) => t.id === s.current)?.project ?? s.spaces.find((x) => x.id === s.scope.space)?.project ?? s.scope.project, was = places.find((p) => key(p) === at), same = JSON.stringify(next) === JSON.stringify(places); places = next;
  // It opens on the project in front, and stays where the owner put it.
  const want = (chosen && places.some((p) => key(p) === at)) || kit ? at : key(places.find((p) => p.project && p.project === front) ?? places[0] ?? { machine: '', project: '', name: '', on: false });
  const now = places.find((p) => key(p) === want);
  if (want !== at || !now || now.on !== was?.on) { if (want !== at || !now) kit = null; at = now ? want : key(places[0] ?? { machine: '', project: '', name: '', on: false }); void read(); } else if (!same) paint();
});
paint();
