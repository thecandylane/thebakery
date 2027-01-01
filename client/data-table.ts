// The table of a look: millions of rows, of which only those on the screen are in the page. It asks for them a page at a time, once the scrolling rests on them, and keeps the last ones it saw.
// A browser cannot make a page of 100 million pixels. When the rows are more than that, the bar at the side stands for all of them, the wheel moves by hand, and pos says which row is on top, exactly.
import { BARE, cellText, count } from './data-core.ts';
import type { Col, Kind } from './data-core.ts';
import { h } from './el.ts';

export type Line = (string | null)[];
export const KIND: Record<Kind, string> = { number: 'Number', date: 'Date', yes: 'Yes/No', words: 'Text' };
const ROW = 26, HEAD = 42, TALL = 8e6, PAGE = 200, KEEP = 40, REST = 40;
export const emptyOf = (c: Col, rows: number): string => { if (!c.empty) return ''; const p = (c.empty / Math.max(1, rows)) * 100; return `${count(c.empty)} empty${p >= 1 ? ` (${Math.round(p)}%)` : ''}`; };

export interface Grid { el: HTMLElement; show(cols: Col[], rows: number, sort: { c: string; down: boolean } | null, filtered: Set<string>, again: boolean): void; clear(): void; to(row: number): void; at(): number; picked(): { r: number; c: number } | null; spot(at: { col?: string; row?: number }): { x: number; y: number; w: number; h: number } | null; focus(): void }
export function table(o: { rows(from: number, n: number): Promise<Line[] | null>; head(c: Col, from: HTMLElement): void; picked(c: Col): void }): Grid {
  const space = h('div', { class: 'dt-space' }), layer = h('div', { class: 'dt-layer' }), nums = h('div', { class: 'dt-nums' }), heads = h('div', { class: 'dt-heads', role: 'row' }), body = h('div', { class: 'dt-body' }), el = h('div', { class: 'dt', role: 'grid', tabindex: '0', 'aria-label': 'Rows' }, space); layer.append(nums, body, heads); space.append(layer);
  let cols: Col[] = [], left: number[] = [], wide: number[] = [], bare: boolean[] = [], rows = 0, pos = 0, turn = 0, sel: { r: number; c: number } | null = null, sort: { c: string; down: boolean } | null = null, filtered = new Set<string>(), own = -1, frame = 0, rest: ReturnType<typeof setTimeout> | undefined, first = true;
  const pages = new Map<number, Line[] | 'asked'>(), widths = new Map<string, number>();   // widths: as the owner drew them, by the name of the column
  const view = () => Math.max(ROW, el.clientHeight - HEAD), all = () => rows * ROW, tall = () => Math.min(TALL, all()), most = () => Math.max(0, all() - view()), run = () => Math.max(0, tall() - view());
  const scale = () => (all() > TALL ? most() / Math.max(1, run()) : 1);
  const line = (r: number): Line | null => { const p = pages.get(Math.floor(r / PAGE)); return Array.isArray(p) ? p[r % PAGE] ?? null : null; };
  const span = (): [number, number] => { const a = Math.floor(pos / ROW); return [a, Math.min(rows, a + Math.ceil(view() / ROW) + 1)]; };
  function measure(): void {   // as wide as its name and what is seen of it, within reason
    const seen = pages.get(Math.floor(pos / ROW / PAGE)), some = Array.isArray(seen) ? seen.slice(0, 60) : []; let x = 0; wide = []; left = [];
    cols.forEach((c, i) => { const w = widths.get(c.name) ?? Math.max(84, Math.min(320, Math.max(c.name.length * 8 + 34, `${KIND[c.kind]} ${emptyOf(c, rows)}`.length * 7 + 24, ...some.map((l) => cellText(l[i] ?? null, c.kind, bare[i]).length * 7.6 + 20)))); left.push(x); wide.push(w); x += w; });
  }
  const numWide = () => Math.max(44, count(rows).length * 7.6 + 18);
  function lay(): void { const nw = numWide(), w = nw + (left[left.length - 1] ?? 0) + (wide[wide.length - 1] ?? 0); space.style.width = `${w}px`; space.style.height = `${tall() + HEAD}px`; nums.style.width = `${nw}px`; layer.style.height = `${el.clientHeight}px`; }
  function shownCols(): [number, number] { const nw = numWide(), x = el.scrollLeft, z = x + el.clientWidth - nw; let a = 0; while (a < cols.length - 1 && left[a]! + wide[a]! < x) a++; let b = a; while (b < cols.length && left[b]! < z) b++; return [a, b]; }
  function draw(): void {
    frame = 0; const [r0, r1] = span(), [c0, c1] = shownCols(), nw = numWide(), off = pos - r0 * ROW, out: HTMLElement[] = [], n: HTMLElement[] = [h('div', { class: 'dt-corner' })];
    for (let r = r0; r < r1; r++) {
      const l = line(r), y = `${HEAD + (r - r0) * ROW - off}px`, row = h('div', { class: `dt-row${l ? '' : ' wait'}`, role: 'row', 'aria-rowindex': String(r + 2) }), num = h('div', { class: 'dt-num' }, count(r + 1)); row.style.top = num.style.top = y; n.push(num);
      for (let c = c0; c < c1; c++) { const v = l?.[c], d = h('div', { class: `dt-cell${cols[c]!.kind === 'number' ? ' num' : ''}${v === null ? ' none' : ''}${sel?.r === r && sel.c === c ? ' sel' : ''}`, role: 'gridcell', 'data-c': String(c), 'data-r': String(r) }, l ? cellText(v ?? null, cols[c]!.kind, bare[c]) : ''); d.style.left = `${nw + left[c]!}px`; d.style.width = `${wide[c]}px`; row.append(d); } out.push(row);
    }
    body.replaceChildren(...out); nums.replaceChildren(...n); drawHeads(c0, c1, nw); clearTimeout(rest); if ([Math.floor(r0 / PAGE), Math.floor(Math.max(r0, r1 - 1) / PAGE)].some((p) => rows && !pages.has(p))) rest = setTimeout(ask, first ? 0 : REST);
  }
  let headKey = ''; function drawHeads(c0: number, c1: number, nw: number): void {   // only when they are others: a menu hangs on them
    const key = JSON.stringify([c0, c1, nw, rows, sort, [...filtered], cols, wide]); if (key === headKey) return; headKey = key; const had = (document.activeElement as HTMLElement | null)?.dataset?.head;
    heads.replaceChildren(...cols.slice(c0, c1).map((c, k) => {
      const i = c0 + k, on = sort?.c === c.name, grip = h('i', { class: 'dt-grip' }), b = h('button', { class: `dt-head${filtered.has(c.name) ? ' filtered' : ''}`, type: 'button', 'data-head': String(i), 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, h('span', { class: 'dt-name' }, h('b', {}, c.name), on ? h('span', { class: 'dt-by', 'aria-label': sort!.down ? 'Largest first' : 'Smallest first' }, sort!.down ? '\u25bc' : '\u25b2') : ''), h('span', { class: 'dt-kind' }, [KIND[c.kind], emptyOf(c, rows)].filter(Boolean).join(' \u00b7 ')));
      const cell = h('div', { class: 'dt-hc', role: 'columnheader', 'aria-sort': on ? (sort!.down ? 'descending' : 'ascending') : 'none' }, b, grip); cell.style.left = `${nw + left[i]!}px`; cell.style.width = `${wide[i]}px`;
      b.addEventListener('click', () => { sel = { r: -1, c: i }; plan(); o.picked(c); o.head(c, b); });
      grip.addEventListener('pointerdown', (e) => { e.preventDefault(); const x = e.clientX, w = wide[i]!; grip.setPointerCapture(e.pointerId); const move = (m: PointerEvent) => { widths.set(c.name, Math.max(48, Math.min(900, w + m.clientX - x))); measure(); lay(); plan(); cell.style.width = `${wide[i]}px`; }; grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', () => { grip.removeEventListener('pointermove', move); headKey = ''; plan(); }, { once: true }); });
      return cell;
    })); if (had) heads.querySelector<HTMLElement>(`[data-head="${had}"]`)?.focus({ preventScroll: true });
  }
  const plan = () => { frame ||= requestAnimationFrame(draw); };
  async function ask(): Promise<void> {
    const mine = turn, [r0, r1] = span(); for (const p of new Set([Math.floor(r0 / PAGE), Math.floor(Math.max(r0, r1 - 1) / PAGE)])) {
      if (pages.has(p)) continue; pages.set(p, 'asked'); const got = await o.rows(p * PAGE, PAGE).catch(() => null); if (mine !== turn) return; if (!got) { pages.delete(p); continue; }
      pages.delete(p); pages.set(p, got); for (const k of pages.keys()) { if (pages.size <= KEEP) break; if (k !== p) pages.delete(k); } if (first) { first = false; measure(); lay(); headKey = ''; } plan();
    }
  }
  const hold = () => { const t = Math.round(pos / scale()); if (Math.abs(el.scrollTop - t) > 0.5) { el.scrollTop = t; own = el.scrollTop; } };   // the bar at the side follows pos
  const go = (p: number) => { pos = Math.max(0, Math.min(most(), p)); hold(); plan(); };
  el.addEventListener('scroll', () => { if (Math.abs(el.scrollTop - own) > 1) { pos = Math.max(0, Math.min(most(), el.scrollTop * scale())); } own = -1; plan(); });
  el.addEventListener('wheel', (e) => { if (scale() === 1 || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.ctrlKey) return; e.preventDefault(); if (e.deltaX) el.scrollLeft += e.deltaX; go(pos + e.deltaY * (e.deltaMode === 1 ? ROW : e.deltaMode === 2 ? view() : 1)); }, { passive: false });
  const side = (c: number) => { const x = left[c]!, w = wide[c]!, vw = el.clientWidth - numWide(); if (x < el.scrollLeft) el.scrollLeft = x; else if (x + w > el.scrollLeft + vw) el.scrollLeft = Math.min(x, x + w - vw); };
  const pick = (r: number, c: number) => {
    sel = { r: Math.max(0, Math.min(rows - 1, r)), c: Math.max(0, Math.min(cols.length - 1, c)) }; const y = sel.r * ROW; if (y < pos) go(y); else if (y + ROW > pos + view()) go(y + ROW - view());
    side(sel.c); plan(); o.picked(cols[sel.c]!);
  };
  body.addEventListener('pointerdown', (e) => { const d = (e.target as HTMLElement).closest<HTMLElement>('.dt-cell'); if (d) pick(Number(d.dataset.r), Number(d.dataset.c)); });
  el.addEventListener('keydown', (e) => {
    if (e.target !== el || !rows) return; const at = sel && sel.r >= 0 ? sel : { r: Math.floor(pos / ROW) - 1, c: sel?.c ?? 0 }, page = Math.floor(view() / ROW) - 1, k = e.key;
    const to: [number, number] | null = k === 'ArrowDown' ? (e.metaKey ? [rows - 1, at.c] : [at.r + 1, at.c]) : k === 'ArrowUp' ? (e.metaKey ? [0, at.c] : [at.r - 1, at.c]) : k === 'ArrowRight' ? [at.r, at.c + 1] : k === 'ArrowLeft' ? [at.r, at.c - 1] : k === 'PageDown' ? [at.r + page, at.c] : k === 'PageUp' ? [at.r - page, at.c] : k === 'Home' ? [0, at.c] : k === 'End' ? [rows - 1, at.c] : null;
    if (to) { e.preventDefault(); pick(...to); } else if (e.metaKey && k === 'c' && sel && sel.r >= 0 && !String(getSelection())) { e.preventDefault(); void navigator.clipboard?.writeText(line(sel.r)?.[sel.c] ?? '').catch(() => { /* not allowed here */ }); }
  });
  new ResizeObserver(() => { if (!cols.length || !el.clientHeight) return; lay(); go(pos); }).observe(el);
  return {
    el, focus: () => el.focus({ preventScroll: true }), at: () => Math.floor(pos / ROW), to: (r) => go(r * ROW), picked: () => sel,
    // For a chat that opened it here: a row (from 1 on), a column or both come into sight, and where on the window that is. What is picked stays. null: not yet, the first rows are still on their way.
    spot({ col, row }) {
      const c = cols.findIndex((x) => x.name === col), r = row === undefined ? -1 : row - 1; if (first || !el.clientHeight || (r < 0 ? c < 0 : r >= rows) || (col !== undefined && c < 0)) return null;
      if (r >= 0 && (r * ROW < pos || (r + 1) * ROW > pos + view())) go(r * ROW - view() / 3); if (c >= 0) side(c); const b = el.getBoundingClientRect(), nw = numWide();
      return { x: b.left + (c < 0 ? 0 : nw + left[c]! - el.scrollLeft), y: b.top + (r < 0 ? 0 : HEAD + r * ROW - pos), w: c < 0 ? Math.min(b.width, nw + left.at(-1)! + wide.at(-1)!) : wide[c]!, h: r < 0 ? Math.min(b.height, HEAD + all()) : ROW };
    },
    show(c, n, by, f, again) {   // again: the same rows as before, so what is there stays
      if (!again) { pages.clear(); turn++; first = true; pos = 0; own = -1; sel = null; } cols = c; rows = n; sort = by; filtered = f; bare = c.map((x) => x.kind === 'number' && BARE(x.name)); el.setAttribute('aria-rowcount', String(n + 1)); el.setAttribute('aria-colcount', String(c.length)); headKey = ''; measure(); lay(); if (!again) el.scrollTop = 0; go(pos);
    },
    clear() { turn++; pages.clear(); cols = []; rows = 0; sel = null; headKey = ''; body.replaceChildren(); nums.replaceChildren(); heads.replaceChildren(); space.style.height = space.style.width = '0'; },
  };
}
