// Volcano: where one can stand, climb, fly and swim. The heights are those of the painted ground (volcano-near.ts), so whoever walks there stands on what is seen.
import { clamp, smooth } from './paper.ts';
import type { Level, Link } from '../realm.ts';
import { BRANCH, DENS, JETTY, LOW, NX, PIER, SHELF, WIDE, boughBend, caveUp, colTop, groundUp, tall } from './volcano-near.ts';

const G = 3, X = (cell: number) => cell * G;
let ups = new Float32Array(0), upsFor = 0;
export const cells = (w: any) => Math.ceil(w.H / G);
export function up(w: any, x: number): number {   // how high the ground is at x, in cells from the foot; kept for one height of the screen
  const h = cells(w); if (upsFor !== h) { upsFor = h; ups = Float32Array.from({ length: WIDE }, (_, i) => Math.round(groundUp(i, h))); }
  return ups[clamp(Math.floor(x / G), 0, WIDE - 1)]!;
}
export const row = (w: any, n: number) => (cells(w) - Math.round(n * tall(cells(w)))) * G;   // n cells of the drawing over the foot, as a y of the screen
export const groundY = (w: any, x: number) => (cells(w) - up(w, x)) * G;
export const hzY = (w: any) => Math.round(cells(w) * 0.685) * G;   // where the bay begins

const flat = (n: number) => (w: any) => row(w, n);
const gable = (mid: number, foot: number, eaves: number, half: number, tallest: number) => (w: any, x: number) => groundY(w, X(foot)) - (eaves + Math.min(tallest, Math.max(0, (1 - Math.abs(x / G - mid) / half) / 0.72 * tallest))) * G;   // a roof with two sides
const onPier = (mid: number, eaves: number, half: number, tallest: number) => (w: any, x: number) => row(w, PIER) - (eaves + clamp((1 - Math.abs(x / G - mid) / half) / 0.84, 0, 1) ** 1.25 * tallest) * G;
const LEVELS: Level[] = [
  { id: 'ground', kind: 'ground', a: 0, b: X(WIDE), y: groundY },
  { id: 'pier', kind: 'planks', a: X(326), b: X(391), y: flat(PIER) },
  { id: 'deck', kind: 'planks', a: X(225), b: X(260), y: flat(PIER) },   // the same boards on the other side of the bakery, whose roof lies between
  { id: 'jetty', kind: 'planks', a: X(556), b: X(625), y: flat(JETTY) },
  { id: 'bough', kind: 'bough', a: X(36), b: X(156), y: (w, x) => row(w, BRANCH) + Math.round(boughBend(Math.floor(x / G))) * G + G },
  { id: 'low', kind: 'bough', a: X(90), b: X(194), y: (w, x) => row(w, LOW) + Math.round(boughBend(Math.floor(x / G))) * G + G },
  { id: 'cave', kind: 'cave', a: X(1174), b: X(1424), y: (w, x) => (cells(w) - Math.round(caveUp(Math.floor(x / G), cells(w)))) * G },
  { id: 'shelf', kind: 'cave', a: X(1224), b: X(1294), y: flat(SHELF) },
  { id: 'columns', kind: 'rock', a: X(NX + 5), b: X(NX + 146), y: (w, x) => (cells(w) - colTop(Math.floor(x / G), cells(w)) - 2) * G },
  { id: 'bakery', kind: 'roof', a: X(262), b: X(322), y: gable(292, 292, 25, 35, 16) },
  { id: 'store', kind: 'roof', a: X(222), b: X(255), y: gable(238, 240, 18, 19, 13) },
  { id: 'stilt1', kind: 'roof', a: X(228), b: X(264), y: onPier(246, 18, 21, 15) },
  { id: 'stilt2', kind: 'roof', a: X(332), b: X(372), y: onPier(352, 19, 23, 17) },
  { id: 'smithy', kind: 'roof', a: X(934), b: X(1004), y: (w) => groundY(w, X(960)) - 34 * G },
  { id: 'spine', kind: 'bones', a: X(1488), b: X(1592), y: (w, x) => groundY(w, X(1530)) + 2 * G - (7 + Math.round(Math.sin((x / G - 1486) / 108 * 3) * 3)) * G },
  { id: 'skull', kind: 'bones', a: X(1466), b: X(1490), y: (w, x) => groundY(w, X(1470)) + 2 * G - Math.round(3 + 19 * Math.sin(Math.min(1, (x / G - 1462) / 32 * 1.35 + 0.12) * Math.PI * 0.62)) * G },
  ...DENS.map((q, i) => ({ id: `den${i}`, kind: 'den', a: X(q.a + 5), b: X(q.b - 4), y: flat(q.up) })),
];
export const levels = (_w: any): Level[] => LEVELS;
export const LINKS: Link[] = [
  { x: X(258), from: 'ground', to: 'deck', how: 'ladder' },
  { x: X(376), from: 'ground', to: 'pier', how: 'ladder' }, { x: X(334), from: 'ground', to: 'pier', how: 'ladder' }, { x: X(562), from: 'ground', to: 'jetty', how: 'stairs' },
  { x: X(88), from: 'ground', to: 'bough', how: 'ladder' }, { x: X(92), from: 'bough', to: 'low', how: 'jump' }, { x: X(140), from: 'bough', to: 'low', how: 'jump' }, { x: X(192), from: 'low', to: 'ground', how: 'jump' },
  { x: X(1189), from: 'ground', to: 'cave', how: 'ladder' }, { x: X(1423), from: 'cave', to: 'ground', how: 'door' }, { x: X(1240), from: 'cave', to: 'shelf', how: 'jump' }, { x: X(1288), from: 'cave', to: 'shelf', how: 'jump' },
  { x: X(402), from: 'ground', to: 'columns', how: 'jump' }, { x: X(470), from: 'ground', to: 'columns', how: 'jump' }, { x: X(544), from: 'ground', to: 'columns', how: 'jump' },
  { x: X(320), from: 'ground', to: 'bakery', how: 'jump' }, { x: X(226), from: 'ground', to: 'store', how: 'jump' }, { x: X(254), from: 'store', to: 'bakery', how: 'jump' }, { x: X(262), from: 'deck', to: 'stilt1', how: 'jump' }, { x: X(334), from: 'pier', to: 'stilt2', how: 'jump' },
  { x: X(1000), from: 'ground', to: 'smithy', how: 'jump' }, { x: X(1590), from: 'ground', to: 'spine', how: 'jump' }, { x: X(1488), from: 'spine', to: 'skull', how: 'jump' }, { x: X(1467), from: 'ground', to: 'skull', how: 'jump' },
  ...DENS.map((q, i) => ({ x: X(q.b - 5), x2: X(q.out), from: `den${i}`, to: 'ground', how: 'door' as const })),
];

export const BAY = [X(215), X(806)] as const, POND = [X(1432), X(WIDE)] as const;   // the two waters
export function band(w: any, space: 'air' | 'water', x: number): [number, number] | null {
  if (space === 'air') return [26, Math.min(groundY(w, x), w.H - 40) - 34];
  if (!(x > BAY[0] && x < BAY[1]) && !(x > POND[0] && x < POND[1])) return null;
  const a = hzY(w) + 8 * G, b = groundY(w, x) - 9 * G; return b - a > 36 ? [a, b] : null;
}
export const inBay = (w: any, x: number) => !!band(w, 'water', x);
export const surf = (w: any, x: number) => hzY(w) + 7 * G + Math.sin(x * 0.02 + w.t * 1.2) * 2;   // the height at which one leaps out of it
export const ceiling = (w: any, x: number) => { const c = x / G; return row(w, 104 - smooth(1212, 1180, c) * 40 - smooth(1376, 1412, c) * 46) + 6; };   // under the roof of the cave, roughly
