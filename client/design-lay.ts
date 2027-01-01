// Where the things of a design end up: the same few lines in the window, on the desk and on the phone, and what the code of a frame says to a browser (design-html.ts). It was measured against Yoga and against a browser: the same places for the same stacks (design-lay.check.ts, desk/e2e/design-code.mjs).
// A stack goes one way and never breaks into a second row. What is in it is as big as it says, fills, or is as big as its content; what fills shares what is left: each its inner space, and of the rest an equal part, as a browser does it.
import { widthOf, wrap } from './board-core.ts';
import type { Box } from './board-core.ts';
import { DEEP, looksOf, nameOf, order, typeIn } from './design-core.ts';
import type { Item, Look, Own, Pad, Type } from './design-core.ts';

export interface Node { id: string; it: Item; up: Node | null; kids: Node[]; top: Node; look: Look; copy: string; x: number; y: number; w: number; h: number; wide: boolean; high: boolean; type?: Type; lines?: string[] }   // x, y: on the ground, not in its frame. wide, high: that size was given to it, and does not come from its content. copy: the copy it belongs to; it: with what the copy has of its own
export interface Tree { tops: Node[]; at: Map<string, Node>; looks: Look[]; cut: boolean }   // cut: more copies in copies than are drawn
const ALL = 20000;

export function treeOf(items: Iterable<Item>): Tree {
  const every = [...items], l = every.filter((s) => s.k !== 'look').sort(order), by = new Map(l.map((s) => [s.id, s])), looks = looksOf(every), kids = new Map<string, Item[]>(), at = new Map<string, Node>(); let left = ALL, cut = false;
  // What names a frame that is gone, or stands in a ring, stands on the ground.
  const home = (s: Item): string => { const seen = new Set([s.id]); let p = s.in; for (let i = 0; p; i++) { const q = by.get(p); if (!q || q.k !== 'frame' || seen.has(p) || i >= DEEP) return ''; seen.add(p); p = q.in; } return s.in; };
  for (const s of l) { const h = home(s); (kids.get(h) ?? kids.set(h, []).get(h)!).push(s); }
  // In a copy a thing goes by the copy's name, a > and its own. levels: the copies it is in, the outermost first, which has the last word.
  const node = (s: Item, before: string, up: Node | null, levels: readonly { id: string; own: Record<string, Own> }[], inside: readonly string[]): Node | null => {
    if (left-- <= 0) { cut = true; return null; } const id = before + s.id; let it = s, from = s.id, next = before; for (const v of [...levels].reverse()) { const k = id.slice(v.id.length + 1); if (Object.hasOwn(v.own, k)) it = { ...it, ...v.own[k] }; }
    const copy = levels[0]?.id ?? '';
    if (s.k === 'copy') {
      const c = it, o = by.get(s.of); levels = [...levels, { id, own: s.own }]; next = `${id}>`; if (!o || o.k !== 'frame' || inside.includes(o.id)) it = { ...c, w: c.w || 80, h: c.h || 40, wide: '', high: '' };
      else { it = { ...o, id: s.id, in: c.in, z: c.z, name: c.name || o.name, x: c.x, y: c.y, free: c.free, hide: c.hide, dim: c.dim, look: c.look, pick: c.pick, of: c.of, own: c.own, ...(c.w || c.wide ? { w: c.w, wide: c.wide } : {}), ...(c.h || c.high ? { h: c.h, high: c.high } : {}), ...(c.fill ? { fill: c.fill } : {}) }; from = o.id; inside = [...inside, o.id]; }
    } else if (s.k === 'frame') inside = [...inside, s.id];
    const n = { id, it, up, kids: [], look: up?.look ?? looks.find((q) => q.id === it.look) ?? looks[0]!, copy, x: 0, y: 0, w: 0, h: 0, wide: true, high: true } as unknown as Node; n.top = up?.top ?? n; at.set(id, n);
    if (it.k === 'frame' && inside.length <= 2 * DEEP) for (const c of kids.get(from) ?? []) { const k = node(c, next, n, levels, inside); if (k) n.kids.push(k); } return n;
  };
  const tops = (kids.get('') ?? []).flatMap((s) => node(s, '', null, [], []) ?? []), lay = layer(); for (const t of tops) lay(t); return { tops, at, looks, cut };
}

// The inner space holds the line round the frame too, as a browser counts it.
export const padOf = (s: Item): Pad => { const e = s.edge ? s.line : 0; return s.pad.map((p) => Math.max(p, e)) as Pad; };
export const flows = (n: Node): boolean => !!n.up?.it.lay && !n.it.free;   // its place comes from the stack it is in
// How big it is one way. What fills where nothing gives it room is as big as its content.
export const modeOf = (n: Node, wide: boolean): 'fix' | 'fill' | 'fit' => { const m = wide ? n.it.wide : n.it.high, can = n.it.k === 'text' || (n.it.k === 'frame' && !!n.it.lay); if (m === 'fill' && flows(n)) return 'fill'; return m && can ? 'fit' : 'fix'; };

interface Done { w: number; h: number; W: boolean; H: boolean; of: Map<Node, Done>; lines?: string[] }   // W, H: it was given that size, and did not find it from its content
const can = (k: Node) => k.it.k === 'text' || (k.it.k === 'frame' && !!k.it.lay), ALONE = new Map<Node, Done>();
function layer(): (top: Node) => void {
  const memo = new Map<Node, Map<string, Done>>(), shown = (n: Node) => n.kids.filter((k) => !k.it.hide);
  // Its size when it is given one or none each way, and with it those of what is in it.
  const size = (n: Node, W: number | null, H: number | null): Done => { let m = memo.get(n); if (!m) memo.set(n, m = new Map()); const key = `${W}|${H}`, had = m.get(key); if (had) return had; const d = find(n, W, H); m.set(key, d); return d; };
  function find(n: Node, w: number | null, h: number | null): Done {
    const s = n.it, W = w !== null, H = h !== null; if (s.k === 'text') { const t = n.type ??= typeIn(s, n.look), lines = w === null ? s.text.split('\n') : wrap(s.text, w + 0.05, t.size, t.face, t.bold, t.track); return { w: w ?? Math.max(0, ...lines.map((l) => widthOf(l, t.size, t.face, t.bold, t.track))), h: h ?? lines.length * t.size * t.lead, W, H, of: ALONE, lines }; }
    if (s.k !== 'frame' || !s.lay) return { w: w ?? s.w, h: h ?? s.h, W: true, H: true, of: s.k === 'frame' ? new Map(shown(n).map((k) => [k, alone(k)])) : ALONE };
    const [pt, pr, pb, pl] = padOf(s), row = s.lay === 'row', l = shown(n); if (w !== null) w = Math.max(w, pl + pr); if (h !== null) h = Math.max(h, pt + pb); const run = l.filter((k) => !k.it.free), iw = w === null ? null : Math.max(0, w - pl - pr), ih = h === null ? null : Math.max(0, h - pt - pb), M = row ? iw : ih, C = row ? ih : iw, long = (d: Done) => (row ? d.w : d.h), of = new Map(l.filter((k) => k.it.free).map((k) => [k, alone(k)]));
    const give = (k: Node, main: number | null, cross: number | null): Done => { const d = row ? size(k, main, cross) : size(k, cross, main); of.set(k, d); return d; };
    const crossOf = (k: Node, C: number | null) => { const q = modeOf(k, !row); return q === 'fix' ? (row ? k.it.h : k.it.w) : q === 'fill' ? C : null; }, fills = (k: Node) => M !== null && modeOf(k, row) === 'fill', mainOf = (k: Node) => (modeOf(k, row) === 'fix' || !can(k) ? (row ? k.it.w : k.it.h) : null);
    const all = (C: number | null): number => { let used = Math.max(0, run.length - 1) * s.gap; for (const k of run) if (!fills(k)) used += long(give(k, mainOf(k), crossOf(k, C))); const f = run.filter(fills); used += f.reduce((n, k) => n + leastOf(k, row), 0); const each = f.length ? Math.max(0, M! - used) / f.length : 0; for (const k of f) give(k, leastOf(k, row) + each, crossOf(k, C)); return used + each * f.length; };
    let used = all(C), cross = C; if (cross === null) { cross = Math.max(0, ...run.map((k) => (row ? of.get(k)!.h : of.get(k)!.w))); if (run.some((k) => modeOf(k, !row) === 'fill')) used = all(cross); }
    const main = M ?? used; return { w: w ?? (row ? main : cross) + pl + pr, h: h ?? (row ? cross : main) + pt + pb, W, H, of };
  }
  // Of a stack: its inner space, less than which it never is.
  const leastOf = (k: Node, wide: boolean): number => { if (k.it.k !== 'frame' || !k.it.lay) return 0; const p = padOf(k.it); return wide ? p[1] + p[3] : p[0] + p[2]; };
  function alone(k: Node): Done { return size(k, modeOf(k, true) === 'fix' ? k.it.w : null, modeOf(k, false) === 'fix' ? k.it.h : null); }
  function put(n: Node, x: number, y: number, d: Done): void {
    n.x = x; n.y = y; const { w, h } = d; n.w = w; n.h = h; n.wide = d.W; n.high = d.H; const s = n.it; if (d.lines) n.lines = d.lines; if (s.k !== 'frame') return;
    const l = shown(n), run = s.lay ? l.filter((k) => !k.it.free) : []; for (const k of l) if (!s.lay || k.it.free) put(k, x + k.it.x, y + k.it.y, d.of.get(k)!); if (!run.length) return;
    const [pt, pr, pb, pl] = padOf(s), row = s.lay === 'row', long = (k: Node) => (row ? d.of.get(k)!.w : d.of.get(k)!.h), M = row ? w - pl - pr : h - pt - pb, C = row ? h - pt - pb : w - pl - pr, rest = M - run.reduce((a, k) => a + long(k), 0) - (run.length - 1) * s.gap, between = s.main === 'between' && rest > 0 && run.length > 1 ? rest / (run.length - 1) : 0; let at = (row ? pl : pt) + (s.main === 'center' ? rest / 2 : s.main === 'end' ? rest : 0);
    for (const k of run) { const q = d.of.get(k)!, free = C - (row ? q.h : q.w), off = (row ? pt : pl) + (modeOf(k, !row) === 'fill' ? 0 : s.cross === 'center' ? free / 2 : s.cross === 'end' ? free : 0); put(k, x + (row ? at : off), y + (row ? off : at), q); at += long(k) + s.gap + between; }
  }
  return (t) => { put(t, t.it.x, t.it.y, alone(t)); };
}

export const aroundAll = (l: readonly Box[]): Box | null => { if (!l.length) return null; let x = Infinity, y = Infinity, x2 = -Infinity, y2 = -Infinity; for (const n of l) { x = Math.min(x, n.x); y = Math.min(y, n.y); x2 = Math.max(x2, n.x + n.w); y2 = Math.max(y2, n.y + n.h); } return { x, y, w: x2 - x, h: y2 - y }; };
// Frames as one reads them: row by row, and in a row from the left.
export function inRows<T extends Box>(l: readonly T[]): T[] { const out: T[][] = []; for (const n of [...l].sort((a, b) => a.y - b.y || a.x - b.x)) { const row = out.at(-1); if (row && n.y < row[0]!.y + row[0]!.h / 2) row.push(n); else out.push([n]); } return out.flatMap((r) => r.sort((a, b) => a.x - b.x)); }
export const under = (n: Node): Node[] => [n, ...n.kids.filter((k) => !k.it.hide).flatMap(under)];
// What does not fit, frame by frame: words that need more room than they have, and what lies outside its frame. Of what lies outside only the outermost is named.
export interface Fault { id: string; top: string; what: 'words' | 'outside'; text: string }
export function faults(tops: readonly Node[]): Fault[] {
  const out: Fault[] = [], E = 1; for (const t of tops) {
    const look = (n: Node, told: boolean): void => {
      if (n.it.hide) return; let said = told; if (n !== t && !told && (n.x < t.x - E || n.y < t.y - E || n.x + n.w > t.x + t.w + E || n.y + n.h > t.y + t.h + E)) { out.push({ id: n.id, top: t.id, what: 'outside', text: nameOf(n.it) }); said = true; }
      if (n.it.k === 'text' && n.type && n.lines && n.it.text) { const { size, face, bold, track, lead } = n.type; if (n.lines.length * size * lead > n.h + E || n.lines.some((l) => widthOf(l, size, face, bold, track) - track > n.w + E) || broken(n.it.text, n.lines)) out.push({ id: n.id, top: t.id, what: 'words', text: nameOf(n.it) }); }
      for (const k of n.kids) look(k, said);
    }; look(t, false);
  } return out;
}
// A word that had to be cut in two.
const broken = (text: string, lines: readonly string[]): boolean => { const has = new Set(text.split(/\s+/)); return lines.some((l) => l.split(/\s+/).some((w) => w && !has.has(w))); };
