// A model: its parts, and what a change of it is. The desk (desk/models.ts), the window, the pane and the phone share this. How a part becomes a body, and how holes are cut, is solid-build.ts; the solid itself is never kept, it is worked out from the parts each time.
// Lengths are millimetres and z is up: x goes right, y goes back, the ground is at z 0. A part stands with its middle at x, y, z and is turned around it: first about x, then y, then z, as Manifold does it.
import { PIC } from './docs-core.ts';
import { listOf } from './list-core.ts';

export type V3 = [number, number, number];
export type M3 = [number, number, number, number, number, number, number, number, number];   // row by row
export type Kind = 'box' | 'cylinder' | 'cone' | 'ball' | 'ring' | 'wedge' | 'text' | 'outline' | 'mesh' | 'group';
export interface Solid {
  id: string; k: Kind; n: number; name: string;   // n: its place in the list
  in: string; hole: boolean; hide: boolean; color: string;   // in: the group it is in. A hole is cut out of all that is in its group, and out of the groups in there. What is hidden is not there: it is in no picture and no file, and cuts nothing
  x: number; y: number; z: number; w: number; d: number; h: number; turn: V3; flip: boolean;   // w along x, d along y, h along z, before it is turned; flip: the other way round along its own x. w of a text may be 0: as wide as its letters are
  round: number; top: number; wall: number;   // of a box how round its edges are; of a cone how wide it is at the top, as a share; of a ring how thick
  text: string; pts: [number, number][]; mesh: string;   // pts: an outline, as shares of w and d; mesh: a body from a file, kept by its bytes on the desk
}
export type Thin = Pick<Solid, 'id' | 'k'> & Partial<Solid>;
export type Patch = Partial<Solid>;
export type Part = { parts: Thin[] } | { set: [string, Patch | null][] };

export const MOST = 2000, FAR = 1e5, LEAST = 0.01, WORDS = 200, POINTS = 1000, ID = /^[A-Za-z0-9][\w.>-]{0,79}$/, COLOR = '#1967d2';
export const KINDS: Kind[] = ['box', 'cylinder', 'cone', 'ball', 'ring', 'wedge', 'text', 'outline', 'mesh', 'group'];
export const NAMES: Record<Kind, string> = { box: 'Box', cylinder: 'Cylinder', cone: 'Cone', ball: 'Ball', ring: 'Ring', wedge: 'Wedge', text: 'Text', outline: 'Outline', mesh: 'Body', group: 'Group' };
const USUAL: Omit<Solid, 'id' | 'k'> = { n: 0, name: '', in: '', hole: false, hide: false, color: COLOR, x: 0, y: 0, z: 0, w: 0, d: 0, h: 0, turn: [0, 0, 0], flip: false, round: 0, top: 0, wall: 0, text: '', pts: [], mesh: '' };
const LIST = listOf<Solid>('parts', 'n', USUAL), { KEYS } = LIST;
export const { full, thin, order, thinOf, between, patched, others } = LIST;
export const Models = LIST.List;
export type Models = InstanceType<typeof LIST.List>;

// ---- what comes from outside: a file, a chat, another window
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
export const num = (v: unknown, or = 0, least = -FAR, most = FAR): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(least, Math.round(v * 1000) / 1000)) || 0 : or);
export const angle = (v: unknown): number => { const a = num(v, 0, -1e6, 1e6) % 360, b = a > 180 ? a - 360 : a <= -180 ? a + 360 : a; return Math.round(b * 1000) / 1000 || 0; };
export const hue = (v: unknown, or = COLOR): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : or);
const words = (v: unknown, most: number): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\ufffe\uffff]/g, ' ').toWellFormed().slice(0, most) : '');
const size = (v: unknown): number => num(v, 10, LEAST), share = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(0, Math.min(1, v)) * 1e5) / 1e5 : 0);
const FIELD: { [K in keyof typeof USUAL]: (v: any, k: Kind) => Solid[K] } = {
  n: (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1e12, Math.min(1e12, v)) || 0 : 0), name: (v) => words(v, 80).replace(/\s+/g, ' ').trim(),
  in: (v) => (typeof v === 'string' && ID.test(v) ? v : ''), hole: (v) => v === true, hide: (v) => v === true, color: (v, k) => (k === 'group' ? COLOR : hue(v)),
  x: (v, k) => (k === 'group' ? 0 : num(v)), y: (v, k) => (k === 'group' ? 0 : num(v)), z: (v, k) => (k === 'group' ? 0 : num(v)),
  w: (v, k) => (k === 'group' || (k === 'text' && !(v > 0)) ? 0 : size(v)), d: (v, k) => (k === 'group' ? 0 : size(v)), h: (v, k) => (k === 'group' ? 0 : size(v)),
  turn: (v, k) => (k === 'group' ? [0, 0, 0] : [angle(v?.[0]), angle(v?.[1]), angle(v?.[2])]), flip: (v, k) => k !== 'group' && v === true,
  round: (v, k) => (k === 'box' ? num(v, 0, 0) : 0), top: (v, k) => (k === 'cone' ? share(v) : 0), wall: (v, k) => (k === 'ring' ? num(v, 0, 0) : 0),
  text: (v, k) => (k === 'text' ? words(v, WORDS) : ''), pts: (v, k) => (k === 'outline' ? arr(v).slice(0, POINTS).map((p): [number, number] => [share(p?.[0]), share(p?.[1])]) : []), mesh: (v, k) => (k === 'mesh' && typeof v === 'string' && PIC.test(v) ? v : ''),
};
export function cleanSolid(v: any): Solid | null {
  if (typeof v?.id !== 'string' || !ID.test(v.id) || !KINDS.includes(v.k)) return null;
  const s = { id: v.id, k: v.k, ...Object.fromEntries(KEYS.map((k) => [k, (FIELD[k] as (v: any, k: Kind) => unknown)(v[k] === undefined ? USUAL[k] : v[k], v.k)])) } as unknown as Solid;
  return (s.k === 'outline' && s.pts.length < 3) || (s.k === 'mesh' && !s.mesh) ? null : s;
}
export function cleanModel(v: unknown): Thin[] { const by = new Map<string, Thin>(); for (const x of arr(v)) { if (by.size >= MOST) break; const s = cleanSolid(x); if (s && !by.has(s.id)) by.set(s.id, thin(s)); } return [...by.values()].sort(order); }
export const solidsOf = (p: readonly unknown[]): Solid[] => thinOf(p).map(full);
export const clean = (x: unknown): Part[] => [{ parts: cleanModel(arr(x)[0]?.parts) }];
export const nameOf = (s: Solid): string => s.name || (s.k === 'text' && s.text.trim() ? s.text.trim().replace(/\s+/g, ' ').slice(0, 40) : NAMES[s.k]);
export const wordsOf = (p: readonly unknown[]): string => solidsOf(p).flatMap((s) => [s.name, s.text]).filter(Boolean).join('\n');

// ---- the groups. A group that is gone, or that is inside itself, holds nobody: what named it stands on its own, so that two hands can group and take away at once.
export interface Tree { kids(id: string): Solid[]; up(id: string): string; leaves(id: string): Solid[]; body(id: string): Solid[]; tops: Solid[]; find(id: string): Solid | undefined; seen(s: Solid): boolean }   // tops: what is in no group; leaves: the parts in it that are no groups, itself when it is none; body: of these, what is not cut away, by which a group is measured and stands (all of them when nothing else is in it); seen: neither it nor a group it is in is hidden
export function treeOf(l: readonly Solid[]): Tree {
  const by = new Map(l.map((s) => [s.id, s])), parent = new Map<string, string>(), kids = new Map<string, Solid[]>();
  for (const s of l) { let up = s.in; if (!up || by.get(up)?.k !== 'group') up = ''; const been = new Set([s.id]); for (let q = up; q; q = by.get(q)?.k === 'group' ? by.get(q)!.in : '') { if (been.has(q)) { up = ''; break; } been.add(q); } parent.set(s.id, up); const k = kids.get(up); if (k) k.push(s); else kids.set(up, [s]); }
  const of = (id: string) => kids.get(id) ?? [], leaves = (id: string): Solid[] => { const s = by.get(id); return !s ? [] : s.k === 'group' ? of(id).flatMap((q) => leaves(q.id)) : [s]; }, up = (id: string) => parent.get(id) ?? '';
  const stays = (id: string): Solid[] => { const s = by.get(id); return !s ? [] : s.k === 'group' ? of(id).filter((q) => !q.hole).flatMap((q) => stays(q.id)) : [s]; }, body = (id: string): Solid[] => { const l = stays(id); return l.length ? l : leaves(id); };
  return { kids: of, up, leaves, body, tops: of(''), find: (id) => by.get(id), seen: (s) => { for (let q: Solid | undefined = s; q; q = by.get(up(q.id))) if (q.hide) return false; return true; } };
}

// ---- turning
const D = Math.PI / 180;
export const NONE: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
// Quarter turns are exact: a box that lies on its side has whole measures.
const sc = (deg: number): [number, number] => { const q = ((deg % 360) + 360) % 360; return q === 0 ? [0, 1] : q === 90 ? [1, 0] : q === 180 ? [0, -1] : q === 270 ? [-1, 0] : [Math.sin(q * D), Math.cos(q * D)]; };
export const mul = (a: M3, b: M3): M3 => { const o = [] as unknown as M3; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3]! * b[j]! + a[i * 3 + 1]! * b[3 + j]! + a[i * 3 + 2]! * b[6 + j]!; return o; };
export const put = (m: M3, [x, y, z]: V3): V3 => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
export const back = (m: M3, [x, y, z]: V3): V3 => [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];   // the other way round
export function about(axis: 0 | 1 | 2, deg: number): M3 { const [s, c] = sc(deg); return axis === 0 ? [1, 0, 0, 0, c, -s, 0, s, c] : axis === 1 ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1]; }
export const matOf = ([a, b, c]: V3): M3 => mul(about(2, c), mul(about(1, b), about(0, a)));
export function turnOf(m: M3): V3 { const s = Math.max(-1, Math.min(1, -m[6])); return (Math.abs(s) > 0.9999999 ? [Math.atan2(-m[5], m[4]) / D, 90 * Math.sign(s), 0] : [Math.atan2(m[7], m[8]) / D, Math.asin(s) / D, Math.atan2(m[3], m[0]) / D]).map(angle) as V3; }

// How one looks at it: yaw 0 is from the front, 90 from the right, pitch 90 from above. r is to the right on the screen, u up, f into it.
export const eye = (yaw: number, pitch: number): { r: V3; u: V3; f: V3 } => { const [s, c] = sc(yaw), [p, q] = sc(pitch); return { r: [c, s, 0], u: [-s * p, c * p, q], f: [-s * q, c * q, -p] }; };
export const VIEWS: Record<string, { label: string; yaw: number; pitch: number }> = { front: { label: 'Front', yaw: 0, pitch: 0 }, side: { label: 'Side', yaw: 90, pitch: 0 }, above: { label: 'Above', yaw: 0, pitch: 90 }, free: { label: 'Free', yaw: 32, pitch: 28 } };
// How bright a side is that looks towards n: the light comes from over the left shoulder.
export const LIGHT: V3 = [-0.36, 0.56, -0.746], DIM = 0.5;   // to the right, up, into the screen

// ---- how big things are. hull: the outer points of a text or a body from a file, in its own measures; without them it is taken for as big as its box.
export interface Box { min: V3; max: V3 }
export type Hulls = (s: Solid) => ArrayLike<number> | undefined;
export const wallOf = (s: Solid): number => Math.min(s.wall || Math.min(s.w, s.d) / 5, Math.min(s.w, s.d) * 0.499), roundOf = (s: Solid): number => Math.min(s.round, s.w / 2, s.d / 2, s.h / 2);
export const wideOf = (s: Solid): number => s.w || s.d * 0.72 * Math.max(1, ...s.text.split('\n').map((l) => l.length)) / Math.max(1, s.text.split('\n').length);   // of a text whose letters are not measured yet
// How far a part reaches from its middle towards u, in its own directions.
function reach(s: Solid, [ux, uy, uz]: V3, hull?: ArrayLike<number>): number {
  const a = s.w / 2, b = s.d / 2, c = s.h / 2;
  switch (s.k) {
    case 'ball': return Math.hypot(a * ux, b * uy, c * uz);
    case 'cylinder': return Math.hypot(a * ux, b * uy) + c * Math.abs(uz);
    case 'cone': { const r = Math.hypot(a * ux, b * uy); return Math.max(r - c * uz, r * s.top + c * uz); }
    case 'ring': { const t = wallOf(s) / 2; let m = 0; for (let i = 0; i <= 32; i++) { const f = i * Math.PI / 32, q = t * Math.cos(f); m = Math.max(m, Math.hypot((a - t + q) * ux, (b - t + q) * uy) + c * Math.abs(uz) * Math.sin(f)); } return m; }
    case 'wedge': return Math.max(a * Math.abs(ux) - b * uy - c * uz, a * Math.abs(ux) + b * uy + c * Math.abs(uz));
    case 'outline': { let m = -Infinity; for (const [x, y] of s.pts) m = Math.max(m, (s.flip ? 0.5 - x : x - 0.5) * s.w * ux + (y - 0.5) * s.d * uy); return m + c * Math.abs(uz); }
    case 'box': { const r = roundOf(s); return (a - r) * Math.abs(ux) + (b - r) * Math.abs(uy) + (c - r) * Math.abs(uz) + r; }
    default: if (hull?.length) { let m = -Infinity; for (let i = 0; i < hull.length; i += 3) m = Math.max(m, (s.flip ? -hull[i]! : hull[i]!) * ux + hull[i + 1]! * uy + hull[i + 2]! * uz); return m; } return wideOf(s) / 2 * Math.abs(ux) + b * Math.abs(uy) + c * Math.abs(uz);
  }
}
export function boxOf(s: Solid, hulls?: Hulls): Box {
  const m = matOf(s.turn), hull = hulls?.(s), c: V3 = [s.x, s.y, s.z], min: V3 = [0, 0, 0], max: V3 = [0, 0, 0]; for (const i of [0, 1, 2] as const) { const u: V3 = [m[i * 3]!, m[i * 3 + 1]!, m[i * 3 + 2]!]; max[i] = c[i] + reach(s, u, hull); min[i] = c[i] - reach(s, [-u[0], -u[1], -u[2]], hull); } return { min, max };
}
export const joined = (l: Iterable<Box>): Box | null => { let r: Box | null = null; for (const b of l) r = r ? { min: r.min.map((v, i) => Math.min(v, b.min[i]!)) as V3, max: r.max.map((v, i) => Math.max(v, b.max[i]!)) as V3 } : b; return r; };
export const around = (l: Iterable<Solid>, hulls?: Hulls): Box | null => joined([...l].map((s) => boxOf(s, hulls)));
export const sizeOf = (b: Box): V3 => [0, 1, 2].map((i) => Math.round((b.max[i]! - b.min[i]!) * 100) / 100) as V3, midOf = (b: Box): V3 => [0, 1, 2].map((i) => (b.max[i]! + b.min[i]!) / 2) as V3;
export const mm = (n: number): string => String(Math.round(n * 100) / 100 || 0), measures = (b: Box): string => `${sizeOf(b).map(mm).join(' \u00d7 ')} mm`;

// ---- parts that go another way, all of them together around one point
export const shifted = (s: Solid, [x, y, z]: V3): Patch => ({ x: num(s.x + x), y: num(s.y + y), z: num(s.z + z) });
export const spun = (s: Solid, m: M3, c: V3): Patch => { const p = put(m, [s.x - c[0], s.y - c[1], s.z - c[2]]); return { x: num(c[0] + p[0]), y: num(c[1] + p[1]), z: num(c[2] + p[2]), turn: turnOf(mul(m, matOf(s.turn))) }; };
export const scaled = (s: Solid, f: number, c: V3): Patch => ({ x: num(c[0] + (s.x - c[0]) * f), y: num(c[1] + (s.y - c[1]) * f), z: num(c[2] + (s.z - c[2]) * f), ...(s.w ? { w: size(s.w * f) } : {}), d: size(s.d * f), h: size(s.h * f), ...(s.round ? { round: num(s.round * f) } : {}), ...(s.wall ? { wall: num(s.wall * f) } : {}) });
// Seen in a mirror across the plane through c: each part turns the other way, and is itself the other way round.
export const mirrored = (s: Solid, axis: 0 | 1 | 2, c: V3): Patch => {
  const S: M3 = axis === 0 ? [-1, 0, 0, 0, 1, 0, 0, 0, 1] : axis === 1 ? [1, 0, 0, 0, -1, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, -1], p: V3 = [s.x, s.y, s.z]; p[axis] = 2 * c[axis] - p[axis];
  return { x: num(p[0]), y: num(p[1]), z: num(p[2]), turn: turnOf(mul(S, mul(matOf(s.turn), [-1, 0, 0, 0, 1, 0, 0, 0, 1]))), flip: !s.flip };   // S R X is a turn again, and X is the flip
};
export const newId = (): string => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
export const lastOf = (l: Iterable<Solid>): number => { let n = 0; for (const s of l) n = Math.max(n, s.n); return Math.floor(n) + 1; };
