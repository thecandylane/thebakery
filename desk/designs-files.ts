// Files of a design: a picture that comes in, and a PDF, drawn by the system from the pieces of the very picture the window shows, a page for each frame in its own size. The code is client/design-html.ts.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { nodeSvg } from '../client/design-draw.ts';
import type { Node } from '../client/design-lay.ts';
import { sizeOf } from './board-agent.ts';
import { pngOf } from './board-picture.ts';
import { fenced, inFolder, pageBox } from './docs-files.ts';
import type { Get } from './docs-files.ts';
import { xml } from './docs-word.ts';
import type { El } from './docs-word.ts';
import { pictureKind, svgAt } from './picture-kind.ts';

const MORE = 3000, SVG = 5e6, UNIT: Record<string, number> = { '': 1, px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 };
// A picture as it can be kept, and how big it is. An SVG becomes a PNG: it is drawn in a worker by resvg, which runs nothing and asks nobody, and its size is ours, not its own.
export async function shotOf(b: Buffer): Promise<{ data: Buffer; w: number; h: number }> {
  const kind = pictureKind(b); if (!kind) throw new Error('This is not a picture'); if (!kind.includes('svg')) { const s = sizeOf(b); if (!s) throw new Error('This is not a valid picture'); return { data: b, ...fitted(s.w, s.h) }; }
  if (b.length > SVG) throw new Error('An .svg file is 5 MB at the most'); const s = b.toString('utf8'), no = () => new Error('This is not a valid .svg file'), tag = /<svg\b(?:[^>"']|"[^"]*"|'[^']*')*>/y; tag.lastIndex = svgAt(s); const root = tag.exec(s); if (!root || /<!ENTITY/i.test(s)) throw no();   // only from the one place: looked for all over a big file, a tag without an end takes hours
  const of = (k: string) => new RegExp(`\\s${k}\\s*=\\s*["']([^"']*)["']`).exec(root[0])?.[1] ?? '', long = (v: string) => { const m = /^\s*([\d.]+)\s*(px|pt|pc|in|cm|mm|)\s*$/.exec(v); return m ? Number(m[1]) * UNIT[m[2]!]! : 0; }, box = of('viewBox').trim().split(/[\s,]+/).map(Number), W = long(of('width')), H = long(of('height')), [, , bw = 0, bh = 0] = box.length === 4 && box.every(Number.isFinite) ? box : [];
  let w = W || (H && bh ? H * bw / bh : bw), h = H || (W && bw ? W * bh / bw : bh); if (!(w > 0) || !(h > 0) || w / h > 50 || h / w > 50) throw no(); ({ w, h } = fitted(w, h));
  const bare = root[0].replace(/\s(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/g, '').replace(/^<svg/, `<svg width="${w}" height="${h}"`), data = await pngOf(s.slice(0, root.index) + (bw && bh ? bare : bare.replace(/^<svg/, `<svg viewBox="0 0 ${W} ${H}"`)) + s.slice(root.index + root[0].length), w * Math.min(3, MORE / w, MORE / h)).catch(() => { throw no(); }); return { data, w, h };
}
const fitted = (w: number, h: number) => { const k = Math.min(1, 1600 / w, 1600 / h); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; };

type Piece = [string, Record<string, string>, Piece[], string];
const r = (v: number) => String(Math.round(v * 1000) / 1000);
// A path in whole places and with only the letters the system's drawing knows: M L C Z.
export function plainPath(d: string, dx = 0, dy = 0, k = 1): string {
  let out = '', x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, was = ''; const p = (a: number, b: number) => `${r(a * k + dx)} ${r(b * k + dy)}`, line = (a: number, b: number) => { x = a; y = b; out += `L${p(x, y)}`; }, curve = (a: number, b: number, c: number, e: number, f: number, g: number) => { out += `C${p(a, b)} ${p(c, e)} ${p(f, g)}`; x = f; y = g; };
  for (const m of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
    const up = m[1]!.toUpperCase(), rel = m[1] !== up, n: number[] = [], t = m[2]!; if (up === 'A') { const N = /\s*,?\s*(-?(?:\d+\.?\d*|\.\d+))\s*,?\s*(-?(?:\d+\.?\d*|\.\d+))\s*,?\s*(-?(?:\d+\.?\d*|\.\d+))\s*,?\s*([01])\s*,?\s*([01])\s*,?\s*(-?(?:\d+\.?\d*|\.\d+))\s*,?\s*(-?(?:\d+\.?\d*|\.\d+))/g; for (const a of t.matchAll(N)) n.push(...a.slice(1).map(Number)); } else n.push(...(t.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) ?? []).map(Number));
    if (up === 'Z') { out += 'Z'; x = sx; y = sy; was = 'Z'; continue; } const many = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 }[up]!;
    for (let i = 0; i + many <= n.length; i += many) {
      const v = n.slice(i, i + many), X = rel ? x : 0, Y = rel ? y : 0;
      if (up === 'M' && !i) { x = sx = v[0]! + X; y = sy = v[1]! + Y; out += `M${p(x, y)}`; } else if (up === 'M' || up === 'L') line(v[0]! + X, v[1]! + Y); else if (up === 'H') line(v[0]! + X, y); else if (up === 'V') line(x, v[0]! + Y);
      else if (up === 'C' || up === 'S') { const c = up === 'C' ? v : [('CS'.includes(was) ? 2 * x - cx : x) - X, ('CS'.includes(was) ? 2 * y - cy : y) - Y, ...v]; cx = c[2]! + X; cy = c[3]! + Y; curve(c[0]! + X, c[1]! + Y, cx, cy, c[4]! + X, c[5]! + Y); }
      else if (up === 'Q' || up === 'T') { const qx = up === 'Q' ? v[0]! + X : 'QT'.includes(was) ? 2 * x - cx : x, qy = up === 'Q' ? v[1]! + Y : 'QT'.includes(was) ? 2 * y - cy : y, ex = v.at(-2)! + X, ey = v.at(-1)! + Y; curve(x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, ex + (qx - ex) * 2 / 3, ey + (qy - ey) * 2 / 3, ex, ey); cx = qx; cy = qy; }
      else for (const c of arc(x, y, v as [number, number, number, number, number, number, number], v[5]! + X, v[6]! + Y)) curve(...c); was = up;
    }
  } return out;
}
// A piece of an ellipse as curves, as the SVG standard says it (appendix B.2.4).
function arc(x1: number, y1: number, [a, b, turn, big, way]: number[] & { length: 7 }, x2: number, y2: number): [number, number, number, number, number, number][] {
  let rx = Math.abs(a!), ry = Math.abs(b!); if (x1 === x2 && y1 === y2) return []; if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]]; const t = turn! * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t), px = cos * (x1 - x2) / 2 + sin * (y1 - y2) / 2, py = -sin * (x1 - x2) / 2 + cos * (y1 - y2) / 2, l = (px / rx) ** 2 + (py / ry) ** 2; if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const q = (big === way ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px) / (rx * rx * py * py + ry * ry * px * px))), ux = q * rx * py / ry, uy = -q * ry * px / rx, cx = cos * ux - sin * uy + (x1 + x2) / 2, cy = sin * ux + cos * uy + (y1 + y2) / 2, from = Math.atan2((py - uy) / ry, (px - ux) / rx); let far = Math.atan2((-py - uy) / ry, (-px - ux) / rx) - from; if (way && far < 0) far += 2 * Math.PI; else if (!way && far > 0) far -= 2 * Math.PI;
  const n = Math.ceil(Math.abs(far) / (Math.PI / 2) - 1e-9), s = far / n, k = 4 / 3 * Math.tan(s / 4), at = (c: number, d: number): [number, number] => [cx + cos * rx * c - sin * ry * d, cy + sin * rx * c + cos * ry * d], out: [number, number, number, number, number, number][] = []; for (let i = 0; i < n; i++) { const f = from + s * i, g = f + s, A = at(Math.cos(f) - k * Math.sin(f), Math.sin(f) + k * Math.cos(f)), B = at(Math.cos(g) + k * Math.sin(g), Math.sin(g) - k * Math.cos(g)); out.push([...A, ...B, ...(i === n - 1 ? [x2, y2] as [number, number] : at(Math.cos(g), Math.sin(g)))]); } return out;
}
// The pieces as slides-pdf.jxa takes them: what a piece only refers to, its edge or its shadow, stands with it.
function pieces(l: readonly El[]): Piece[] {
  const clips = new Map<string, string>(), blurs = new Map<string, string>(), name = (v = '') => /^url\(#(.*)\)$/.exec(v)?.[1] ?? '';
  const one = (e: El): Piece[] => {
    if (e.n === 'clipPath') { const a = e.c[0]?.a ?? {}; clips.set(e.a.id!, [a.x, a.y, a.width, a.height, a.rx ?? 0].join(' ')); return []; } if (e.n === 'filter') { blurs.set(e.a.id!, e.c[0]?.a.stdDeviation ?? '0'); return []; } const a: Record<string, string> = { ...e.a };
    if (a['clip-path']) { a.clip = clips.get(name(a['clip-path'])) ?? ''; delete a['clip-path']; } if (a.filter) { a.blur = blurs.get(name(a.filter)) ?? '0'; delete a.filter; } if (e.n === 'image') a.fit = a.preserveAspectRatio?.endsWith('slice') ? 'slice' : 'meet'; if (a['font-family']) a.kern = a['letter-spacing'] ?? '0';
    if (e.n === 'path') { const m = /^translate\((\S+) (\S+)\) scale\((\S+)\)$/.exec(a.transform ?? ''), k = m ? Number(m[3]) : 1; a.d = plainPath(a.d ?? '', m ? Number(m[1]) : 0, m ? Number(m[2]) : 0, k); a['stroke-width'] = r(Number(a['stroke-width'] ?? 1) * k); delete a.transform; } return [[e.n, a, e.c.flatMap(one), e.t]];
  }; return l.flatMap(one);
}
export async function pdfOf(title: string, frames: readonly Node[], pics: readonly string[], get: Get): Promise<Buffer> {
  return inFolder(async (dir) => {
    const has = new Set<string>(); for (const id of new Set(pics)) { const p = await get(id); if (p) { await writeFile(join(dir, id), p.data, { mode: 0o600 }); has.add(id); } }
    const K = 0.75, links = (n: Node, top: Node): unknown[] => (n.it.hide ? [] : [...(n.it.link ? [[n.x - top.x, n.y - top.y, n.w, n.h, n.it.link]] : []), ...n.kids.flatMap((k) => links(k, top))]);
    const pages = frames.map((f) => ({ paper: [f.w * K, f.h * K], box: pageBox(f.w * K, f.h * K), from: [f.x, f.y], links: links(f, f), parts: pieces(xml(`<x>${nodeSvg({ ...f, it: { ...f.it, shade: 0, hide: false } }, { href: (id) => (has.has(id) ? join(dir, id) : '') })}</x>`).c[0]!.c) }));
    const from = join(dir, 'pages.json'), to = join(dir, 'out.pdf'); await writeFile(from, JSON.stringify({ title, paper: pages[0]!.paper, box: pages[0]!.box, by: K, pages }), { mode: 0o600 });
    if (Number((await fenced(dir, '/usr/bin/osascript', ['-l', 'JavaScript', join(import.meta.dirname, 'slides-pdf.jxa'), from, to])).trim()) !== frames.length) throw new Error('This file cannot be made'); return readFile(to);
  });
}
