// Parts become bodies. This runs in a worker, in the window (windows/solids-work.ts) and on the desk (desk/model-work.ts), over Manifold (vendor/manifold): what it gives back is always closed.
// Each part is one body, cut by the holes of its group and of the groups around that, and given back in the part's own place (its middle at 0, not turned): a part that is only moved needs no new body. Bodies are kept by what they are made of.
import { matOf, back, full, order, treeOf, wallOf, roundOf } from './solid-core.ts';
import type { M3, Solid, V3 } from './solid-core.ts';

export interface Mesh { pos: Float32Array; tri: Uint32Array }
export interface Raw { mesh: Mesh; closed: boolean }   // a body from a file, in its natural size with its middle at 0
export interface Letters { em: number; glyphs: Record<string, [number, string]> }
export interface Drawn { pos: Float32Array; nor: Float32Array; edge: Float32Array }   // ready to be drawn: three points for each triangle, two for each edge that is to be seen
export interface Piece { id: string; key: string; open: boolean }   // key: what its body is made of; open: not closed, so no hole is cut into it and it cuts none
export interface Built { pieces: Piece[]; hulls: Record<string, Float32Array>; bad: string[] }   // hulls: of texts and bodies from files their outer points, by the key of the part alone; bad: parts of which nothing is left or nothing could be made
export interface Sum { min: V3; max: V3; closed: boolean; bodies: number; floats: number; volume: number }   // bodies: that do not touch one another; floats: of these, how many stand higher than the lowest
export interface Loads { wasm(): Promise<ArrayBuffer>; letters(): Promise<Letters>; raw(id: string): Promise<Raw>; module: (o: object) => Promise<any> }

export const TRIANGLES = 400_000, KEPT = 400;
const round5 = (n: number) => Math.round(n * 1e5) / 1e5 || 0;
// What a part's own body is made of. Its place, turn and colour are not in it.
export const keyOf = (s: Solid): string => JSON.stringify([s.k, s.w, s.d, s.h, s.flip, ...(s.k === 'box' ? [roundOf(s)] : s.k === 'cone' ? [s.top] : s.k === 'ring' ? [wallOf(s)] : s.k === 'text' ? [s.text] : s.k === 'outline' ? [s.pts] : s.k === 'mesh' ? [s.mesh] : [])]);

// ---- the bodies that need no engine
const sides = (w: number): number => (w < 4 ? 32 : w < 20 ? 48 : w < 400 ? 96 : 160);   // always by 4, so that a round thing is as wide as it says
function made(rings: V3[][], close: 'caps' | 'loop'): Mesh {   // rings of equally many points, from below upwards, each the way round seen from above; one of a single point is a tip
  const pos: number[] = [], at: number[] = [], tri: number[] = []; for (const r of rings) { at.push(pos.length / 3); for (const p of r) pos.push(...p); }
  const n = Math.max(...rings.map((r) => r.length)), join = (i: number, j: number) => { const a = rings[i]!.length, b = rings[j]!.length, A = at[i]!, B = at[j]!; for (let q = 0; q < n; q++) { const r = (q + 1) % n; if (a > 1) tri.push(A + q, A + r, B + (b > 1 ? r : 0)); if (b > 1) tri.push(A + (a > 1 ? q : 0), B + r, B + q); } };
  for (let i = 0; i + 1 < rings.length; i++) join(i, i + 1); if (close === 'loop') join(rings.length - 1, 0);
  else { const f = rings[0]!.length, l = rings.at(-1)!.length, L = at.at(-1)!; for (let q = 1; q + 1 < f; q++) tri.push(0, q + 1, q); for (let q = 1; q + 1 < l; q++) tri.push(L, L + q, L + q + 1); }
  return { pos: new Float32Array(pos), tri: new Uint32Array(tri) };
}
const circle = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => { const q = i * 4 / n, a = i * 2 * Math.PI / n; return Number.isInteger(q) ? [[1, 0], [0, 1], [-1, 0], [0, -1]][q] as [number, number] : [Math.cos(a), Math.sin(a)]; });
function plain(s: Solid): Mesh | null {
  const a = s.w / 2, b = s.d / 2, c = s.h / 2, flat = (z: number, f = 1): V3[] => (f ? circle(sides(Math.max(s.w, s.d))).map(([x, y]) => [x * a * f, y * b * f, z]) : [[0, 0, z]]);
  switch (s.k) {
    case 'box': {
      const r = roundOf(s); if (r < 0.005) { const q = (z: number): V3[] => [[-a, -b, z], [a, -b, z], [a, b, z], [-a, b, z]]; return made([q(-c), q(c)], 'caps'); }
      const n = Math.max(3, Math.min(12, Math.ceil(Math.sqrt(r) * 3))), ring = (f: number, z: number): V3[] => { const l: V3[] = []; for (const [i, [x, y]] of ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).entries()) for (let q = 0; q <= n; q++) { const t = (i + q / n) * Math.PI / 2; l.push([x * (a - r) + Math.cos(t) * r * f, y * (b - r) + Math.sin(t) * r * f, z]); } return l; };
      const l: V3[][] = []; for (let q = 0; q <= n; q++) { const t = q / n * Math.PI / 2; l.push(ring(Math.sin(t), -(c - r) - Math.cos(t) * r)); } for (let q = n; q >= 0; q--) { const t = q / n * Math.PI / 2; l.push(ring(Math.sin(t), c - r + Math.cos(t) * r)); } return made(l, 'caps');
    }
    case 'cylinder': return made([flat(-c), flat(c)], 'caps');
    case 'cone': return made([flat(-c), flat(c, s.top)], 'caps');
    case 'ball': { const n = sides(Math.max(s.w, s.d, s.h)) / 2, l: V3[][] = []; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI; l.push(i === 0 || i === n ? [[0, 0, i ? c : -c]] : flat(-Math.cos(t) * c, Math.sin(t))); } return made(l, 'caps'); }
    case 'ring': { const t = wallOf(s) / 2, big = circle(sides(Math.max(s.w, s.d))), l = circle(Math.max(16, sides(wallOf(s) * 2) / 2)).map(([x, z]): V3[] => big.map(([u, v]) => [(a - t + x * t) * u, (b - t + x * t) * v, z * c])); return made(l, 'loop'); }
    case 'wedge': return { pos: new Float32Array([-a, -b, -c, a, -b, -c, a, b, -c, -a, b, -c, -a, b, c, a, b, c]), tri: new Uint32Array([0, 2, 1, 0, 3, 2, 0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 0, 4, 3, 1, 2, 5]) };
    default: return null;
  }
}
// The outlines of the words, each line in the middle, as big as they come: em is 1.
export function outlines(text: string, L: Letters): [number, number][][] {
  const out: [number, number][][] = [], lines = text.split('\n'), em = L.em;
  lines.forEach((line, row) => {
    let x = 0; const mine: [number, number][][] = [];
    for (const c of line.normalize('NFC')) {
      const g = L.glyphs[c] ?? L.glyphs['?']!; let ring: [number, number][] = [], at: [number, number] = [0, 0];
      for (const [, k, rest] of g[1].matchAll(/([MLQ])([^MLQ]*)/g)) { const n = rest!.split(' ').map(Number), p = (i: number): [number, number] => [(n[i]! + x) / em, n[i + 1]! / em - row * 1.25]; if (k === 'M') { if (ring.length > 2) mine.push(ring); at = p(0); ring = [at]; } else if (k === 'L') { at = p(0); ring.push(at); } else { const q = p(0), e = p(2); for (let i = 1; i <= 5; i++) { const t = i / 5, u = 1 - t; ring.push([u * u * at[0] + 2 * u * t * q[0] + t * t * e[0], u * u * at[1] + 2 * u * t * q[1] + t * t * e[1]]); } at = e; } }
      if (ring.length > 2) mine.push(ring); x += g[0];
    }
    for (const r of mine) out.push(r.map(([a, b]) => [a - x / em / 2, b]));
  });
  return out;
}

// ---- the engine
type Body = any;   // a Manifold
const four = (m: M3, t: V3) => [m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, t[0], t[1], t[2], 1];
interface Own { body: Body | null; mesh: Mesh; hull?: Float32Array }   // body null: not closed, only its mesh
export function builder(o: Loads) {
  let W: any = null, starts: Promise<any> | null = null, letters: Letters | null = null; const raws = new Map<string, Raw>(), own = new Map<string, Own>(), cut = new Map<string, Mesh>();
  const engine = () => (starts ??= (async () => { const w = await o.module({ wasmBinary: await o.wasm() }); w.setup(); W = w; return w; })());
  const closed = (m: Mesh): Body | null => { const g = new W.Mesh({ numProp: 3, vertProperties: m.pos, triVerts: m.tri }); let b: Body = null; try { b = new W.Manifold(g.merge()); if (b.isEmpty() || b.status() !== 'NoError') { b.delete(); return null; } return b; } catch { try { b?.delete(); } catch { /* never was one */ } return null; } };
  const meshOf = (b: Body): Mesh => { const g = b.getMesh(); return { pos: g.numProp === 3 ? g.vertProperties : thinned(g), tri: g.triVerts }; }, thinned = (g: any) => { const n = g.vertProperties.length / g.numProp, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) p[i * 3 + j] = g.vertProperties[i * g.numProp + j]; return p; };
  const hullOf = (b: Body): Float32Array => { const h = b.hull(), p = meshOf(h).pos; h.delete(); return p; };
  // One part alone.
  function bodyOf(s: Solid): Own | null {
    const key = keyOf(s), had = own.get(key); if (had) { own.delete(key); own.set(key, had); return had; } let r: Own | null = null;
    const p = plain(s); if (p) { const b = closed(p); r = b && { body: b, mesh: p }; }
    else if (s.k === 'mesh') { const f = raws.get(s.mesh); if (f) { let min: V3 = [1 / 0, 1 / 0, 1 / 0], max: V3 = [-1 / 0, -1 / 0, -1 / 0]; const q = f.mesh.pos; for (let i = 0; i < q.length; i++) { const j = i % 3; min[j] = Math.min(min[j]!, q[i]!); max[j] = Math.max(max[j]!, q[i]!); } const f3 = [s.w, s.d, s.h].map((v, j) => v / (max[j]! - min[j]! || 1) * (j === 0 && s.flip ? -1 : 1)), pos = q.map((v, i) => (v - (min[i % 3]! + max[i % 3]!) / 2) * f3[i % 3]!), tri = s.flip ? f.mesh.tri.map((_, i, l) => l[i - i % 3 + 2 - i % 3]!) : f.mesh.tri, b = f.closed ? closed({ pos, tri }) : null; r = { body: b, mesh: { pos, tri }, hull: b ? hullOf(b) : loose(pos) }; } }
    else {
      const rings: [number, number][][] = s.k === 'text' ? outlines(s.text, letters!) : [s.pts.map(([x, y]) => [x - 0.5, y - 0.5])]; if (rings.length) {
        const c = s.k === 'text' ? W.CrossSection.nonZero(rings) : W.CrossSection.evenOdd(rings); if (!c.isEmpty()) {
          const q = c.bounds(), dx = q.max[0] - q.min[0], dy = q.max[1] - q.min[1], text = s.k === 'text', fy = text ? s.d / dy : s.d, fx = text ? (s.w ? s.w / dx : fy) : s.w, mx = text ? (q.min[0] + q.max[0]) / 2 : 0, my = text ? (q.min[1] + q.max[1]) / 2 : 0;
          const e = c.extrude(1), b = e.transform(four([fx * (s.flip ? -1 : 1), 0, 0, 0, fy, 0, 0, 0, s.h], [-mx * fx * (s.flip ? -1 : 1), -my * fy, -s.h / 2])); e.delete(); if (!b.isEmpty()) r = { body: b, mesh: meshOf(b), hull: hullOf(b) };
        } c.delete();
      }
    }
    if (r) { own.set(key, r); if (own.size > KEPT) { const [k, v] = own.entries().next().value!; if (k !== key) { own.delete(k); v.body?.delete(); } } } return r;
  }
  const loose = (pos: Float32Array): Float32Array => { try { const l: V3[] = []; const step = Math.max(1, Math.floor(pos.length / 3 / 20000)); for (let i = 0; i < pos.length; i += 3 * step) l.push([pos[i]!, pos[i + 1]!, pos[i + 2]!]); const h = W.Manifold.hull(l), p = h.isEmpty() ? pos : meshOf(h).pos; h.delete(); return p; } catch { return pos; } };   // a body that is not closed, or is flat
  async function ready(l: readonly Solid[]): Promise<void> {
    await engine(); if (l.some((s) => s.k === 'text')) letters ??= await o.letters(); const want = new Set(l.filter((s) => s.k === 'mesh').map((s) => s.mesh)); for (const id of want) if (!raws.has(id)) { try { raws.set(id, await o.raw(id)); } catch { /* it is among the bad */ } } for (const id of raws.keys()) if (!want.has(id) && raws.size > 8) raws.delete(id);
  }

  // The holes that cut a part, each as a body and its place as the part sees it. What cuts from a group is that group as a whole: all that is in it, less its own holes.
  interface Cutter { key: string; body(): Body | null }   // body: one the caller deletes
  const seenFrom = (s: Solid, m: M3, t: V3) => { const A = matOf(s.turn), rel = [0, 1, 2].flatMap((j) => { const c: V3 = [A[j]!, A[3 + j]!, A[6 + j]!]; return [m[0] * c[0] + m[3] * c[1] + m[6] * c[2], m[1] * c[0] + m[4] * c[1] + m[7] * c[2], m[2] * c[0] + m[5] * c[1] + m[8] * c[2]]; }), p = back(m, [s.x - t[0], s.y - t[1], s.z - t[2]]); return [...rel.slice(0, 3), 0, ...rel.slice(3, 6), 0, ...rel.slice(6, 9), 0, ...p, 1]; };   // column by column
  function work(l: readonly Solid[]) {
    const all = [...l].sort(order), T = treeOf(all), holesIn = (g: string) => T.kids(g).filter((q) => q.hole && T.seen(q));
    const over = (s: Solid): Solid[] => { const out: Solid[] = []; for (let g = T.up(s.id); g; g = T.up(g)) out.push(...holesIn(g)); return out; };
    // from stop on upwards nobody cuts: a group that is a hole is cut by its own holes only.
    const under = (s: Solid, stop: string): Solid[] => { const out: Solid[] = []; for (let g = T.up(s.id); g && g !== stop; g = T.up(g)) out.push(...holesIn(g)); return out; };
    const cutter = (h: Solid, m: M3, t: V3): Cutter[] => (h.k === 'group' ? T.leaves(h.id).filter((q) => T.seen(q) && !inHole(q, h.id)) : [h]).map((q) => { const mat = seenFrom(q, m, t), own_ = h.k === 'group' ? under(q, T.up(h.id)).filter((x) => x.id !== h.id) : []; const key = `${keyOf(q)}@${mat.map(round5).join(',')}${own_.length ? `[${own_.flatMap((x) => cutter(x, matOf(q.turn), [q.x, q.y, q.z])).map((x) => x.key).join(';')}]` : ''}`; return { key, body: () => { const b = own_.length ? solid(q, own_).body : bodyOf(q)?.body; if (!b) return null; const r = b.transform(mat); if (own_.length) b.delete(); return r; } }; });
    const inHole = (q: Solid, stop: string): boolean => { for (let x: Solid | undefined = q; x && x.id !== stop; x = T.find(T.up(x.id))) if (x.hole) return true; return false; };
    // A part less those holes, in its own place. body: one the caller deletes, or null when it is open.
    function solid(s: Solid, holes: Solid[]): { body: Body | null } {
      const b = bodyOf(s)?.body; if (!b) return { body: null }; const c = holes.flatMap((h) => cutter(h, matOf(s.turn), [s.x, s.y, s.z])).map((x) => x.body()).filter(Boolean); const r = c.length ? W.Manifold.difference([b, ...c]) : b.translate(0, 0, 0); for (const x of c) x.delete(); return { body: r };
    }
    const keyWith = (s: Solid, holes: Solid[]) => `${keyOf(s)}${holes.length ? `-${holes.flatMap((h) => cutter(h, matOf(s.turn), [s.x, s.y, s.z])).map((x) => x.key).join(';')}` : ''}`;
    const parts = all.filter((s) => s.k !== 'group' && T.seen(s) && !inHole(s, '')), ghosts = all.filter((s) => s.k !== 'group' && T.seen(s) && inHole(s, ''));
    return { T, parts, ghosts, over, solid, keyWith };
  }
  // The bodies of the parts, and of the holes themselves, uncut.
  async function build(l: readonly Solid[], has: (key: string) => boolean): Promise<Built & { fresh: [string, Drawn][] }> {
    await ready(l); const { parts, ghosts, over, solid, keyWith } = work(l), out: Piece[] = [], bad: string[] = [], hulls: Record<string, Float32Array> = {}, fresh = new Map<string, Drawn>();
    for (const [s, ghost] of [...parts.map((s) => [s, false] as const), ...ghosts.map((s) => [s, true] as const)]) {
      const b = bodyOf(s); if (!b) { bad.push(s.id); continue; } if (b.hull) hulls[keyOf(s)] = b.hull; const holes = ghost || !b.body ? [] : over(s), key = keyWith(s, holes); let m = holes.length ? cut.get(key) : b.mesh;
      if (!m) { const r = solid(s, holes).body; m = r ? meshOf(r) : { pos: new Float32Array(), tri: new Uint32Array() }; r?.delete(); cut.set(key, m); if (cut.size > KEPT) cut.delete(cut.keys().next().value!); } if (!m.tri.length) { bad.push(s.id); continue; }
      if (!has(key) && !fresh.has(key)) fresh.set(key, drawn(m)); out.push({ id: s.id, key, open: !b.body });
    }
    return { pieces: out, hulls, bad, fresh: [...fresh] };
  }
  // All of it as one body, for its measures and for a file to print: bodies that run into one another are one there.
  async function whole(l: readonly Solid[]): Promise<{ sum: Sum | null; mesh: Mesh }> {
    await ready(l); const { parts, over, solid } = work(l), bodies: Body[] = [], open: Mesh[] = [];
    for (const s of parts) { const b = bodyOf(s); if (!b) continue; const m = matOf(s.turn), t: V3 = [s.x, s.y, s.z]; if (b.body) { const r = solid(s, over(s)).body, p = r.transform(four(m, t)); r.delete(); if (p.isEmpty()) p.delete(); else bodies.push(p); } else { const q = b.mesh.pos, pos = new Float32Array(q.length); for (let i = 0; i < q.length; i += 3) { pos[i] = m[0] * q[i]! + m[1] * q[i + 1]! + m[2] * q[i + 2]! + t[0]; pos[i + 1] = m[3] * q[i]! + m[4] * q[i + 1]! + m[5] * q[i + 2]! + t[1]; pos[i + 2] = m[6] * q[i]! + m[7] * q[i + 1]! + m[8] * q[i + 2]! + t[2]; } open.push({ pos, tri: b.mesh.tri }); } }
    const one = bodies.length ? W.Manifold.union(bodies) : null, m = one ? meshOf(one) : { pos: new Float32Array(), tri: new Uint32Array() }, each = one ? one.decompose() : [], boxes = [...each.map((x: Body) => x.boundingBox()), ...open.map((x) => boxed(x.pos))] as { min: V3; max: V3 }[], volume = one ? one.volume() : 0; for (const x of [...bodies, one, ...each]) x?.delete();
    const mesh = open.reduce<Mesh>((a, b) => { const n = a.pos.length / 3, pos = new Float32Array(a.pos.length + b.pos.length), tri = new Uint32Array(a.tri.length + b.tri.length); pos.set(a.pos); pos.set(b.pos, a.pos.length); tri.set(a.tri); tri.set(b.tri.map((i) => i + n), a.tri.length); return { pos, tri }; }, m);
    if (!boxes.length) return { sum: null, mesh }; const min = [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i]!))) as V3, max = [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i]!))) as V3;
    return { mesh, sum: { min, max, closed: !open.length, bodies: boxes.length, floats: boxes.filter((b) => b.min[2] > min[2] + 0.01).length, volume } };
  }
  // Each part as it stands in the world, with its colour.
  async function each(l: readonly Solid[]): Promise<{ s: Solid; mesh: Mesh }[]> { await ready(l); const { parts, over, solid } = work(l), out: { s: Solid; mesh: Mesh }[] = []; for (const s of parts) { const b = bodyOf(s); if (!b) continue; if (!b.body) { out.push({ s, mesh: b.mesh }); continue; } const r = solid(s, over(s)).body, m = meshOf(r); r.delete(); if (m.tri.length) out.push({ s, mesh: m }); } return out; }
  // Is a mesh a body? Points that lie on one another are one first.
  async function check(m: Mesh): Promise<boolean> { await engine(); const b = closed(m); b?.delete(); return !!b; }
  return { build, whole, each, check, start: engine };
}
const boxed = (pos: Float32Array): { min: V3; max: V3 } => { const min: V3 = [1 / 0, 1 / 0, 1 / 0], max: V3 = [-1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < pos.length; i++) { const j = i % 3; if (pos[i]! < min[j]!) min[j] = pos[i]!; if (pos[i]! > max[j]!) max[j] = pos[i]!; } return { min, max }; };

// ---- to be drawn: a round side looks round, an edge stays sharp, and gets a line
const SHARP = Math.cos(32 * Math.PI / 180);
export function drawn({ pos, tri }: Mesh): Drawn {
  const n = tri.length / 3, v = pos.length / 3, at = new Uint32Array(v + 1), face = new Float32Array(n * 3), wide = new Float32Array(n), id = welded(pos);
  for (let t = 0; t < n; t++) { const a = tri[t * 3]! * 3, b = tri[t * 3 + 1]! * 3, c = tri[t * 3 + 2]! * 3, ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); wide[t] = l; const f = l || 1; face[t * 3] = x / f; face[t * 3 + 1] = y / f; face[t * 3 + 2] = z / f; for (let j = 0; j < 3; j++) at[id[tri[t * 3 + j]!]! + 1]!++; }
  for (let i = 0; i < v; i++) at[i + 1]! += at[i]!; const fill = at.slice(), of = new Uint32Array(n * 3); for (let i = 0; i < n * 3; i++) of[fill[id[tri[i]!]!]!++] = Math.floor(i / 3);
  const P = new Float32Array(n * 9), N = new Float32Array(n * 9), E: number[] = [], cos = (a: number, b: number) => face[a * 3]! * face[b * 3]! + face[a * 3 + 1]! * face[b * 3 + 1]! + face[a * 3 + 2]! * face[b * 3 + 2]!;
  for (let t = 0; t < n; t++) for (let j = 0; j < 3; j++) {
    const p = tri[t * 3 + j]!, q = id[p]!, o = (t * 3 + j) * 3; let x = 0, y = 0, z = 0; for (let i = at[q]!; i < at[q + 1]!; i++) { const u = of[i]!; if (cos(t, u) > SHARP) { x += face[u * 3]! * wide[u]!; y += face[u * 3 + 1]! * wide[u]!; z += face[u * 3 + 2]! * wide[u]!; } } const l = Math.hypot(x, y, z) || 1; for (let i = 0; i < 3; i++) P[o + i] = pos[p * 3 + i]!; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l;
    const p2 = tri[t * 3 + (j + 1) % 3]!, r = id[p2]!; if (q > r || !wide[t]) continue; let other = -1; for (let i = at[q]!; i < at[q + 1]!; i++) { const u = of[i]!; if (u !== t && (id[tri[u * 3]!] === r || id[tri[u * 3 + 1]!] === r || id[tri[u * 3 + 2]!] === r)) { other = u; break; } } if (other < 0 || (wide[other]! > 0 && cos(t, other) < SHARP)) E.push(pos[p * 3]!, pos[p * 3 + 1]!, pos[p * 3 + 2]!, pos[p2 * 3]!, pos[p2 * 3 + 1]!, pos[p2 * 3 + 2]!);
  }
  return { pos: P, nor: N, edge: new Float32Array(E) };
}
// Points at one place are one point: of each, the first that stood there.
export function welded(pos: Float32Array): Uint32Array { const n = pos.length / 3, id = new Uint32Array(n); let size = 1; while (size < n * 2) size *= 2; const slot = new Int32Array(size).fill(-1), bits = new Uint32Array(pos.buffer, pos.byteOffset, pos.length); for (let i = 0; i < n; i++) { const z = (j: number) => (pos[i * 3 + j] === 0 ? 0 : bits[i * 3 + j]!); let h = (Math.imul(z(0), 73856093) ^ Math.imul(z(1), 19349663) ^ Math.imul(z(2), 83492791)) >>> 0; h = (h ^ (h >>> 15)) & (size - 1); for (;;) { const j = slot[h]!; if (j < 0) { slot[h] = i; id[i] = i; break; } if (pos[j * 3] === pos[i * 3] && pos[j * 3 + 1] === pos[i * 3 + 1] && pos[j * 3 + 2] === pos[i * 3 + 2]) { id[i] = j; break; } h = (h + 1) & (size - 1); } } return id; }
