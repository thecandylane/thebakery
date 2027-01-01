// Glow forest, the places as those who live there know them: the three ways through the wood, the house in the tree, waters, boughs and caps. Pixels of the world.
import { clamp } from '../core.ts';
import type { Level, Link } from '../realm.ts';
import { BURROWS, brook, deck, lane, lay, pad, seatsOn, stream } from './forest-paint.ts';

export const at = (w: any) => lay(Math.ceil(w.H / 3));
const G = 3, X = (c: number) => c * G;
// 0 the way along the back, where the deer go: between the brook and the stream, and over the clearing; 1 the road; 2 the way in front. Water cuts the first and the last into pieces.
const WAYS: [string, string, number, number, 0 | 1 | 2][] = [['ground', 'road', 0, 1600, 1], ['back2', 'back', 274, 640, 0], ['back3', 'back', 676, 1066, 0], ['front1', 'moss', 0, 200, 2], ['front2', 'moss', 246, 544, 2], ['front3', 'moss', 732, 1600, 2]];
export function levels(w: any): Level[] {
  void w; return [...WAYS.map(([id, kind, a, b, n]) => ({ id, kind, a: X(a), b: X(b), y: (q: any, x: number) => (n === 1 ? deck(at(q), clamp(x / G, 0, 1600)) + 1 : lane(at(q), x / G, n) + 1) * G })),
    { id: 'house', kind: 'floor', a: X(755), b: X(835), y: (q: any) => at(q).house[1] * G }, { id: 'yard', kind: 'yard', a: X(1088), b: X(1308), y: (q: any) => (Math.round(at(q).h * 0.8) + 2) * G }, { id: 'pier', kind: 'pier', a: X(1371), b: X(1398), y: (q: any) => (at(q).at.pier![1] + 8) * G }];
}
let known: { [id: string]: Level } | null = null;
export const level = (id: string): Level => (known ??= Object.fromEntries(levels(null).map((l) => [l.id, l])))[id] ?? known.ground!;
export const span = (id: string): [number, number] => [level(id).a, level(id).b];
const LADDER = X(763.5);   // up to the house in the tree
export const links: Link[] = [
  { from: 'ground', to: 'house', x: LADDER, x2: LADDER, how: 'ladder' }, { from: 'ground', to: 'pier', x: X(1368), x2: X(1374), how: 'stairs' as const },
  ...[1096, 1150, 1236, 1300].map((x) => ({ from: 'ground', to: 'yard', x: X(x), x2: X(x + 6), how: 'stairs' as const })),
  ...([['front1', 150], ['front2', 330], ['front2', 470], ['front3', 860], ['front3', 1090], ['front3', 1210], ['front3', 1330]] as [string, number][]).map(([id, x]) => ({ from: 'ground', to: id, x: X(x), x2: X(x + 5), how: 'stairs' as const })),
];
// ---- water
export const inPond = (w: any, u: number, v: number): [number, number] => { const o = at(w).pond; return [X(o.x + u * o.rx * 0.84), X(o.y + v * o.ry * 0.72)]; };   // u and v from -1 to 1
export const inStream = (w: any, v: number, u: number): [number, number] => { const l = at(w), y = l.hz + 26 + v * (l.h - l.hz - 32), [m, e] = stream(l, y); return [X(m + u * e * 0.8), X(y)]; };   // v: from the bridge to the foot of the picture
export const inBrook = (w: any, v: number, u: number): [number, number] => { const l = at(w), y = l.hz + 8 + v * (l.h - l.hz - 12), [m, e] = brook(l, y); return [X(m + u * e * 0.7), X(y)]; };

// Where the vessels of the machines lie: four places on the stream before the bridge, four on the front half of the pond. Each has the nearest one that is free and keeps it; one that nobody asks for is soon free again.
// ponytail: eight places; a ninth machine is laid beside the nearest (world-view.ts), and may touch the bank.
export function berthAt(w: any, x: number): [number, number] {
  const l = at(w), y = Math.round(l.hz + (l.h - l.hz) * 0.79), [m] = stream(l, y), all = [...[-56, -19, 19, 56].map((d) => [m + d, y]), ...[1380, 1416, 1484, 1516].map((q) => [q, l.pond.y + l.pond.ry / 2])].map(([a, b]) => [X(a!), X(Math.round(b!))] as [number, number]), kept: { x: number; t: number }[] = (w.berths ??= []);
  const near = (l: number[]): number => l.reduce((p, q) => (Math.abs(all[q]![0] - x) < Math.abs(all[p]![0] - x) ? q : p)), is = all.map((_, i) => i), free = is.filter((i) => !kept[i] || w.t - kept[i]!.t > 5), had = is.find((i) => kept[i]?.x === x);
  const i = had ?? near(free.length ? free : is); if (had !== undefined || free.length) kept[i] = { x, t: w.t }; return all[i]!;
}

// ---- where one lands or sits
export interface Spot { id: string; tag: string; x: number; y: number }   // y: where the feet are
const SEEN = new Set([0, 3, 7, 8, 11, 12, 14, 15, 16]);   // the boughs that stand out against the light; on the others a bird would seem to sit on nothing
const spots = new Map<number, Spot[]>();
export function spotsOf(w: any): Spot[] {
  const h = Math.ceil(w.H / 3), old = spots.get(h); if (old) return old; const l = lay(h), out: Spot[] = [], S = (id: string, tag: string, x: number, y: number) => out.push({ id, tag, x: X(x), y: Math.round(y) * G });
  for (const [x, y, i] of seatsOn(h)) if (SEEN.has(i)) S(`bough${i} ${x}`, 'bough', x, y);
  l.caps.forEach((c, i) => { if (c.z > 4 && c.w > 24) S(`cap${i}`, 'cap', c.x, c.y - Math.round(c.w * 0.4) + 1); });
  const [hx, hy] = l.house; S('houseroof', 'roof', hx - 20, hy - 33); S('houseroof2', 'roof', hx + 24, hy - 31); S('rail', 'roof', hx + 36, hy - 7); S('mill', 'roof', l.at.mill![0] + 13, l.at.mill![1] - 45); S('stone', 'stone', l.at.stone![0], l.at.stone![1] - 25); S('stall1', 'roof', l.at.stall1![0], l.at.stall1![1] - 21); S('stall2', 'roof', l.at.stall2![0], l.at.stall2![1] - 21); S('pole', 'pole', 1204, h * 0.5);
  for (const [id, x] of [['ground', 480], ['ground', 540], ['ground', 900], ['ground', 1052], ['front2', 420], ['front3', 940], ['front3', 1150], ['ground', 350], ['front1', 120], ['front3', 1290], ['ground', 1580]] as [string, number][]) S(`${id} ${x}`, 'moss', x, level(id).y(w, X(x)) / G);
  for (const [u, v] of [[0.85, -0.75], [-0.1, -1.15]] as [number, number][]) { const [x, y] = inPond(w, u, v); S(`shallow ${u}`, 'shallow', x / G, y / G); }   // near the far bank, where a heron can stand
  spots.set(h, out); if (spots.size > 6) spots.delete(spots.keys().next().value!); return out;
}
// the caps in front of the far ones, and of those the wide ones, where something can walk; looked up once for each height of the window
const chosen = new WeakMap<object, { near: any[]; wide: any[] }>();
const capsOf = (w: any): { near: any[]; wide: any[] } => { const l = at(w), old = chosen.get(l); if (old) return old; const near = l.caps.filter((c) => c.z > 4), all = { near, wide: near.filter((c) => c.w > 24) }; chosen.set(l, all); return all; };
// what shines and draws moths and butterflies: the caps
export const flower = (w: any, i: number): [number, number] => { const l = capsOf(w).near, c = l[i % l.length]!; return [X(c.x + ((i * 7) % 5 - 2) * c.w * 0.12), X(c.y - c.w * 0.36)]; };
export const lampsOf = (w: any): [number, number][] => { const l = at(w); return [[X(1100 + 4), X(lane(l, 1100, 1) - 11)], [X(1226 + 4), X(lane(l, 1226, 1) - 11)], [X(586), X(lane(l, 582, 1) - 12)], [X(702), X(lane(l, 698, 1) - 12)], [X(1401), X(l.at.pier![1] - 2)], [X(l.house[0] + 33), X(l.house[1] - 15)], [X(818), X(l.at.bakery![1] - 11)], [X(313), X(l.at.mill![1] - 19)]]; };
// Where guests go out of sight: behind a great trunk on the way along the back, through a small door at the foot of a tree, under a fallen leaf, and the ants in their hill
export const TREES = [X(443), X(712), X(796)], DOORS = BURROWS.map(X), LEAVES = [X(96), X(1176)], HILL = X(1052);
// Trunks one can run up: the foot, and the hole where the way ends, as it is painted. The faces of the trunks where a woodpecker clings: x, height, and which way the wood is.
const TRUNKS: [number, number, number][] = [[554, 561, 0.34], [712, 709, 0.32], [206, 200, 0.36], [1072, 1078, 0.38], [1330, 1328, 0.36], [1494, 1491, 0.4]];
export const trunksOf = (w: any): { x: number; hx: number; up: number }[] => TRUNKS.map(([x, hx, hy]) => ({ x: X(x), hx: X(hx), up: level('ground').y(w, X(x)) - Math.round(at(w).h * hy) * G }));
export const FACES: [number, number, 1 | -1][] = [[456, 0.45, -1], [421, 0.4, 1], [717, 0.44, -1], [214, 0.45, -1], [1095, 0.44, -1], [1307, 0.47, 1], [1502, 0.46, -1], [857, 0.4, 1]];
// Two small webs, each in the corner between a trunk and the bough to its right: the corner, and how far they reach, in cells
export const WEBS: [number, number, number][] = [[213, 0.296, 14], [1346, 0.32, 13]];
export const webAt = (w: any, i: number): [number, number, number] => { const [x, y, r] = WEBS[i % WEBS.length]!; return [X(x), Math.round(at(w).h * y) * G, X(r)]; };
// the round top of a cap: u from -1 to 1. capNear: those a walker may have, the nearest first; the first and the thirteenth are the caterpillars'
export const capTop = (w: any, i: number, u: number): [number, number] => { const l = capsOf(w).wide, c = l[i % l.length]!; return [X(c.x + u * c.w * 0.46), X(c.y - c.w * 0.4 * Math.max(0, 1 - (u * 0.92) ** 2) ** 0.55)]; };
export const capNear = (w: any, x: number): number[] => capsOf(w).wide.map((_, i) => i).filter((i) => i !== 0 && i !== 12).sort((p, q) => Math.abs(capTop(w, p, 0)[0] - x) - Math.abs(capTop(w, q, 0)[0] - x));
// Where a frog sits: on painted leaves of the lilies, and on both banks of the pond
const sites = new Map<number, [number, number, boolean][]>();
export function sitesOf(w: any): [number, number, boolean][] {   // x, y, whether it is a leaf
  const h = Math.ceil(w.H / 3), old = sites.get(h); if (old) return old; const out: [number, number, boolean][] = [14, 8, 9, 3, 1].map((k) => { const [x, y] = pad(at(w), k); return [X(x), X(y), true]; });
  for (const x of [1338, 1548]) out.push([X(x), level('ground').y(w, X(x)), false]); sites.set(h, out); if (sites.size > 6) sites.delete(sites.keys().next().value!); return out;
}
