// Data on the phone, to look at only: the Mac this page came from answers the question of the look and gives some rows or the points of its chart (desk/data.ts, view).
//   looksScreen(ui)     the list with search
//   dataScreen(ui, id)  one of them: its rows as a table, or its chart
import { BARE, cellText, count } from './data-core.ts';
import type { Chart, Col, Points } from './data-core.ts';
import { drawChart } from './data-chart.ts';
import { wire } from './docs-wire.ts';
import { h } from './el.ts';
import { toggleBar } from './kit.ts';
import { paperList } from './phone-papers.ts';
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';

interface View { rev: number; title: string; see: 'table' | 'chart'; chart: Chart | null; cols: Col[]; rows: number; from: number; lines: (string | null)[][]; points?: Points; why?: string }
const { get, call } = wire({ name: 'data', one: 'look', clean: (x) => x as any[] }), PAGE = 100;
export const looksScreen = (ui: Ui): Part => paperList(ui, { title: 'Data', search: 'Search looks', none: 'No looks', wire: { get, call } });

export function dataScreen(ui: Ui, id: string): Part {
  let v: View | null = null, drawn: { p: Points; c: Chart } | null = null, see: 'table' | 'chart' = 'table', lines: View['lines'] = [], gone = false, busy = false, more = true;
  const top = ui.head('Data', ''), h1 = top.querySelector('h1')!, sub = top.querySelector('small span')!, head = h('tr', {}), rows = h('tbody', {}), grid = h('table', { class: 'ps-t' }, h('thead', {}, head), rows), body = h('div', { class: 'ps-b' }, grid), chart = h('div', { class: 'dc', hidden: '' });
  const bar = toggleBar<'table' | 'chart'>('Show', 'see-', [['table', 'Table'], ['chart', 'Chart']], see, (k) => { see = k; show(); }), tabs = h('div', { class: 'pd-see', hidden: '' }, bar.el), say = (t: string) => { if (sub.textContent !== t) sub.textContent = t; };
  const line = (l: View['lines'][number], r: number) => h('tr', {}, h('th', { scope: 'row' }, count(r + 1)), ...l.map((x, i) => { const c = v!.cols[i]!, e = h('td', {}, cellText(x, c.kind, BARE(c.name))); if (c.kind === 'number') e.style.textAlign = 'right'; return e; }));
  function show(): void {
    if (!v) return; h1.textContent = v.title; bar.set(see); tabs.hidden = !v.chart; body.hidden = see === 'chart'; chart.hidden = see !== 'chart'; if (see === 'chart') { if (drawn) { drawChart(chart, drawn.p, drawn.c); say(''); } else void draw(); } else say(v.why ?? `${count(v.rows)} ${v.rows === 1 ? 'row' : 'rows'}`);
  }
  async function draw(): Promise<void> { say('Working'); const x = await get(`?id=${id}&view=chart`).catch(() => null) as View | null; if (gone || see !== 'chart') return; if (!x?.points || !x.chart) { chart.replaceChildren(h('p', { class: 'dc-none' }, x?.why ?? 'No connection')); say(''); return; } drawn = { p: x.points, c: x.chart }; show(); }
  const page = (from: number) => get(`?${new URLSearchParams({ id, view: '1', from: String(from), n: String(PAGE) })}`) as Promise<View>;
  async function read(): Promise<void> {
    const x = await page(0); if (gone) return; grid.style.display = x.cols.length ? '' : 'none'; const first = !v; v = x; drawn = null; lines = x.lines; more = lines.length < x.rows; if (first || !x.chart) see = x.chart ? x.see : 'table';
    head.replaceChildren(h('th', {}), ...x.cols.map((c) => h('th', { scope: 'col' }, c.name))); rows.replaceChildren(...lines.map(line)); const wide = x.cols.map((c, i) => Math.max(64, Math.min(220, Math.max(c.name.length, ...lines.slice(0, 40).map((l) => cellText(l[i] ?? null, c.kind, BARE(c.name)).length)) * 9 + 14))), side = Math.max(44, count(x.rows).length * 8 + 8);
    grid.querySelector('colgroup')?.remove(); grid.prepend(h('colgroup', {}, ...[side, ...wide].map((w) => { const c = h('col', {}); c.style.width = `${w}px`; return c; }))); grid.style.width = `${side + wide.reduce((a, b) => a + b, 0)}px`; show();
  }
  const look = async () => {
    if (document.hidden || busy || gone) return; busy = true;
    try { if (!v) { say('Opening'); await read(); } else if (await get(`?id=${id}&view=1&from=0&n=1&rev=${v.rev}`)) await read(); else if (sub.textContent === 'No connection') show(); } catch (e) { if (!gone) say((e as Error).message === 'no such look' ? 'It is gone' : 'No connection'); } finally { busy = false; }
  };
  body.addEventListener('scroll', () => {
    if (!v || busy || !more || lines.length >= 5000 || body.scrollTop + body.clientHeight * 2 < body.scrollHeight) return; busy = true; const at = lines.length, was = v.rev;   // 5,000 rows are enough on a phone
    void page(at).then((x) => { if (gone || x.rev !== was || !x.lines.length) { more = false; return; } lines.push(...x.lines); more = lines.length < x.rows; rows.append(...x.lines.map((l, i) => line(l, at + i))); }, () => { say('No connection'); }).finally(() => { busy = false; });
  }, { passive: true });
  const every = setInterval(() => void look(), 4000), back = () => { if (!document.hidden) void look(); }, turned = () => { if (see === 'chart' && drawn) show(); }; document.addEventListener('visibilitychange', back); addEventListener('resize', turned); void look();
  return { el: h('div', { class: 'ph-page deep ph-sheet ph-data' }, top, tabs, body, chart), draw() {}, dispose() { gone = true; clearInterval(every); document.removeEventListener('visibilitychange', back); removeEventListener('resize', turned); } };
}
