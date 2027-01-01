// Where one can stand, climb and fly in Orbit. Everything is written in cells of the towns (orbit-town.ts) and given to the engine in pixels.
// There is no ground: the first level, which the engine takes for the ground, lies below the screen everywhere, and whoever walks says on what. The garden under glass is a room of its own in the open
// space: its wall is a gap that nobody flies through, so bees and finches stay in and whoever is outside stays out.
import type { Level, Link } from '../realm.ts';
import { DOME, LEVELS, LIFT } from './orbit-town.ts';
import type { LevelId } from './orbit-town.ts';
import { px, py } from './orbit-move.ts';

const flat = (id: string, kind: string, a: number, b: number, y: number, deep?: number): Level => ({ id, kind, a: px(a), b: px(b), y: (w) => py(w, y), deep });
const KIND: Record<LevelId, string> = { watch: 'rock', farm: 'deck', gallery: 'hall', quay: 'deck', bay: 'deck', yard: 'deck', garden: 'grass', square: 'deck', rockA: 'rock', rockB: 'rock', rockC: 'rock' };
export const shell = (X: number): number | null => { const u = (X - DOME.x) / (DOME.r + 3); return Math.abs(u) < 1 ? DOME.y - 1 - 71 * Math.sqrt(1 - u * u) : null; };   // the glass from outside
const BOXES: [number, number, number][] = [[968, 982, 92], [934, 948, 100], [984, 1002, 144], [1002, 1017, 154], [1028, 1044, 155], [1037, 1051, 203]];   // the crates of the docks
const LIST: Level[] = [
  { id: 'void', kind: 'void', a: 0, b: 4800, y: (w) => w.H + 240 },
  ...Object.entries(LEVELS).map(([id, l]) => flat(id, KIND[id as LevelId], l.a, l.b, l.y, id === 'garden' ? 5 : 4)),
  flat('roof', 'roof', 846, 882, 85), flat('tilesA', 'tiles', 1116, 1134, 152), flat('tilesC', 'tiles', 1191, 1207, 144), ...BOXES.map(([a, b, y], i) => flat(`box${i}`, 'box', a, b, y)),   // the roof beside the bakery's sign; two houses of the garden
];
export const levels = (): Level[] => [...LIST];   // a new list each time: the engine puts the windows into it

const L = (from: string, to: string, how: Link['how'], X: number, X2 = X): Link => ({ from, to, how, x: px(X), x2: px(X2) });
export const links: Link[] = [
  L('gallery', 'quay', 'stairs', 880, 890), L('gallery', 'quay', 'door', 874, 896), L('quay', 'bay', 'lift', LIFT.x + 6), L('bay', 'yard', 'lift', LIFT.x + 6), L('quay', 'yard', 'lift', LIFT.x + 7),   // the second way, by the lock, is for wheels
  L('bay', 'garden', 'stairs', 1077, 1103), L('bay', 'garden', 'door', 1070, 1112), L('garden', 'square', 'stairs', 1235, 1246), L('garden', 'square', 'door', 1228, 1254),
  L('square', 'rockA', 'stairs', 1360, 1384), L('rockA', 'rockB', 'ladder', 1450, 1466), L('rockB', 'rockC', 'ladder', 1528, 1550),                            // a ramp, and two ladders. To the sun farm goes the shuttle; whoever watches the stars stays on their rock
  // ways for cats alone
  L('quay', 'roof', 'jump', 888, 876), L('quay', 'box1', 'jump', 930, 938), L('quay', 'box0', 'jump', 962, 972), L('bay', 'box2', 'jump', 974, 990), L('box2', 'box3', 'jump', 997, 1006), L('bay', 'box4', 'jump', 1024, 1032), L('yard', 'box5', 'jump', 1032, 1041),
];

const IN = 64;
export const GARDEN: [number, number] = [px(DOME.x - IN), px(DOME.x + IN)];
export function band(w: any, space: 'air' | 'water', x: number): [number, number] | null {
  const d = Math.abs(x / 3 - DOME.x); if (space === 'water') return null; if (d > IN + 14) return [16, w.H - 16];
  return d > IN ? null : [py(w, DOME.y - 62 * Math.sqrt(1 - (d / (IN + 3)) ** 2)), py(w, DOME.y - 1)];
}
export const FLOWERS: [number, number][] = [[1115, 168], [1141, 150], [1170, 148], [1193, 168], [1198, 168], [1203, 168], [1208, 168], [1217, 152], [1130, 168], [1181, 158]];
