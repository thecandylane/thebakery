// Where one can stand, climb, fly and swim in Neon rain. Everything is written in cells of the town (neon-ink.ts) and given to the engine in pixels.
// The street is one line through the whole world; before it lie three lanes, each a level of its own, so that whoever walks nearer to the eye can still reach what lies there. Over the canal and the
// harbour there are no lanes but water; in the park there is grass.
import type { Level, Link } from '../realm.ts';
import { AT, GY, RAIL, floor } from './neon-ink.ts';
import { CANAL, DOCK, PLAT, ROOFS, ground, wireAt } from './neon-paint.ts';
import { px, py } from './neon-move.ts';
import { BINS, CRANE, STALL } from './neon-town.ts';
import { clamp } from './neon-kit.ts';

const flat = (id: string, kind: string, a: number, b: number, y: number, deep?: number): Level => ({ id, kind, a: px(a), b: px(b), y: (w) => py(w, y), deep });
const [R0, R1, R2] = ROOFS as [typeof ROOFS[0], typeof ROOFS[0], typeof ROOFS[0]], LANE = [372, 1338] as const, GATE = { x: 65, y: ground(65) - 52 };
export const LANES = [['laneA', 11], ['laneB', 24], ['laneC', 39]] as const, STACKS = [[1406, 3], [1430, 2], [1508, 4], [1532, 2], [1556, 3], [1604, 4], [1628, 2]] as const;
export const CRADLE = { a: 404, b: 440 }, cradleY = (w: any) => 62 + 46 * (1 - Math.cos(w.t * 0.045)) * clamp(Math.min((w.hour ?? 12) - 6.3, 19.7 - (w.hour ?? 12)) * 5, 0, 1);   // the two who clean windows hang on ropes there; by night it is pulled up
export const STEPS = [[222, 250], [252, 274], [1349, 1381]] as const;   // steps at the foot of the quay, just over the water: two in the canal, one in the harbour
const LEVELS: Level[] = [
  { id: 'street', kind: 'street', a: 0, b: 4800, y: (w, x) => py(w, ground(x / 3)), deep: 9 },
  ...LANES.map(([id, d]) => flat(id, 'lane', LANE[0], LANE[1], GY + d, 12)),
  flat('lawnA', 'lawn', -80, 170, GY + 13, 10), flat('lawnB', 'lawn', -80, 82, GY + 32, 12), flat('lawnC', 'lawn', -80, 170, GY + 57, 10),   // they begin left of the picture, in the wood: that way the animals of the park go home
  flat('platform', 'platform', PLAT.a + 2, PLAT.b, RAIL, 0),
  flat('roofA', 'roof', R0.a, R0.b + 6, R0.y), flat('roofB', 'roof', R1.a, R1.b, R1.y), flat('roofC', 'roof', R2.a, R2.b, R2.y),
  flat('ledgeA', 'ledge', 369, 452, floor), flat('ledgeB', 'ledge', 738, 900, floor), flat('stall', 'awning', STALL.x - 1, STALL.x + STALL.w + 1, GY - 39), flat('bar', 'bar', AT + 368, AT + 436, 64),
  ...BINS.map((x, i) => flat(`bin${i}`, 'bin', x - 1, x + 16, GY - 13)),
  flat('tilesA', 'tiles', 182, 216, GY - 75), flat('tilesB', 'tiles', 220, 256, GY - 63), flat('tilesC', 'tiles', 342, 365, GY - 69), flat('gate', 'bough', GATE.x - 29, GATE.x + 29, GATE.y),
  ...STEPS.map(([a, b], i) => flat(`step${i}`, 'step', a, b, GY + 8)), flat('sign', 'sign', 486, 526, 90),   // steps at the water, and the edge of a lit sign
  flat('deck', 'deck', 190, 214, GY + 2), flat('boat', 'boat', 332, 352, GY + 2),
  ...STACKS.map(([x, n], i) => flat(`crate${i}`, 'crate', x, x + 22, GY - 12 * n)), flat('beam', 'beam', CRANE.x - 40, CRANE.x + CRANE.wide + 36, CRANE.top - 4),
  ...[0, 1, 2].map((k): Level => ({ id: `wire${k}`, kind: 'wire', a: px(AT - 8), b: px(AT + 512), y: (w, x) => py(w, wireAt(k, x / 3)) })),
  { id: 'cradle', kind: 'cradle', a: px(CRADLE.a), b: px(CRADLE.b), y: (w) => py(w, cradleY(w)) },
];
export const levels = (): Level[] => [...LEVELS];   // a new list each time: the engine puts the windows into it

const L = (from: string, to: string, how: Link['how'], X: number, X2 = X): Link => ({ from, to, how, x: px(X), x2: px(X2) });
export const links: Link[] = [
  ...[392, 470, 548, 626, 704, 782, 860, 938, 1016, 1094, 1172, 1250, 1326].flatMap((X, i) => [L('street', 'laneA', 'stairs', X, X + 3), L('laneA', 'laneB', 'stairs', X + 24, X + 28), L('laneB', 'laneC', 'stairs', X + (i % 2 ? 52 : 8), X + (i % 2 ? 56 : 13))].filter((l) => l.x2! < px(LANE[1]))),
  ...[8, 40, 78].flatMap((X) => [L('street', 'lawnA', 'stairs', X, X + 2), L('lawnA', 'lawnB', 'stairs', X, X + 2), L('lawnB', 'lawnC', 'stairs', X, X + 2)]), L('street', 'lawnA', 'stairs', 140, 142), L('street', 'lawnA', 'stairs', 164, 162),
  L('street', 'platform', 'stairs', 1079, 1035), L('street', 'platform', 'lift', PLAT.a + 10),
  L('street', 'roofC', 'door', R2.b - 14, R2.a + 14), L('roofC', 'roofB', 'ladder', R2.a - 1, R2.a - 6), L('roofB', 'roofA', 'ladder', R1.a + 4, R0.b + 3),   // nobody but cats gets onto the roofs any other way
  L('street', 'bin0', 'jump', 736, 742), L('bin0', 'ledgeB', 'jump', 746, 752), L('street', 'stall', 'jump', 450, 456), L('stall', 'ledgeA', 'jump', 456, 448), L('street', 'bin1', 'jump', 1066, 1072), L('street', 'bin2', 'jump', 1316, 1322), L('ledgeB', 'bar', 'ladder', 769, 769),
  L('street', 'gate', 'ladder', 47), L('street', 'deck', 'jump', 198), L('street', 'tilesC', 'ladder', 366, 360), L('tilesA', 'tilesB', 'jump', 214, 222), L('street', 'tilesA', 'ladder', 182, 185),
  L('street', 'crate1', 'jump', 1454, 1448), L('crate1', 'crate0', 'jump', 1432, 1424), L('street', 'crate3', 'jump', 1555, 1550), L('crate3', 'crate2', 'jump', 1534, 1526), L('crate3', 'crate4', 'jump', 1550, 1560), L('street', 'crate6', 'jump', 1652, 1647), L('crate6', 'crate5', 'jump', 1630, 1623),
].filter((l) => l.x < 4796 && l.x2! < 4796);

// ---- the air reaches down over the lanes, so what flies can pick something up there; the zones of the cast keep it higher. Nobody flies low over the water. The ducks swim on a line in front of all boats.
export const CANALS: [number, number] = [px(CANAL[0]! + 3), px(CANAL[1]! - 4)], DOCKS: [number, number] = [px(DOCK[0]! + 14), 4780];
export function band(w: any, space: 'air' | 'water', x: number): [number, number] | null {
  const X = x / 3, canal = X > CANAL[0]! + 1 && X < CANAL[1]! - 1, dock = X > DOCK[0]! + 3;
  if (space === 'air') return [18, py(w, canal || dock ? GY : GY + 42)];
  return canal || dock ? [py(w, GY + 60), py(w, GY + 63)] : null;
}
// Where the vessels of the machines can lie: side by side in the front row of the canal, and of the harbour
export const BERTHS = [CANAL[0]! + 14, DOCK[0]! + 16].flatMap((X, k) => Array.from({ length: k ? 8 : 6 }, (_, i) => px(X + i * 32)));
// What shines, and draws the moths: lamps, signs, the oven of the bakery
export const LIGHTS: [number, number][] = [[176, GY - 24], [90, 196], [126, GY - 12], [266, 194], [332, 194], [476, GY - 46], [500, 170], [571, GY - 36], [700, GY - 36], [792, floor + 6], [812, floor + 2], [838, floor + 14], [881, GY - 40], [924, GY - 36], [948, 124], [1010, 124], [1112, floor + 6], [1188, floor + 6], [1280, floor + 6], [1310, R2.y - 18], [1121, R0.y - 14], [1400, GY - 34], [1498, GY - 34], [1590, GY - 34]];
