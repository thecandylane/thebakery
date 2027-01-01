// How a board looks: each shape as a piece of SVG. The window, the phone, the saved files and the picture for a chat (desk/board-picture.ts) are all drawn by this. Words and addresses are the only things in it that come from others, and both are escaped; colours and numbers were cleaned (board-core.ts).
import { around, boxOf, finder, FONTS, HIGH, highOf, INK, linesOf, PATHY, route, rowsOf, widthOf } from './board-core.ts';
import type { Box, Find, Pt, Shape, Worn } from './board-core.ts';

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number): string => String(Math.round(v * 100) / 100), at = (p: Pt): string => `${n(p[0])} ${n(p[1])}`;
// Words are dark on a light ground and light on a dark one.
export const inkOn = (fill: string): string => { if (!fill) return INK; const v = parseInt(fill.slice(1), 16); return (v >> 16) * 0.299 + ((v >> 8) & 255) * 0.587 + (v & 255) * 0.114 < 130 ? '#ffffff' : INK; };

export const inkOf = (s: Worn): string => (s.fill || !s.wear ? inkOn(s.fill) : s.wear.ink);

// A line through its points: straight, or bent through them all.
function wayOf(p: Pt[], curve: boolean): string {
  if (!curve || p.length < 3) return p.map((q, i) => `${i ? 'L' : 'M'}${at(q)}`).join('');
  let d = `M${at(p[0]!)}`; for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] ?? p[i]!, b = p[i]!, c = p[i + 1]!, e = p[i + 2] ?? c; d += `C${at([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${at([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${at(c)}`; } return d;
}
// The free pen: through the middles between its points, so no corner shows.
function penOf(p: Pt[]): string { if (p.length < 3) return wayOf(p, false); let d = `M${at(p[0]!)}`; for (let i = 1; i < p.length - 1; i++) d += `Q${at(p[i]!)} ${at(i === p.length - 2 ? p[i + 1]! : [(p[i]![0] + p[i + 1]![0]) / 2, (p[i]![1] + p[i + 1]![1]) / 2])}`; return d; }
export function middle(p: Pt[]): Pt { const len = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1])); let half = len.reduce((a, b) => a + b, 0) / 2; for (let i = 0; i < len.length; i++) { if (half <= len[i]! && len[i]) { const t = half / len[i]!; return [p[i]![0] + (p[i + 1]![0] - p[i]![0]) * t, p[i]![1] + (p[i + 1]![1] - p[i]![1]) * t]; } half -= len[i]!; } return p[0]!; }
const headLong = (line: number) => 7 + line * 3;
function head(tip: Pt, from: Pt, s: Shape): string { const d = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1, ux = (tip[0] - from[0]) / d, uy = (tip[1] - from[1]) / d, l = headLong(s.line), w = l * 0.45, b: Pt = [tip[0] - ux * l, tip[1] - uy * l]; return `<path d="M${at(tip)}L${at([b[0] - uy * w, b[1] + ux * w])}L${at([b[0] + uy * w, b[1] - ux * w])}Z" fill="${s.color || INK}"/>`; }
// The line ends inside its head, not at the tip.
const back = (tip: Pt, from: Pt, by: number): Pt => { const d = Math.hypot(tip[0] - from[0], tip[1] - from[1]); return d <= by ? tip : [tip[0] - (tip[0] - from[0]) / d * by, tip[1] - (tip[1] - from[1]) / d * by]; };

// A <text> for each line: Apple's reader of SVG does not look at the place of a <tspan>.
function wordsOf(s: Worn, x: number, y: number, w: number, h: number, align: string, ink: string): string {
  const l = rowsOf(s); if (!l.length) return ''; if (s.list) align = 'l'; const high = highOf(s, l), top = s.up === 't' ? y : s.up === 'b' ? y + h - high : y + (h - high) / 2, a = align === 'l' ? x : align === 'r' ? x + w : x + w / 2, dot = (r: number) => (r ? 0.085 : 0.12) * s.size;
  return `${l.map((r) => (r.dot < 0 ? '' : `<ellipse cx="${n(x + r.x - s.size * 0.62)}" cy="${n(top + r.y + s.size * 0.62)}" rx="${n(dot(r.dot))}" ry="${n(dot(r.dot))}" fill="${s.wear?.dot || ink}"/>`)).join('')}<g font-family="${esc(FONTS[s.wear?.face ?? 'sans'])}"${s.bold ? ' font-weight="700"' : ''} font-size="${n(s.size)}" fill="${ink}" text-anchor="${align === 'l' ? 'start' : align === 'r' ? 'end' : 'middle'}" xml:space="preserve">${l.map((r) => (r.t ? `<text x="${n(a + r.x)}" y="${n(top + r.y + s.size * 0.95)}">${esc(r.t)}</text>` : '')).join('')}</g>`;
}
// The way a line is drawn, as an SVG path.
export const pathOf = (s: Shape, p: Pt[]): string => (s.k === 'pen' ? penOf(p) : wayOf(p, s.bend === 'curve'));
export type Href = (pic: string) => string;   // the address of a picture; '' when there is none
export function shapeSvg(s: Worn, find: Find, href: Href): string {
  const dash = s.dash === 'dash' ? ` stroke-dasharray="${n(s.line * 4 + 2)} ${n(s.line * 2.5 + 2)}"` : s.dash === 'dot' ? ` stroke-dasharray="0 ${n(s.line * 2.5 + 1)}" stroke-linecap="round"` : '', stroke = s.color ? ` stroke="${s.color}" stroke-width="${n(s.line)}"${dash}` : '', fill = ` fill="${s.fill || 'none'}"`;
  const { x, y, w, h } = s; let out: string;
  if (PATHY.has(s.k)) {
    const p = route(s, find), curve = s.bend === 'curve', shut = p.length > 3 && Math.hypot(p[0]![0] - p.at(-1)![0], p[0]![1] - p.at(-1)![1]) < 1; let line = p;
    const end = s.ends === 'end' || s.ends === 'both', start = s.ends === 'start' || s.ends === 'both', l = headLong(s.line) * 0.7; if (end || start) { line = [...p]; if (end) line[p.length - 1] = back(p.at(-1)!, p.at(-2)!, l); if (start) line[0] = back(p[0]!, p[1]!, l); }
    out = `<path d="${s.k === 'pen' ? penOf(line) : wayOf(line, curve)}${shut && !curve && s.k !== 'pen' ? 'Z' : ''}" fill="${shut && s.fill ? s.fill : 'none'}" stroke-linejoin="round"${dash.includes('linecap') ? '' : ' stroke-linecap="round"'}${stroke}/>${end ? head(p.at(-1)!, p.at(-2)!, s) : ''}${start ? head(p[0]!, p[1]!, s) : ''}`;
    if (s.text) { const m = middle(p), t = linesOf(s), wide = Math.max(...t.map((q) => widthOf(q, s.size, s.wear?.face, s.bold))) + 8, high = t.length * s.size * HIGH + 2, plain = { ...s, list: false, up: '' as const }; out += `<rect x="${n(m[0] - wide / 2)}" y="${n(m[1] - high / 2)}" width="${n(wide)}" height="${n(high)}" fill="${s.wear?.ground ?? '#ffffff'}"/>${wordsOf(plain, m[0] - wide / 2, m[1] - high / 2, wide, high, 'c', s.wear?.ink ?? INK)}`; }
  } else if (s.k === 'picture') {
    const a = s.pic ? href(s.pic) : ''; out = a ? `<image x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="none" href="${esc(a)}"/>` : s.role && !s.pic ? '' : `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="#e6e6e6"/>`;   // a place for a picture that has none yet shows nothing
  } else {
    const rect = `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"`;
    out = s.k === 'text' ? '' : s.k === 'ellipse' ? `<ellipse cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" rx="${n(w / 2)}" ry="${n(h / 2)}"${fill}${stroke}/>` : s.k === 'diamond' ? `<path d="M${n(x + w / 2)} ${n(y)}L${n(x + w)} ${n(y + h / 2)}L${n(x + w / 2)} ${n(y + h)}L${n(x)} ${n(y + h / 2)}Z" stroke-linejoin="round"${fill}${stroke}/>` : s.k === 'round' ? `${rect} rx="${n(Math.min(16, w / 4, h / 4))}"${fill}${stroke}/>` : `${rect}${fill}${stroke}/>`;
    const pad = s.k === 'text' ? 0 : 10, low = s.up ? pad : 0; out += wordsOf(s, x + pad, y + low, w - 2 * pad, h - 2 * low, s.align || (s.k === 'text' ? 'l' : 'c'), s.k === 'text' ? s.color || INK : inkOf(s));
  }
  const g = `${s.turn && !PATHY.has(s.k) ? ` transform="rotate(${n(s.turn)} ${n(x + w / 2)} ${n(y + h / 2)})"` : ''}${s.dim < 100 ? ` opacity="${n(s.dim / 100)}"` : ''}`; return g ? `<g${g}>${out}</g>` : out;
}
// The whole board, or some shapes of it, as one picture with a little room around it.
export function svgOf(shapes: readonly Shape[], href: Href, o: { all?: Find; pad?: number; clear?: boolean } = {}): { svg: string; box: Box } {
  const find = o.all ?? finder(shapes), b = around(shapes, find) ?? { x: 0, y: 0, w: 200, h: 100 }, pad = o.pad ?? 24, box = { x: Math.floor(b.x - pad), y: Math.floor(b.y - pad), w: Math.ceil(b.w + 2 * pad) + 1, h: Math.ceil(b.h + 2 * pad) + 1 }, size = `x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"`;
  return { box, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${box.w}" height="${box.h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">${o.clear ? '' : `<rect ${size} fill="#ffffff"/>`}${shapes.map((s) => shapeSvg(s, find, href)).join('')}</svg>` };
}
export { boxOf };
