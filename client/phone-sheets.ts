// Sheets on the phone: to read, to scroll, and to change one cell. No editor comes along: the Mac this page came from reckons the formulas and gives the rows as they are seen (desk/sheets.ts, view).
//   sheetsScreen(ui)     the list with search
//   sheetScreen(ui, id)  one of them: its tabs, its rows as a table, and the field for the cell that was pressed
import { wire, win } from './docs-wire.ts';
import { h } from './el.ts';
import { paperList } from './phone-papers.ts';
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';
import { at, colName, styleOf } from './sheets-core.ts';
import { hhmm } from './units.ts';

type Seen = [string, string?, string?];   // what it shows, how it looks, and what stands in the field when that is another thing
interface View { rev: number; title: string; tabs: { id: string; name: string }[]; tab: string; rows: number; cols: number; most: [number, number]; p: Record<string, any>; from: number; n: number; cells: Record<number, Record<number, Seen>>; why?: string }
const { get, call } = wire({ name: 'sheets', one: 'sheet', clean: (x) => x as any[] }), PAGE = 200, WIDE = 88;
export const sheetsScreen = (ui: Ui): Part => paperList(ui, { title: 'Sheets', search: 'Search sheets', none: 'No sheets', wire: { get, call } });

let n = 0;
export function sheetScreen(ui: Ui, id: string): Part {
  let v: View | null = null, pages = 1, gone = false, busy = false, sending = false, cur: { r: number; c: number; key: string; was: string } | null = null, turn = 0; const cells: View['cells'] = {};
  const top = ui.head('Sheets', ''), h1 = top.querySelector('h1')!, sub = top.querySelector('small span')!, tabs = h('div', { class: 'k-tabs ps-tabs', role: 'tablist', 'aria-label': 'Tabs', hidden: '' }), grid = h('table', { class: 'ps-t', 'data-sheet': 'white' }), body = h('div', { class: 'ps-b' }, grid);
  const name = h('b', { class: 'ps-at' }), field = h('input', { class: 'k-find ph-in', 'aria-label': 'What is in the cell', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done' }), ok = ui.button('k-btn go ph-tq', { 'data-k': 'cell-save' }, () => void save(), 'Save'), shut = ui.button('cb-i ph-ib', { 'aria-label': 'Close', 'data-k': 'cell-close' }, () => pick(null), '×'), bar = h('div', { class: 'ph-tks ps-bar', hidden: '' }, name, field, ok, shut);
  const say = (t: string) => { if (sub.textContent !== t) sub.textContent = t; }, seen = (r: number, c: number): Seen => cells[r]?.[c] ?? [''], entry = (r: number, c: number) => { const x = seen(r, c); return x[2] ?? x[0]; }, td = (r: number, c: number) => grid.querySelector<HTMLElement>(`[data-c="${r},${c}"]`);

  // The table: a few empty rows and columns after the last, so that there is room for more.
  function draw(): void {
    if (!v) return; const { p } = v, cols = Array.from({ length: Math.min(v.most[1], Math.max(v.cols + 2, 6)) }, (_, c) => c).filter((c) => !p[`x${c}`]), rows = Math.min(v.most[0], Math.max(v.rows + 10, 20), pages * PAGE), f = p.filter as { at: number[]; by: Record<string, string[]> } | undefined;
    const hid = (r: number) => !!p[`y${r}`] || (!!f && r > f.at[0]! && r <= f.at[2]! && Object.entries(f.by).some(([c, l]) => !l.includes(seen(r, Number(c))[0]))), under = new Set<string>(), span = new Map<string, [number, number]>();
    for (const k in p) { const m = /^m(\d+),(\d+)$/.exec(k); if (!m) continue; const r = Number(m[1]), c = Number(m[2]), [r2, c2] = p[k] as [number, number]; for (let i = r; i <= Math.min(r2, rows); i++) for (let j = c; j <= c2; j++) if (i !== r || j !== c) under.add(`${i},${j}`); span.set(`${r},${c}`, [Array.from({ length: Math.min(r2, rows - 1) - r + 1 }, (_, i) => r + i).filter((i) => !hid(i)).length, cols.filter((x) => x >= c && x <= c2).length]); }
    const line = (r: number) => { const tr = h('tr', {}, h('th', { scope: 'row' }, String(r + 1)));
      for (const c of cols) { const k = `${r},${c}`; if (under.has(k)) continue; const [t, look] = seen(r, c), s = styleOf(look), e = h('td', { 'data-c': k }, t), m = span.get(k); if (m) { if (m[0] > 1) e.setAttribute('rowspan', String(m[0])); if (m[1] > 1) e.setAttribute('colspan', String(m[1])); }
        const right = s.h === 'r' || (!s.h && /^[-+(]?[^\w\s]{0,3}\d[\d.,:%/ -]*\)?$/.test(t) && seen(r, c)[2]?.[0] !== "'"); Object.assign(e.style, { ...(s.b ? { fontWeight: '700' } : {}), ...(s.i ? { fontStyle: 'italic' } : {}), ...(s.u || s.k ? { textDecoration: [s.u && 'underline', s.k && 'line-through'].filter(Boolean).join(' ') } : {}), ...(s.c ? { color: s.c } : {}), ...(s.g ? { background: s.g } : {}), ...(s.w ? { whiteSpace: 'pre-wrap' } : {}), textAlign: s.h === 'c' ? 'center' : right ? 'right' : 'left' }); tr.append(e); }
      return tr; };
    const wide = cols.map((c) => Math.max(44, Number(p[`w${c}`]) || WIDE)), left = body.scrollLeft, up = body.scrollTop; grid.style.width = `${44 + wide.reduce((a, b) => a + b, 0)}px`;
    grid.replaceChildren(h('colgroup', {}, ...[44, ...wide].map((w) => { const x = h('col', {}); x.style.width = `${w}px`; return x; })), h('thead', {}, h('tr', {}, h('th', {}), ...cols.map((c) => h('th', { scope: 'col' }, colName(c))))), h('tbody', {}, ...Array.from({ length: rows }, (_, r) => r).filter((r) => !hid(r)).map(line)));
    body.scrollLeft = left; body.scrollTop = up; const [fr, fc] = (p.freeze ?? [0, 0]) as [number, number];   // what is frozen stays, unless it would take half the screen
    // Read first, then written: a table of thousands of cells is laid out once.
    const [heads, ...lines] = [...grid.rows], stays = (r: number, c: number): [boolean, boolean] => [r >= 0 && r < fr, c >= 0 && c < fc], to: { e: HTMLElement; down: boolean; side: boolean; y: number; x: number }[] = [], add = (e: HTMLElement, r: number, c: number) => { const [down, side] = stays(r, c); if (down || side) to.push({ e, down, side, y: e.offsetTop, x: e.offsetLeft }); };
    cols.forEach((c, i) => add(heads!.cells[i + 1]!, -1, c)); for (const tr of lines) { const r = Number(tr.cells[0]!.textContent) - 1; if (r < fr) add(tr.cells[0]!, r, -1); for (const e of tr.querySelectorAll<HTMLElement>('td')) { const c = Number(e.dataset.c!.split(',')[1]); if (r >= fr && c >= fc) break; add(e, r, c); } }
    const end = (l: typeof to, f: (t: typeof to[number]) => number) => Math.max(0, ...l.map(f)), high = end(to.filter((t) => t.down).slice(0, 2000), (t) => t.y + 44) < body.clientHeight / 2, broad = end(to.filter((t) => t.side).slice(0, 2000), (t) => t.x + 44) < body.clientWidth / 2;
    for (const { e, down, side, y, x } of to) { const d = down && high, l = side && broad; if (!d && !l) continue; if (d) e.style.top = `${y}px`; if (l) e.style.left = `${x}px`; e.classList.add(e.tagName === 'TH' || (d && l) ? 'fz2' : 'fz'); } mark();
  }
  const mark = () => { for (const e of grid.querySelectorAll('.on')) e.classList.remove('on'); if (cur) td(cur.r, cur.c)?.classList.add('on'); };
  function show(): void {
    if (!v) return; h1.textContent = v.title; tabs.hidden = v.tabs.length < 2; tabs.replaceChildren(...v.tabs.map((t) => ui.button('k-tab', { role: 'tab', 'aria-selected': String(t.id === v!.tab), 'data-tab-id': t.id }, () => { if (t.id === v?.tab || sending) return; pick(null); pages = 1; body.scrollTop = body.scrollLeft = 0; void read(t.id); }, h('span', { class: 'tt' }, t.name)))); draw(); if (v.why || !/^Saved/.test(sub.textContent ?? '')) say(v.why ?? '');   // Saved stands until something else is to be said
  }
  function pick(c: { r: number; c: number } | null): void { if (sending) return; cur = c && { ...c, key: `${win}.${++n}`, was: entry(c.r, c.c) }; bar.hidden = !cur; if (cur) { name.textContent = at(cur.r, cur.c); field.value = cur.was; } else field.blur(); mark(); }
  grid.addEventListener('click', (e) => { const x = (e.target as Element).closest<HTMLElement>('td'); if (!x) return; const [r, c] = x.dataset.c!.split(',').map(Number) as [number, number]; if (cur && field.value !== cur.was) { void save().then((done) => { if (done) pick({ r, c }); }); return; } pick({ r, c }); field.focus(); });
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void save(); } else if (e.key === 'Escape') pick(null); });
  // One cell. Its key stays the same until it is there: sent twice it counts once.
  async function save(): Promise<boolean> {
    if (!v || !cur || sending) return false; if (field.value === cur.was) { pick(null); return true; } sending = true; say('Saving'); const sent = cur, b = { op: 'cell', id, rev: v.rev, key: sent.key, tab: v.tab, r: sent.r, c: sent.c, text: field.value }, r = await call(b); sending = false; if (gone) return r.ok;
    if (!r.ok) { say(r.away ? 'Not saved yet' : r.error); return false; } const { stale } = r.data as { stale?: boolean };
    if (stale) { await read(); if (gone) return false; cur = { ...sent, key: `${win}.${++n}`, was: entry(sent.r, sent.c) }; mark(); say('Changed on the Mac, look again'); return false; }   // the cell may be another one now, so the words stay in the field
    pick(null); await read(); say(`Saved ${hhmm()}`); return true;
  }
  // All rows that are shown, of one state: when another comes in between, from the start again.
  async function read(tab = v?.tab): Promise<void> {
    const mine = ++turn; for (let tries = 0; tries < 3; tries++) {
      const got: View[] = []; for (let i = 0; i < pages; i++) { const x = await get(`?${new URLSearchParams({ id, view: '1', ...(tab ? { tab } : {}), from: String(i * PAGE), n: String(PAGE) })}`) as View; if (gone || mine !== turn) return; got.push(x); if (x.rev !== got[0]!.rev || (i + 1) * PAGE >= x.rows) break; }
      if (got.some((x) => x.rev !== got[0]!.rev)) continue; for (const r in cells) delete cells[r]; for (const x of got) Object.assign(cells, x.cells); v = got[0]!; show(); return;
    }
  }
  const look = async () => {
    if (document.hidden || busy || gone || sending) return; busy = true;
    try { if (!v) { say('Opening'); await read(); } else { const x = await get(`?${new URLSearchParams({ id, view: '1', tab: v.tab, from: '0', n: '1', rev: String(v.rev) })}`); if (x && !gone && (!cur || field.value === cur.was)) { const c = cur; pick(null); await read(); if (c && document.activeElement === field) pick(c); } if (sub.textContent === 'No connection') say(''); } } catch (e) { if (!gone) say((e as Error).message === 'no such sheet' ? 'It is gone' : 'No connection'); } finally { busy = false; }
  };
  body.addEventListener('scroll', () => { if (v && !busy && !sending && pages * PAGE < v.rows && body.scrollTop + body.clientHeight * 2 > body.scrollHeight) { pages++; busy = true; void read().catch(() => { pages--; }).finally(() => { busy = false; }); } }, { passive: true });
  const every = setInterval(() => void look(), 4000), back = () => { if (!document.hidden) void look(); }; document.addEventListener('visibilitychange', back); void look();
  return { el: h('div', { class: 'ph-page deep ph-sheet' }, top, tabs, body, bar), draw() {}, dispose() { gone = true; clearInterval(every); document.removeEventListener('visibilitychange', back); } };
}
