// The live sidebar's one list: machine, project, agents; or without the machines, when the switch over it says so. Who needs you comes first, then what is done, working and idle; inside that the newest is on top.
// Machines and projects fold. A folded one says how many chats are in it and shows the mark of the most pressing one, and a folded project keeps the rows that need the owner (sidebar-order.ts).
import { apart, bakerProjects, family, loose, ordered } from './sidebar-order.ts';
import type { Fold } from './sidebar-order.ts';
import { agentOptions, dots, optionsOn } from './options.ts';
import { projectOptions } from './project-options.ts';
import { h } from './tiles.ts';
import type { Part as MenuPart } from './menu.ts';
import { bake } from './bake-icons.ts';
import { iconEl, markEl, WORDS } from './marks.ts';
import { bakerId, born } from './live.ts';
import { markOf } from './store.ts';
import { frontId } from './front.ts';
import { showSub } from './subs.ts';
import { HOME, machineName } from './types.ts';
import type { Machine, NavKind, State, Status, Thread } from './types.ts';
import { vesselEl } from './vessels.ts';
import { markerColor } from './windows/map-core.ts';
import { P } from './world/core.ts';
import { ago } from './units.ts';

const RANK: Record<string, number> = { needs: 0, stopped: 1, done: 2, working: 3, idle: 4 };

export { family };

// ---- what the list says, before anything is drawn. n: how many chats are inside; st: the state of the most pressing one
const waits = (s: State, chat: string): string | undefined => { const w = s.opens?.find((x) => x.chat === chat && !x.test); return w && (w.pics ? 'Pictures wait' : w.design ? 'Design waits' : w.model ? 'Model waits' : w.slide ? 'Slides wait' : w.board ? 'Board waits' : w.data ? 'Data waits' : w.sheet ? 'Sheet waits' : 'Document waits'); };
export interface Chat { cur?: boolean; run?: boolean; id: string; title: string; st: Status | 'stopped'; asks: number; age: string; below: boolean; at: string; runtime: string; note?: string; subs: { id: string; title: string; age: string; shell?: boolean }[] }   // at: its machine, where the list does not say it; note: Not saved, Document waits, Sheet waits, Data waits, Board waits, Slides wait, Model waits, Design waits or Pictures wait, behind the name
export interface Proj { key: string; id: string; title: string; color: string; cur: boolean; open: boolean; n: number; st: Status | 'stopped'; chats: Chat[]; hold: boolean; rows?: (Chat | Fold)[] }   // cur: the chat in front is in it; hold: and its row is folded away
export interface Part { hold: boolean; key: string; machine?: Machine; open: boolean; n: number; st: Status | 'stopped'; projects: Proj[]; away?: Fold[]; other?: { cur?: boolean; key: string; open: boolean; n: number; projects: Proj[]; st: Chat['st'] }; none?: { key: string; open: boolean; n: number; projects: Proj[] } }
export interface View { by: 'machine' | 'project'; flipped: ReadonlySet<string>; whole?: boolean; at?: Map<string, number>; now?: number; front?: string }   // flipped: what the owner folded, and the No agents rows they opened; whole: nothing is folded (the rail); front: the chat in front

const chatOf = (s: State, v: View, [t, below]: [Thread, boolean], at: ReadonlyMap<string, number>, now: number): Chat => ({ id: t.id, title: t.title, st: markOf(s, t.id), asks: s.approvals.filter((q) => q.thread === t.id).length, age: at.has(t.id) ? ago(at.get(t.id)!, now) : '', below, at: v.by === 'project' && t.machine !== HOME ? machineName(s, t.machine) : '', runtime: t.real?.runtime ?? t.runtime, cur: !!v.front && t.id === v.front, ...(t.notSaved ? { note: 'Not saved' } : waits(s, t.id) ? { note: waits(s, t.id)! } : {}), subs: (t.subs ?? []).map((x) => ({ id: x.id, title: x.title, age: ago(x.at, now), ...(x.kind === 'shell' ? { shell: true } : {}) })) });

// Pure. The chats without a project: the last used and any that needs the owner, or all of them. more: how many the short list leaves out. None while there is no Baker, whose folder they live in.
const FIRST = 5;
export function recents(s: State, v: View): { rows: Chat[]; more: number; open: boolean } | null {
  if (!bakerProjects(s, bakerId()).size) return null;
  const made = v.at ?? born, now = v.now ?? Date.now(), all = loose(s, made, bakerId()), short = all.filter((g, i) => i < FIRST || g.l.some(([t]) => t.status === 'needs')), open = !v.whole && v.flipped.has('recents');
  const used = new Map([...made].map(([id, at]) => [id, s.sidebar?.touched[id] || at]));   // the age says when it was last used, as the order does
  return { rows: (open ? all : short).flatMap((g) => g.l.map((p) => chatOf(s, { ...v, by: 'machine' }, p, used, now))), more: all.length - short.length, open };
}

// Pure.
export function list(s: State, v: View): Part[] {
  const at = v.at ?? born, now = v.now ?? Date.now(), st = new Map(s.threads.map((t) => [t.id, markOf(s, t.id)])), all = !!v.whole;
  const by = (a: Thread, b: Thread) => (RANK[st.get(a.id)!] ?? 9) - (RANK[st.get(b.id)!] ?? 9) || (at.get(b.id) ?? 0) - (at.get(a.id) ?? 0);
  const own = apart(s, bakerId()), groups = new Map<string, { ids: string[]; title: string; color: string; machine: string; agents: Thread[] }>();   // the Baker's folder is a project to Paseo; here it has its own row over this list
  const chat = (p: [Thread, boolean]): Chat => chatOf(s, v, p, at, now);
  if (s.sidebar) return ordered(s, s.sidebar, v, chat, own);
  for (const p of s.projects) {
    if (own.has(p.id)) continue;
    const key = v.by === 'machine' ? p.id : p.title ?? p.id, g = groups.get(key) ?? { ids: [], title: p.title ?? p.id, color: p.color, machine: p.machine ?? HOME, agents: [] };   // by project, one that two machines have is one
    g.ids.push(p.id); g.agents.push(...s.threads.filter((t) => t.project === p.id)); groups.set(key, g);
  }
  const front = v.front ?? '';
  const part = (key: string, machine?: Machine): Part => {
    const mine = [...groups].filter(([, g]) => !machine || g.machine === machine.id).map(([k, g]) => ({ k, ...g, agents: g.agents.sort(by) })), first = (g: { agents: Thread[] }) => g.agents[0]!;
    const proj = (g: (typeof mine)[number]): Proj => { const open = all || !v.flipped.has(`p:${g.k}`), here = !!front && g.agents.some((t) => t.id === front); return { key: `p:${g.k}`, id: g.ids[0]!, title: g.title, color: g.color, cur: here, hold: here && !open, open, n: g.agents.length, st: g.agents.length ? st.get(first(g).id)! : 'idle', chats: open ? family(g.agents).map(chat) : [] }; };
    const busy = mine.filter((g) => g.agents.length).sort((a, b) => by(first(a), first(b)) || a.title.localeCompare(b.title)), still = mine.filter((g) => !g.agents.length).sort((a, b) => a.title.localeCompare(b.title));
    const open = all || !machine || !v.flipped.has(key), nk = `n:${machine?.id ?? ''}`, shown = v.flipped.has(nk);
    const hold = !!front && mine.some((g) => g.agents.some((t) => t.id === front)) && !open;
    return { key, ...(machine ? { machine } : {}), open, hold, n: busy.reduce((n, g) => n + g.agents.length, 0), st: busy.length ? st.get(first(busy[0]!).id)! : 'idle', projects: open ? busy.map(proj) : [], ...(open && still.length && !all ? { none: { key: nk, open: shown, n: still.length, projects: shown ? still.map(proj) : [] } } : {}) };
  };
  return v.by === 'machine' ? s.machines.map((m) => part(`m:${m.id}`, m)) : [part('')];
}

// ---- what is folded, kept for the next start
const KEY = 'bakery.folds.v1';
const flipped = new Set<string>((() => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l.filter((x) => typeof x === 'string').slice(-400) : []; } catch { return []; } })());
const flip = (key: string) => { if (!flipped.delete(key)) flipped.add(key); try { localStorage.setItem(KEY, JSON.stringify([...flipped])); } catch { /* it holds until the page goes */ } };

export interface Io { by: 'machine' | 'project'; rail: boolean; nav(kind: NavKind, id: string): void; name(b: HTMLElement, n: string): HTMLElement; popout: ((project: string) => void) | null; again(): void; add: ((machine: string, from: () => HTMLElement) => MenuPart[]) | null }   // add: what a machine's ＋ offers
// mark: what stands before the name.
function chatRow(c: Chat, io: Io, mark: HTMLElement = iconEl(c.runtime, c.st)): HTMLElement[] {
  const said = `${c.title}, ${WORDS[c.st]}${c.at ? `, on ${c.at}` : ''}, ${c.runtime}${c.note ? `, ${c.note}` : ''}`;
  const b = h('button', { class: `arow live${c.st === 'needs' || c.asks ? ' hot' : ''}${c.st === 'done' ? ' seen' : ''}${c.cur ? ' cur' : ''}${c.below ? ' below' : ''}`, 'data-k': `ag-${c.id}`, ...(c.run ? { 'data-run': c.id } : { 'data-thread': c.id }), title: said, ...(c.cur ? { 'aria-current': 'true' } : {}) },
    mark, h('span', { class: 'nm' }, c.title), h('span', { class: 'age' }, ...(c.note ? [h('span', { class: 'at' }, c.note), ' '] : []), ...(c.at ? [h('span', { class: 'at' }, c.at), ' '] : []), c.age), ...(c.asks ? [h('span', { class: 'sub' }, `${c.asks} waiting`)] : []));
  b.addEventListener('click', () => io.nav(c.run ? 'run' : 'thread', c.id));
  if (c.run) return [b];
  const mine = (m: Parameters<Parameters<typeof dots>[2]>[0]) => agentOptions(c.id, m), box = h('div', { class: 'arw' }, io.name(b, said), dots(`${c.title} options`, `do-${c.id}`, mine));
  optionsOn(box, c.title, mine);
  return [box, ...c.subs.map((x) => {
    const r = h('button', { class: 'arow live below subr', type: 'button', 'data-k': `as-${x.id}`, 'data-subrow': x.id, title: x.title }, x.shell ? markEl('working', x.title) : iconEl(c.runtime, 'working', x.title), h('span', { class: 'nm' }, x.title), h('span', { class: 'age' }, x.age));
    r.addEventListener('click', () => { io.nav('thread', c.id); showSub(c.id, x.id); });
    return r;
  })];
}
// The rows of Recents. One at rest has no mark; on the rail, where a row is nothing but its mark, each has its program's.
export function recentRows(s: State, io: Io, was: string): { sig: string; els: HTMLElement[] } | null {
  const r = recents(s, { by: io.by, flipped, whole: io.rail, front: frontId((id) => s.threads.some((t) => t.id === id)) }), sig = JSON.stringify([r, io.rail]);
  if (sig === was) return null;
  const els = (r?.rows ?? []).flatMap((c) => chatRow(c, io, io.rail ? undefined : c.st === 'idle' ? h('span') : markEl(c.st)));
  if (r?.more && !io.rail) {
    const b = h('button', { class: 'arow live rc-all', type: 'button', 'data-k': 'fd-recents', 'aria-expanded': String(r.open) }, h('span'), h('span', { class: 'nm' }, r.open ? 'Show less' : 'All chats without a project'), h('span', { class: 'age', 'aria-hidden': 'true' }, r.open ? '' : '›'));
    b.addEventListener('click', () => { flip('recents'); io.again(); });
    els.push(b);
  }
  return { sig, els };
}

// The rows and what they say, or null when that is what they said before: a press or a hover on a row is not lost to a redraw that says the same.
export function rows(s: State, io: Io, was: string): { sig: string; els: HTMLElement[] } | null {
  const front = frontId((id) => s.threads.some((t) => t.id === id)), parts = list(s, { by: io.by, flipped, whole: io.rail, front }), sig = JSON.stringify([parts.map((p) => ({ ...p, machine: p.machine && [p.machine.id, p.machine.title, p.machine.role, p.machine.online, markerColor(p.machine)] })), io.by, io.rail, front]);
  if (sig === was) return null;
  const many = (n: number) => `${n} ${n === 1 ? 'agent' : 'agents'}`, inside = (x: { n: number; st: Status | 'stopped' }) => `${many(x.n)}, ${WORDS[x.st]}`;
  const arrow = (key: string, open: boolean, what: string, k = `fd-${key}`): HTMLElement => {
    const b = h('button', { class: 'fold', type: 'button', 'data-k': k, 'data-fold-key': key, 'aria-expanded': String(open), 'aria-label': `${open ? 'Fold' : 'Unfold'} ${what}` }, open ? '▾' : '▸');
    b.addEventListener('click', () => { flip(key); io.again(); });
    return b;
  };
  const sum = (x: { n: number; st: Status }, folded: boolean) => [...(folded ? [markEl(x.st)] : []), h('span', { class: 'n' }, String(x.n))];
  const chat = (c: Chat) => chatRow(c, io);
  const section = (x: { cur?: boolean; key: string; open: boolean; n: number; st?: Chat['st'] }, label: string, indent = '') => {
    const b = h('button', { class: 'ph none', type: 'button', 'data-k': 'fd-' + x.key, ...(x.cur ? { 'aria-current': 'true' } : {}), 'aria-expanded': String(x.open) },
      h('span', { class: 'fold', 'aria-hidden': 'true' }, x.open ? '▾' : '▸'),
      ...(x.st && (indent === 'kids' || x.cur || x.st === 'needs') ? [markEl(x.st)] : []),
      h('span', { class: 'nm' }, label), ...(indent === 'kids' ? [] : [h('span', { class: 'n' }, String(x.n))]));
    b.addEventListener('click', () => { flip(x.key); io.again(); });
    return h('div', { class: 'phr nog ' + indent + (x.cur ? ' hold' : '') }, b);
  };
  const row = (r: Chat | Fold): HTMLElement[] => 'id' in r ? chat(r) :
    [section(r, r.label, r.key.startsWith('kids:') ? 'kids' : 'in'), ...r.rows.flatMap(row)];
  const project = (g: Proj, below = false): HTMLElement[] => {
    const head = h('button', { class: `ph${g.n ? '' : ' none'}${g.cur ? ' in' : ''}${g.hold ? ' hold' : ''}`, 'data-k': `pj-${g.id}`, 'data-project': g.id, 'aria-label': g.n ? `${g.title}, ${inside(g)}` : g.title }, h('span', { class: 'nm' }, g.title));
    head.addEventListener('click', () => io.nav('project', g.id));
    const own = (m: Parameters<Parameters<typeof dots>[2]>[0]) => projectOptions(g.id, m), pw = io.popout ? h('button', { class: 'pw', type: 'button', 'data-k': `pw-${g.id}`, 'aria-label': `Open ${g.title} in its own window`, title: 'Open in its own window' }, bake('window', 1.6)) : null;
    pw?.addEventListener('click', () => io.popout!(g.id));
    const line = h('div', { class: `phr${below ? ' in' : ''}${g.hold ? ' hold' : ''}`, style: `--pc:var(--${g.color})` }, g.n ? arrow(g.key, g.open, g.title) : h('span', { class: 'fold' }), head, dots(`${g.title} options`, `do-${g.id}`, own), ...(g.n ? sum(g, !g.open) : []), ...(pw ? [pw] : []));
    optionsOn(line, g.title, own);
    return [line, ...(g.rows ?? g.chats).flatMap(row)];
  };
  const body = (p: Part): HTMLElement[] => {
    const l = (p.away ?? []).flatMap((f) => row(f));
    l.push(...p.projects.flatMap((g) => project(g)));
    for (const [n, label] of [[p.none, 'No agents'], [p.other, 'Other']] as const) {
      if (n) l.push(section(n, label), ...n.projects.flatMap((g) => project(g, true)));
    }
    return l;
  };
  if (io.rail) return { sig, els: parts.flatMap((p) => {   // marks only: each machine's vessel, or a line in the project's colour, then its agents
    const m = p.machine, v = m ? h('button', { class: 'mc msep', type: 'button', 'data-k': `mc-${m.id}`, 'data-machine-head': m.id, title: machineName(s, m.id), 'aria-label': `${machineName(s, m.id)}${m.online === false ? ', offline' : ''}` }, vesselEl(m, P[markerColor(m)])) : null;
    v?.addEventListener('click', () => io.nav('machine', m!.id));
    return [...(v ? [v] : []), ...(p.away ?? []).flatMap((f) => f.rows.flatMap(row)), ...[...p.projects, ...(p.other?.projects ?? [])].flatMap((g) => [...(m ? [] : [h('span', { class: 'psep', 'aria-hidden': 'true', style: `--pc:var(--${g.color})` })]), ...(g.rows ?? g.chats).flatMap(row)])];
  }) };
  return { sig, els: parts.flatMap((p) => {
    const m = p.machine; if (!m) return body(p);
    const on = m.online !== false, title = machineName(s, m.id);
    const mc = h('button', { class: `mc${p.hold ? ' hold' : ''}`, type: 'button', 'data-k': `mc-${m.id}`, 'data-machine-head': m.id, 'data-fold-key': p.key, 'aria-expanded': String(p.open), 'aria-label': `${p.open ? 'Fold' : 'Unfold'} ${title}, ${on ? 'online' : 'offline'}, ${inside(p)}` },
      h('span', { class: 'fold', 'aria-hidden': 'true' }, p.open ? '▾' : '▸'), vesselEl(m, P[markerColor(m)]), h('span', { class: 'nm' }, title), ...(on ? [] : [h('span', { class: 'offl' }, 'offline')]), ...(p.open || !p.n ? [] : sum(p, true)), h('i', { class: `dot${on ? '' : ' off'}`, 'aria-hidden': 'true' }));
    mc.addEventListener('click', () => { flip(p.key); io.again(); });
    const inner = p.open ? body(p) : [], more = on && io.add ? dots(`New on ${title}`, `nm-${m.id}`, () => io.add!(m.id, () => document.querySelector<HTMLElement>(`[data-k="nm-${CSS.escape(m.id)}"]`) ?? mc)) : null;
    if (more) more.textContent = '＋';
    return [h('section', { class: `fleet${on ? '' : ' dim'}`, 'data-machine': m.id, 'aria-label': title }, h('div', { class: 'fh' }, mc, ...(more ? [more] : [])), ...(inner.length ? [h('div', { class: 'ft' }, ...inner)] : []))];
  }) };
}
