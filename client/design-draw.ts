// How a design looks: each thing as a piece of SVG. The window, the phone, the files and the picture for a chat are all drawn by this. Words and addresses are the only things in it that come from others, and both are escaped; colours, numbers and names were cleaned (design-core.ts).
import { FONTS } from './board-core.ts';
import type { Box } from './board-core.ts';
import { esc, inkOn } from './board-draw.ts';
import type { Href } from './board-draw.ts';
import { colourOf } from './design-core.ts';
import type { Type } from './design-core.ts';
import { ICONS } from './design-icons.ts';
import { aroundAll } from './design-lay.ts';
import type { Node } from './design-lay.ts';

const n = (v: number): string => String(Math.round(v * 100) / 100);
// Shadows: how far down, how soft, how dark. The same numbers stand in the code.
export const SHADES = [null, [1, 3, 0.16], [4, 14, 0.16], [14, 40, 0.22]] as const;
// Where the letters stand in their line, as a browser counts it: the font's own height, in whole points, in the middle of the line. To Helvetica it adds a little above.
export const baseOf = (t: Type): number => { const serif = t.face === 'serif', down = Math.round((serif ? 0.219 : 0.23) * t.size), own = Math.round((serif ? 0.917 : 0.77) * t.size), up = own + (serif ? 0 : Math.floor((own + down) * 0.15 + 0.5)); return Math.floor((t.lead * t.size - up - down) / 2) + up; };
export const roundOf = (q: { w: number; h: number; it: { round: number } }): number => Math.min(q.it.round, q.w / 2, q.h / 2);
const rect = (x: number, y: number, w: number, h: number, r: number, more: string) => `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(Math.max(0, h))}"${r > 0 ? ` rx="${n(r)}"` : ''}${more}/>`;
export interface Draw { href: Href; mark?: string; bare?: string }   // mark: goes into the names of what others refer to, when more drawings stand in one page; bare: the thing whose words are being typed

export function nodeSvg(q: Node, o: Draw, back = ''): string {
  const s = q.it; if (s.hide) return ''; const c = (v: string) => colourOf(v, q.look), { x, y, w, h } = q, mark = `${o.mark ?? ''}${q.id.replace(/[^\w-]/g, (v) => `_${v.charCodeAt(0)}_`)}`; let out = '';
  const e = s.edge ? s.line : 0, line = (r: number) => (e ? rect(x + e / 2, y + e / 2, w - e, h - e, r - e / 2, ` fill="none" stroke="${c(s.edge)}" stroke-width="${n(e)}"`) : ''), clip = (r: number, inside: number) => `<clipPath id="c${mark}">${rect(x + inside, y + inside, w - 2 * inside, h - 2 * inside, r - inside, '')}</clipPath>`;
  if (s.k === 'text') {
    const t = q.type, l = q.lines; if (!t || !l || o.bare === q.id) return ''; const up = baseOf(t), at = s.align === 'c' ? x + w / 2 : s.align === 'r' ? x + w : x;
    out = `<g font-family="${esc(FONTS[t.face])}"${t.bold ? ' font-weight="700"' : ''} font-size="${n(t.size)}" fill="${c(s.color)}"${t.track ? ` letter-spacing="${n(t.track)}"` : ''} text-anchor="${s.align === 'c' ? 'middle' : s.align === 'r' ? 'end' : 'start'}" xml:space="preserve" style="font-kerning:none">${l.map((v, i) => (v ? `<text x="${n(at)}" y="${n(y + up + i * t.size * t.lead)}">${esc(v)}</text>` : '')).join('')}</g>`;   // a <text> for each line, as in board-draw.ts
  } else if (s.k === 'icon') { const d = ICONS[s.icon], k = Math.min(w, h) / 24; out = d ? `<path transform="translate(${n(x + (w - 24 * k) / 2)} ${n(y + (h - 24 * k) / 2)}) scale(${Math.round(k * 1e4) / 1e4})" d="${d}" fill="none" stroke="${c(s.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : rect(x, y, w, h, 0, ' fill="#e6e6e6"'); }
  else if (s.k === 'oval') out = `<ellipse cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" rx="${n(Math.max(0, w - e) / 2)}" ry="${n(Math.max(0, h - e) / 2)}" fill="${c(s.fill) || 'none'}"${e ? ` stroke="${c(s.edge)}" stroke-width="${n(e)}"` : ''}/>`;
  else if (s.k === 'picture') {
    const a = s.pic ? o.href(s.pic) : '', r = roundOf(q); out = a ? `${r || !s.whole ? clip(r, 0) : ''}<g${r || !s.whole ? ` clip-path="url(#c${mark})"` : ''}>${s.fill ? rect(x, y, w, h, 0, ` fill="${c(s.fill)}"`) : ''}<image x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="xMidYMid ${s.whole ? 'meet' : 'slice'}" href="${esc(a)}"/></g>${line(r)}`
      : `${rect(x, y, w, h, r, ` fill="${c(s.fill || '@soft')}"`)}<path d="M${n(x + w / 2 - 12)} ${n(y + h / 2 + 9)}l7-8 5 5 4-4 8 7M${n(x + w / 2 + 5)} ${n(y + h / 2 - 8)}h.01" fill="none" stroke="${q.look.quiet}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${line(r)}`;   // no picture yet
  } else if (s.k === 'copy') out = `${rect(x, y, w, h, 0, ` fill="none" stroke="#d93025" stroke-width="1" stroke-dasharray="4 3"`)}`;   // its original is gone
  else {
    const r = roundOf(q), fill = c(s.fill), under = fill || back; out = `${fill ? rect(x, y, w, h, r, ` fill="${fill}"`) : ''}${line(r)}`; const kids = q.kids.map((k) => nodeSvg(k, o, under)).join('');
    if (kids) out += s.clip ? `${clip(r, e)}<g clip-path="url(#c${mark})">${kids}</g>` : kids;
  }
  const shade = SHADES[s.shade]; if (shade && (s.fill || s.k === 'picture')) { const [dy, soft, dark] = shade, r = s.k === 'oval' ? Math.min(w, h) / 2 : roundOf(q); out = `<filter id="s${mark}" x="${n(x - 2 * soft)}" y="${n(y - 2 * soft)}" width="${n(w + 4 * soft)}" height="${n(h + 4 * soft + dy)}" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="${n(soft / 2)}"/></filter>${s.k === 'oval' ? `<ellipse cx="${n(x + w / 2)}" cy="${n(y + h / 2 + dy)}" rx="${n(w / 2)}" ry="${n(h / 2)}" fill="#000000" fill-opacity="${dark}" filter="url(#s${mark})"/>` : rect(x, y + dy, w, h, r, ` fill="#000000" fill-opacity="${dark}" filter="url(#s${mark})"`)}${out}`; }
  return s.dim < 100 ? `<g opacity="${n(s.dim / 100)}">${out}</g>` : out;
}
// One frame as a picture of its own, just as big as it is. Its shadow and what lies outside stay out.
export function frameSvg(q: Node, href: Href, scale = 1): string { const { x, y, w, h } = q; return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w * scale)}" height="${n(h * scale)}" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}">${nodeSvg({ ...q, it: { ...q.it, shade: 0, hide: false } }, { href })}</svg>`; }
// Frames as they lie beside each other, with their names, for a chat.
export function groundSvg(l: readonly Node[], href: Href, name: (q: Node) => string): { svg: string; box: Box } {
  const b = aroundAll(l) ?? { x: 0, y: 0, w: 400, h: 200 }, size = Math.max(14, Math.max(b.w, b.h) / 70), pad = size * 1.5, box = { x: b.x - pad, y: b.y - pad - size * 1.4, w: b.w + 2 * pad, h: b.h + 2 * pad + size * 1.4 };
  return { box, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${n(box.w)}" height="${n(box.h)}" viewBox="${n(box.x)} ${n(box.y)} ${n(box.w)} ${n(box.h)}"><rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" fill="#dfe3e8"/>${l.map((q) => `<text x="${n(q.x)}" y="${n(q.y - size * 0.5)}" font-family="${esc(FONTS.sans)}" font-size="${n(size)}" fill="${inkOn('#dfe3e8')}">${esc(name(q))}</text>${nodeSvg({ ...q, it: { ...q.it, hide: false } }, { href })}`).join('')}</svg>` };
}
