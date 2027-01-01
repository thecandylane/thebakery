// The Data window: a look at files that are too big for a sheet. The list, the versions and the saving are papers.ts, which Docs and Sheets have too; the table is data-table.ts, the chart data-chart.ts, the desk's side desk/data.ts.
// The look is what is saved: the files, the question, filters, order, groups, chart. Every change of it is one more question to the desk, and only the last answer counts.
import { BLANK, cellText, clean, count, FILE, filterText, FN, HOW, lookOf, Looks, MANY, num } from '../data-core.ts';
import type { Chart, Col, Filter, Fn, How, Look, Points, Src, Unit } from '../data-core.ts';
import { drawChart } from '../data-chart.ts';
import { table } from '../data-table.ts';
import type { Line } from '../data-table.ts';
import { ask, DATA, give, stop } from '../data-wire.ts';
import type { Said } from '../data-wire.ts';
import type { Change } from '../docs-sync.ts';
import { pill, toggleBar } from '../kit.ts';
import { openMenu } from '../menu.ts';
import type { Part, Row } from '../menu.ts';
import { $, btn, papers, still, until } from './papers.ts';
import type { Ed, Old } from './papers.ts';
import { el, send } from './window.ts';

interface Answer { tables: { name: string; file: string }[]; table: string; cols: Col[]; base: Col[]; rows: number; of: number }
interface Sums { rows: number; full: number; kinds: number; min: string | null; max: string | null; sum?: string | null; avg?: string | null }
let look: Look = BLANK, seen: Look | null = null, got: Answer | null = null, files: Src[] = [], locked = false, turn = 0, open = false, saidFiles = '';   // seen: an older version or a change that waits, on the screen instead; got: the answer to what is shown
const now = (): Look => seen ?? look, fixed = () => locked || !!seen, sql = $<HTMLTextAreaElement>('sql');

const doc = papers({
  name: 'data', msg: 'data', one: 'Look', many: 'looks', wire: DATA, clean, file: FILE, as: [], size: (n) => `${n} ${n === 1 ? 'file' : 'files'}`,
  async load(): Promise<Ed> {
    return { Delta: Looks as never, ops: () => [{ look }], lock: (on) => { locked = on; tools(); }, focus: () => { grid.focus(); }, apply: (c: Change) => { look = lookOf(new Looks([{ look }]).compose(c).ops); },
      show: (d) => { look = lookOf(d); seen = null; }, become: (d) => { set(new Looks([{ look }]).diff(new Looks(d)).ops.reduce<Partial<Look>>((a, o) => ('set' in o ? { ...a, ...o.set } : a), {})); } };
  },
  opened() { saidFiles = ''; open = !!look.sql; got = null; fill(); void answer(true); }, took() { fill(); void answer(); },
  around(old) { if (!doc.cur) { got = null; grid.clear(); return; } if (!old && seen) { seen = null; fill(); void answer(); } tools(); },
  see(old: Old) { seen = lookOf(old.delta); fill(); void answer(); },
  go: (at) => ('col' in at || 'row' in at ? until(() => (now().see === 'chart' ? null : grid.spot(at))) : null), picked() { const p = grid.picked(), c = p && got?.cols[p.c]; return p && c && now().see !== 'chart' ? { col: c.name, ...(p.r >= 0 ? { row: p.r + 1 } : {}) } : null; },   // a chart has no rows to go to
  pick() { void bring(doc.need({ op: 'pick' })); }, drop(l) { void bring(Promise.all(l.map((f) => { doc.tell('Opening'); return give(f); })).catch((e: Error) => { doc.note(e.message); return null; })); },
  menu: () => [{ id: 'add', label: 'Add a file', off: fixed(), run: () => { void more(); } }, '-', { id: 'csv', label: 'Save as CSV', off: !got, run: () => { void save(); } }, { id: 'sheet', label: 'Open in Sheets', off: !got || got.rows > MANY, ...(got && got.rows > MANY ? { note: `over ${count(MANY)} rows` } : {}), run: () => { void toSheet(); } }, '-'],
});
// One or more files become a look: each file is a table of it.
async function bring(l: Promise<Src[] | null>): Promise<void> {
  const files = await l; if (!files?.length) { if (files) doc.tell(''); return; } const d = await doc.need({ op: 'new', title: files[0]!.name.replace(/\.[^.]*$/, ''), project: doc.project, delta: [{ look: { files } }] }) as { id: string } | null; if (d) { doc.tell(''); await doc.made(d.id); }
}
async function more(gone = ''): Promise<void> { const l = await doc.need({ op: 'pick' }) as Src[] | null; if (!l?.length) return; set({ files: gone ? look.files.flatMap((f) => (f.name === gone ? [l[0]!] : [f])) : [...look.files, ...l.filter((f) => !look.files.some((x) => x.id === f.id))] }); }
async function save(): Promise<void> { const c = doc.cur; if (!c || (await doc.line?.save()) === false) return; const a = el('a', { href: `/live/data?id=${c.id}&as=csv`, download: `${c.title.replace(/[\\/:]/g, '-')}.csv` }); document.body.append(a); a.click(); a.remove(); }
async function toSheet(): Promise<void> { const c = doc.cur; if (!c || (await doc.line?.save()) === false) return; doc.tell('Opening'); const r = await doc.need({ op: 'sheet', id: c.id }) as { id: string } | null; if (r) { doc.tell(''); send({ t: 'data.sheet', id: r.id }); } }

// ---- what is asked, and the answer
function set(part: Partial<Look>, quiet = false): void {   // quiet: the answer stays the same
  if (fixed() || !doc.cur) return; look = { ...look, ...part }; doc.line?.typed(new Looks([{ set: part }]) as never); if (quiet) { tools(); return; } fill(); void answer();
}
const tall = () => { sql.style.height = `${Math.max(54, Math.min(254, sql.value.split('\n').length * 20 + 14))}px`; };   // as many lines as it has
function fill(): void { if (document.activeElement !== sql || seen) { sql.value = now().sql; tall(); } }
sql.addEventListener('input', tall);
let asked = '', waits: ReturnType<typeof setTimeout> | undefined;
const busy = (word: string) => { clearTimeout(waits); if (!word) { $('busy').hidden = true; return; } waits = setTimeout(() => { $('busy').replaceChildren(el('span', null, word), btn('Stop', stop, 'k-btn sm')); $('busy').hidden = false; }, 300); };
const wrong = (w: { error: string; line?: number } | null) => { $('wrong').textContent = w ? `${w.line ? `Line ${w.line}: ` : ''}${w.error}` : ''; $('wrong').hidden = !w; };
const askKey = (l: Look) => JSON.stringify([l.files.map((f) => f.id), l.table, l.sql, l.filters, l.group, l.sort]);
async function answer(anew = false): Promise<void> {
  const l = now(), key = askKey(l); if (!anew && key === asked && got) { tools(); void drawing(); return; } const mine = ++turn; asked = key; wrong(null); busy(files.length && l.files.every((f) => files.some((x) => x.id === f.id)) ? 'Working' : 'Reading');
  let r: Said<Answer>; try { r = await ask<Answer>('answer', l); } catch (e) { if (mine === turn) { busy(''); asked = ''; got = null; wrong({ error: (e as Error).message }); tools(); } return; }
  if (mine !== turn) return; busy(''); files = r.files; got = r.data ?? null; if (r.wrong) { asked = ''; wrong(r.gone.length ? null : r.wrong); if (r.wrong.line && l.sql) open = true; }
  about(r); tools(); if (got) grid.show(got.cols, got.rows, l.sort, new Set(l.filters.map((f) => f.c)), false); else grid.clear(); $('sums').textContent = ''; void drawing();
}
// What there is to say of the files: gone, changed, or not all in yet.
function about(r: Said<unknown>): void {
  const key = JSON.stringify([r.gone, r.changed, r.late]); if (key === saidFiles) return; const had = saidFiles; saidFiles = key; if (r.gone.length) { doc.stands([el('span', { class: 'x' }, `Gone: ${r.gone.join(', ')}`), ...(fixed() ? [] : [btn('Choose the file', () => { void more(r.gone[0]!); })])]); return; }
  const l = [r.changed.length ? `Changed: ${r.changed.join(', ')}` : '', r.late.length ? `Its last changes are not in the file yet: ${r.late.join(', ')}` : ''].filter(Boolean); if (l.length) doc.stands([el('span', { class: 'x' }, l.join(' \u00b7 ')), btn('Close', () => { doc.stands(null); if (r.changed.length) set({ files: files.map((f) => ({ ...f })) }, true); }, 'k-btn ghost')]); else if (had && had !== '[[],[],[]]') doc.stands(null);
}
const grid = table({
  async rows(from, n): Promise<Line[] | null> { const mine = turn, r = await ask<Line[]>('rows', now(), { from, n }); if (mine !== turn) return null; if (r.wrong || JSON.stringify(r.files) !== JSON.stringify(files)) { void answer(true); return null; } return r.data!; },   // a file that changed meanwhile: all is asked anew
  head: (c, from) => { headMenu(c, from); }, picked: (c) => { void reckon(c); },
}); $('rows').append(grid.el);
async function reckon(c: Col): Promise<void> {
  const mine = turn, at = $('sums'), key = c.name; if (at.dataset.c !== key || !at.textContent) { at.dataset.c = key; at.textContent = `${c.name}: \u2026`; } else return;
  const r = await ask<Sums>('reckon', now(), { c: c.name }).catch(() => null), s = r?.data; if (mine !== turn || at.dataset.c !== key) return; if (!s) { at.textContent = ''; return; }
  const n = (x: string | null | undefined) => (x === null || x === undefined ? '\u2013' : num(x)); at.textContent = [`${c.name}: ${count(s.full)} filled`, ...(c.kind === 'number' ? [`Sum ${n(s.sum)}`, `Average ${n(s.avg)}`, `Least ${n(s.min)}`, `Most ${n(s.max)}`] : c.kind === 'date' ? [`${cellText(s.min, 'date')} to ${cellText(s.max, 'date')}`] : [`About ${count(s.kinds)} different`])].join(' \u00b7 ');
}

// ---- the column's menu: order, filter, groups
const inTable = (c: string) => !!got?.base.some((x) => x.name === c);
function headMenu(c: Col, from: HTMLElement): void {
  const l = now(), s = l.sort?.c === c.name ? l.sort : null, off = fixed(), num_ = c.kind === 'number', date = c.kind === 'date', by = (u: Unit) => { group([c.name, u]); }, rows: Part[] = [
    { id: 'up', label: num_ ? 'Smallest first' : date ? 'Earliest first' : 'A to Z', on: !!s && !s.down, off, run: () => { set({ sort: s && !s.down ? null : { c: c.name, down: false } }); } }, { id: 'down', label: num_ ? 'Largest first' : date ? 'Latest first' : 'Z to A', on: !!s?.down, off, run: () => { set({ sort: s?.down ? null : { c: c.name, down: true } }); } }, '-',
    ...(inTable(c.name) ? [{ id: 'filter', label: 'Filter', more: true, off, run: () => { const here = still(); setTimeout(() => { if (here()) filterMenu(c.name, from); }); } } as Row] : []),
    ...(l.group ? [] : [{ head: 'Group by' }, ...(date ? ([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year']] as [Unit, string][]).map(([u, label]): Row => ({ id: `by-${u}`, label, off, run: () => { by(u); } })) : [{ id: 'by', label: c.name, off, run: () => { by(''); } } as Row])]),
  ]; openMenu(from, c.name, rows);
}
function filterMenu(c: string, from: HTMLElement, at = -1): void {   // at: the filter that is changed
  const kind = got?.base.find((x) => x.name === c)?.kind ?? 'words', was = at >= 0 ? look.filters[at] : undefined, field = el('input', { class: 'k-find', 'aria-label': 'Value', spellcheck: 'false', autocomplete: 'off', placeholder: kind === 'date' ? '2027-01-31' : '' }); field.value = was?.v ?? '';
  const put = (f: Filter) => { m?.close(); set({ filters: at >= 0 ? look.filters.map((x, i) => (i === at ? f : x)) : [...look.filters, f] }); };
  const signs = ([['is', '='], ['not', '\u2260'], ['has', 'has'], ['more', '>'], ['less', '<']] as [How, string][]).filter(([h]) => (h === 'has' ? kind === 'words' : h === 'is' || h === 'not' || kind === 'number' || kind === 'date')), begin: How = was && signs.some(([h]) => h === was.how) ? was.how : kind === 'words' ? 'has' : 'is'; let how = begin;
  const bar = toggleBar<How>('How', 'how-', signs.map(([h, t]) => [h, t, { 'aria-label': HOW[h] }]), how, (h) => { how = h; bar.set(h); field.focus(); });
  const form = el('form', { class: 'pass', onsubmit: (e: Event) => { e.preventDefault(); if (field.value.trim()) put({ c, how, v: field.value.trim() }); } }, bar.el, field, el('button', { type: 'submit', class: 'k-btn' }, 'Filter')), first: Part[] = [{ body: form }, { id: 'empty', label: 'Empty', run: () => { put({ c, how: 'empty', v: '' }); } }, { id: 'full', label: 'Not empty', run: () => { put({ c, how: 'full', v: '' }); } }], m = openMenu(from, `Filter ${c}`, first); field.focus();
  void ask<[string | null, number][]>('values', now(), { c }).then((r) => { if (!m?.el.isConnected || !r.data) return; const had = document.activeElement as HTMLElement | null; m.set([...first, { head: 'Most often' }, ...r.data.slice(0, 40).map(([v, n], i): Row => ({ id: `v${i}`, label: v === null || v === '' ? 'Empty' : cellText(v, kind).slice(0, 80), note: count(n), run: () => { put(v === null || v === '' ? { c, how: 'empty', v: '' } : { c, how: 'is', v: v.replace(/ 00:00:00$/, '') }); } }))]); if (had?.isConnected) had.focus(); }, () => { /* without them */ });
}
function group(by: [string, Unit]): void { const nums = (got?.base ?? []).filter((c) => c.kind === 'number' && c.name !== by[0]).slice(0, 1); set({ group: { by: [by], show: [['count', ''], ...nums.map((c): [Fn, string] => ['sum', c.name])] }, sort: null }); }
function groupMenu(from: HTMLElement): void {   // what is shown of each group, and one more column to group by
  const g = look.group; if (!g || !got) return; const has = (f: Fn, c: string) => g.show.some((s) => s[0] === f && s[1] === c), flip = (f: Fn, c: string) => { const show = has(f, c) ? g.show.filter((s) => !(s[0] === f && s[1] === c)) : [...g.show, [f, c] as [Fn, string]]; set({ group: { ...g, show: show.length ? show : [['count', '']] } }); };
  openMenu(from, 'Group', [{ head: 'Show' }, { id: 'n', label: FN.count, on: has('count', ''), run: () => { flip('count', ''); } }, ...got.base.filter((c) => c.kind === 'number' && !g.by.some((b) => b[0] === c.name)).flatMap((c, i) => (['sum', 'avg', 'min', 'max'] as Fn[]).map((f): Row => ({ id: `${f}${i}`, label: `${FN[f]} ${c.name}`, on: has(f, c.name), run: () => { flip(f, c.name); } }))),
    ...(g.by.length < 5 ? [{ head: 'And by' }, ...got.base.filter((c) => !g.by.some((b) => b[0] === c.name)).flatMap((c, i): Row[] => (c.kind === 'date' ? (['month', 'year'] as Unit[]).map((u) => ({ id: `b${i}${u}`, label: `${c.name} (${u})`, run: () => { set({ group: { ...g, by: [...g.by, [c.name, u]] }, sort: null }); } })) : [{ id: `b${i}`, label: c.name, run: () => { set({ group: { ...g, by: [...g.by, [c.name, '']] }, sort: null }); } }]))] : [])], 'Search');
}

// ---- the line over the table
const which = pill('table', 'Table', (t) => { set({ table: t, filters: [], group: null, sort: null, chart: null, see: 'table' }); }), sees = toggleBar<'table' | 'chart'>('Show', 'see-', [['table', 'Table'], ['chart', 'Chart']], 'table', (k) => { if (k !== look.see) set({ see: k }, true); void drawing(); });
const sqlBtn = btn('SQL', () => { open = !open; if (open && !sql.value && got) sql.value = `select *\nfrom ${/^[a-z_]\w*$/i.test(got.table) ? got.table : `"${got.table.replace(/"/g, '""')}"`}`; tall(); tools(); if (open) sql.focus(); }, 'k-btn ghost');
let toolKey = '';
function tools(): void {
  const l = now(), off = fixed(), key = JSON.stringify([l.table, l.filters, l.group, got?.tables, off, !!l.sql]); $('ask').hidden = !open; sqlBtn.setAttribute('aria-pressed', String(open)); sql.readOnly = off; $<HTMLButtonElement>('run').disabled = off; sees.set(l.see); $('count').textContent = got ? `${count(got.rows)} ${got.rows === 1 ? 'row' : 'rows'}${got.rows !== got.of ? ` of ${count(got.of)}` : ''}` : '';
  $('axes').hidden = l.see !== 'chart' || !got; $('rows').hidden = l.see === 'chart' || !got; $('chart').hidden = l.see !== 'chart' || !got; if (key === toolKey) return; toolKey = key;
  const chip = (text: string, change: (b: HTMLElement) => void, drop: () => void) => [((b) => { b.disabled = off; return b; })(el('button', { type: 'button', class: 'k-chip', 'aria-haspopup': 'menu', onclick: (e: Event) => { change(e.currentTarget as HTMLElement); } }, el('span', null, text))), ...(off ? [] : [el('button', { type: 'button', class: 'cb-i sm', 'aria-label': `Remove ${text}`, onclick: drop }, '\u00d7')])];
  which.set((got?.tables ?? []).map((t) => [t.name, t.name] as const), l.sql ? '' : got?.table ?? l.table, 'SQL'); which.el.disabled = off;
  $('tools').replaceChildren(...((got?.tables.length ?? 0) > 1 ? [which.el] : []), sqlBtn, ...l.filters.flatMap((f, i) => chip(filterText(f), (b) => { filterMenu(f.c, b, i); }, () => { set({ filters: look.filters.filter((_, k) => k !== i) }); })), ...(l.group ? chip(`By ${l.group.by.map(([c, u]) => (u ? `${c} (${u})` : c)).join(', ')}`, groupMenu, () => { set({ group: null, sort: null }); }) : []), el('span', { class: 'end' }, sees.el));
}
// A question in SQL is asked when it is sent, not while it is typed. What was filtered and put together belonged to the one before.
$('ask').addEventListener('submit', (e) => { e.preventDefault(); const s = sql.value.trim(); if (s === look.sql) { void answer(true); return; } set({ sql: s, filters: [], group: null, sort: null, ...(s ? {} : { chart: null, see: 'table' }) }); });
sql.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.metaKey) { e.preventDefault(); $<HTMLFormElement>('ask').requestSubmit(); } else if (e.key === 'Escape') grid.focus(); });

// ---- the chart
function guess(): Chart | null {   // the first that makes sense: a date or a word below, the first number up
  const c = got?.cols ?? [], x = c.find((k) => k.kind === 'date') ?? c.find((k) => k.kind === 'words') ?? c[0], y = c.find((k) => k.kind === 'number' && k !== x); return x && y ? { kind: x.kind === 'date' ? 'line' : x.kind === 'number' ? 'points' : 'bar', x: x.name, y: [y.name], by: '' } : null;
}
const fits = (c: Chart | null): boolean => !!c && [c.x, ...c.y, ...(c.by ? [c.by] : [])].every((n) => got!.cols.some((k) => k.name === n));
const chart = (part: Partial<Chart>) => { const c = look.chart ?? guess(); if (c) { set({ chart: { ...c, ...part } }, true); void drawing(); } };
const kinds = toggleBar<Chart['kind']>('Chart', 'chart-', [['bar', 'Bar'], ['line', 'Line'], ['points', 'Points']], 'bar', (k) => { chart({ kind: k }); }), xs = pill('x', 'Across', (x) => { chart({ x }); }), ys = btn('', () => { yMenu(); }, 'k-sel'), bys = pill('by', 'Colour', (by) => { chart({ by, ...(by && look.chart ? { y: look.chart.y.slice(0, 1) } : {}) }); });
ys.setAttribute('aria-haspopup', 'menu'); ys.replaceChildren(el('span', { class: 'k-t' }), el('span', { class: 'k-ar', 'aria-hidden': 'true' }, '\u25be')); $('axes').append(kinds.el, el('label', null, 'Across', xs.el), el('label', null, 'Up', ys), el('label', null, 'Colour', bys.el));
function yMenu(): void { const c = look.chart; if (!c || !got) return; const flip = (n: string) => { chart({ y: c.y.includes(n) ? (c.y.length > 1 ? c.y.filter((y) => y !== n) : c.y) : c.by ? [n] : [...c.y, n].slice(0, 8) }); }; openMenu(ys, 'Up', got.cols.filter((k) => k.kind === 'number').map((k, i) => ({ id: `y${i}`, label: k.name, on: c.y.includes(k.name), run: () => { flip(k.name); } }))); }
let last: { p: Points; c: Chart } | null = null, drawn = 0;
async function drawing(): Promise<void> {
  if (now().see !== 'chart' || !got) return; if (!fixed() && !fits(look.chart) && (look.chart || guess())) set({ chart: guess() }, true);   // it drew a column that is no longer in the answer
  const l = now(), c = l.chart, box = $('chart'), names = got.cols.map((k) => k.name), mine = ++drawn, was = turn; kinds.set(c?.kind ?? ''); xs.set(names.map((n) => [n, n] as const), c?.x ?? ''); ys.firstChild!.textContent = c?.y.join(', ') || '\u2013'; bys.set([['', 'None'], ...got.cols.filter((k) => k.kind !== 'number' || k.name === c?.by).map((k) => [k.name, k.name] as const)], c?.by ?? '');
  for (const b of [xs.el, ys, bys.el]) b.disabled = fixed(); if (fixed()) kinds.el.setAttribute('aria-disabled', 'true'); else kinds.el.removeAttribute('aria-disabled'); if (!c) { box.replaceChildren(el('p', { class: 'dc-none' }, 'No numbers to draw')); last = null; return; }
  busy('Working'); const r = await ask<Points>('chart', l).catch((e: Error) => ({ data: undefined, wrong: { error: e.message } })); if (mine !== drawn || was !== turn) return; busy(''); if (!r.data) { last = null; box.replaceChildren(el('p', { class: 'dc-none' }, r.wrong!.error)); return; } last = { p: r.data, c }; drawChart(box, last.p, last.c);
}
new ResizeObserver(() => { if (last && !$('chart').hidden && $('chart').clientWidth) drawChart($('chart'), last.p, last.c); }).observe($('ed'));
doc.start();
