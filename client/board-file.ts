// .excalidraw files, read and written: the shapes this board has, as that program writes them (its JSON of version 2). What a file has that a board has no place for is said in `left`. Pure: pictures go in and out as data addresses, and whoever calls keeps them.
// Its embedded pages and videos stay out, so nothing of them is ever asked for; a link comes in only when it leads to a page of the web (board-core.ts).
import { cleanBoard, finder, full, grown, HIGH, INK, joinable, linesOf, linkOf, MOST, newId, num, PATHY, route, thin, widthOf } from './board-core.ts';
import type { End, Find, Pt, Shape, Thin } from './board-core.ts';
import { inkOn, middle } from './board-draw.ts';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []), str = (v: unknown): string => (typeof v === 'string' ? v : '');
// Colours as that program has them: with three digits, with a share of see-through, by name, or 'transparent'.
const NAMED: Record<string, string> = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', gray: '#808080', grey: '#808080', purple: '#800080', pink: '#ffc0cb', brown: '#a52a2a' };
const colorOf = (v: unknown, or: string): string => { const c = str(v).trim().toLowerCase(), s = /^#([0-9a-f])([0-9a-f])([0-9a-f])[0-9a-f]?$/.exec(c), l = /^(#[0-9a-f]{6})([0-9a-f]{2})?$/.exec(c); return c === 'transparent' || /^#[0-9a-f]{6}00$/.test(c) ? '' : s ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : l ? l[1]! : Object.hasOwn(NAMED, c) ? NAMED[c]! : or; };
const KIND: Record<string, Shape['k']> = { rectangle: 'box', diamond: 'diamond', ellipse: 'ellipse', text: 'text', image: 'picture', line: 'line', arrow: 'arrow', freedraw: 'pen', frame: 'box', magicframe: 'box', stickynote: 'note', sticky: 'note' };
const NAMES: Record<string, [string, string]> = { embeddable: ['embedded page', 'embedded pages'], iframe: ['embedded page', 'embedded pages'], picture: ['picture', 'pictures'], other: ['unknown shape', 'unknown shapes'] };
export const lots = (k: string, n: number): string => `${n} ${NAMES[k]![n === 1 ? 0 : 1]}`;
export const FILE = /\.excalidraw$/i;

// keep: takes a picture and gives its id, or '' when it is none that a board shows.
export async function readFile(text: string, keep: (type: string, base64: string) => Promise<string>): Promise<{ board: Thin[]; left: string[] }> {
  let f: any; try { f = JSON.parse(text); } catch { throw new Error('This is not a valid .excalidraw file'); } if (!Array.isArray(f?.elements)) throw new Error('This is not a valid .excalidraw file');
  const all = arr(f.elements).filter((e) => e && typeof e === 'object' && e.isDeleted !== true); if (all.length > MOST * 2) throw new Error(`Over ${MOST.toLocaleString('en-US')} shapes`);
  const ids = new Map<string, string>(), gone = new Map<string, number>(), out: Shape[] = [], held = new Map<string, any>(), pics = new Map<string, string>(), groups = new Map<string, string>(), miss = (k: string) => { gone.set(k, (gone.get(k) ?? 0) + 1); };
  for (const e of all) { if (typeof e.id === 'string') ids.set(e.id, newId()); if (e.type === 'text' && typeof e.containerId === 'string') held.set(e.containerId, e); }
  const has = new Set(all.filter((e) => Object.hasOwn(KIND, str(e.type))).map((e) => e.id));
  for (const [i, e] of all.entries()) {
    const type = str(e.type); if (!Object.hasOwn(KIND, type)) { if (type !== 'selection') miss(type === 'embeddable' || type === 'iframe' ? type : 'other'); continue; } if (type === 'text' && held.get(e.containerId) === e && has.has(e.containerId)) continue;   // the words of a shape are in the shape
    const frame = type === 'frame' || type === 'magicframe', k = KIND[type]!, own = k === 'text' ? e : held.get(e.id), g = str(arr(e.groupIds).at(-1)); if (g && !groups.has(g)) groups.set(g, newId());   // the outermost group
    let x = num(e.x), y = num(e.y), w = num(e.width, 0, 0), h = num(e.height, 0, 0), pts: Pt[] = [], pic = ''; if (PATHY.has(k)) { pts = thinned(arr(e.points).map((p): Pt => [num(p?.[0]), num(p?.[1])])); if (pts.length === 1) pts.push([0.1, 0.1]); if (pts.length < 2) { miss('other'); continue; } if (pts[0]![0] || pts[0]![1]) { const [a, b] = pts[0]!; x += a; y += b; pts = pts.map(([p, q]) => [p - a, q - b]); } }
    if (k === 'picture') {
      const id = str(e.fileId), file = f.files && Object.hasOwn(f.files, id) ? f.files[id] : null; if (!pics.has(id)) { const m = /^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(str(file?.dataURL)); pics.set(id, m ? await keep(m[1]!, m[2]!).catch(() => '') : ''); }
      pic = pics.get(id)!; if (!pic) { miss('picture'); continue; }
    }
    const end = (b: any): End | null => { const id = ids.get(str(b?.elementId)); if (!id || !has.has(b.elementId)) return null; const at = arr(b.fixedPoint); return { id, ...(at.length === 2 && at.every((n) => typeof n === 'number') && !(Math.abs(at[0] - 0.5) < 0.02 && Math.abs(at[1] - 0.5) < 0.02) ? { at: [num(at[0], 0.5, 0, 1), num(at[1], 0.5, 0, 1)] as Pt } : {}) }; };
    const tip = (v: unknown) => typeof v === 'string' && v !== '', a = tip(e.startArrowhead), b = tip(e.endArrowhead), heads = k === 'arrow' ? (a && b ? 'both' : a ? 'start' : b ? 'end' : '') : '';
    const mid = colorOf(e.backgroundColor, ''), align = { left: 'l', center: 'c', right: 'r' }[str(own?.textAlign)] as 'l' | 'c' | 'r' | undefined;
    const s = full({ id: ids.get(e.id) ?? newId(), k: k === 'box' && !frame && e.roundness ? 'round' : k, x, y, w, h, z: frame ? (i + 1) / 1e5 - 1 : i + 1, text: frame ? '' : str(own?.originalText) || str(own?.text), size: num(own?.fontSize, 20, 6, 400), align: k === 'text' ? (align === 'l' ? '' : align ?? '') : align === 'c' || PATHY.has(k) ? '' : align ?? '', wide: k === 'text' && e.autoResize === false,
      color: frame ? '#9aa0a6' : colorOf(e.strokeColor, INK), fill: frame ? '' : mid, line: num(e.strokeWidth, 2, 0.5, 40) * (k === 'pen' ? 2 : 1), dash: e.strokeStyle === 'dashed' ? 'dash' : e.strokeStyle === 'dotted' ? 'dot' : '', dim: num(e.opacity, 100, 0, 100), turn: PATHY.has(k) ? 0 : num(num(e.angle) * 180 / Math.PI), group: groups.get(g) ?? '', link: linkOf(e.link), pic, pts,
      from: k === 'arrow' ? end(e.startBinding) : null, to: k === 'arrow' ? end(e.endBinding) : null, ends: heads, bend: k === 'arrow' && e.elbowed ? (pts.length > 2 && !e.startBinding && !e.endBinding ? '' : 'corner') : PATHY.has(k) && k !== 'pen' && e.roundness ? 'curve' : '' });
    if (s.bend === 'corner') s.pts = [s.pts[0]!, s.pts.at(-1)!]; if (PATHY.has(k) && e.angle) Object.assign(s, spun(s, num(e.angle)));
    if (frame && str(e.name).trim()) out.push(grown(full({ id: newId(), k: 'text', x, y: y - 24, z: s.z, text: str(e.name), size: 16, color: '#5f6368' })));   // under all it holds, with its name over it
    if (k === 'text') { const was = s; if (!s.text.trim()) continue; const g2 = grown(s); out.push({ ...g2, x: was.align === 'c' ? was.x + (was.w - g2.w) / 2 : was.align === 'r' ? was.x + was.w - g2.w : was.x }); } else out.push(s);
  }
  if (out.length > MOST) throw new Error(`Over ${MOST.toLocaleString('en-US')} shapes`);
  return { board: cleanBoard(out.map(thin)), left: [...gone].reduce<string[]>((l, [k, n]) => { const w = lots(k === 'iframe' ? 'embeddable' : k, n + (k === 'embeddable' ? gone.get('iframe') ?? 0 : 0)); return k === 'iframe' && gone.has('embeddable') ? l : [...l, w]; }, []) };
}
const spun = (s: Shape, a: number): Pick<Shape, 'x' | 'y' | 'pts'> => { const xs = s.pts.map((p) => p[0]), ys = s.pts.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, c = Math.cos(a), n = Math.sin(a), p = s.pts.map(([x, y]): Pt => [cx + (x - cx) * c - (y - cy) * n, cy + (x - cx) * n + (y - cy) * c]), [x0, y0] = p[0]!; return { x: s.x + x0, y: s.y + y0, pts: p.map(([x, y]) => [x - x0, y - y0]) }; };
// Of a line with more points than a board keeps, those that matter: no kept line is further from the drawn one than a little (Douglas and Peucker).
export function thinned(p: Pt[], by = 0.4, most = 3000): Pt[] {
  if (p.length < 3) return p; if (p.length > 6000) { const step = p.length / 6000; p = [...Array.from({ length: 6000 }, (_, i) => p[Math.floor(i * step)]!), p.at(-1)!]; }
  const keep = new Uint8Array(p.length), todo: Pt[] = [[0, p.length - 1]]; keep[0] = keep[p.length - 1] = 1;
  while (todo.length) { const [a, b] = todo.pop()!, [x1, y1] = p[a]!, [x2, y2] = p[b]!, d = Math.hypot(x2 - x1, y2 - y1); let far = by, at = -1; for (let i = a + 1; i < b; i++) { const [x, y] = p[i]!, off = d ? Math.abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / d : Math.hypot(x - x1, y - y1); if (off > far) { far = off; at = i; } } if (at > 0) { keep[at] = 1; todo.push([a, at], [at, b]); } }
  const out = p.filter((_, i) => keep[i]); return out.length > most ? thinned(p, by * 2, most) : out;
}

// The whole board as such a file. pics: the pictures it shows, as data addresses.
const TYPE: Record<Shape['k'], string> = { box: 'rectangle', round: 'rectangle', note: 'rectangle', diamond: 'diamond', ellipse: 'ellipse', text: 'text', picture: 'image', line: 'line', arrow: 'arrow', pen: 'freedraw' };
export function writeFile(shapes: readonly Shape[], pics: ReadonlyMap<string, { type: string; url: string }>): string {
  const find = finder(shapes), elements: Record<string, unknown>[] = [], files: Record<string, unknown> = {}, bound = new Map<string, { type: string; id: string }[]>(), bind = (id: string, b: { type: string; id: string }) => { bound.set(id, [...(bound.get(id) ?? []), b]); };
  const seed = (id: string) => { let n = 7; for (const c of id) n = (n * 31 + c.charCodeAt(0)) % 2147483647; return n; };
  for (const s of shapes) if (s.k === 'arrow') for (const e of [s.from, s.to]) if (e && joinable(find(e.id))) bind(e.id, { type: 'arrow', id: s.id });
  const base = (s: Shape, id: string) => ({ id, angle: s.turn * Math.PI / 180, strokeColor: s.color || 'transparent', backgroundColor: s.fill || 'transparent', fillStyle: 'solid', strokeWidth: s.line, strokeStyle: s.dash === 'dash' ? 'dashed' : s.dash === 'dot' ? 'dotted' : 'solid', roughness: 0, opacity: s.dim, groupIds: s.group ? [s.group] : [], frameId: null, roundness: null, seed: seed(id), version: 1, versionNonce: seed(`${id}v`), isDeleted: false, boundElements: null as unknown, updated: 1, link: s.link || null, locked: false });
  const words = (s: Shape, id: string, box: { x: number; y: number; w: number; h: number }, more: Record<string, unknown>) => { const l = linesOf(s); return { ...base(s, id), type: 'text', x: box.x, y: box.y, width: box.w, height: box.h, text: l.join('\n'), originalText: s.text, fontSize: s.size, fontFamily: 2, lineHeight: HIGH, ...more }; };
  for (const s of shapes) {
    const own = s.text && s.k !== 'text' ? `${s.id}-words` : '', e: Record<string, unknown> = { ...base(s, s.id), type: TYPE[s.k], x: s.x, y: s.y, width: s.w, height: s.h, boundElements: [...(own ? [{ type: 'text', id: own }] : []), ...(bound.get(s.id) ?? [])] };
    if (s.k === 'text') { elements.push({ ...words(s, s.id, s, { textAlign: s.align === 'c' ? 'center' : s.align === 'r' ? 'right' : 'left', verticalAlign: 'top', containerId: null, autoResize: !s.wide }), boundElements: e.boundElements }); continue; }
    if (s.k === 'note') e.strokeColor = s.color || 'transparent'; if (s.k === 'round') e.roundness = { type: 3 };
    if (s.k === 'picture') { const p = pics.get(s.pic); if (!p) continue; e.fileId = s.pic; e.status = 'saved'; e.scale = [1, 1]; files[s.pic] = { mimeType: p.type, id: s.pic, dataURL: p.url, created: 1 }; }
    if (PATHY.has(s.k)) {
      const p = route(s, find), [x, y] = p[0]!, xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); Object.assign(e, { x, y, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys), angle: 0, points: p.map(([a, b]) => [num(a - x), num(b - y)]) });
      if (s.k === 'pen') Object.assign(e, { pressures: [], simulatePressure: true, strokeWidth: s.line / 2 }); else {
        const end = (v: End | null) => (v && joinable(find(v.id)) ? { elementId: v.id, focus: 0, gap: 2 + s.line, fixedPoint: v.at ?? [0.5, 0.5], mode: 'orbit' } : null);
        Object.assign(e, { lastCommittedPoint: null, startBinding: end(s.from), endBinding: end(s.to), startArrowhead: s.ends === 'start' || s.ends === 'both' ? 'triangle' : null, endArrowhead: s.ends === 'end' || s.ends === 'both' ? 'triangle' : null, ...(s.k === 'arrow' ? { elbowed: s.bend === 'corner' } : { polygon: false }), ...(s.bend === 'curve' ? { roundness: { type: 2 } } : {}) });
      }
    }
    elements.push(e); if (!own) continue;
    const l = linesOf(s), h = l.length * s.size * HIGH, w = Math.max(...l.map((t) => widthOf(t, s.size))), c = middleOf(s, find); elements.push(words({ ...s, color: inkFor(s), fill: '', dash: '', link: '' }, own, { x: c[0] - w / 2, y: c[1] - h / 2, w, h }, { textAlign: s.align === 'l' ? 'left' : s.align === 'r' ? 'right' : 'center', verticalAlign: 'middle', containerId: s.id, autoResize: true }));
  }
  return JSON.stringify({ type: 'excalidraw', version: 2, source: 'board', elements, appState: { gridSize: null, viewBackgroundColor: '#ffffff' }, files }, null, 1);
}
const inkFor = (s: Shape): string => (PATHY.has(s.k) ? INK : inkOn(s.fill)), middleOf = (s: Shape, find: Find): Pt => (PATHY.has(s.k) ? middle(route(s, find)) : [s.x + s.w / 2, s.y + s.h / 2]);
