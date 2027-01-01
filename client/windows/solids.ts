// The 3D window. The list, the files, the versions and the saving are papers.ts, which Docs, Sheets, Data, Whiteboard and Slides have too; the model one builds on is solid-edit.ts, the desk's side is desk/solids.ts. Here is what stands around it: the tools, the parts with their numbers, the menus, the line under the model.
import { laid } from '../docs-sync.ts';
import { pill, toggleBar } from '../kit.ts';
import { openMenu } from '../menu.ts';
import type { Part, Row } from '../menu.ts';
import { between, clean, measures, mm, Models, nameOf, order, solidsOf, thin, VIEWS } from '../solid-core.ts';
import type { Part as Whole, Patch, Solid } from '../solid-core.ts';
import { solidEditor } from '../solid-edit.ts';
import type { Adds, Mark, SolidEditor } from '../solid-edit.ts';
import { bringBody, MODELS } from '../solid-wire.ts';
import { numbers, value } from './numbers.ts';
import { $, btn, COLORS, icon, LIGHT, papers, PATHS as SHARED, still, swatches, until } from './papers.ts';
import type { Ed, Old } from './papers.ts';
import { el } from './window.ts';

let ed: SolidEditor | null = null; const some = (n: number) => `${n} ${n === 1 ? 'part' : 'parts'}`, FILE = /\.(stl|obj|glb)$/i, names = (l: readonly string[]) => l.map((id) => ed!.find(id)).filter((s): s is Solid => !!s).map(nameOf).join(', ');
const doc = papers({
  name: 'solids', msg: 'model', one: 'Model', many: 'models', wire: MODELS, clean, file: FILE, as: [['stl', 'STL, to print'], ['glb', 'GLB, with colours'], ['png', 'PNG']], size: some,
  async load(): Promise<Ed> { ed = solidEditor($('ed'), { changed: (c) => { doc.line?.typed(c as never); }, moved: paint, said: doc.note, menu: (p) => { modelMenu($('ed'), p); }, bring: bringBody }); $('nogl').hidden = ed.view.ok; return ed as unknown as Ed; },
  opened: paint, took: paint, around(old) { if (!old) ed?.look(null); paint(); },
  see(old: Old) { ed!.look(solidsOf(old.delta), (old.delta[0] as { marks?: Record<string, Mark> }).marks); },
  go: (at) => ('ids' in at ? until(() => ed!.spot(at.ids)) : null), picked: () => { const l = [...ed!.sel()]; return l.length ? { ids: l } : null; },
  marks(a, now) {   // what is new is green, what is other yellow, what goes red. What goes cuts nothing any more
    const was = solidsOf(now), to = solidsOf(new Models(now).compose(laid(Models as never, a.base, a.delta, now)).ops), had = new Map(was.map((s) => [s.id, s])), has = new Set(to.map((s) => s.id)), gone = was.filter((s) => !has.has(s.id) && s.k !== 'group').map((s) => ({ ...s, in: '', hole: false })), marks: Record<string, Mark> = Object.create(null);
    for (const s of to) { const w = had.get(s.id); if (s.k === 'group') continue; if (!w) marks[s.id] = 'new'; else if (w.k !== s.k || between(w, s)) marks[s.id] = 'other'; } for (const s of gone) marks[s.id] = 'gone'; return [{ parts: [...to, ...gone].sort(order).map(thin), marks }] as unknown as Whole[];
  },
  menu: () => [], paint: (as) => (as === 'png' ? ed!.view.png() : null),
  // Before it goes to a printer: how big, is it closed, does something hang in the air.
  async sure(as) {
    if (as !== 'stl') return true; const s = await ed!.total(); if (!s) throw new Error('This model is empty'); const open = ed!.open(); return doc.question([measures(s), open.length ? `Not closed: ${names(open)}` : 'Closed', s.bodies === 1 ? 'One body' : `${s.bodies} bodies that do not touch`, ...(s.floats ? [s.floats === 1 ? '1 floats' : `${s.floats} float`] : []), ...(s.min[2] < -0.005 ? [`${mm(-s.min[2])} mm below the ground`] : [])].join(' \u00b7 '), 'Save');
  },
});

// ---- the tools
const PATHS: Record<string, string> = {
  ...SHARED, box: 'm12 3 8 4.500v9L12 21l-8-4.500v-9L12 3M4 7.500l8 4.500 8-4.500M12 12v9', cylinder: 'M5 6c0-1.600 3-3 7-3s7 1.400 7 3-3 3-7 3-7-1.400-7-3v12c0 1.600 3 3 7 3s7-1.400 7-3V6', cone: 'M12 3 5 18c0 1.600 3 3 7 3s7-1.400 7-3L12 3', ball: 'M12 3a9 9 0 0 1 0 18 9 9 0 0 1 0-18M3 12c0 1.700 4 3 9 3s9-1.300 9-3', ring: 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7M12 10c2 0 3.500.9 3.500 2s-1.500 2-3.500 2-3.500-.9-3.500-2 1.500-2 3.500-2', wedge: 'M3 19h13l5-5V5L3 19M16 19l5-14', text: 'M5 7V5h14v2M12 5v14M9 19h6', outline: 'm4 17 3-11 7 4 6-4-2 13-14-2M4 17h.01', file: 'M14 3H6v18h12V7l-4-4M14 3v4h4M12 11v6M9 14h6',
  color: 'M5 20h14M8 16l4-11 4 11M9.500 12h5', arrange: 'M4 4h10v10H4zM10 14v6h10V10h-6', parts: 'M4 5h4v4H4zM4 15h4v4H4zM12 7h8M12 17h8', out: 'M5 12h14', in: 'M12 5v14M5 12h14', seen: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7M12 9a3 3 0 0 1 0 6 3 3 0 0 1 0-6', hidden: 'M4 4l16 16M9 5.500A10 10 0 0 1 12 5c4 0 7 2 10 7a17 17 0 0 1-3 4M6 7.500A17 17 0 0 0 2 12c3 5 6 7 10 7 1.500 0 2.800-.3 4-.8',
};
const gap = () => el('span', { class: 'gap' }), tool = (k: string, label: string, press: (b: HTMLElement) => void, menu = false) => el('button', { type: 'button', class: 'cb-i', 'data-t': k, 'aria-label': label, ...(menu ? { 'aria-haspopup': 'menu', 'aria-expanded': 'false' } : {}), onmousedown: (e: Event) => e.preventDefault(), onclick: (e: Event) => { press(e.currentTarget as HTMLElement); } }, icon(PATHS[k]!)) as HTMLButtonElement;
const back = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { f(...a); const here = still(); setTimeout(() => { if (here()) ed?.focus(); }); };   // the menu gives the keyboard back to its button first; then the keys are the model's again
const ADD: [Adds, string][] = [['box', 'Box'], ['cylinder', 'Cylinder'], ['cone', 'Cone'], ['ball', 'Ball'], ['ring', 'Ring'], ['wedge', 'Wedge'], ['text', 'Text'], ['outline', 'Outline']];
const adds = ADD.map(([k, label]) => tool(k, label, () => { if (k === 'outline' && ed?.drawing()) { ed.stopOutline(); return; } ed?.add(k); if (k === 'text') { draw(); const f = $('nums').querySelector<HTMLInputElement>('[data-n="text"]'); f?.focus(); f?.select(); } else ed?.focus(); })), T = {
  file: tool('file', 'Body from a file', () => { $('body').click(); }), undo: tool('undo', 'Undo', back(() => { ed?.undo(); })), redo: tool('redo', 'Redo', back(() => { ed?.redo(); })),
  color: tool('color', 'Colour', (b) => { const l = ed?.leaves() ?? [], one = l.length && l.every((s) => s.color === l[0]!.color) ? l[0]!.color : '?'; swatches(b, 'Colour', [...COLORS, ...LIGHT], back((c: string) => { ed?.paint(c); }), one, undefined, false); }, true), arrange: tool('arrange', 'Arrange', (b) => { openMenu(b, 'Arrange', arrange('bar')); }, true),
  parts: tool('parts', 'Parts', () => { const off = document.body.classList.toggle('noparts'); if (!document.body.classList.contains('thin')) doc.keep('noparts', off ? '1' : ''); draw(); }),
};
const step = pill('step', 'Step', (v) => { ed?.setStep(Number(v)); doc.keep('step', v); ed?.focus(); }), STEPS = [0.1, 1, 5, 10].map((v): [string, string] => [String(v), `${v} mm`]);
$('tools').append(...adds, T.file, gap(), el('span', { class: 'two' }, T.undo, T.redo), gap(), T.color, T.arrange, step.el, T.parts);
$('body').addEventListener('change', () => { const f = $<HTMLInputElement>('body'), l = [...(f.files ?? [])]; f.value = ''; if (l.length) void ed?.addFiles(l).then(() => { ed?.focus(); }); });

// ---- the menus: Arrange, and a right click
function arrange(from: 'bar' | 'part'): Part[] {
  const l = ed!.units(), is = l.map((id) => ed!.find(id)!), any = l.length > 0, many = l.length > 1, full = from === 'bar', holes = any && is.every((s) => s.hole), go = (id: string, label: string, f: () => void, off: boolean, key?: string): Row => ({ id, label, off, ...(key ? { key } : {}), run: back(f) });
  const align = (head: string, axis: 0 | 1 | 2, w: [string, string, string]): Part[] => [{ head }, ...(['min', 'mid', 'max'] as const).map((how, i) => go(`a${axis}-${how}`, w[i]!, () => { ed!.align(axis, how); }, !many))];
  return [go('ground', 'On the ground', () => { ed!.ground(); }, !any, 'G'), go('hole', holes ? 'Solid' : 'Hole', () => { ed!.hole(!holes); }, !any), go('hide', any && is.every((s) => s.hide) ? 'Show' : 'Hide', () => { ed!.hide(); }, !any, 'H'), ...(full ? [go('show', 'Show all', () => { ed!.showAll(); }, !ed!.list().some((s) => s.hide))] : []), '-',
    go('group', 'Group', () => { ed!.group(true); }, !many, '\u2318G'), go('ungroup', 'Ungroup', () => { ed!.group(false); }, !is.some((s) => s.k === 'group'), '\u21e7\u2318G'),
    ...(full || many ? [...align('Across', 0, ['Left', 'Centre', 'Right']), ...align('Deep', 1, ['Front', 'Middle', 'Back']), ...align('High', 2, ['Bottom', 'Middle', 'Top'])] : []), ...(full ? [{ head: 'Mirror' }, go('m0', 'Left to right', () => { ed!.mirror(0); }, !any), go('m1', 'Front to back', () => { ed!.mirror(1); }, !any), go('m2', 'Top to bottom', () => { ed!.mirror(2); }, !any), '-' as const, go('all', 'Select all', () => { ed!.selectAll(); }, !ed!.list().length, '\u2318A')] : [])];
}
function modelMenu(from: HTMLElement, at: { x: number; y: number }): void {
  if (!ed) return; const l = ed.units(), fit: Row = { id: 'fit', label: 'Fit all', key: '0', run: back(() => { ed!.fit(); }) }; if (ed.fixed()) { openMenu(from, 'Model', [fit], undefined, at); return; }
  openMenu(from, l.length ? 'Part' : 'Model', l.length ? [...(l.length === 1 ? [{ id: 'rename', label: 'Rename', run: () => { setTimeout(() => { rename(); }); } } as Row] : []), { id: 'copy', label: 'Duplicate', key: '\u2318D', run: back(() => { ed!.copy(); }) }, { id: 'drop', label: 'Delete', key: '\u232b', run: back(() => { ed!.remove(); }) }, '-', ...arrange('part')] : [{ id: 'all', label: 'Select all', key: '\u2318A', off: !ed.list().length, run: back(() => { ed!.selectAll(); }) }, fit], undefined, at);
}
const rename = () => { document.body.classList.remove('noparts'); draw(); const f = $('nums').querySelector<HTMLInputElement>('[data-n="name"]'); f?.focus(); f?.select(); };

// ---- the parts, and the numbers of what is chosen
function drawTree(): void {
  const e = ed!, t = e.tree(), sel = e.sel(), bad = new Set(e.bad()), open = new Set(e.open()), marks = e.marks(), rows: HTMLElement[] = [], fixed = e.fixed(), WORD: Record<Mark, string> = { new: 'New', other: 'Changed', gone: 'Goes' };
  const add = (s: Solid, deep: number): void => {
    const note = marks[s.id] ? WORD[marks[s.id]!] : bad.has(s.id) ? 'Nothing left' : open.has(s.id) ? 'Not closed' : s.hole && !t.up(s.id) ? 'Cuts nothing' : '', sq = el('span', { class: `sq${s.k === 'group' ? ' group' : s.hole ? ' hole' : ''}`, 'aria-hidden': 'true' }, s.k === 'group' ? (s.hole ? '\u25a1' : '\u25a3') : ''); if (s.k !== 'group' && !s.hole) sq.style.background = s.color;
    const row = el('div', { class: `part${s.hide ? ' off' : ''}`, role: 'listitem', 'data-id': s.id, 'aria-current': String(sel.has(s.id)), oncontextmenu: (x: Event) => { x.preventDefault(); if (fixed) return; const m = x as MouseEvent; if (!sel.has(s.id)) e.choose([s.id]); modelMenu(row, { x: m.clientX, y: m.clientY }); } },
      el('button', { type: 'button', class: 'open', onclick: (x: Event) => { const m = x as MouseEvent; if (fixed) return; e.choose(m.shiftKey || m.metaKey ? (sel.has(s.id) ? [...sel].filter((q) => q !== s.id) : [...sel, s.id]) : [s.id]); }, ondblclick: rename }, sq, el('span', { class: 'nm' }, nameOf(s)), ...(note ? [el('span', { class: `nt${marks[s.id] ? '' : ' bad'}` }, note)] : [])),
      ...(fixed ? [] : [el('button', { type: 'button', class: 'cb-i sm', 'aria-label': `${nameOf(s)}: ${s.hide ? 'show' : 'hide'}`, onclick: () => { e.set(s.id, { hide: !s.hide }); } }, icon(PATHS[s.hide ? 'hidden' : 'seen']!))])); row.style.setProperty('--in', String(Math.min(8, deep))); rows.push(row); for (const k of t.kids(s.id)) add(k, deep + 1);
  }; for (const s of t.tops) add(s, 0); const had = document.activeElement?.closest<HTMLElement>('.part')?.dataset.id, which = document.activeElement?.className ?? ''; $('tree').replaceChildren(...rows, ...(rows.length ? [] : [el('p', { class: 'none' }, 'No parts')])); if (had) ($('tree').querySelector(`[data-id="${had}"] ${which.includes('open') ? '.open' : '.cb-i'}`) as HTMLElement | null)?.focus({ preventScroll: true });
}
const panel = numbers($('nums'), { paint, focus: () => { ed?.focus(); } }), { field } = panel;
function drawNums(): void {
  const e = ed!, v = e.numbers(), l = e.units(), u = l.length === 1 ? e.find(l[0]!)! : null, one = v?.one ?? null; if (!v || e.fixed()) { panel.draw('', '', null); return; }
  const three = (what: string, of: string[], vals: readonly number[], set: (i: 0 | 1 | 2, n: number) => void, least = -Infinity) => el('div', { class: 'row' }, el('span', null, what), ...vals.map((n, i) => field(`${what}${i}`, `${what} ${of[i]}`, mm(n), (s) => { const x = value(s); if (x === null || x < least) { doc.note(least > 0 ? 'A size is over 0' : 'This is not a number'); return; } set(i as 0 | 1 | 2, x); })));
  const more = (label: string, val: string, p: (s: string) => Patch | null, k2: string) => el('div', { class: 'row' }, el('span', null, label), field(k2, label, val, (s) => { const q = p(s); if (q) e.setMore(q); else doc.note('This is not a number'); }, ' wide')), n = (f: (x: number) => Patch) => (s: string) => { const x = value(s); return x === null || x < 0 ? null : f(x); }, hole = el('button', { type: 'button', class: 'k-sw', role: 'switch', 'aria-checked': String(!!l.length && l.every((id) => e.find(id)!.hole)), 'aria-label': 'Hole', onclick: () => { const on = !l.every((id) => e.find(id)!.hole); e.hole(on); } });
  const axes = el('div', { class: 'row axes', 'aria-hidden': 'true' }, el('span', null, ''), ...['x', 'y', 'z'].map((x) => el('span', null, x)));
  panel.draw(JSON.stringify([v.size, v.at, v.turn, u, l]), l.join(), () => [...(u ? [el('div', { class: 'row' }, el('span', null, 'Name'), field('name', 'Name', nameOf(u), (s) => { e.set(u.id, { name: s.trim().slice(0, 80) }); }, ' wide'))] : []), ...(one?.k === 'text' ? [more('Text', one.text, (s) => ({ text: s }), 'text')] : []), axes, three('Size', ['wide', 'deep', 'high'], v.size, (i, x) => { e.setSize(i, x); }, 0.01), three('Place', ['to the right', 'to the back', 'up'], v.at, (i, x) => { e.setPlace(i, x); }), three('Turn', ['around x', 'around y', 'around z'], v.turn ?? [0, 0, 0], (i, x) => { e.setTurn(i, x); }),
    ...(one?.k === 'box' ? [more('Round', mm(one.round), n((x) => ({ round: x })), 'round')] : one?.k === 'cone' ? [more('Top', mm(one.top * one.w), n((x) => ({ top: Math.min(1, x / one.w) })), 'top')] : one?.k === 'ring' ? [more('Wall', mm(one.wall || Math.min(one.w, one.d) / 5), n((x) => ({ wall: x })), 'wall')] : []), el('div', { class: 'pair' }, el('span', null, 'Hole'), hole)]);
}

// ---- the line under the model
const press = (label: string, k: string, f: () => void) => el('button', { type: 'button', class: 'cb-i sm', 'aria-label': label, onmousedown: (e: Event) => e.preventDefault(), onclick: f }, icon(PATHS[k]!)), looks = toggleBar('View', 'v-', Object.entries(VIEWS).map(([k, v]) => [k, v.label] as const), 'free', (k) => { ed?.seeAs(k); });
$('zoom').append(looks.el, press('Smaller', 'out', () => { ed?.zoomBy(0.8); }), press('Bigger', 'in', () => { ed?.zoomBy(1.25); }), btn('Fit all', () => { ed?.fit(); }, 'k-btn sm'));
let painting = false; function paint(): void { if (painting) return; painting = true; requestAnimationFrame(() => { painting = false; draw(); }); }
function draw(): void {
  if (!ed || !doc.cur) return; const all = ed.list().filter((s) => s.k !== 'group' && ed!.marks()[s.id] !== 'gone').length, l = ed.leaves().length, can = ed.can(), s = ed.sum(), off = document.body.classList.contains('noparts'); T.undo.disabled = !can.undo; T.redo.disabled = !can.redo; T.color.disabled = !l; T.parts.setAttribute('aria-pressed', String(!off)); adds.at(-1)!.setAttribute('aria-pressed', String(ed.drawing())); looks.set(ed.viewName()); $('parts').hidden = false;
  $('count').replaceChildren(...(ed.working() ? ['Working', btn('Stop', () => { ed?.halt(); }, 'k-btn sm')] : [[ed.drawing() ? 'Click the corners, then the first one again' : some(all), ...(l && !ed.drawing() ? [`${l} selected`] : []), ...(s && !ed.drawing() ? [measures(s)] : []), ...(ed.view.ok ? [`Grid ${mm(ed.view.step())} mm`] : [])].join(' \u00b7 ')])); drawTree(); drawNums();
}
if (doc.kept('noparts') || globalThis.innerWidth < 720) document.body.classList.add('noparts');
const was = STEPS.some(([v]) => v === doc.kept('step')) ? doc.kept('step') : '1'; step.set(STEPS, was);
doc.start(); void (async () => { while (!ed) await new Promise((r) => { setTimeout(r, 50); }); (ed as SolidEditor).setStep(Number(was)); })();
