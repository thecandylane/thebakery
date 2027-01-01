// The Agents window: every agent, what it holds, and the one that is chosen. Its model is ../agents-core.ts; what a chat holds comes from /live/holds, the rest from the desk's state.
// It asks only while it is seen, and draws a part again only when what that part shows has changed.
import { ageOf, boxLine, busyOf, KINDS, many, MARKS, modelWord, NONE, partOf, programWord, viewOf } from '../agents-core.ts';
import type { Item, Kind, Node, Pick, Side, View } from '../agents-core.ts';
import { bake } from '../bake-icons.ts';
import { lineUp } from '../el.ts';
import { filterBar, pill, toggleBar } from '../kit.ts';
import { post } from '../live-bridge.ts';
import { iconEl, markEl } from '../marks.ts';
import { twice } from '../twice.ts';
import { HOME, machineName } from '../types.ts';
import type { State } from '../types.ts';
import { ago, hhmm } from '../units.ts';
import { vesselEl, wear } from '../vessels.ts';
import type { Now } from '../../desk/holds.ts';
import { answerButtons } from './answers.ts';
import { connect, el, on, send } from './window.ts';

const at = (id: string) => document.getElementById(id)!, EVERY = 4000, MOST = 5;
const TITLES: Record<Kind, string> = { test: 'Tests', server: 'Servers', browser: 'Browsers', branch: 'Branches' };
const pick: Pick = { mark: '', machine: '', words: '' };
let state: State | null = null, now: Now = NONE, view: View | null = null, mode = 'flow', chosen = '', bad = '';
const wide = new Set<Kind>();   // boxes that show all their rows

// ---- parts: one is made anew only when what it shows is not what it showed
let had = new Map<string, { sig: string; el: HTMLElement }>(), next = new Map<string, { sig: string; el: HTMLElement }>();
const part = (key: string, sig: unknown, make: () => HTMLElement): HTMLElement => { const s = JSON.stringify(sig), old = had.get(key), p = old?.sig === s ? old : { sig: s, el: make() }; next.set(key, p); return p.el; };
const press = (text: string, cls: string, act: () => void, more: Record<string, string> = {}) => el('button', { class: `k-btn ${cls}`, type: 'button', onclick: act, ...more }, text);
const sure = (text: string, ask: string, cls: string, act: () => void, more: Record<string, string> = {}) => { const b = el('button', { class: `k-btn ${cls}`, type: 'button', ...more }, text); twice(b, ask, act); return b; };
const say = (text: string) => { bad = text; draw(); };
const nav = (kind: string, id: string) => () => send({ t: 'nav', kind, id });
const open = (id: string, what: string, port?: number) => () => send({ t: 'space.open', id, what, ...(port ? { port } : {}) });
const end = (x: Item) => () => { void post('holdend', { id: x.chat, key: x.key }).then((r) => { bad = r.ok ? '' : r.error ?? 'It did not work'; void read(); draw(); }); };
function choose(id: string) { if (chosen === id) return; chosen = id; bad = ''; draw(); void read(); }

// ---- the bar
const seg = toggleBar('View', 'v-', [['flow', 'Flow'], ['list', 'List']], mode, (k) => { mode = k; seg.set(k); draw(); });
const marks = filterBar('State', 'f-', MARKS.map((m) => [m, m === 'waits' ? bake('later') : markEl(m), m === 'needs' ? 'needs you' : m] as const), (m) => { pick.mark = pick.mark === m ? '' : m; draw(); });
const machines = pill('machine', 'Machine', (id) => { pick.machine = id; draw(); });
const find = el('input', { class: 'k-find', type: 'search', placeholder: 'Find', 'aria-label': 'Find', oninput: () => { pick.words = find.value; draw(); } });
const all = el('button', { class: 'k-btn stop', type: 'button' }, 'Stop all');
twice(all, 'Stop them all?', () => { if (view) send({ t: 'agent.stop', ids: busyOf(view) }); });
at('bar').append(seg.el, marks.el, machines.el, el('span', { class: 'sp' }), find, all);

// ---- the flow
const node = (n: Node, t: number, row = false) => part(`${row ? 'r' : 'n'}:${n.id}`, [n.title, n.mark, n.stopped, n.say, n.runtime, n.id === chosen, ageOf(n, t), ...(row ? [n.lead && title(n.lead), n.holds] : [])], () => {
  const age = ageOf(n, t), word = n.mark === 'needs' ? 'needs you' : n.stopped ? 'stopped' : n.mark, words = [n.title, word, n.say, age].filter(Boolean).join(', ');
  const b = el('button', { class: `nd ${n.mark}`, type: 'button', 'data-chat': n.id, 'aria-pressed': n.id === chosen, 'aria-label': words, title: n.say || null, onclick: () => choose(n.id), ondblclick: nav('thread', n.id) }, iconEl(n.runtime, n.mark === 'waits' ? 'idle' : n.stopped ? 'stopped' : n.mark),
    ...(row ? [el('b', null, n.title), el('span', { class: 's' }, n.say), el('span', { class: 's' }, n.lead ? title(n.lead) : ''), el('span', { class: 'sqs' }, n.holds.map((k) => el('i', { class: 'sq', style: `--q:var(--${k})`, title: TITLES[k] })))] : [el('div', null, el('b', null, n.title), el('span', { class: 's' }, n.say))]), el('time', null, age));
  return b;
});
const title = (id: string) => state?.threads.find((t) => t.id === id)?.title ?? '';
const head = (key: string, s: Side, text: string) => part(`h:${key}:${s.machine.id}`, [s.machine.title, s.machine.online, s.machine.role, text], () => el('div', { class: 'fr' }, vesselEl(s.machine, '#55FFFF'), el('b', null, state ? machineName(state, s.machine.id) : ''), el('small', null, text)));
const busy = (s: Side) => (typeof s.machine.load === 'number' ? `, ${Math.round(s.machine.load)}% busy` : '');
const column = (key: string, l: Side[], word: string, t: number): HTMLElement[] => l.flatMap((s) => [head(key, s, many(s.nodes.length, word) + (key === 'k' && view!.mains.some((x) => x.machine.id === s.machine.id) ? '' : busy(s))), ...s.nodes.map((n) => node(n, t))]);

const name = (x: Item, text = x.title) => (x.chat ? el('button', { class: 'nm', type: 'button', onclick: () => choose(x.chat) }, text) : el('span', { class: 'nm' }, text));
const where = (x: Item) => (state && state.machines.length > 1 && x.machine !== HOME ? machineName(state, x.machine) : '');
const took = (x: Item, t: number) => (x.since ? ago(x.since, t) : '');
function lines(k: Kind, x: Item, t: number): HTMLElement[] {
  const dot = (more = '') => el('i', { class: `sq${more}`, style: k === 'branch' ? '--q:var(--branch)' : null }), m = (text: string) => (text ? el('span', { class: 'm' }, text) : null);
  if (k === 'test') return x.place ? [el('div', { class: 'ln' }, el('span', { class: 'no' }, String(x.place)), name(x), m(where(x)), m(took(x, t)))]
    : [el('div', { class: 'ln go' }, dot(), name(x), m(where(x)), m([took(x, t).replace('now', '0m'), ago(0, x.limit * 1000)].filter(Boolean).join(' of ')), x.chat ? sure('Stop', 'Stop it?', 'sm', end(x)) : null), el('span', { class: 'k-bar', role: 'progressbar', 'aria-label': 'Time used', 'aria-valuenow': String(Math.round(partOf(x, t) * 100)), style: `--of:${partOf(x, t).toFixed(2)}` })];
  if (k === 'server') return [el('div', { class: 'ln' }, dot(), name(x), m(where(x)), m(`:${x.port}`), x.machine === HOME ? press('Open', 'sm', open(x.chat, 'web', x.port)) : null)];
  if (k === 'browser') return [el('div', { class: 'ln' }, dot(), name(x), m(where(x)), m(took(x, t)), sure('Close', 'Close it?', 'sm', end(x)))];
  return [el('div', { class: 'ln' }, dot(x.joined ? ' off' : ''), name(x, x.what), m(x.joined ? 'joined' : many(x.ahead, 'commit')), press('Changes', 'sm', open(x.chat, 'changes')))];
}
// Of the tests all that run are shown, and the first that wait; with more than one line each has its name above it.
const few = (k: Kind, l: Item[]) => { if (k !== 'test') return l.slice(0, MOST); const runs = l.filter((x) => !x.place), on = new Set([...runs, ...l.filter((x) => x.place).sort((a, b) => a.place - b.place).slice(0, Math.max(2, MOST + 1 - runs.length))]); return l.filter((x) => on.has(x)); };
const lined = (k: Kind, x: Item, before?: Item) => (k === 'test' && x.line && (before?.line !== x.line || before.machine !== x.machine) ? [el('div', { class: 'gr' }, `Line ${x.line}`)] : []);
const box = (k: Kind, l: Item[], t: number) => part(`b:${k}`, [l, wide.has(k), l.map((x) => [took(x, t), where(x), k === 'test' && !x.place ? partOf(x, t).toFixed(2) : ''])], () => {
  const some = wide.has(k) ? l : few(k, l), rest = l.length - some.length, joined = l.filter((x) => x.joined).length;
  return el('div', { class: 'th', 'data-box': k, style: `--t:var(--${k})` }, el('h3', null, TITLES[k], el('small', null, boxLine(k, l))),
    k === 'branch' && joined ? el('span', { class: 'k-bar', role: 'progressbar', 'aria-label': 'Joined', 'aria-valuenow': String(Math.round(100 * joined / l.length)), style: `--of:${(joined / l.length).toFixed(2)};--bar:var(--branch)` }) : null, some.flatMap((x, i) => [...lined(k, x, some[i - 1]), ...lines(k, x, t)]),
    rest || wide.has(k) ? el('div', { class: 'ln' }, el('span', { class: 'nm' }), press(rest ? `${rest} more` : 'Less', 'ghost sm', () => { if (wide.has(k)) wide.delete(k); else wide.add(k); draw(); })) : null);
});

const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'wires'); svg.setAttribute('aria-hidden', 'true');
const mains = el('div', { class: 'frame' }), helpers = el('div', { class: 'frame' }), things = el('div', { class: 'frame' }), flow = el('section', { id: 'flow', 'aria-label': 'Flow' }, svg as unknown as HTMLElement, mains, helpers, things), list = el('section', { id: 'list', 'aria-label': 'List' });
// The wires: right angles, a lane for each kind. The chosen one's are bright, those of one at work dashed. The owner's own chats have the helpers between them and the boxes: theirs go over the top, and only for the chosen one.
const LANE: Record<Kind, number> = { test: .8, server: .6, browser: .4, branch: .2 };
let wired = '';
function wires() {
  if (!view || mode !== 'flow' || !flow.isConnected) return;
  const o = flow.getBoundingClientRect(); if (!o.width) return;
  const spot = (e: Element, side: 'left' | 'right', f = .5): [number, number] => { const r = e.getBoundingClientRect(); return [Math.round(r[side] - o.left), Math.round(r.top - o.top + r.height * f)]; }, out: [number, string][] = [];
  const dom = new Map([...flow.querySelectorAll('[data-chat]')].map((e) => [(e as HTMLElement).dataset.chat!, e])), boxes = new Map([...things.querySelectorAll('[data-box]')].map((e) => [(e as HTMLElement).dataset.box as Kind, e]));
  const wire = (path: [number, number][], c: string, lit: boolean, run: boolean) => { const [a] = path as [[number, number]]; out.push([lit ? 1 : 0, `<path d="M${path.map((p) => p.join(' ')).join('L')}" fill="none" stroke="var(--${c})" stroke-width="${lit ? 3 : 2}" opacity="${lit ? 1 : run ? .8 : .42}"${run ? ' stroke-dasharray="8 5"' : ''}/><rect x="${a[0] - 1}" y="${a[1] - 3.5}" width="7" height="7" fill="var(--${c})" stroke="#000"/>`]); };
  const box = flow.getBoundingClientRect(), col = (e: Element) => { const r = e.getBoundingClientRect(); return [r.left - box.left, r.right - box.left] as const; }, [, L] = col(mains), [M, R] = col(helpers), [T] = col(things), some = view.helpers.length > 0, leads = [...new Set(view.nodes.filter((n) => n.lead && dom.has(n.lead)).map((n) => n.lead))];
  for (const n of view.nodes) {
    const e = dom.get(n.id); if (!e) continue;
    const lit = n.id === chosen, run = n.mark === 'working', lead = n.lead ? dom.get(n.lead) : undefined;
    if (lead) {
      const main = mains.contains(lead), i = leads.indexOf(n.lead), x = Math.round(main ? L + (M - L) * (.25 + .5 * ((i % 5) + .5) / Math.min(5, leads.length)) : M - 8 - (i % 3) * 4), a = spot(lead, main ? 'right' : 'left', .5), b = spot(e, 'left', .35);
      wire([a, [x, a[1]], [x, b[1]], b], 'own', lit || n.lead === chosen, run);
    }
    const own = n.holds.filter((k) => boxes.has(k)), main = mains.contains(e); if (main && some && !lit) continue;
    own.forEach((k, i) => {
      const f = own.length === 1 ? .5 : (own.length > 3 ? .14 : .26) + i * ((own.length > 3 ? .72 : .48) / (own.length - 1)), a = spot(e, 'right', f), b = spot(boxes.get(k)!, 'left', 0), x = Math.round(R + (T - R) * LANE[k]); b[1] += 20;
      const test = k === 'test' && view!.items.test.some((y) => y.chat === n.id && !y.place), g = Math.round(M - 26 + i * 5);
      wire(main && some ? [a, [g, a[1]], [g, 2 + i * 3], [x, 2 + i * 3], [x, b[1]], b] : [a, [x, a[1]], [x, b[1]], b], k, lit, test);
    });
  }
  const text = out.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(''); if (text !== wired) svg.innerHTML = wired = text;   // numbers and words of this file only
}
new ResizeObserver(() => wires()).observe(flow);

// ---- the side
const one = el('div', { id: 'one' }), tell = el('input', { class: 'k-find', placeholder: 'Tell it more', 'aria-label': 'Tell it more', onkeydown: (e) => { const k = e as KeyboardEvent; if (k.key !== 'Enter' || k.isComposing || !tell.value.trim() || !chosen) return; send({ t: 'agent.tell', id: chosen, text: tell.value.trim() }); tell.disabled = true; told = chosen; } });
const halt = el('button', { class: 'k-btn stop', type: 'button' }, 'Stop'), foot = el('div', { id: 'ft' }, tell, press('Open', 'go', () => nav('thread', chosen)()), halt);
let told = '';
twice(halt, 'Stop it?', () => { if (chosen) send({ t: 'agent.stop', id: chosen }); });
at('side').append(one, foot);
on('world', (m) => wear(String(m.id)));
on('agent.said', (m) => { const error = String(m.error ?? ''); if (m.what === 'tell') { tell.disabled = false; if (!error && told === chosen) tell.value = ''; } say(error); });
on('approval.said', (m) => say(String(m.error ?? '')));

const MARK_WORD: Record<string, string> = { working: 'works', waits: 'waits', needs: 'waits for you', done: 'since then' };
function side(n: Node, v: View, t: number): HTMLElement[] {
  const s = state!, a = n.ask, own = KINDS.flatMap((k) => v.items[k].filter((x) => x.chat === n.id)), mem = now.one?.id === n.id ? now.one : undefined, sp = s.spaces.find((x) => x.id === n.space && x.path), age = ageOf(n, t), used = mem?.max ? Math.round(100 * mem.ctx / mem.max) : -1, out: HTMLElement[] = [];
  out.push(part('s:h', [n.id, n.title, n.mark, n.stopped, n.runtime], () => el('h2', null, iconEl(n.runtime, n.mark === 'waits' ? 'idle' : n.stopped ? 'stopped' : n.mark), el('span', null, n.title))));
  if (a) out.push(part('s:a', [a], () => el('div', { class: 'ask' }, el('p', null, [a.question, a.paper?.note, a.command === a.question || a.flow || a.bakery || a.paper ? '' : a.command.slice(0, 2000)].filter(Boolean).join('\n')), el('div', { class: 'r' }, answerButtons(a, s.demo, (decision) => () => { bad = ''; send({ t: 'approve', id: a.id, decision }); }, nav)))));
  if (bad) out.push(part('s:e', [bad], () => el('p', { class: 'bad', role: 'alert' }, bad)));
  out.push(part('s:n', [age, n.mark, used, n.runtime, n.model], () => el('div', { class: 'num' }, age ? el('div', null, el('b', null, age), MARK_WORD[n.mark]) : null, used < 0 ? null : el('div', null, el('b', null, `${used}%`), 'memory used'), el('div', { title: n.model || null }, el('b', null, programWord(n.runtime)), modelWord(n.model)))));
  out.push(part('s:o', [n.id, own, own.map((x) => took(x, t)), sp?.path], () => el('div', null, el('h4', null, 'Holds'), own.map((x) => hold(x, t)), sp ? el('div', { class: 'hold' }, el('i', { class: 'sq', style: '--q:var(--own)' }), el('span', null, el('b', null, 'Folder'), el('small', null, sp.path!.split('/').at(-1)!)), el('span', { class: 'r' }, press('Files', 'sm', open(n.id, 'files')), press('Terminal', 'sm', open(n.id, 'term')))) : null)));
  if (mem?.last.length) out.push(part('s:l', [mem.last], () => el('div', null, el('h4', null, 'Last lines'), el('div', { class: 'log' }, mem.last.map((x) => el('div', { title: x.title }, el('span', null, x.at ? hhmm(x.at) : ''), el('span', null, x.kind === 'edit' ? 'write' : x.kind), el('span', null, x.title)))))));
  if (n.lead && title(n.lead)) out.push(part('s:w', [n.lead, title(n.lead)], () => el('div', null, el('h4', null, 'Started by'), el('div', { class: 'hold' }, el('i', { class: 'sq', style: '--q:var(--own)' }), el('button', { class: 'nm', type: 'button', onclick: () => choose(n.lead) }, title(n.lead)), el('span', { class: 'r' }, press('Open', 'sm', nav('thread', n.lead)))))));
  return out;
}
function hold(x: Item, t: number): HTMLElement {
  const [b, small, ...buttons] = x.kind === 'test' ? [`Test: ${x.what}`, x.place ? `waits, place ${x.place}${x.line ? ` in line ${x.line}` : ''}` : `runs, ${took(x, t)}`, sure(x.place ? 'Drop' : 'Stop', x.place ? 'Drop it?' : 'Stop it?', 'sm', end(x))]
    : x.kind === 'server' ? [`Server :${x.port}`, x.what, ...(x.machine === HOME ? [press('Open', 'sm', open(x.chat, 'web', x.port))] : []), sure('Stop', 'Stop it?', 'sm', end(x))]
    : x.kind === 'browser' ? ['Browser', took(x, t), sure('Close', 'Close it?', 'sm', end(x))] : [`Branch ${x.what}`, x.joined ? 'joined' : many(x.ahead, 'commit'), press('Changes', 'sm', open(x.chat, 'changes'))];
  return el('div', { class: 'hold' }, el('i', { class: 'sq', style: `--q:var(--${x.kind})` }), el('span', { title: b as string }, el('b', null, b), el('small', null, small)), el('span', { class: 'r' }, buttons));
}

// ---- draw
let barSig = '';
function draw() {
  if (!state) return;
  const s = state, t = Date.now(), v = view = viewOf(s, now, pick); next = new Map();
  if (!v.nodes.some((n) => n.id === chosen)) { chosen = v.nodes[0]?.id ?? ''; if (chosen) queueMicrotask(() => { void read(); }); }
  const sig = JSON.stringify([pick, v.count, s.machines.map((m) => [m.id, m.title])]);
  if (sig !== barSig) { barSig = sig; marks.set(pick.mark, (m) => v.count[m]); machines.set([['', 'All machines'], ...s.machines.map((m) => [m.id, machineName(s, m.id)] as const)], pick.machine); }
  const calls = busyOf(v).length; if (all.disabled !== !calls) all.disabled = !calls;
  const rest = v.done ? [part('rest', [v.done], () => el('p', { class: 'note', style: 'padding-left:0' }, press(`${v.done} done`, 'ghost sm', () => { pick.mark = 'done'; draw(); })))] : [], none = part('none', 0, () => el('p', { class: 'note' }, 'No agents'));
  if (mode === 'flow') {
    lineUp(mains, [...column('m', v.mains, 'chat', t), ...rest]); lineUp(helpers, column('k', v.helpers, 'helper', t));
    const held = KINDS.filter((k) => v.items[k].length); lineUp(things, held.length ? [part('holds', 0, () => el('div', { class: 'fr' }, el('b', null, 'What they hold'))), ...held.map((k) => box(k, v.items[k], t))] : []);
  } else {
    const by = [...new Map([...v.mains, ...v.helpers].map((x) => [x.machine.id, x])).values()].map((x) => ({ ...x, nodes: v.nodes.filter((n) => n.machine === x.machine.id) }));
    lineUp(list, [...by.flatMap((x) => [head('l', x, many(x.nodes.length, 'agent') + busy(x)), ...x.nodes.map((n) => node(n, t, true))]), ...rest]);
  }
  lineUp(at('view'), v.nodes.length || v.done ? [mode === 'flow' ? flow : list] : [none]);
  const n = v.nodes.find((x) => x.id === chosen); lineUp(one, n ? side(n, v, t) : []); foot.hidden = !n; if (n) halt.disabled = n.mark !== 'working' && n.mark !== 'needs';
  had = next; wires();
}

// ---- what they hold
const seen = () => !document.hidden && document.documentElement.clientWidth !== 0 && !(globalThis.frameElement as HTMLElement | null)?.closest?.('[hidden]');
let asking = false, again = false, readAt = 0;
async function read() {
  if (asking) { again = true; return; } if (!state || state.demo || !seen()) return;
  asking = true; readAt = Date.now();
  try { const r = await fetch(`/live/holds?${new URLSearchParams({ v: now.v, chat: chosen })}`); if (r.status === 200) { now = await r.json() as Now; draw(); } else if (r.status !== 204) throw new Error(); } catch { /* what was told last stays; the next one asks again */ }
  asking = false; if (again) { again = false; void read(); }
}
setInterval(() => { if (!seen()) return; if (Date.now() - readAt >= EVERY - 200) void read(); }, EVERY);
setInterval(() => { if (seen()) draw(); }, 30_000);   // the ages
document.addEventListener('visibilitychange', () => { if (seen()) { draw(); void read(); } });
connect((s) => { const first = !state; state = s; if (seen() || first) draw(); if (first) void read(); });
