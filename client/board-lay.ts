// Where shapes go when nobody said: what is joined by arrows comes out as a flow or a tree, in rows (down) or columns (right), the rest in a grid. No shape lies on another, and no arrow runs through one: a long arrow gets a lane of its own between them.
// Pure, and the same answer for the same question.
import type { Box, Pt } from './board-core.ts';

export interface Node { id: string; w: number; h: number }
export interface Edge { id: string; from: string; to: string; label?: number }   // label: how much room its words need along the way
export interface Laid { at: Map<string, Pt>; mids: Map<string, Pt[]>; sides: Map<string, [Pt, Pt]>; w: number; h: number }   // mids: places an arrow goes by; sides: where two arrows between the same two shapes start and end
export type Way = 'down' | 'right';
const SIDE = 48, NEXT = 72, LANE = 16;

export function lay(nodes: readonly Node[], edges: readonly Edge[], way: Way = 'down'): Laid {
  const out: Laid = { at: new Map(), mids: new Map(), sides: new Map(), w: 0, h: 0 }, by = new Map(nodes.map((n) => [n.id, n])), real = edges.filter((e) => e.from !== e.to && by.has(e.from) && by.has(e.to));
  const root = new Map(nodes.map((n) => [n.id, n.id])), top = (a: string): string => { while (root.get(a) !== a) { root.set(a, root.get(root.get(a)!)!); a = root.get(a)!; } return a; };
  for (const e of real) root.set(top(e.from), top(e.to));
  const parts = new Map<string, Node[]>(); for (const n of nodes) { const r = top(n.id); parts.set(r, [...(parts.get(r) ?? []), n]); }
  const blocks: { w: number; h: number; put(x: number, y: number): void }[] = [], alone: Node[] = [];
  for (const l of parts.values()) if (l.length === 1) alone.push(l[0]!); else { const ids = new Set(l.map((n) => n.id)); blocks.push(flow(l, real.filter((e) => ids.has(e.from)), way, out)); }
  if (alone.length) blocks.push(grid(alone, out));
  let x = 0, y = 0; for (const b of blocks) { b.put(x, y); if (way === 'down') { x += b.w + SIDE * 2; out.h = Math.max(out.h, b.h); out.w = x - SIDE * 2; } else { y += b.h + SIDE * 2; out.w = Math.max(out.w, b.w); out.h = y - SIDE * 2; } }
  return out;
}

function grid(l: Node[], out: Laid): { w: number; h: number; put(x: number, y: number): void } {
  const cols = Math.ceil(Math.sqrt(l.length)), wide = Array.from({ length: cols }, (_, c) => Math.max(...l.filter((_, i) => i % cols === c).map((n) => n.w), 0)), at: Pt[] = []; let y = 0;
  for (let r = 0; r * cols < l.length; r++) { let x = 0; const row = l.slice(r * cols, (r + 1) * cols); row.forEach((_, c) => { at.push([x, y]); x += wide[c]! + SIDE; }); y += Math.max(...row.map((n) => n.h)) + SIDE; }
  return { w: wide.reduce((a, b) => a + b, 0) + SIDE * (cols - 1), h: y - SIDE, put(dx, dy) { l.forEach((n, i) => out.at.set(n.id, [at[i]![0] + dx, at[i]![1] + dy])); } };
}

interface Cell { id: string; size: number; deep: number; rank: number; up: Cell[]; down: Cell[]; c: number; real: boolean }   // size: across; deep: along the way; c: its middle across
function flow(l: Node[], edges: Edge[], way: Way, out: Laid): { w: number; h: number; put(x: number, y: number): void } {
  const across = (n: Node) => (way === 'down' ? n.w : n.h), along = (n: Node) => (way === 'down' ? n.h : n.w), next = new Map<string, Edge[]>(); for (const n of l) next.set(n.id, []); for (const e of edges) next.get(e.from)!.push(e);
  // An arrow that leads back in a circle is turned round while places are found.
  const turned = new Set<Edge>(), state = new Map<string, 1 | 2>(), into = new Set(edges.map((e) => e.to)), seen: string[] = [];
  const go = (start: string) => { const stack: { id: string; i: number }[] = [{ id: start, i: 0 }]; state.set(start, 1); while (stack.length) { const t = stack.at(-1)!, e = next.get(t.id)![t.i++]; if (!e) { state.set(t.id, 2); seen.push(t.id); stack.pop(); continue; } const s = state.get(e.to); if (s === 1) turned.add(e); else if (!s) { state.set(e.to, 1); stack.push({ id: e.to, i: 0 }); } } };
  for (const n of l) if (!into.has(n.id)) go(n.id); for (const n of l) if (!state.has(n.id)) go(n.id);
  const ends = (e: Edge): [string, string] => (turned.has(e) ? [e.to, e.from] : [e.from, e.to]), line = seen.reverse(), rank = new Map(line.map((id) => [id, 0])), outs = new Map<string, string[]>(l.map((n) => [n.id, []])), ins = new Map<string, string[]>(l.map((n) => [n.id, []]));
  for (const e of edges) { const [a, b] = ends(e); outs.get(a)!.push(b); ins.get(b)!.push(a); }
  for (const id of line) for (const b of outs.get(id)!) rank.set(b, Math.max(rank.get(b)!, rank.get(id)! + 1));
  for (const id of line) if (!ins.get(id)!.length && outs.get(id)!.length) rank.set(id, Math.min(...outs.get(id)!.map((b) => rank.get(b)!)) - 1);   // one that only leads somewhere stands right before it
  const rows: Cell[][] = Array.from({ length: Math.max(...rank.values()) + 1 }, () => []), cells = new Map<string, Cell>(), add = (id: string, size: number, deep: number, r: number, real: boolean): Cell => { const c = { id, size, deep, rank: r, up: [], down: [], c: 0, real }; rows[r]!.push(c); cells.set(id, c); return c; };
  const byId = new Map(l.map((n) => [n.id, n])), lanes = new Map<Edge, Cell[]>(), pairs = new Map<string, Edge[]>();
  for (const id of line) { const n = byId.get(id)!; add(id, across(n), along(n), rank.get(id)!, true); }
  for (const e of edges) {
    const [a, b] = ends(e), key = `${a} ${b}`, same = pairs.get(key); if (same) { same.push(e); continue; } pairs.set(key, [e]);
    let was = cells.get(a)!; const lane: Cell[] = []; for (let r = rank.get(a)! + 1; r < rank.get(b)!; r++) { const c = add(`${e.id} ${r}`, LANE, 0, r, false); was.down.push(c); c.up.push(was); lane.push(c); was = c; } const end = cells.get(b)!; was.down.push(end); end.up.push(was); lanes.set(e, lane);
  }
  // The order in each row: each cell near the middle of what it is joined to, a few times down and up; the order with the fewest crossings stays.
  const place = () => { for (const r of rows) r.forEach((c, i) => { c.c = i; }); }, crossings = (): number => { let n = 0; for (const r of rows) { const p = r.flatMap((c) => c.down.map((d) => [c.c, d.c] as const)); if (p.length > 400) return Infinity; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if ((p[i]![0] - p[j]![0]) * (p[i]![1] - p[j]![1]) < 0) n++; } return n; };
  const mean = (m: Cell[], or: number) => (m.length ? m.reduce((a, c) => a + c.c, 0) / m.length : or); place(); let best = rows.map((r) => [...r]), least = crossings();
  for (let i = 0; i < 12 && least; i++) { const down = i % 2 === 0; for (const r of down ? rows : [...rows].reverse()) { const want = new Map(r.map((c) => [c, mean(down ? c.up : c.down, c.c)])); r.sort((a, b) => want.get(a)! - want.get(b)!); r.forEach((c, k) => { c.c = k; }); } const n = crossings(); if (n < least) { least = n; best = rows.map((r) => [...r]); } }
  best.forEach((r, i) => { rows[i] = r; });
  // Across: each cell as near to the middle of its neighbours as the others in its row let it be.
  for (const r of rows) { let x = 0; for (const c of r) { c.c = x + c.size / 2; x += c.size + SIDE; } for (const c of r) c.c -= (x - SIDE) / 2; }
  for (let i = 0; i < 24; i++) for (const r of i % 2 ? [...rows].reverse() : rows) settle(r, r.map((c) => { const m = i < 16 ? (i % 2 ? c.down : c.up) : [...c.up, ...c.down]; return mean(m, c.c); }));
  const left = Math.min(...rows.flat().map((c) => c.c - c.size / 2)), wide = Math.max(...rows.flat().map((c) => c.c + c.size / 2)) - left, start: number[] = [], thick = rows.map((r) => Math.max(...r.map((c) => c.deep))); let y = 0;
  rows.forEach((_, i) => { start.push(y); const label = Math.max(0, ...edges.filter((e) => Math.min(rank.get(e.from)!, rank.get(e.to)!) === i).map((e) => e.label ?? 0)); y += thick[i]! + Math.max(NEXT, label + 56); });
  const long = start.at(-1)! + thick.at(-1)!, pt = (a: number, b: number): Pt => (way === 'down' ? [a, b] : [b, a]);
  const boxes: Box[] = rows.flatMap((r, i) => r.filter((c) => c.real).map((c) => { const [x, y1] = pt(c.c - left - c.size / 2, start[i]! + (thick[i]! - c.deep) / 2), [w, h] = pt(c.size, c.deep); return { x, y: y1, w, h }; }));
  return { w: way === 'down' ? wide : long, h: way === 'down' ? long : wide, put(dx, dy) {
    const mid = (id: string): Pt => { const c = cells.get(id)!; return pt(c.c - left, start[c.rank]! + thick[c.rank]! / 2); };
    for (const n of l) { const m = mid(n.id); out.at.set(n.id, [m[0] - n.w / 2 + dx, m[1] - n.h / 2 + dy]); }
    for (const same of pairs.values()) same.forEach((e, i) => {
      const [a, b] = ends(e), A = cells.get(a)!, B = cells.get(b)!, lane = lanes.get(same[0]!)!, share = (i + 1) / (same.length + 1), off = same.length > 1 ? (i - (same.length - 1) / 2) * 12 : 0;
      const band = (c: Cell): Pt[] => [pt(c.c - left + off, start[c.rank]!), pt(c.c - left + off, start[c.rank]! + thick[c.rank]!)], out_: Pt[] = [];
      // Straight out of a shape to where its row ends, then on: between the rows nothing is in the way.
      out_.push(pt(A.c - left + (share - 0.5) * (same.length > 1 ? A.size : 0), start[A.rank]! + thick[A.rank]!)); for (const c of lane) out_.push(...band(c)); out_.push(pt(B.c - left + (share - 0.5) * (same.length > 1 ? B.size : 0), start[B.rank]!));
      const p = straight([mid(a), ...out_, mid(b)], boxes, [a, b].map(mid)).slice(1, -1); if (turned.has(e)) p.reverse(); if (p.length) out.mids.set(e.id, p.map(([x, y1]) => [x + dx, y1 + dy]));
      if (same.length > 1) { const s = pt(share, 0.5); out.sides.set(e.id, [s, s]); }
    });
  } };
}
// The order stays, each gets its room, and all together are as near as can be to where they want to be (pool adjacent violators).
function settle(r: Cell[], want: number[]): void {
  const off: number[] = []; let o = 0; r.forEach((c, i) => { if (i) o += (r[i - 1]!.size + c.size) / 2 + (c.real || r[i - 1]!.real ? SIDE : LANE); off.push(o); });
  const pools: { sum: number; w: number; n: number }[] = []; r.forEach((c, i) => { const w = c.real ? 1 : 3; let p = { sum: (want[i]! - off[i]!) * w, w, n: 1 }; while (pools.length && pools.at(-1)!.sum / pools.at(-1)!.w > p.sum / p.w) { const q = pools.pop()!; p = { sum: p.sum + q.sum, w: p.w + q.w, n: p.n + q.n }; } pools.push(p); });
  let i = 0; for (const p of pools) for (let k = 0; k < p.n; k++, i++) r[i]!.c = p.sum / p.w + off[i]!;
}
export function hits(p: Pt, q: Pt, b: Box, pad = 0): boolean {   // does the way from p to q go through the box
  let a = 0, z = 1; for (const [from, by, lo, hi] of [[p[0], q[0] - p[0], b.x - pad, b.x + b.w + pad], [p[1], q[1] - p[1], b.y - pad, b.y + b.h + pad]] as const) { if (Math.abs(by) < 1e-9) { if (from <= lo || from >= hi) return false; continue; } const s = (lo - from) / by, t = (hi - from) / by; a = Math.max(a, Math.min(s, t)); z = Math.min(z, Math.max(s, t)); } return a < z;
}
// Places on the way that are not needed go: without them it still runs through no shape but its own two.
function straight(p: Pt[], boxes: Box[], own: Pt[]): Pt[] {
  const others = boxes.filter((b) => !own.some((o) => o[0] > b.x && o[0] < b.x + b.w && o[1] > b.y && o[1] < b.y + b.h)), out = [p[0]!]; let i = 0;
  while (i < p.length - 1) { let j = p.length - 1; while (j > i + 1 && others.some((b) => hits(p[i]!, p[j]!, b, 8))) j--; out.push(p[j]!); i = j; } return out;
}
// A block of shapes beside what is there already: as near to `near` as it fits, below it or right of it.
export function free(w: number, h: number, near: Box, there: readonly Box[], way: Way = 'down'): Pt {
  const gap = 40, clear = (x: number, y: number) => there.every((b) => x + w + gap <= b.x || b.x + b.w + gap <= x || y + h + gap <= b.y || b.y + b.h + gap <= y), cx = near.x + near.w / 2 - w / 2, cy = near.y + near.h / 2 - h / 2;
  for (let d = 0; d < 40; d++) for (const s of d ? [1, -1] : [1]) { const [x, y] = way === 'down' ? [cx + s * d * 60, near.y + near.h + NEXT] : [near.x + near.w + NEXT, cy + s * d * 60]; if (clear(x!, y!)) return [x!, y!]; }
  const far = there.reduce((a, b) => Math.max(a, way === 'down' ? b.y + b.h : b.x + b.w), -Infinity) + NEXT; return way === 'down' ? [cx, far] : [far, cy];
}
