// Neon rain: its colours, and the brushes and measures everything of it is painted with. Everything is measured in cells (G screen pixels), and from the foot of the screen: FOOT is the height of the
// chosen picture, and a taller screen sees more sky. X is a cell of the world, x one of the chosen picture (AT further left).
import { art as Art, box as Box, clamp, dot as Dot, halo as Halo, line as Line, mix, oval as Oval, smooth, wash as Wash } from './paper.ts';
import type { Pix, Table } from './paper.ts';

export const INK = ['#06060E', '#0B0C1A', '#121329', '#1A1A3A', '#25234F', '#343066', '#48407F', '#61539B'], HAZE = ['#6A4699', '#8C4FA6', '#B45CB0'];
export const CYAN = ['#0A2633', '#0F4656', '#177786', '#2FB7BC', '#92F0E4'], PINK = ['#330E36', '#651652', '#A8226C', '#EE3D8A', '#FF9AC4'];
export const LIME = ['#4E7A2C', '#B9EE48'], WARM = ['#3E1E18', '#7E4220', '#CF7A2C', '#FFBE58', '#FFE7A6'], WET = ['#5D6A98', '#AEB9DE'], RED = ['#D42A40'];
export const at = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
export const N = at(1, 8), V = at(9, 3), C = at(12, 5), P = at(17, 5), L = at(22, 2), B = at(24, 5), A = at(29, 2), T = 31;
export const NIGHT = ['#000000', ...INK, ...HAZE, ...CYAN, ...PINK, ...LIME, ...WARM, ...WET, ...RED];
export const day = (hour: number) => smooth(5.5, 8.5, hour) * smooth(20, 17.5, hour);   // by day the rain is grey and green, and the signs burn all the same
export const palette = (hour: number) => { const d = day(hour); return NIGHT.map((c, i) => (i >= 1 && i <= 8 ? mix(c, ['#0E1420', '#152030', '#1E2D40', '#2A3D50', '#3A5163', '#4E6777', '#67808B', '#839A9F'][i - 1]!, d) : i >= 9 && i <= 11 ? mix(c, ['#7D93A0', '#93A7AC', '#A9B9B6'][i - 9]!, d) : c)); };

export const pick = (r: number[], v: number) => r[clamp(Math.floor(v), 0, r.length - 1)]!;

export const FOOT = 287, GY = 222, RAIL = 162, AT = 381, WIDE = 1600, DEEP = FOOT - GY, OUT = 48;   // OUT: cells beyond the right end, for the widest screens
export const floor = GY - 44, lx = 159, rx = 355, core = { x: 262, y: 189 }, shop = { x: rx + 22, y: floor + 11, w: 62, h: 26 };
// The five planes, from the back: how fast each one slides past, 1 with the street. The middle of the chosen picture stands at the same place on all of them.
export const SLIDE = [0.1, 0.2, 0.36, 0.62, 1], MID = 633;
export const seen = (X: number, k: number) => (X - MID) * SLIDE[k]! + 252;   // what a cell of the world is on that plane
export interface View extends Pix { ox: number; oy: number }                   // paper with a corner of its own
export const dot = (p: View, x: number, y: number, col: number, z = 255) => Dot(p, x + p.ox, y + p.oy, col, z);
export const box = (p: View, x: number, y: number, w: number, h: number, col: number, z = 255) => Box(p, x + p.ox, y + p.oy, w, h, col, z);
export const line = (p: View, x0: number, y0: number, x1: number, y1: number, col: number, z = 255, w = 1) => Line(p, x0 + p.ox, y0 + p.oy, x1 + p.ox, y1 + p.oy, col, z, w);
export const oval = (p: View, x: number, y: number, a: number, b: number, col: number, z = 255) => Oval(p, x + p.ox, y + p.oy, a, b, col, z);
export const art = (p: View, rows: string[], key: Record<string, number>, x: number, y: number, z = 255, flip = false) => Art(p, rows, key, x + p.ox, y + p.oy, z, flip);
export const wash = (p: View, x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number, i: number) => Table | null | undefined) => Wash(p, x0 + p.ox, y0 + p.oy, x1 + p.ox, y1 + p.oy, (x, y, i) => f(x - p.ox, y - p.oy, i));
export const halo = (p: View, x: number, y: number, a: number, b: number, steps: Table[], z = 254, rough = 0.5) => Halo(p, x + p.ox, y + p.oy, a, b, steps, z, rough);

const ABC: Record<string, number[]> = { A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [7, 4, 4, 4, 7], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], G: [7, 4, 5, 5, 7], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [7, 5, 5, 5, 7], P: [7, 5, 7, 4, 4], R: [6, 5, 6, 5, 5], S: [7, 4, 7, 1, 7], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], X: [5, 5, 2, 5, 5], Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7] };
// Four cells wide, for the small signs: with three, N and D and O looked the same.
const ABC4: Record<string, string> = { A: '69F99', B: 'E9E9E', C: '78887', D: 'E999E', E: 'F8E8F', F: 'F8E88', G: '78B97', H: '99F99', I: '72227', K: '9ACA9', L: '8888F', M: '9FF99', N: '9DB99', O: '69996', P: 'E9E88', R: 'E9EA9', S: '7861E', T: 'F4444', U: '99996', V: '999A4', W: '99FF9', X: '96699', Y: '99622', Z: 'F168F' };
export const word = (p: View, s: string, x: number, y: number, col: number, z: number, k = 1, down = false) => [...s].forEach((ch, n) => { if (k > 1) ABC[ch]!.forEach((r, j) => { for (let i = 0; i < 3; i++) if (r & (4 >> i)) box(p, x + (down ? 0 : n * 4 * k) + i * k, y + (down ? n * 6 * k : 0) + j * k, k, k, col, z); }); else if (ch !== ' ') [...ABC4[ch]!].forEach((r, j) => { for (let i = 0; i < 4; i++) if (parseInt(r, 16) & (8 >> i)) dot(p, x + (down ? 0 : n * 5) + i, y + (down ? n * 6 : 0) + j, col, z); }); });

export const BOWL = ['....t.t.t.....', '...t.t.t......', '....t.t.t.....', '..............', 'ooooooooooooo.', 'o...........o.', '.o.........o..', '..oo.....oo...', '....ooooo.....'];
export const EYE = ['.....ooooooo.....', '...oo.......oo...', '.oo....ttt....oo.', 'o.....t.t.t.....o', '.oo....ttt....oo.', '...oo.......oo...', '.....ooooooo.....'];
export const BONE = ['o......t..t..t...oooo..', '.oo....t..t..t..o....o.', '..ooooooooooooooo..t..o', '.oo....t..t..t..o....o.', 'o......t..t..t...oooo..'];
