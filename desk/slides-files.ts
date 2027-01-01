// A deck as a file: a PDF, drawn by the system from the pieces of the very picture the window shows, or a PowerPoint file (slides-write.ts). Hidden slides are in the second, not in the first.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { boxOf, finder } from '../client/board-core.ts';
import type { Pt, Shape } from '../client/board-core.ts';
import { bySlide, H, lookOf, slideInner, slidesOf, W } from '../client/deck-core.ts';
import { fenced, inFolder, pageBox } from './docs-files.ts';
import type { Get } from './docs-files.ts';
import { xml } from './docs-word.ts';
import type { El } from './docs-word.ts';
import { asPng } from './phone-picture.ts';
import { writeSlides } from './slides-write.ts';
import type { Shot } from './slides-write.ts';

export interface Deck { title: string; shapes: readonly Shape[] }
type Piece = [string, Record<string, string>, Piece[], string];
const piece = (e: El): Piece[] => { const d = e.a['stroke-dasharray']; if (!d) return [[e.n, e.a, e.c.flatMap(piece), e.t]]; const { stroke: _s, 'stroke-dasharray': _d, ...bare } = e.a, [on, off] = d.split(' ').map(Number) as [number, number]; return [...(e.a.fill && e.a.fill !== 'none' ? [[e.n, bare, [], ''] as Piece] : []), ['path', { ...e.a, 'stroke-dasharray': '', fill: 'none', d: dashes(way(e), on || 0.02, off) }, [], '']]; }, picsOf = (l: readonly Shape[]): string[] => [...new Set(l.map((s) => s.pic).filter(Boolean))];
// A dashed line is cut into its dashes here: the bridge to the system has no way to hand over their lengths.
function way(e: El): Pt[] {
  const v = (k: string) => Number(e.a[k] ?? 0), out: Pt[] = [], bend = (a: Pt, b: Pt, c: Pt, d: Pt) => { for (let i = 1; i <= 24; i++) { const t = i / 24, u = 1 - t; out.push([0, 1].map((k) => u * u * u * a[k]! + 3 * u * u * t * b[k]! + 3 * u * t * t * c[k]! + t * t * t * d[k]!) as Pt); } }, turn = (cx: number, cy: number, rx: number, ry: number, from: number, to: number) => { const n = Math.ceil((to - from) * 24 / Math.PI); for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } };
  if (e.n === 'ellipse') turn(v('cx'), v('cy'), v('rx'), v('ry'), 0, 2 * Math.PI);
  else if (e.n === 'rect') { const [x, y, w, h, r] = [v('x'), v('y'), v('width'), v('height'), v('rx')], Q = Math.PI / 2; out.push([x + r, y], [x + w - r, y]); if (r) turn(x + w - r, y + r, r, r, -Q, 0); out.push([x + w, y + r], [x + w, y + h - r]); if (r) turn(x + w - r, y + h - r, r, r, 0, Q); out.push([x + w - r, y + h], [x + r, y + h]); if (r) turn(x + r, y + h - r, r, r, Q, 2 * Q); out.push([x, y + h - r], [x, y + r]); if (r) turn(x + r, y + r, r, r, 2 * Q, 3 * Q); out.push([x + r, y]); }
  else for (const m of (e.a.d ?? '').matchAll(/([MLCQZ])([^MLCQZ]*)/g)) { const n = (m[2]!.match(/-?[\d.]+/g) ?? []).map(Number), p = (i: number): Pt => [n[i]!, n[i + 1]!], at = out.at(-1) ?? [0, 0]; if (m[1] === 'C') bend(at, p(0), p(2), p(4)); else if (m[1] === 'Q') bend(at, [at[0] + (n[0]! - at[0]) * 2 / 3, at[1] + (n[1]! - at[1]) * 2 / 3], [n[2]! + (n[0]! - n[2]!) * 2 / 3, n[3]! + (n[1]! - n[3]!) * 2 / 3], p(2)); else if (m[1] === 'Z') { if (out[0]) out.push(out[0]); } else out.push(p(0)); }
  return out;
}
export function dashes(p: readonly Pt[], on: number, off: number): string {
  let d = '', left = on, draw = true, cuts = 0; const at = (q: Pt) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`; if (p[0]) d = `M${at(p[0])}`;
  for (let i = 1; i < p.length; i++) { let a = p[i - 1]!; const b = p[i]!; for (let far = Math.hypot(b[0] - a[0], b[1] - a[1]); far > 1e-9 && cuts < 50000;) { const n = Math.min(far, left), q: Pt = [a[0] + (b[0] - a[0]) * n / far, a[1] + (b[1] - a[1]) * n / far]; if (draw) d += `L${at(q)}`; a = q; far -= n; left -= n; if (left < 1e-9) { cuts++; draw = !draw; left = draw ? on : off; if (draw) d += `M${at(q)}`; } } } return d;
}
export async function pdfOf(d: Deck, get: Get): Promise<Buffer> {
  const look = lookOf(d.shapes), by = bySlide(d.shapes), slides = slidesOf(d.shapes).filter((s) => !s.hide), on = slides.map((s) => by.get(s.id) ?? []); if (!slides.length) throw new Error('No slide to show');
  return inFolder(async (dir) => {
    const has = new Set<string>(); for (const id of picsOf(on.flat())) { const p = await get(id); if (p) { await writeFile(join(dir, id), p.data, { mode: 0o600 }); has.add(id); } }
    const pages = slides.map((s, i) => { const l = on[i]!, find = finder(l); return { parts: xml(`<x>${slideInner(s, l, look, (id) => (has.has(id) ? join(dir, id) : ''))}</x>`).c[0]!.c.flatMap(piece), links: l.filter((q) => q.link).map((q) => { const b = boxOf(q, find); return [b.x, b.y, b.w, b.h, q.link]; }) }; });
    const from = join(dir, 'pages.json'), to = join(dir, 'out.pdf'); await writeFile(from, JSON.stringify({ title: d.title, paper: [W * 0.75, H * 0.75], box: pageBox(W * 0.75, H * 0.75), by: 0.75, pages }), { mode: 0o600 });
    if (Number((await fenced(dir, '/usr/bin/osascript', ['-l', 'JavaScript', join(import.meta.dirname, 'slides-pdf.jxa'), from, to])).trim()) !== slides.length) throw new Error('This file cannot be made'); return readFile(to);
  });
}
// PowerPoint takes no WebP: such a picture goes in as a PNG.
export async function pptxOf(d: Deck, get: Get): Promise<Buffer> {
  const shots = new Map<string, Shot>(); for (const id of picsOf(d.shapes)) { const p = await get(id); if (!p) continue; const ext = /^image\/(png|jpeg|gif)$/.exec(p.type)?.[1] as Shot['ext'] | undefined, data = ext ? p.data : await asPng(p.data); if (data) shots.set(id, { data, ext: ext ?? 'png' }); }
  return writeSlides(d, shots);
}
