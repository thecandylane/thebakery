// The chart of a look, drawn by hand as SVG on white: bars, lines or points, with axes that end on round numbers, a legend from two lines on, and what stands under the pointer said in words. The window, the pane and the phone draw with it.
// Colours go to the lines in this order and are never made up: they were tried against each other for eyes that see few colours. Words wear the colour of ink.
import { BARE, cellText, count, num } from './data-core.ts';
import type { Chart, Points } from './data-core.ts';
import { h } from './el.ts';

export const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'], OTHER = '#8a8a8a';
const NS = 'http://www.w3.org/2000/svg', INK = '#191919', DIM = '#666666', GRID = '#e7e7e7', AXIS = '#c2c2c2', MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = 864e5;
const s = (tag: string, at: Record<string, string | number>, ...kids: (Node | string)[]): SVGElement => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, String(v)); n.append(...kids); return n; };

// ---- axes
// Round steps, about n of them, from below the least to above the most.
export function steps(lo: number, hi: number, n: number): number[] {
  if (!(hi > lo)) { const d = Math.abs(lo) / 2 || 1; lo -= d; hi += d; } const raw = (hi - lo) / Math.max(1, n), p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw * 0.999)!, out: number[] = [];
  for (let i = Math.floor(lo / step + 1e-9); i * step < hi + step * 0.999; i++) out.push(Number((i * step).toPrecision(12))); return out;
}
// The range of the values: bars stand on nothing, so they begin at 0. A line does so too, when that does not flatten it.
export function range(lines: (number | null)[][], bars: boolean): [number, number] {
  let lo = Infinity, hi = -Infinity; for (const l of lines) for (const v of l) if (v !== null) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (lo > hi) return [0, 1]; if (bars || (lo > 0 && lo < hi * 0.6)) lo = Math.min(0, lo); if (bars || (hi < 0 && hi > lo * 0.6)) hi = Math.max(0, hi); return [lo, hi];
}
const two = (n: number) => String(n).padStart(2, '0');
export const time = (v: string | null): number => (v === null ? NaN : Date.parse(`${v.slice(0, 10)}T${v.slice(11, 19) || '00:00:00'}Z`));   // as it stands in the file: no zone moves it
// The marks of a time axis: whole years, months, days or hours, whichever leaves about n.
export function times(lo: number, hi: number, n: number): { at: number; text: string }[] {
  const span = Math.max(1, hi - lo), out: { at: number; text: string }[] = [], y = (t: number) => new Date(t).getUTCFullYear(), months = span / (30.4 * DAY) / n;
  if (months > 0.8) { const m = [1, 2, 3, 6, 12, 24, 60, 120, 240, 600, 1200].find((x) => x >= months) ?? 2400; for (let i = Math.ceil((y(lo) * 12 + new Date(lo).getUTCMonth()) / m) * m; ; i += m) { const t = Date.UTC(2000, i - 24000, 1); if (t > hi) break; if (t >= lo) out.push({ at: t, text: m >= 12 ? String(y(t)) : `${MONTHS[((i % 12) + 12) % 12]}${i % 12 === 0 || !out.length ? ` ${y(t)}` : ''}` }); } if (out.length > 1) return out; out.length = 0; }
  const step = [1 / 1440, 5 / 1440, 15 / 1440, 1 / 24, 3 / 24, 6 / 24, 0.5, 1, 2, 7, 14].map((d) => d * DAY).find((d) => d >= span / n / 1.2) ?? 14 * DAY;
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) { const d = new Date(t), day = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`, h = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; out.push({ at: t, text: step >= DAY ? day : h === '00:00' || !out.length ? `${day}${h === '00:00' ? '' : ` ${h}`}` : h }); } return out;
}
// A value on the axis: 1.2M, 40k, 0.05.
export function brief(v: number): string { const a = Math.abs(v), [d, u] = a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e4 ? [1e3, 'k'] : [1, '']; return `${Number((v / Number(d)).toPrecision(4)).toLocaleString('en-US', { maximumFractionDigits: 6 })}${u}`; }
const cut = (t: string, most: number): string => (t.length > most ? `${t.slice(0, Math.max(1, most - 1))}\u2026` : t), wide = (t: string): number => t.length * 6.7;

const bar = (x: number, y: number, w: number, hh: number, end: 'top' | 'bottom' | 'right' | 'left'): string => {   // round at its end, square where it stands
  const long = end === 'top' || end === 'bottom', r = Math.min(4, w / 2, hh / 2, long ? w / 2 : hh / 2), [a, b, c, d] = end === 'top' ? [r, r, 0, 0] : end === 'right' ? [0, r, r, 0] : end === 'bottom' ? [0, 0, r, r] : [r, 0, 0, r];
  return `M${x + a} ${y}H${x + w - b}${b ? `q${b} 0 ${b} ${b}` : ''}V${y + hh - c}${c ? `q0 ${c} ${-c} ${c}` : ''}H${x + d}${d ? `q${-d} 0 ${-d} ${-d}` : ''}V${y + a}${a ? `q0 ${-a} ${a} ${-a}` : ''}Z`;
};

export function drawChart(host: HTMLElement, p: Points, ch: Chart, bare = BARE(ch.x)): void {
  const pad = getComputedStyle(host), W = Math.max(240, host.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight)), kind = ch.kind, hue = (i: number) => (kind === 'points' && ch.by && p.names[i] === 'Other' && i === p.names.length - 1 ? OTHER : HUES[i % HUES.length]!), word = (v: string | null) => (v === null || v === '' ? 'Empty' : cellText(v, p.x, bare)), n = p.at.length;
  const head = h('div', { class: 'dc-head' }, ...(p.names.length > 1 ? p.names.map((t, i) => { const m = h('i', { class: kind === 'points' ? 'dot' : '' }); m.style.background = hue(i); return h('span', { class: 'dc-name' }, m, t); }) : [h('span', { class: 'dc-name' }, ch.by && ch.y.length ? `${ch.y[0]} \u00b7 ${p.names[0]}` : p.names[0] ?? '')]), ...(p.how ? [h('span', { class: 'dc-cut' }, p.how === 'first' ? `First ${count(n)} of ${count(p.all)}` : `${count(n)} of ${count(p.all)}, evenly`)] : []));
  const room = h('div', { class: 'dc-room' }), tip = h('div', { class: 'k-tip dc-tip', hidden: '' }); host.replaceChildren(head, room, tip);
  if (!n || !p.lines.some((l) => l.some((v) => v !== null))) { room.append(h('p', { class: 'dc-none' }, 'Nothing to draw')); return; }
  const [lo, hi] = range(p.lines, kind === 'bar'), words = p.at.map(word), k = p.lines.length;
  const longest = words.reduce((m, t) => Math.max(m, wide(cut(t, 24))), 0), flat = kind === 'bar' && p.x === 'words' && longest + 10 > (W - 70) / n, H = flat ? Math.max(120, n * Math.max(24, k * 10 + 10) + 30) : Math.max(180, room.clientHeight || 320);   // names that do not fit beside each other stand under each other, and the bars lie
  const ys = steps(lo, hi, flat ? Math.max(2, Math.floor(W / 130)) : Math.max(2, Math.min(8, Math.floor(H / 70)))), y0 = ys[0]!, y1 = ys[ys.length - 1]!, L = flat ? Math.min(180, longest + 14) : Math.max(...ys.map((v) => wide(brief(v)))) + 14, R = 14, T = 10, B = 30, pw = W - L - R, ph = H - T - B;
  const val = (v: number) => (flat ? L + ((v - y0) / (y1 - y0)) * pw : T + ph - ((v - y0) / (y1 - y0)) * ph), zero = val(Math.max(y0, Math.min(y1, 0)));
  const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img' }, s('desc', {}, `${p.names.join(', ')} by ${ch.x}`)), text = (x: number, y: number, t: string, anchor = 'middle', fill = DIM) => s('text', { x, y, 'text-anchor': anchor, fill }, t);
  for (const v of ys) svg.append(flat ? s('line', { x1: val(v), x2: val(v), y1: T, y2: T + ph, stroke: GRID }) : s('line', { x1: L, x2: W - R, y1: val(v), y2: val(v), stroke: GRID }), flat ? text(val(v), H - 10, brief(v)) : text(L - 8, val(v) + 4, brief(v), 'end'));
  // where each place stands along the other axis
  const line = kind !== 'bar' && p.x !== 'words', nums = line ? p.at.map((a) => (p.x === 'date' ? time(a) : Number(a))) : [], ok = nums.filter(Number.isFinite), step = (flat ? ph : pw) / n; let at: number[];
  if (line) {
    let a = Math.min(...ok), b = Math.max(...ok), marks: { at: number; text: string }[]; if (p.x === 'date') { if (a === b) { a -= DAY; b += DAY; } marks = times(a, b, Math.max(2, Math.min(13, Math.floor(pw / 90)))); } else { const l = steps(a, b, Math.max(2, Math.min(12, Math.floor(pw / 90)))); a = l[0]!; b = l[l.length - 1]!; marks = l.map((v) => ({ at: v, text: bare ? String(v) : brief(v) })); }
    const to = (v: number) => L + ((v - a) / (b - a)) * pw; at = nums.map(to); for (const m of marks) { svg.append(s('line', { x1: to(m.at), x2: to(m.at), y1: T + ph, y2: T + ph + 4, stroke: AXIS })); svg.append(text(Math.min(W - wide(m.text) / 2 - 2, to(m.at)), T + ph + 18, m.text)); }
  } else {
    at = p.at.map((_, i) => (flat ? T : L) + step * (i + 0.5)); const every = flat ? 1 : Math.max(1, Math.ceil((Math.min(longest, 130) + 12) / step)), most = flat ? 24 : Math.max(4, Math.floor((step * every - 8) / 6.7));
    words.forEach((t, i) => { if (i % every === 0) svg.append(flat ? text(L - 8, at[i]! + 4, cut(t, Math.floor((L - 14) / 6.7)), 'end', INK) : text(at[i]!, T + ph + 18, cut(t, Math.min(most, 24)))); });
  }
  const over = flat ? s('rect', { x: L, width: pw, y: 0, height: step, fill: '#000', opacity: 0 }) : kind === 'bar' ? s('rect', { y: T, height: ph, x: 0, width: step, fill: '#000', opacity: 0 }) : s('line', { y1: T, y2: T + ph, x1: 0, x2: 0, stroke: AXIS, opacity: 0 }); svg.append(over);
  if (kind === 'bar') {
    const gap = step / k > 5 ? 2 : 0, w = Math.max(1, Math.min(24, (step * 0.8 - gap * (k - 1)) / k)), all = w * k + gap * (k - 1);
    p.lines.forEach((l, j) => { const d = l.map((v, i) => { if (v === null || v === 0) return ''; const a = at[i]! - all / 2 + j * (w + gap), e = val(v); return flat ? bar(Math.min(zero, e), a, Math.abs(e - zero), w, v > 0 ? 'right' : 'left') : bar(a, Math.min(zero, e), w, Math.abs(e - zero), v > 0 ? 'top' : 'bottom'); }).join(''); svg.append(s('path', { d, fill: hue(j) })); });
  } else if (kind === 'line') p.lines.forEach((l, j) => {
    let d = '', on = false; const alone: number[] = []; l.forEach((v, i) => { if (v === null || !Number.isFinite(at[i])) { on = ch.by !== '' && on; return; } d += `${on ? 'L' : 'M'}${at[i]!.toFixed(1)} ${val(v).toFixed(1)}`; on = true; if (l.filter((x) => x !== null).length === 1 || n <= 24) alone.push(i); });
    svg.append(s('path', { d, fill: 'none', stroke: hue(j), 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), ...alone.map((i) => s('circle', { cx: at[i]!, cy: val(l[i]!), r: 4, fill: hue(j), stroke: '#fff', 'stroke-width': 2 })));
  }); else p.lines.forEach((l, j) => { const g = s('g', { fill: hue(j), stroke: '#fff', 'stroke-width': n > 800 ? 0.5 : 1.5, opacity: n > 800 ? 0.7 : 1 }); l.forEach((v, i) => { if (v !== null && Number.isFinite(at[i])) g.append(s('circle', { cx: at[i]!.toFixed(1), cy: val(v).toFixed(1), r: n > 800 ? 2.5 : 4.5 })); }); svg.append(g); });
  svg.append(flat ? s('line', { x1: zero, x2: zero, y1: T, y2: T + ph, stroke: AXIS }) : s('line', { x1: L, x2: W - R, y1: kind === 'bar' ? zero : T + ph, y2: kind === 'bar' ? zero : T + ph, stroke: AXIS }));
  const dots = s('g', {}); svg.append(dots); room.append(svg);

  // what stands under the pointer
  const say = (i: number, px: number, py: number, only = -1) => {
    tip.replaceChildren(h('b', {}, words[i]!), ...p.lines.flatMap((l, j) => (l[i] === null || (only >= 0 && only !== j) ? [] : [h('span', {}, (() => { const m = h('i', {}); m.style.background = hue(j); return m; })(), h('em', {}, p.names[j]!), num(l[i]!))]))); tip.hidden = false;
    const r = host.getBoundingClientRect(), x = px - r.left, y = py - r.top, w = tip.offsetWidth, hh = tip.offsetHeight; tip.style.left = `${Math.max(4, x + 14 + w > r.width ? x - w - 14 : x + 14) + host.scrollLeft}px`; tip.style.top = `${Math.max(4, Math.min(r.height - hh - 4, y - hh / 2)) + host.scrollTop}px`;
  };
  const away = () => { tip.hidden = true; over.setAttribute('opacity', '0'); dots.replaceChildren(); };
  const under = (e: PointerEvent) => {
    const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (x < L - 6 || x > W || y < 0 || y > T + ph + 6) { away(); return; } let i = -1, only = -1;
    if (kind === 'points') { let best = 900; p.lines.forEach((l, j) => l.forEach((v, q) => { if (v === null) return; const d = (at[q]! - x) ** 2 + (val(v) - y) ** 2; if (d < best) { best = d; i = q; only = j; } })); if (i < 0) { away(); return; } }
    else if (!line) i = Math.max(0, Math.min(n - 1, Math.floor(((flat ? y : x) - (flat ? T : L)) / step))); else { let best = Infinity; at.forEach((a, q) => { const d = Math.abs(a - x); if (d < best) { best = d; i = q; } }); }
    if (flat) { over.setAttribute('y', String(at[i]! - step / 2)); over.setAttribute('opacity', '.05'); } else if (kind === 'bar') { over.setAttribute('x', String(at[i]! - step / 2)); over.setAttribute('opacity', '.05'); } else if (kind === 'line') { over.setAttribute('x1', String(at[i])); over.setAttribute('x2', String(at[i])); over.setAttribute('opacity', '1'); }
    dots.replaceChildren(...(kind === 'bar' ? [] : p.lines.flatMap((l, j) => (l[i] === null || l[i] === undefined || (only >= 0 && only !== j) ? [] : [s('circle', { cx: at[i]!, cy: val(l[i]!), r: 5, fill: hue(j), stroke: '#fff', 'stroke-width': 2 })])))); say(i, e.clientX, e.clientY, only);
  };
  svg.addEventListener('pointermove', (e) => under(e as PointerEvent)); svg.addEventListener('pointerdown', (e) => under(e as PointerEvent)); svg.addEventListener('pointerleave', (e) => { if ((e as PointerEvent).pointerType !== 'touch') away(); });
}
