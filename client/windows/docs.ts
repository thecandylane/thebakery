// The Docs window: the page of words. The list, the files, the versions and the saving are papers.ts, which Sheets has too; the editor and its formats are docs-edit.ts, the desk's side is desk/docs.ts.
import { clean, FONTS, letters, LOOK, PAPER, text, words } from '../docs-core.ts';
import type { Look, Op } from '../docs-core.ts';
import { editor, loadQuill, putPictures, wear } from '../docs-edit.ts';
import type { At, Editor } from '../docs-edit.ts';
import { laid, marked } from '../docs-sync.ts';
import { DOCS } from '../docs-wire.ts';
import { pill } from '../kit.ts';
import { openMenu } from '../menu.ts';
import type { Part, Row as Line } from '../menu.ts';
import { $, COLORS, icon, LIGHT, papers, PATHS as SHARED, small, swatches as pick } from './papers.ts';
import type { Ask } from './papers.ts';
import { el } from './window.ts';

let ed: Editor | null = null, was: Editor | null = null, Quill: any = null;
const doc = papers({
  name: 'docs', msg: 'doc', one: 'Document', many: 'documents', wire: DOCS, clean, file: /\.(docx|rtf|html?|md|markdown|txt)$/i, as: [['pdf', 'PDF'], ['docx', 'Word'], ['md', 'Markdown']], size: (n) => `${n} words`,
  async load() {
    Quill = await loadQuill('../vendor/quill/');
    const e = ed = editor(Quill, $('ed'), { look: () => doc.cur?.look ?? LOOK, pictures: putPictures, said: doc.note, changed: (c) => { doc.line?.typed(c); count(); if (!$('find').hidden) seek(); }, moved: paint, asked: (x) => { if (x === 'link') askLink(tools.link!); else if (x === 'find') finder(); else doc.act(); } });
    return { Delta: e.Delta, ops: () => e.ops(), show: (d) => { e.show(d); }, apply: (c) => { e.apply(c); }, become: (d) => { e.become(d); }, lock: (on) => { e.lock(on); }, focus: () => { e.q.focus(); } };
  },
  opened() { $('scroll').scrollTop = 0; paint(); }, took: () => { count(); },
  around(old) { if (!doc.cur) return; wear($('paper'), old?.look ?? doc.cur.look); $('paper').dataset.sheet = doc.kept('sheet') || 'white'; fit(); count(); $('ed').hidden = !!old; $('was').hidden = !old; },
  see(old) { viewer().show(old.delta); if (old.ask) setTimeout(() => $('was').querySelector('[style*="background"]')?.scrollIntoView({ block: 'center' })); },
  go(at) {   // the heading of these words, else the first place where they stand
    if (!('words' in at) || !ed) return null; const { q } = ed, n = at.words.length, l = ed.find(at.words), i = l.find((k) => { const [line, off] = q.getLine(k); return off === 0 && line.formats().header && line.length() - 1 === n; }) ?? l[0], box = () => ed!.span(i!, n)?.getBoundingClientRect(); if (i === undefined) return null;
    const r = box(), s = $('scroll').getBoundingClientRect(); if (r && (r.top < s.top + 20 || r.bottom > s.bottom - 20)) $('scroll').scrollTop += r.top - s.top - s.height / 3; const to = box(); return to ? { x: to.x, y: to.y, w: to.width, h: to.height } : null;
  },
  picked() { const r = ed!.q.getSelection(), words = r?.length ? letters(ed!.q.getContents(r.index, Math.min(r.length, 1000)).ops as Op[]).trim() : ''; return words ? { words } : null; },
  marks: (ask, now) => marked(ed!.Delta, now, over(ask, now)),
  async again(o) { if (JSON.stringify(o.look) !== JSON.stringify(doc.cur?.look)) await doc.set({ look: o.look }); },
  menu: (b) => [{ id: 'page', label: 'Page', more: true, run: () => { setTimeout(() => { pageMenu(b); }); } }, { id: 'find', label: 'Find', key: '\u2318F', run: () => { setTimeout(finder); } }, { id: 'all', label: 'Copy all', run: () => { setTimeout(copyAll); } }],
});
const over = (ask: Ask, now: Op[]) => laid(ed!.Delta, ask.base, ask.delta, now);
const viewer = (): Editor => (was ??= editor(Quill, $('was'), { read: true, look: () => doc.old?.look ?? LOOK, pictures: putPictures, said: () => { /* it only shows */ }, changed: () => { /* it only shows */ }, moved: () => { /* it only shows */ }, asked: () => { /* it only shows */ } }));

function copyAll(): void { if (!ed) return; const r = ed.q.getSelection(true); ed.q.setSelection(0, ed.q.getLength(), 'silent'); const ok = document.execCommand('copy'); if (r) ed.q.setSelection(r.index, r.length, 'silent'); if (ok) doc.tell('Copied'); else doc.note('Not copied'); }

// ---- the page: its size, its words
function fit(): void {
  if (!doc.cur) return; const l = doc.old?.look ?? doc.cur.look, room = $('scroll').clientWidth - 24, wide = PAPER[l.paper as Look['paper']][0] * 96 / 72, flow = room < 540;
  document.body.classList.toggle('flow', flow); $('paper').style.zoom = flow ? '1' : String(Math.min(1, Math.max(0.6, room / wide)));
}
// How many pages the words fill, by the measures the PDF uses too. A page break begins a new one.
function pages(): number {
  if (!doc.cur || document.body.classList.contains('flow')) return 0; const root = ed!.q.root as HTMLElement, l = doc.cur.look, high = (PAPER[l.paper as Look['paper']][1] - l.margin[0] - l.margin[2]) * 96 / 72; let n = 1, from: number | null = null, to = 0;
  for (const c of root.children as Iterable<HTMLElement>) { if (c.classList.contains('ql-page')) { n += Math.max(0, Math.ceil((to - (from ?? to)) / high - 0.002) - 1) + 1; from = null; to = 0; } else { from ??= c.offsetTop; to = c.offsetTop + c.offsetHeight; } }
  return n + Math.max(0, Math.ceil((to - (from ?? to)) / high - 0.002) - 1);
}
let counting: ReturnType<typeof setTimeout> | undefined;
function count(): void {
  clearTimeout(counting); counting = setTimeout(() => {
    if (!ed || !doc.cur) return; const all = words(text(doc.old ? doc.old.delta : ed.ops())), r = ed.q.getSelection(), some = r?.length && !doc.old ? words(ed.q.getText(r.index, r.length)) : 0, n = pages();
    $('count').textContent = `${some ? `${some} of ` : ''}${all} ${all === 1 ? 'word' : 'words'}${n ? ` \u00b7 ${n} ${n === 1 ? 'page' : 'pages'}` : ''}`;
  }, 250);
}

// ---- the tools
const PATHS: Record<string, string> = {
  bullet: 'M3 6h.01M3 12h.01M3 18h.01M8 6h13M8 12h13M8 18h13', ordered: 'M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1', unchecked: 'm3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8',
  justify: 'M4 6h16M4 12h16M4 18h16', link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7', ...SHARED,
};
const tool = (k: string, label: string, press: (b: HTMLElement) => void, face?: Node) => { const b = el('button', { type: 'button', class: 'cb-i', 'data-t': k, 'aria-label': label, onmousedown: (e: Event) => e.preventDefault(), onclick: () => { press(b); } }, face ?? icon(PATHS[k]!)); return b; };
const does = (k: string, label: string, cmd: string, val?: unknown) => tool(k, label, () => ed?.run(cmd, val)), gap = () => el('span', { class: 'gap' });
const block = pill('block', 'Style', (x) => ed?.run('block', x));
const BLOCKS = [['p', 'Text'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['quote', 'Quote'], ['pre', 'Code']] as const, FACES = Object.entries(FONTS).map(([k, f]) => [k, f.name] as const);
const size = el('input', { id: 'size', class: 'k-find', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Size', onkeydown: (e: Event) => { if ((e as KeyboardEvent).key !== 'Enter') return; e.preventDefault(); const n = Number(size.value.replace(',', '.')); if (n) ed?.run('size', n); } }) as HTMLInputElement;
const swatches = (k: 'color' | 'background', from: HTMLElement) => { pick(from, k === 'color' ? 'Colour' : 'Highlight', k === 'color' ? COLORS : LIGHT, (c) => { ed?.run(k, c); }); };
const align = tool('align', 'Align', (b) => { const a = ed?.at()?.align ?? ''; openMenu(b, 'Align', ([['', 'Left', 'left', '\u21e7\u2318L'], ['center', 'Centre', 'center', '\u21e7\u2318E'], ['right', 'Right', 'right', '\u21e7\u2318R'], ['justify', 'Justify', 'justify', '\u21e7\u2318J']] as const).map(([x, label, p, key]) => ({ id: p, label, key, on: a === x, icon: small(PATHS[p]!), run: () => { ed?.run('align', x); } }))); }, icon(PATHS.left!));
function askLink(from: HTMLElement): void {
  const r = ed?.q.getSelection(true); if (!r || !ed) return; const now = ed.at()?.link ?? '', at = { index: r.index, length: r.length };
  const put = (to: string) => { if (!ed!.setLink(to.trim(), at)) doc.note('Not a web address'); }, field = el('input', { class: 'k-find', type: 'text', 'aria-label': 'Address', placeholder: 'https://', value: now, spellcheck: 'false', autocomplete: 'off' });
  const m = openMenu(from, 'Link', [{ body: el('form', { class: 'ask', onsubmit: (e: Event) => { e.preventDefault(); m?.close(); if (field.value.trim()) put(field.value); } }, field, el('button', { type: 'submit', class: 'k-btn' }, 'Link')) }, ...(now ? [{ id: 'off', label: 'Remove', run: () => { put(''); } }] : [])]);
  field.focus(); field.select();
}
const row = (id: string, label: string, cmd: string, val?: unknown, more: Partial<Line> = {}): Line => ({ id, label, run: () => { ed?.run(cmd, val); }, ...more });
function insert(from: HTMLElement): void {
  const a = ed?.at(), table: Part[] = [{ head: 'Table' }, row('above', 'Row above', 'insertRowAbove'), row('below', 'Row below', 'insertRowBelow'), row('left', 'Column left', 'insertColumnLeft'), row('right', 'Column right', 'insertColumnRight'), row('noRow', 'Delete row', 'deleteRow'), row('noCol', 'Delete column', 'deleteColumn'), row('noTable', 'Delete table', 'deleteTable'), '-'];
  const wide: Part[] = [{ head: 'Picture' }, ...([[0.25, '25%'], [0.5, '50%'], [0.75, '75%'], [1, '100%']] as const).map(([n, label]) => row(`w${n}`, label, 'width', n)), '-'];
  const next = (id: string, label: string, open: () => void): Line => ({ id, label, more: true, run: () => { setTimeout(open); } });
  openMenu(from, 'More', [...(a?.table ? table : []), ...(a?.image ? wide : []), next('font', 'Font', () => { openMenu(from, 'Font', FACES.map(([k, name]) => row(k, name, 'font', k, { on: a?.font === k }))); }), next('color', 'Colour', () => { swatches('color', from); }), next('marker', 'Highlight', () => { swatches('background', from); }),
    row('strike', 'Strike', 'strike', undefined, { key: '\u21e7\u2318X', on: !!a?.marks.strike }), row('bigger', 'Bigger', 'step', 1, { key: '\u21e7\u2318.' }), row('smaller', 'Smaller', 'step', -1, { key: '\u21e7\u2318,' }), '-',
    { id: 'picture', label: 'Picture', run: () => { $('files').click(); } }, row('table', 'Table', 'table', undefined, { off: !!a?.table }), row('page', 'Page break', 'page', undefined, { key: '\u2318\u21a9', off: !!a?.table }), row('tab', 'Tab to the right', 'tab', undefined, { off: !!a?.table }), row('rule', 'Line below', 'rule', undefined, { on: !!a?.rule }), '-',
    row('code', 'Code letters', 'code', undefined, { key: '\u2318E', on: !!a?.marks.code }), row('more', 'Indent', 'indent', 1, { key: '\u2318]' }), row('less', 'Outdent', 'indent', -1, { key: '\u2318[' }), row('clear', 'Clear format', 'clear', undefined, { key: '\u2318\\' })]);
}
$('tools').append(does('undo', 'Undo', 'undo'), does('redo', 'Redo', 'redo'), gap(), block.el, size, gap(), does('bold', 'Bold', 'bold'), does('italic', 'Italic', 'italic'), does('underline', 'Underline', 'underline'), gap(),
  does('bullet', 'Bullets', 'list', 'bullet'), does('ordered', 'Numbers', 'list', 'ordered'), does('unchecked', 'Checklist', 'list', 'unchecked'), align, gap(), tool('link', 'Link', askLink), tool('more', 'More', insert));
const tools = Object.fromEntries(([...$('tools').querySelectorAll('[data-t]')] as HTMLButtonElement[]).map((b) => [b.dataset.t!, b]));
block.set(BLOCKS, 'p');
let painting = false;
const paint = () => { if (painting) return; painting = true; requestAnimationFrame(() => { painting = false; const a = ed?.at(); if (!a) return; draw(a); count(); }); };
function draw(a: At): void {
  for (const k of ['bold', 'italic', 'underline']) tools[k]!.setAttribute('aria-pressed', String(!!a.marks[k])); for (const k of ['bullet', 'ordered', 'unchecked']) tools[k]!.setAttribute('aria-pressed', String(a.list === k)); tools.link!.setAttribute('aria-pressed', String(!!a.link));
  tools.undo!.disabled = !a.undo; tools.redo!.disabled = !a.redo; if (block.value() !== a.block) block.set(BLOCKS, a.block, a.block.replace('h', 'Heading '));
  if (document.activeElement !== size) size.value = String(a.size); align.replaceChildren(icon(PATHS[a.align || 'left']!));
}

const lookRow = (id: string, label: string, on_: boolean, b: Partial<Look>): Line => ({ id, label, on: on_, run: () => void doc.set({ look: { ...doc.cur!.look, ...b } }) });
function pageMenu(from: HTMLElement): void {
  const l = doc.cur!.look, m = l.margin[3], all = (n: number): Look['margin'] => [n, n, n, n], sheet = doc.kept('sheet') || 'white', face = (k: string, label: string): Line => ({ id: `s-${k}`, label, on: sheet === k, run: () => { doc.keep('sheet', k); doc.show(); } });
  openMenu(from, 'Page', [{ head: 'Letters' }, ...FACES.map(([k, n]) => lookRow(`f-${k}`, n, l.font === k, { font: k })), { head: 'Size' }, ...[10, 11, 12].map((n) => lookRow(`z-${n}`, `${n} pt`, l.size === n, { size: n })), { head: 'Lines' }, ...([[1.15, 'Single'], [1.4, 'Wider'], [2, 'Double']] as const).map(([n, t]) => lookRow(`l-${n}`, t, l.line === n, { line: n })),
    { head: 'Between paragraphs' }, ...[0, 6, 12].map((n) => lookRow(`g-${n}`, n ? `${n} pt` : 'None', l.gap === n, { gap: n })), { head: 'Margins' }, ...([[36, 'Narrow'], [54, 'Medium'], [72, 'Normal']] as const).map(([n, t]) => lookRow(`m-${n}`, t, m === n, { margin: all(n) })), { head: 'Paper' }, lookRow('letter', 'Letter', l.paper === 'letter', { paper: 'letter' }), lookRow('a4', 'A4', l.paper === 'a4', { paper: 'a4' }), { head: 'Sheet' }, face('white', 'White'), face('paper', 'Cream'), face('dark', 'Dark')], 'Search');
}

// ---- find
let hits: number[] = [], hit = 0;
const paintHits = () => {
  const H = (globalThis as any).Highlight, css = (globalThis as any).CSS?.highlights, w = $<HTMLInputElement>('what').value; if (!H || !css || !ed) return; css.delete('docs-find'); css.delete('docs-find-now'); if ($('find').hidden || !w) return;
  const at = hits.map((i) => ed!.span(i, w.length)); css.set('docs-find', new H(...at.filter((r, i) => r && i !== hit))); if (at[hit]) css.set('docs-find-now', new H(at[hit]));
};
function seek(step = 0): void {
  if (!ed) return; const w = $<HTMLInputElement>('what').value; hits = (doc.old && was ? was : ed).find(w); hit = hits.length ? (hit + step + hits.length) % hits.length : 0; $('hits').textContent = !w ? '' : hits.length ? `${hit + 1} of ${hits.length}` : 'None'; paintHits();
  const r = hits.length ? ed.span(hits[hit]!, w.length)?.getBoundingClientRect() : null, s = $('scroll').getBoundingClientRect(); if (r && (r.top < s.top + 20 || r.bottom > s.bottom - 20)) $('scroll').scrollTop += r.top - s.top - s.height / 3;
}
function finder(): void { if (!doc.cur) return; $('find').hidden = false; const f = $<HTMLInputElement>('what'); f.focus(); f.select(); hit = 0; seek(); }
const noFind = () => { $('find').hidden = true; paintHits(); if (ed && hits.length) ed.q.setSelection(hits[hit]!, $<HTMLInputElement>('what').value.length, 'user'); ed?.q.focus(); };
$('what').addEventListener('input', () => { hit = 0; seek(); }); $('find').addEventListener('submit', (e) => { e.preventDefault(); seek(1); }); $('next').addEventListener('click', () => { seek(1); }); $('prev').addEventListener('click', () => { seek(-1); }); $('shut').addEventListener('click', noFind);
$('what').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); noFind(); } else if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); seek(-1); } });
document.addEventListener('keydown', (e) => { if (e.defaultPrevented || !e.metaKey) return; if (e.key === 'f') { e.preventDefault(); finder(); } });

$('files').addEventListener('change', () => { const f = $<HTMLInputElement>('files'), l = [...(f.files ?? [])]; f.value = ''; if (l.length) void ed?.pictures(l); });
$('scroll').addEventListener('mousedown', (e) => { if (e.target === $('scroll') || e.target === $('paper')) { e.preventDefault(); ed?.q.focus(); } });
doc.start();
