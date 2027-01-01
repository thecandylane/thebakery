// Sky islands, the places as those who live there know them: what one can stand on, the ways between, and where a bird likes to sit. Pixels of the world.
import type { Level, Link } from '../realm.ts';
import { CABLE, footY } from './islands-folk.ts';
import { BURROWS, MOUSEHOLE, lay, paintNear, topOf, type Lay } from './islands-paint.ts';

const at = (w: any) => lay(Math.ceil(w.H / 3));
const ISLES: [string, string][] = [['lone', 'meadow'], ['perch', 'rock'], ['rock1', 'rock'], ['rock2', 'rock'], ['rock3', 'rock'], ['rock4', 'rock'], ['fold', 'fold'], ['dock', 'dock'], ['small', 'small'], ['pasture', 'pasture'], ['light', 'light']];
const spanOf: Record<string, [number, number]> = { lone: [27, 173], perch: [188, 214], rock1: [206, 246], rock2: [262, 296], rock3: [308, 344], rock4: [353, 393], fold: [401, 463], dock: [486, 584], small: [546, 590], pasture: [1012, 1112], light: [1559, 1595] };
// Ridges: name of the house, from and to, how high over its foot: the row of the painted ridge. All in cells.
const ROOFS: [string, string, number, number, number][] = [['bakeroof', 'bake', 783, 794, 38], ['houseroof', 'house', 911, 920, 31], ['house2roof', 'house2', 944, 952, 27], ['barnroof', 'barn', 1090, 1101, 35], ['cottageroof', 'cottage', 1494, 1503, 30], ['postroof', 'post', 530, 538, 23], ['dairyroof', 'dairy', 1088, 1095, 24], ['shedroof', 'shed', 410, 418, 24], ['awning', 'stall', 826, 841, 19]];
// A roof goes down on both sides of its ridge: how far a bird may sit from the middle of it, and how steep it is there. The barn, the awning and the small huts keep them on the ridge.
const SLOPE: Record<string, [number, number]> = { bakeroof: [58, 1.1], houseroof: [48, 1.05], house2roof: [38, 1.05], cottageroof: [44, 1.05] };
export const roofAt = (w: any, id: string, u: number): [number, number] => { const l = level(id), mid = (l.a + l.b) / 2, half = (l.b - l.a) / 2, [wide, k] = SLOPE[id] ?? [half, 0], dx = u * wide; return [mid + dx, l.y(w, mid) + Math.max(0, Math.abs(dx) - half) * k]; };   // u from -1 to 1
export const LONG = 4800, GROUND: [number, number] = [638 * 3, 1539 * 3];
export function levels(w: any): Level[] {
  const top = (id: string) => (q: any, x: number) => { const l = at(q); return id === 'dock' && x > 552 * 3 ? l.at.jetty![1] * 3 : id === 'small' && x > 585 * 3 ? l.at.stool![1] * 3 - 3 : (topOf(l.isle[id]!, x / 3) + 2) * 3; };
  void w;
  return [{ id: 'ground', kind: 'ground', a: 0, b: LONG, y: (q, x) => footY(at(q), x / 3) * 3 }, ...ISLES.map(([id, kind]) => ({ id, kind, a: spanOf[id]![0] * 3, b: spanOf[id]![1] * 3, y: top(id) })),
    ...ROOFS.map(([id, of, a, b, up]) => ({ id, kind: 'roof', a: a * 3, b: b * 3, y: (q: any) => (at(q).at[of]![1] - up) * 3 }))];
}
let known: { [id: string]: Level } | null = null;
export const level = (id: string): Level => (known ??= Object.fromEntries(levels(null).map((l) => [l.id, l])))[id] ?? known.ground!;
export const span = (id: string): [number, number] => (id === 'ground' ? GROUND : [level(id).a, level(id).b]);
const YARDS: [number, number][] = [[638, 672], [711, 857], [897, 1123], [1179, 1293], [1315, 1405], [1421, 1539]];   // the islands of the walk, without the bridges between them
export const yard = (id: string, x: number): [number, number] => { if (id !== 'ground') return span(id); const c = x / 3, y = YARDS.reduce((p, q) => (Math.abs((q[0] + q[1]) / 2 - c) - (q[1] - q[0]) / 2 < Math.abs((p[0] + p[1]) / 2 - c) - (p[1] - p[0]) / 2 ? q : p)); return [y[0] * 3, y[1] * 3]; };
const J = (from: string, x: number, to: string, x2: number): Link => ({ from, to, x: x * 3, x2: x2 * 3, how: 'jump' });
export const links: Link[] = [   // no way leads to the oak, to the kite flyer and to the light: who lives there stays there
  J('rock1', 244, 'rock2', 264), J('rock2', 294, 'rock3', 311), J('rock3', 342, 'rock4', 356),   // the goats keep to these four
  J('rock4', 391, 'fold', 403),   // only for a kid on its way to the shed
  { from: 'ground', to: 'pasture', x: 1030.5 * 3, x2: 1030.5 * 3, how: 'ladder' }, { from: 'dock', to: 'ground', x: CABLE[0] * 3, x2: CABLE[1] * 3, how: 'lift' }, { from: 'fold', to: 'dock', x: 461 * 3, x2: 489 * 3, how: 'lift' },
];
// What stands over x: the highest of the islands there, the pasture over the wheat left out; far below the screen where there is none.
let lies: { h: number; y: number[] } = { h: 0, y: [] };
export function under(w: any, x: number): number {
  if (lies.h !== w.H) { const all = levels(w).filter((l) => l.kind !== 'roof' && l.id !== 'pasture'); lies = { h: w.H, y: Array.from({ length: 201 }, (_, i) => all.reduce((y, l) => (i * 24 >= l.a && i * 24 <= l.b ? Math.min(y, l.y(w, i * 24)) : y), 1e9)) }; }
  return lies.y[Math.max(0, Math.min(200, Math.round(x / 24)))]!;
}
// ---- where one lands: a bough, a nest, a stone, the grass. x in pixels, y: where the feet are, for each height of screen
export interface Spot { id: string; tag: string; x: number; on?: string; y(w: any): number }   // on: the level it is part of, where one may walk about
const S = (id: string, tag: string, x: number, y: (l: Lay) => number): Spot => ({ id, tag, x: Math.round(x * 3), y: (w) => Math.round(y(at(w))) * 3 }), T = (l: Lay, id: string, x: number): number => topOf(l.isle[id]!, x) + 2;
export const onGround = (on: string, x: number, tag = 'ground'): Spot => ({ id: tag, tag, x, on, y: (w) => level(on).y(w, x) });
export const onRoof = (id: string, u: number): Spot => ({ id, tag: 'roof', x: roofAt({ H: 900 }, id, u)[0], y: (w) => roofAt(w, id, u)[1] });
const tall = (l: Lay): number => Math.round(74 * l.k), root = (l: Lay): number => T(l, 'lone', 84) + 2, limb = (ex: number, ey: number): [number, (l: Lay) => number] => [85 + ex * 0.45, (l) => root(l) - tall(l) * 0.55 + tall(l) * (ey - 0.45) * 0.45 ** 0.7 - Math.sin(0.45 * Math.PI) * 5];   // two bare boughs of the oak, as oak() in islands-paint.ts draws them
export const SPOTS: Spot[] = [
  S('bough', 'bough', ...limb(-40, 0.34)), S('bough2', 'bough', ...limb(47, 0.42)), S('hole', 'hole', 88, (l) => root(l) - 7), S('nest', 'nest', 92, (l) => root(l) - tall(l) * 1.13 + 1),
  S('nest2', 'eyrie', 328, (l) => T(l, 'rock3', 328) - 17), S('stones', 'stone', 44, (l) => T(l, 'lone', 48) - 21), S('cairn', 'stone', 226, (l) => T(l, 'rock1', 226) - 12), S('perch', 'den', 201, (l) => T(l, 'perch', 201)),
  ...[34, 62, 104].map((x) => onGround('lone', x * 3, 'grass')), ...[1056, 1070].map((x) => onGround('pasture', x * 3, 'far')), ...[1454, 1494].map((x) => onGround('ground', x * 3, 'far')),
];
// what only the guests use (islands-guests.ts): ridges and caps of the houses, and the crowns of the trees. up: how many rows over the foot
const top = (id: string, tag: string, isle: string, x: number, up: number): Spot => S(id, tag, x, (l) => T(l, isle, x) - up);
SPOTS.push(...['postroof', 'dairyroof', 'shedroof', 'cottageroof'].map((id) => ({ ...onRoof(id, 0), tag: 'ridge' })), top('millcap', 'ridge', 'main', 746, 43), top('wellroof', 'ridge', 'field', 994, 17), top('lightcap', 'ridge', 'light', 1577, 46),
  ...([['orchard', 1192, 20], ['orchard', 1214, 21], ['orchard', 1236, 20], ['orchard', 1258, 21], ['orchard', 1280, 20], ['main', 818, 26], ['main', 846, 17], ['field', 1118, 14], ['pasture', 1024, 15], ['pasture', 1074, 11], ['terrace', 1398, 14], ['hives', 1530, 21], ['dock', 506, 17], ['rock2', 266, 13], ['rock4', 384, 17], ['low', 660, 18]] as [string, number, number][]).map(([isle, x, up]) => top(`tree${x}`, 'tree', isle, x, up)));
export const HOLE: Record<string, number> = { ...Object.fromEntries(BURROWS.map(([id, x]) => [id, x * 3])), mouse: MOUSEHOLE * 3, shed: 410 * 3, oak: 265 };   // where one can go in, by the island or by what it is
export const lampsOf = (w: any): [number, number][] => { const l = at(w); if (!l.lamps.length) paintNear(l.h); return l.lamps.map(([x, y]) => [x * 3, y * 3]); };   // the painter hangs them: without a picture yet (the count) it paints once
export const spotOf = (id: string): Spot => SPOTS.find((s) => s.id === id)!;
export const POOL: [number, number] = [1462 * 3, 1486 * 3];   // the pond by the hives
export const poolY = (w: any): number => (at(w).at.pond![1] + 1) * 3;
// flowers: where butterflies and bees go
export const FLOWERS: [string, number][] = [['terrace', 1372], ['terrace', 1380], ['terrace', 1388], ['terrace', 1396], ['hives', 1520], ['hives', 1456], ['orchard', 1200], ['orchard', 1240], ['orchard', 1268], ['field', 1070], ['field', 980], ['main', 722], ['main', 858], ['lone', 60], ['lone', 126], ['low', 666], ['pasture', 1064], ['fold', 446], ['dock', 516], ['light', 1590]];
export const flower = (w: any, i: number): [number, number] => { const [id, x] = FLOWERS[i % FLOWERS.length]!; return [x * 3, (topOf(at(w).isle[id]!, x) - 2) * 3]; };
// The way of a goat over the stones between two rocks: where its feet touch, in pixels, from the edge it leaves to the edge it comes to.
export function hops(w: any, from: string, to: string): [number, number][] {
  const l = at(w), k = links.find((q) => q.how === 'jump' && (q.from === from && q.to === to || q.from === to && q.to === from)); if (!k) return [];
  const s = (l.stones[`${k.from} ${k.to}`] ?? []).map(([x, y]) => [x * 3, (topOf({ id: 'stone', x, y: y + 1, w: 13, h: 15, seed: x, far: 0 }, x) + 2) * 3] as [number, number]), all: [number, number][] = [[k.x, level(k.from).y(w, k.x)], ...s, [k.x2!, level(k.to).y(w, k.x2!)]];
  return k.from === from ? all : all.reverse();
}
