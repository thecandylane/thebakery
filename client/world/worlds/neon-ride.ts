// What drives, sails and flies through Neon rain, drawn: train, cars of the air, airship, canal boat, ferry, courier on a bicycle, lift. Nose to the right, one cell for one cell of the town
// (the courier is drawn finer). Added to the same lists as the animals, because the engine draws both the same way.
import { ART, PALS } from './neon-art.ts';
import { bar, pic, rows, set, sheet, stamp } from './neon-rig.ts';
import type { Grid } from './neon-rig.ts';

const fill = (g: Grid, x: number, y: number, w: number, h: number, k: string) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(g, x + i, y + j, k); };
const INK = { a: '#0B0C1A', b: '#1A1A3A', c: '#25234F', d: '#343066', e: '#48407F', f: '#61539B', g: '#177786', h: '#2FB7BC', i: '#92F0E4', j: '#A8226C', k: '#EE3D8A', l: '#FF9AC4', m: '#8C4FA6', n: '#B9EE48', o: '#5D6A98', p: '#AEB9DE', q: '#F2F5FF', r: '#0F4656' };

// ---- the train: four cars, people at the windows
export const CAR = 50, CARS = 4;
ART.train = [0, 1].map((f) => { const g = sheet(CAR * CARS + 2, 17); for (let c = 0; c < CARS; c++) { const x = c * CAR + 1; fill(g, x, 1, CAR - 2, 14, 'd'); fill(g, x + 1, 0, CAR - 4, 1, 'e'); fill(g, x, 1, CAR - 2, 1, 'f'); fill(g, x, 12, CAR - 2, 1, 'k'); fill(g, x + 2, 4, CAR - 6, 6, 'h'); fill(g, x + 2, 4, CAR - 6, 2, 'i'); for (let i = 0; i < 5; i++) { fill(g, x + 9 + i * 9, 4, 1, 6, 'c'); if ((i * 7 + c * 5) % 4 !== 1) { const bob = (i + c + f) % 5 === 0 ? 1 : 0; fill(g, x + 4 + i * 9, 6 + bob, 2, 2, 'c'); fill(g, x + 3 + i * 9, 8 + bob, 4, 2 - bob, 'c'); } } fill(g, x + 18, 3, 9, 11, 'c'); fill(g, x + 19, 4, 3, 7, 'h'); fill(g, x + 23, 4, 3, 7, 'h'); fill(g, x + CAR - 2, 3, 2, 11, 'a'); for (const i of [6, 38]) { fill(g, x + i, 15, 7, 2, 'b'); set(g, x + i + 1 + f * 2, 16, 'e'); set(g, x + i + 5 - f, 16, 'e'); } }
  const n = CAR * CARS; for (let j = 0; j < 5; j++) fill(g, n - 2 - (j === 0 ? 3 : j === 1 ? 1 : 0), 1 + j, 6, 1, '.'); fill(g, n - 6, 4, 5, 5, 'i'); fill(g, n - 2, 10, 2, 2, 'q'); fill(g, 1, 10, 1, 2, 'j'); return rows(g); }); PALS.train = INK;

// ---- cars in the air: a taxi, a small fast one, a van, a bus with people in it
ART.taxi = [0, 1].map((f) => pic(`
  .......nnn........
  .....iiiiiii......
  ....iirhhhrii.....
  .kbdddddddddddd...
  kkddnndnndnndddddq
  jbdddddddddddddddq
  ..bbbbbbbbbbbbbb..
  ${f ? '...hh......hh.....' : '....i.......i.....'}`)); PALS.taxi = INK;
ART.racer = [0, 1].map((f) => pic(`
  ........iii.......
  k.....iihhhii.....
  kk.mmmmmmmmmmmmm..
  jjmmmmlllllmmmmmmq
  ..mmmmmmmmmmmmmm..
  ${f ? '..hh........hh....' : '...i.........i....'}`)); PALS.racer = INK;
ART.van = [0, 1].map((f) => pic(`
  .oooooooooooooo....
  .oppppppppppooiii..
  .oppkkppppppooihhi.
  kopkppkpppppooihhio
  joppkkppppppooooooq
  joooooooooooooooooq
  ..bbbbbbbbbbbbbbbb.
  ${f ? '...hh........hh....' : '....i.........i....'}`)); PALS.van = INK;
ART.airbus = [0, 1].map((f) => { const g = sheet(40, 13); fill(g, 2, 1, 35, 9, 'e'); fill(g, 3, 0, 32, 1, 'f'); fill(g, 2, 7, 35, 1, 'h'); for (let i = 0; i < 6; i++) { fill(g, 4 + i * 5, 2, 4, 4, 'i'); if (i !== 2 && i !== 5) { fill(g, 5 + i * 5, 3 + ((i + f) % 4 ? 0 : 1), 2, 1, 'b'); fill(g, 5 + i * 5, 4, 2, 2, 'b'); } } fill(g, 34, 2, 4, 5, 'i'); fill(g, 37, 7, 2, 2, 'q'); fill(g, 1, 7, 1, 2, 'k'); fill(g, 4, 10, 32, 1, 'b'); for (const i of [6, 18, 30]) fill(g, i + f, 11, 3 - f, 1, 'h'); return rows(g); }); PALS.airbus = INK;

// ---- the airship: a long hull with ribs, a screen that shows a fish, a wave, a cup
const SHOW = [pic(`
  ...nnnn..n.
  .nnnnnnnnn.
  nnannnnnnn.
  .nnnnnnnnn.
  ...nnnn..n.`), pic(`
  ..iii....ii
  .i...i..i..
  i.....ii...
  ..ii....iii
  ii..iiii...`), pic(`
  l.l.l......
  .l.l.l.....
  kkkkkkkk...
  kkkkkkkkkk.
  .kkkkkk....`)];
ART.airship = [0, 1, 2].map((f) => { const g = sheet(74, 30); for (let y = -10; y <= 10; y++) { const hw = Math.round(32 * Math.sqrt(1 - (y / 10.6) ** 2)); fill(g, 40 - hw, 11 + y, hw * 2, 1, y < -7 ? 'f' : y < -2 ? 'e' : y < 5 ? 'd' : 'c'); for (const q of [-0.6, -0.2, 0.25, 0.65]) set(g, 40 + q * hw, 11 + y, y < -2 ? 'f' : 'c'); } bar(g, 9, 11, 1, 3, 'd', 4); bar(g, 9, 11, 1, 19, 'c', 4); fill(g, 2, 10, 9, 2, 'e'); fill(g, 27, 6, 25, 10, 'a'); fill(g, 28, 7, 23, 8, 'r'); stamp(g, SHOW[f]!, 34, 8); fill(g, 32, 22, 18, 5, 'c'); fill(g, 32, 22, 18, 1, 'e'); for (let i = 0; i < 4; i++) fill(g, 34 + i * 4, 23, 3, 2, 'i'); fill(g, 28, 25, 4, 1, 'b'); fill(g, 28, 23, 1, 5, 'o'); return rows(g); }); PALS.airship = INK;

// ---- on the water: the canal boat with its ferryman, and the harbour ferry
ART.canalboat = [0, 1, 2, 1].map((f) => { const g = sheet(54, 27); for (let j = 0; j < 7; j++) fill(g, 3 + j, 19 + j, 48 - j * 2 + (j < 2 ? 2 : 0), 1, j < 1 ? 'f' : j < 3 ? 'm' : j < 5 ? 'c' : 'b'); fill(g, 0, 17, 5, 2, 'e'); fill(g, 49, 16, 4, 3, 'e'); fill(g, 16, 8, 26, 2, 'e'); fill(g, 14, 9, 30, 1, 'f'); for (const i of [17, 29, 41]) fill(g, i, 10, 1, 9, 'd'); for (const [i, k, h] of [[20, 'k', 'm'], [25, 'p', 'o'], [33, 'h', 'f'], [37, 'n', 'm']] as const) { fill(g, i, 13, 3, 3, h); fill(g, i, 12, 3, 1, 'a'); fill(g, i - 1, 16, 5, 3, k); } for (const i of [15, 43]) { fill(g, i, 10, 3, 3, 'l'); set(g, i + 1, 11, 'q'); }
  const lean = f - 1; fill(g, 6, 12, 5, 7, 'o'); fill(g, 6 + lean, 9, 4, 3, 'm'); fill(g, 4 + lean, 7, 8, 1, 'p'); fill(g, 6 + lean, 6, 4, 1, 'p'); bar(g, 13 + lean * 2, 3, 5 - lean * 3, 25, 'p'); return rows(g); }); PALS.canalboat = INK;
ART.ferry = [0, 1].map((f) => { const g = sheet(76, 30); for (let j = 0; j < 9; j++) fill(g, 2 + Math.round(j * 0.8), 20 + j, 72 - Math.round(j * 2) + (j < 3 ? 2 - j : 0), 1, j < 1 ? 'f' : j < 3 ? 'h' : j < 6 ? 'd' : 'b'); fill(g, 10, 11, 48, 9, 'e'); fill(g, 10, 11, 48, 1, 'f'); for (let i = 0; i < 9; i++) { fill(g, 12 + i * 5, 13, 4, 4, 'i'); if (i % 3 !== 1) { fill(g, 13 + i * 5, 14 + ((i + f) % 4 ? 0 : 1), 2, 1, 'b'); fill(g, 13 + i * 5, 15, 2, 2, 'b'); } } fill(g, 36, 4, 16, 7, 'd'); fill(g, 36, 4, 16, 1, 'f'); fill(g, 44, 6, 8, 3, 'i'); fill(g, 18, 5, 6, 6, 'c'); fill(g, 18, 6, 6, 1, 'k'); fill(g, 60, 14, 1, 6, 'e'); fill(g, 5, 14, 1, 6, 'e'); fill(g, 4, 13, 3, 1, 'l'); fill(g, 59, 13, 3, 1, 'i'); for (let i = 60; i < 73; i += 3) { fill(g, i, 17, 1, 3, 'e'); } fill(g, 60, 17, 13, 1, 'e'); return rows(g); }); PALS.ferry = INK;

// ---- the courier: a box on the back, the head low, and the legs go round
const wheel = (g: Grid, x: number, y: number, r: number, f: number) => { for (let a = 0; a < 32; a++) set(g, x + Math.cos(a / 32 * 6.283) * r, y + Math.sin(a / 32 * 6.283) * r, 'o'); for (const q of [0, 1.571]) bar(g, x - Math.cos(f * 0.785 + q) * (r - 1), y - Math.sin(f * 0.785 + q) * (r - 1), x + Math.cos(f * 0.785 + q) * (r - 1), y + Math.sin(f * 0.785 + q) * (r - 1), 'e'); set(g, x, y, 'p'); };
ART.courier = [0, 1, 2, 3].map((f) => { const g = sheet(40, 36), a = f / 4 * 6.283, cx = 19, cy = 28; wheel(g, 8, 28, 7, f); wheel(g, 31, 28, 7, f); const leg = (b: number, k: string, s: string) => { const fx = cx + Math.cos(b) * 3.4, fy = cy + Math.sin(b) * 3.4, hx = 14, hy = 17, kx = (hx + fx) / 2 + 4.4, ky = (hy + fy) / 2 - 1.6; bar(g, hx, hy, kx, ky, k, 3); bar(g, kx, ky, fx, fy, k, 2); bar(g, fx - 1, fy + 1, fx + 3, fy + 1, s, 1); }; leg(a + 3.14, 'c', 'e'); bar(g, 8, 28, 15, 19, 'h'); bar(g, 15, 19, 19, 28, 'h'); bar(g, 8, 28, 19, 28, 'h'); bar(g, 15, 20, 28, 19, 'h'); bar(g, 19, 28, 28, 19, 'h'); bar(g, 28, 15, 31, 28, 'h'); bar(g, 27, 15, 31, 14, 'p'); bar(g, 12, 18, 17, 18, 'p', 1); leg(a, 'd', 'k'); bar(g, 14, 16, 22, 8, 'j', 5); bar(g, 14, 15, 21, 7, 'k', 2); bar(g, 22, 10, 29, 14, 'k', 2); fill(g, 22, 3, 6, 6, 'm'); fill(g, 21, 1, 7, 3, 'n'); fill(g, 26, 4, 3, 1, 'n'); set(g, 26, 5, 'a'); for (let j = 0; j < 10; j++) fill(g, 7 + (j >> 2), 3 + j, 10, 1, j < 1 ? 'q' : 'p'); fill(g, 10, 6, 4, 1, 'k'); fill(g, 10, 8, 4, 1, 'k'); fill(g, 32, 16, 2, 2, 'i'); fill(g, 3, 20, 1, 2, 'k'); return rows(g); }); PALS.courier = INK;
ART.lift = [pic(`
  ooooooooo
  oiiiiiiio
  ohhhhhhho
  ohbbhmhho
  ohbbhkkho
  okkkhkkho
  okkkokkho
  okkkokkho
  oddddddo.
  ooooooooo`)]; PALS.lift = INK;
