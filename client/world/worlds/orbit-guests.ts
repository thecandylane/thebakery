// The guests of Orbit: kinds that are seen now and then, a few at a time (guest in orbit-cast.ts; land.ts, visit). Here are their pictures, and what each of them does and how it leaves.
// Who breathes is under the glass of the garden or in the gallery of the bakery; what lives on the rocks looks like a part of them; and the creatures of space glide by behind the towns, far apart. Nose to the right.
import { WW, clamp, kill } from '../core.ts';
import { saw } from '../realm.ts';
import { ART, PALS, body, hump, one } from './orbit-art.ts';
import { act, cry, free, near, person, spray, still, type Meet } from './neon-nerve.ts';
import { bar, pic, rows, set, sheet, stamp, tri } from './neon-rig.ts';
import { px, py } from './orbit-move.ts';
import { BALL, BEAR, bear, bird, four } from './orbit-pets.ts';

const TAU = Math.PI * 2;
// ---- the creatures of space, from the smallest to the largest
one('krill', { b: '#D98A8E', l: '#FFD3C8', d: '#8E4A58', e: '#1A0F16' }, `
  ..lll...
  .bbbbbe.
  db.bb.bd
  ..d.d...`, `
  ..lll...
  dbbbbbe.
  .b.bb.bd
  .d.d....`);
one('spark', { a: '#A5F0D2', b: '#3FA99B' }, `
  .a.
  aba`, `
  a.a
  .b.`);
one('sunmoth', { w: '#D8E7FF', l: '#FFFFFF', d: '#7F9FE6', e: '#3E2A4A', b: '#8E969E' }, `
  lww.....wwl
  wwww...wwwd
  wewwwbwwewd
  .wwwwbwwwd.
  ...wdbdw...
  ..ww.b.wd..
  ..w.....d..`, `
  ...........
  ..lw...wl..
  .wwww.wwwd.
  .wewwbwwed.
  ..wwdbdwd..
  ..ww.b.wd..
  ...........`, `
  ...........
  ...l...l...
  ...ww.wd...
  ...wwbwd...
  ...wwbwd...
  ...w.b.d...
  ...........`);
one('comet', { a: '#FFFFFF', b: '#D8E7FF', c: '#7F9FE6', d: '#34437C', m: '#A5F0D2' }, ...[0, 1, 2].map((f) => { const g = sheet(44, 11); for (let i = 0; i < 34; i++) for (let j = -4; j <= 4; j++) { const u = i / 34, w = 0.6 + (1 - u) * 1.4 + u * 3.4; if (Math.abs(j) < w && ((i * 5 + j * 3 + f * 4) % 7 < 7 * (1 - u) ** 0.8)) set(g, 36 - i, 5 + j, u < 0.15 ? 'b' : u < 0.45 ? (j ? 'c' : 'm') : 'd'); } for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i * i + j * j < 11) set(g, 38 + i, 5 + j, i + j < -1 ? 'a' : i + j < 3 ? 'b' : 'c'); return rows(g).join('\n'); }));

// ---- rays: the wings beat slowly, the tail follows. The same plan for the small ones in their flights and for the great one
const flat = (n: number, size: [number, number], len: number, span: number, tail: number, spots: number, big: boolean) => Array.from({ length: n }, (_, f) => {
  const g = sheet(...size), ph = f / n * TAU, a = Math.sin(ph), y = size[1] / 2, x1 = size[0] - 3, x0 = x1 - len, wing = (s: number) => { const lift = s < 0 ? 1 + a * 0.34 : 0.62 - a * 0.5, tx = x0 + len * (0.12 - a * 0.06 * s), ty = y + s * span * lift;
    for (let i = 0; i <= len; i++) { const u = i / len, edge = u < 0.42 ? ((u / 0.42) ** 0.8) * 0.72 : 1 - ((u - 0.42) / 0.58) ** 1.7, reach = span * lift * Math.max(0, 1 - Math.abs(u - 0.34) * 1.5) ** 1.25 + 2.2 * edge; for (let j = 0; j <= reach; j++) { const v = j / Math.max(1, reach), px = x0 + i - v * v * len * 0.2, py = y + s * j; const k = v > 0.84 ? (s < 0 ? 'l' : 'd') : s > 0 ? (v > 0.4 ? 'd' : 'b') : big && (i * 7 + j * 5) % 23 === 0 ? 'm' : 'b'; set(g, px, py, k); if (v < 0.97) set(g, px + 1, py, k); } } set(g, tx, ty, 'l'); };
  for (let i = 0; i < tail; i++) { const u = i / tail; set(g, x0 - i + 2, y + Math.sin(ph - u * 3) * u * (big ? 5 : 2.4), u > 0.8 ? 'm' : 'd'); }
  wing(1); wing(-1); for (let i = 0; i < len; i++) { const u = i / len, h = (big ? 3.4 : 1.6) * Math.sin(Math.min(1, u * 1.25) * Math.PI) + (u > 0.8 ? (big ? 2 : 1) : 0); for (let j = -h; j <= h; j++) set(g, x0 + i, y + j, j < -h * 0.3 ? 'l' : 'b'); }
  for (const s of [-1, 1]) { bar(g, x1 - 2, y + s * (big ? 4 : 2), x1 + 2, y + s * (big ? 3 : 1), s < 0 ? 'l' : 'd', big ? 2 : 1); set(g, x1 - (big ? 5 : 3), y + s * (big ? 4 : 2), 'e'); } for (let k = 0; k < spots; k++) { const u = 0.2 + k / spots * 0.55; set(g, x0 + u * len, y - 2 - k % 3 * 2, 'm'); if (big) set(g, x0 + u * len + 1, y - 2 - k % 3 * 2, 'm'); } return rows(g); });
ART.ray = flat(6, [34, 27], 17, 11, 15, 3, false); PALS.ray = { b: '#5A6FB8', l: '#C3D4FF', d: '#33406F', m: '#A5F0D2', e: '#0B0F15' };
ART.manta = flat(8, [84, 60], 44, 26, 38, 9, true); PALS.manta = { b: '#3D4A78', l: '#9FB4EA', d: '#232C4E', m: '#D8E7FF', e: '#A5F0D2' };

// ---- the light jelly: a bell that opens and shuts, threads that trail. One can look through it
ART.jelly = [0, 1, 2, 3, 4, 5].map((f) => {
  const g = sheet(25, 34), ph = f / 6 * TAU, s = Math.sin(ph), R0 = 9.5 + s * 1.6, H = 10 - s * 1.4, cx = 12, y = 12;
  for (let j = 0; j <= H; j++) { const w = Math.round(R0 * Math.sqrt(1 - (1 - j / H) ** 2 * 0.98)); for (let i = -w; i <= w; i++) { const e = Math.abs(i) >= w - 1 || j < 1; set(g, cx + i, y - H + j, e ? (i < w * 0.3 ? 'l' : 'b') : (i + j) % 2 ? 'd' : i < -w * 0.3 && j < H * 0.6 ? 'b' : 'd'); } }
  for (let i = -Math.round(R0); i <= R0; i++) set(g, cx + i, y + 1 + (Math.abs(i) % 4 < 2 ? 1 : 0), 'l'); for (const i of [-4, 0, 4]) { bar(g, cx + i, y - 6, cx + i * 1.3, y, 'm', 1); set(g, cx + i - 1, y - 5, 'm'); }
  for (const [k, i] of [-8, -5, -2, 1, 4, 7].entries()) { const L = k % 2 ? 19 : 14; for (let j = 0; j < L; j++) { const u = j / L; set(g, cx + i * (R0 / 10.5) + Math.sin(u * 4.5 - ph + k) * u * 3, y + 2 + j, u > 0.82 ? 'l' : k % 2 ? 'm' : 'b'); } } for (const i of [-1, 1]) for (let j = 0; j < 11; j++) set(g, cx + i * (1 + (j % 3 === 1 ? 1 : 0)) + Math.sin(j / 4 - ph) * 1.2, y + 1 + j, 'w');
  return rows(g);
});  PALS.jelly = { b: '#3FA99B', l: '#C9FFEA', d: '#1C5247', m: '#7FE0C4', w: '#D8E7FF' };
ART.pike = body({ size: [78, 22], from: 9, len: 66, y: 11, n: 8, top: (u) => 0.8 + 4.4 * hump(u, 0, 0.5, 1.02, 0.7), low: (u) => 0.8 + 4 * hump(u, 0, 0.52, 1, 0.8), bend: (u, ph) => Math.sin(u * 4.4 + ph) * 2.6 * (1 - u) ** 1.2,
  skin: (u, v, x) => (u > 0.8 && v > 0.48 && v < 0.62 ? (x % 2 ? 'w' : 'k') : v < 0.14 ? 'l' : u < 0.78 && x % 9 < 3 && v < 0.62 ? 'd' : u < 0.8 && v > 0.45 && v < 0.56 && x % 5 === 0 ? 'm' : v > 0.7 ? 'w' : 'b'),
  under: (g, at, ph) => { const [x, y] = at(0), s = Math.sin(ph) * 2; tri(g, [x + 3, y - 1], [x + 1, y + 1], [x - 8, y - 7 + s], 'd'); tri(g, [x + 3, y], [x + 1, y + 1], [x - 7, y + 7 + s], 'd'); bar(g, x + 3, y - 1, x - 8, y - 7 + s, 'l'); },
  over: (g, at, ph) => { const [x, y] = at(0.2), [a, b] = at(0.22), [p, q] = at(0.62); tri(g, [x, y - 3], [x + 9, y - 4], [x - 3, y - 10], 'd'); bar(g, x + 9, y - 4, x - 3, y - 10, 'l'); tri(g, [a, b + 3], [a + 8, b + 3], [a - 3, b + 9], 'd'); tri(g, [p, q + 3], [p + 7, q + 3], [p - 4, q + 8 + Math.sin(ph) * 2], 'd'); const [ex, ey] = at(0.79); for (const [i, j, k] of [[0, 0, 'k'], [1, 0, 'k'], [0, -1, 'y'], [1, -1, 'y'], [2, -1, 'y'], [2, 0, 'y'], [0, 1, 'y'], [1, 1, 'y']] as const) set(g, ex + i, ey - 2 + j, k); } });
PALS.pike = { b: '#6F8FA0', l: '#DCF0EE', d: '#34505E', w: '#D8E7FF', k: '#0B0F15', m: '#A5F0D2', y: '#A5F0D2' };
// ---- on the rocks
one('star', { b: '#B4675E', l: '#FFC9B8', d: '#7E404E' }, `
  ....l....
  ...lbb...
  lllbbbbdd
  .lbblbbd.
  ..bbbbd..
  .lbb.bbd.
  .ll...dd.`, `
  ...ll....
  ...lbb...
  .llbbbbd.
  lbbblbbdd
  ..bbbbd..
  ..bb.bbd.
  .ll...d..`);
one('gem', { s: '#3FA99B', l: '#D6FFF0', d: '#1C5247', b: '#C7BCA8', e: '#0B0F15', f: '#8B8886', m: '#A5F0D2' }, `
  ...l........
  ..lm.l......
  ..lmsmd...e.
  .lmmsmsd.b.e
  .lmssmsd.bb.
  lmmssdmsdbb.
  .bbbbbbbbbb.
  .ffffffffff.`, `
  ...l........
  ..lm.l......
  ..lmsmd....e
  .lmmsmsd..be
  .lmssmsd.bb.
  lmmssdmsdbb.
  bbbbbbbbbbb.
  ffffffffff..`);
// ---- in the gallery, and under the glass
one('mouse', { k: '#B9C2CC', w: '#F08FA0', e: '#0B0F15', l: '#F2F8FF' }, `
  ........ww..
  ....llllwwk.
  ...kkkkkkkek
  wwwkkkkkkkkw
  .....w.w.w..`, `
  ........ww..
  ....llllwwk.
  ...kkkkkkkek
  wwwkkkkkkkkw
  ....w.w.w...`);

// ---- the comet hare: long as a wind, ears back, ice on its feet and its tail
four('hare', { k: '#7F9FE6', l: '#F2F8FF', d: '#34437C', b: '#B8CBF4', e: '#0B0F15', n: '#F08FA0', w: '#FFFFFF' }, { size: [30, 20], torso: `
  ....lllllll...
  ..llkkkkkkkkk.
  .lkkkkbkkbkkkk
  lkkkkkkkkkkkkk
  kkkkkkkkkkkkk.
  .kkkk.wwwwkk..`, body: [5, 8], head: `
  ll..........
  .lkl.ll.....
  ..lkl.lkl...
  ...lkk.lkk..
  ....kkkkkkk.
  ......kkkekk
  ......kkkkkn
  .......wwww.`, at: [11, 2], low: [12, 9], legs: { front: 16, back: 7, y: 14, w: 2, step: 4, run: 8, k: 'k', d: 'd', foot: 'w' }, tail: { x: 6, y: 10, len: 5, up: 0.5, curl: 1, k: 'w', w: 2, tip: 'l' }, sit: `
  ......lk.lk.
  ......lk.lk.
  ......lk.lk.
  ......lkklk.
  ......kkkkk.
  ......kkkekk
  ......kkkkkn
  .......wwww.
  .....lkkkw..
  ....lkkkkw..
  ...lkkbkkk..
  ...lkkkkkd..
  ..wkkkkkkd..
  .wwkkkkkkd..
  ..wkkkwwwdw.`, sleep: `
  ......lllll.....
  ...llkkkkkkkk...
  ..lkkbkkkllllk..
  .wkkkkkkkkkkkek.
  wwkkkkkkkkkkkkkn
  .wkkkkwwwwwwwww.` });
four('goat', { k: '#EEE3C8', l: '#FFFFFF', d: '#8B8886', b: '#8A6A58', e: '#0B0F15', n: '#7E404E', w: '#FFFFFF', h: '#8E969E', c: '#3FA99B' }, { size: [40, 30], torso: `
  ...lllllllllllll..
  .kkkkkkkkkkkkkkkk.
  kkkbbbbkkkkkkkkkkk
  kkbbbbbbkkkkkkkkkk
  kkkbbbbkkkkkkkkkkk
  kkkkkkkkkkkkkkkkkk
  .kkkkkkkkkkkkkkkk.
  ..kkk.dddddd.kkk..`, body: [6, 10], head: `
  ..hh......
  .h.hh.....
  h...hk....
  ..bbkkkk..
  ...bkkekk.
  ...kkkkkkk
  ...kkkkkkn
  ...kkwwww.
  ..cckk.w..
  ..kkkk.w..`, at: [22, 1], low: [24, 16], legs: { front: 20, back: 9, y: 17, w: 2, step: 3.4, run: 7, k: 'k', d: 'd', foot: 'h' }, tail: { x: 7, y: 11, len: 4, up: 0.8, curl: 0.3, k: 'k', w: 2, tip: 'l' }, neck: [22, 12, 26, 19, 5], down: `
  .hh.......
  h.hhkk....
  ..bbkkkk..
  ...kkekkk.
  ....kkkkkk
  .....kkkkn
  ......www.
  .......w..`, sit: `
  ...............hh......
  ..............h.hh.....
  .............h...hk....
  ...............bbkkkk..
  ................bkkekk.
  ................kkkkkkk
  ................kkkkkkn
  ................kkwwww.
  ...............cckk.w..
  ....llllllllllkkkkk.w..
  ..kkkkkkkkkkkkkkkkk....
  .kkkbbbbkkkkkkkkkkk....
  kkkbbbbbbkkkkkkkkkk....
  kkkkbbbbkkkkkkkkkkk....
  .kkkkkkkkkkkkkkkkkhhh..
  ..hhhkkkkkkkkhhhhkkk...`, sleep: `
  ....llllllllll....h....
  ..kkkkkkkkkkkkkkkhhh...
  .kkkbbbbkkkkkkkkbkkkkk.
  kkkbbbbbbkkkkkkkkkkdkkk
  kkkkbbbbkkkkkkkkkkkkkkn
  .kkkkkkkkkkkkkkkkkwwww.
  ..hhhkkkkkkkkhhhhkkk...` });
one('chick', { b: '#F2EBC4', l: '#FFFFFF', d: '#B8AC82', e: '#0B0F15', f: '#C7A888' }, `
  ....ll..
  ...lbeb.
  b..bbbbf
  bbbbbbb.
  .bbbbbb.
  ..dddd..
  ...f.f..`, `
  ....ll..
  ...lbeb.
  b..bbbbf
  bbbbbbb.
  .bbbbbb.
  ..dddd..
  ....f...`);
ART['chick.eat'] = [pic(`
  b.......
  bbbll...
  bbbbbb..
  .bbbbbb.
  ..ddbeb.
  ...f.fbf`), ART.chick![0]!];
one('frog', { b: '#5FAA87', l: '#C8F4DC', d: '#1C5247', w: '#EEFFF6', e: '#0B0F15' }, `
  .......ll...
  ......lweb..
  ...llbbbbbb.
  ..bbbbbbbbbw
  .dbbbbbwwww.
  ddbbdbbwww..
  ddddd.bb.bb.`);
ART['frog.run'] = ART['frog.jump'] = [pic(`
  ..........ll..
  .........lweb.
  ......lbbbbbbb
  ....bbbbbbwwww
  ..ddbbbwwwbb..
  dddd........bb
  dd............`)]; ART['frog.eat'] = [ART.frog![0]!, pic(`
  .......ll........
  ......lweb.......
  ...llbbbbbb......
  ..bbbbbbbbbrrrrrr
  .dbbbbbwwww......
  ddbbdbbwww.......
  ddddd.bb.bb......`)]; PALS.frog!.r = '#F08FA0';
// ---- the owl of the moon: white, wide, without a sound. It sits on the roofs of the garden
bird('owl', { b: '#D8E7FF', g: '#A8BCE8', d: '#5A6AA0', l: '#FFFFFF', e: '#3FA99B', o: '#34437C', t: '#7F9FE6', f: '#8E969E', m: '#7F9FE6' }, { size: [38, 34], body: `
  .............bbbbb..
  ............blllllb.
  tttbbbbbbbbbbllelelb
  ttttbbbbbbbbbllllolb
  ttt.bmbmbmbbbblllb..
  ......lmlmlmll......`, at: [8, 14], root: [10, 2], span: 15, chord: 12, back: 3, k: 'g', d: 'd', tip: 'm' }, ['sit', `
  ..bbbbbbbb..
  .bbllbbllbb.
  .blleblelbb.
  .blllbolllb.
  .bblllllbb..
  .gbbbbbbbg..
  ggblmlmlbgg.
  ggbmlmlmbgg.
  ggblmlmlbgg.
  ggbmlmlmbgg.
  .ggblmlbgg..
  .ggbbbbbgg..
  ...f.f.tt...
  .......tt...`, `
  ..bbbbbbbb..
  .bbbbbbbbbb.
  .bmmmbmmmbb.
  .blllbolllb.
  .bblllllbb..
  .gbbbbbbbg..
  ggblmlmlbgg.
  ggbmlmlmbgg.
  ggblmlmlbgg.
  ggbmlmlmbgg.
  .ggblmlbgg..
  .ggbbbbbgg..
  ...f.f.tt...
  .......tt...`]); ART['owl.sleep'] = [ART['owl.sit']![1]!];
// ---- the turtle that carries a garden: earth and grass on its shell, a small tree, flowers. It walks on four stout legs
const turtle = (f: number, low = 0) => {
  const g = sheet(50, 33), ph = f / 6 * TAU, y = 24, cx = 21, R = 17, top = (i: number) => 9.5 * Math.sqrt(1 - (i / R) ** 2);
  const leg = (far: number, k: string) => { for (const i of [0, 1]) { const q = ph + (i + far) * Math.PI, x = 10 + i * 19 + far * 3, u = Math.max(0, Math.sin(q)) * 1.6; bar(g, x, y + 2, x + Math.cos(q) * 1.8, 31 - u, k, 5); bar(g, x + Math.cos(q) * 1.8, 32 - u, x + Math.cos(q) * 1.8 + 4, 32 - u, far ? 'd' : 'g'); } };
  leg(1, 'g');
  for (let i = 1 - R; i < R; i++) { const h = top(i); for (let j = 0; j <= h; j++) set(g, cx + i, y + 2 - j, j >= h - 1 ? 'n' : (i + 40) % 9 < 1 || j === 4 ? 'd' : j > 5 && i < 0 ? 'l' : 'b'); set(g, cx + i, y + 3, 'w'); if (Math.abs(i) < 14) set(g, cx + i, y + 4, 'd'); for (let j = 0; j <= (i * 7 + 70) % 3; j++) if (Math.abs(i) < 14) set(g, cx + i, y + 1 - h - j, j ? 'm' : 'n'); }
  bar(g, cx - 4, y - 8, cx - 4, y - 13, 't', 2); for (const [i, j, r] of [[-3, -17, 4.6], [-7, -15, 3.2], [1, -15, 3.4]] as const) for (let v = -5; v <= 5; v++) for (let u = -5; u <= 5; u++) if (u * u + v * v < r * r) set(g, cx + i + u, y + j + v, u + v < -r * 0.5 ? 'm' : u + v > r * 0.6 ? 'j' : 'n');   // its tree
  for (const [i, k] of [[7, 'p'], [11, 'q'], [-12, 'p']] as const) { const h = y + 1 - Math.round(top(i)); bar(g, cx + i, h - 1, cx + i, h - 3, 'n'); for (const [a, b, q] of [[-1, 0, k], [1, 0, k], [0, -1, k], [0, 0, 'w']] as const) set(g, cx + i + a, h - 4 + b, q); }
  leg(0, 'k'); const hy = y - 6 + low; bar(g, 35, y + 1, 40, hy + 5, 'k', 3); bar(g, 35, y + 3, 40, hy + 7, 'g'); stamp(g, pic(`
  ..kkkkk..
  .kllllkk.
  klllkekkk
  kkkkkkkkk
  kkkkkkggg
  .ggggg...`), 38, hy); return rows(g);
};
ART.turtle = [0, 1, 2, 3, 4, 5].map((f) => turtle(f)); ART['turtle.still'] = [turtle(0), turtle(0, 1)]; ART['turtle.eat'] = [turtle(0, 8), turtle(0, 7)]; ART['turtle.sleep'] = [turtle(0, 8)];
PALS.turtle = { b: '#4D6A78', l: '#9CC4C8', d: '#2A3C48', w: '#C7BCA8', k: '#6FA08E', g: '#3E6658', n: '#2E7862', m: '#8FD6A8', j: '#1C5247', t: '#6E5A6A', p: '#F08FA0', q: '#D8E7FF', e: '#0B0F15' };
// ---- the moss bear: a water bear that lives in the grass, green all over, and carries nothing
ART.mossbear = [0, 1, 2, 3, 4, 5].map((f) => bear(f, 0, false)); ART['mossbear.still'] = [bear(0, 0, false), bear(0.35, 0, false)]; ART['mossbear.eat'] = [bear(0, 1, false), bear(0.3, 1, false)]; ART['mossbear.sleep'] = ART['mossbear.flee'] = [BALL]; PALS.mossbear = { ...BEAR, b: '#A5D8C0', s: '#5FAA87', d: '#2E7862' };

// ---- what they do. Each has a way out: who has walls round it goes in at a door, a crack or a hole when its time is over, in cells of the towns; the others fly off the screen
type Way = [number, number?] | null;
const WALL = px(1085);   // the glass of the garden: nobody outside gets past it
const out = (c: any, w: any): number => { const R = w.cam + w.W; if (c.x > WALL) return WW - 20; c.exit ??= w.cam < 300 || (c.x > w.cam + w.W / 2 && R + 260 < WALL) ? 1 : -1; return c.exit > 0 ? R + 260 : Math.max(20, w.cam - 260); };
const guest = (way: Way, own?: Meet): Meet => (w, c, dt, fd) => {
  if (!(c.until < w.t) || c.via) return own?.(w, c, dt, fd) ?? null;
  c.pose = c.path = null; if (c.S.space === 'air') c.sit = c.on = null;
  const gx = (way ? px(way[0]) : out(c, w)) - c.x, gy = c.S.space === 'air' ? (way?.[1] ? py(w, way[1]) - c.y : Math.sin(c.ph * 0.5) * 12) : 0;
  if (Math.hypot(gx, gy) < 14) { if (c.sp === 'frog') spray(w, c.x, c.y, 8, '#7F9FE6', 60); kill(w, c); return still(); }
  return { gx, gy, k: c.S.v < 9 ? 3 : fd < Infinity ? 1.9 : 1, mode: fd < Infinity ? 'flee' : 'roam', first: true };
};

const LAMPS: [number, number][] = [[290, 134], [892, 92], [956, 148], [1430, 174]];
const sunmoth: Meet = (w, c) => { // round and round a lamp
  const [X, y] = LAMPS[c.lamp ??= LAMPS.reduce((b, l, i) => (Math.abs(px(l[0]) - c.x) < Math.abs(px(LAMPS[b]![0]) - c.x) ? i : b), 0)]!, a = c.ph * 1.4 + c.seed, r = 16 + Math.sin(c.ph * 0.7) * 7, gx = px(X) + Math.cos(a) * r * 1.6 - c.x, gy = py(w, y) + Math.sin(a * 1.3) * r - c.y;
  return { gx, gy, k: clamp(Math.hypot(gx, gy) / 14, 0.25, 2.2), mode: 'roam', turn: 1.6 };
};
const comet: Meet = (w, c, dt) => { if (w.dice() < dt * 9) w.bubbles.push({ x: c.x - c.dir * 50, y: c.y + (w.dice() - 0.5) * 12, vx: -c.vx * 0.05, vy: (w.dice() - 0.5) * 9, ph: 0, big: false, col: '#D8E7FF', until: w.t + 0.8 }); return null; };   // crumbs of ice behind it
const mouse: Meet = (w, c, _dt, fd) => { if (fd < Infinity && near(w, c, ['cat'], 140)) { c.until = w.t - 1; cry(c, '!'); saw(w, 'a mouse runs into its hole before a cat'); } return null; };
const chick: Meet = (w, c, _dt, fd) => { // they keep by a hen, one behind the other
  const o = fd < 40 ? null : near(w, c, ['hen'], 900); if (!o) return null; const d = o.x - o.dir * (22 + (c.slot ?? 0) % 3 * 13) - c.x; const was = c.beside; c.beside = Math.abs(d) < (was ? 22 : 6); if (c.beside && !was) saw(w, 'chicks keep by the hen');
  return c.beside ? still(Math.sin(w.t * 1.7 + c.id * 2) > 0.2 ? 'graze' : 'rest') : { gx: d, gy: 0, k: clamp(Math.abs(d) / 20, 0.3, 1.9), mode: 'roam' };
};
const goat: Meet = (w, c, dt, fd) => { // it eats the flowers, until somebody sees it
  if (fd < Infinity) { c.nibbles = 0; c.pose = null; return null; } if (c.scold > w.t) { const d = c.runs - c.x; return Math.abs(d) > 12 ? { gx: d, gy: 0, k: 2.6, mode: 'flee' } : still(); }
  if (c.nibbles > w.t) {
    c.pose = 'eat'; const o = w.rnd() < dt * 0.5 ? person(w, c.x, c.y, 210, (q) => free(q) && ['gardener', 'keeper', 'elder'].includes(q.sp)) : null;
    if (o) { act(w, o, 'wave', 2.4, c.x); cry(o, '!', 2); cry(c, '!'); c.nibbles = 0; c.pose = null; c.scold = w.t + 5; c.runs = clamp(c.x + Math.sign(c.x - o.x || 1) * 190, px(1108), px(1230)); c.cool2 = w.t + 40; saw(w, 'somebody drives the goat off the flowers'); } return still('graze');
  }
  if (c.nibbles) { c.nibbles = 0; c.pose = null; c.cool2 = w.t + 25 + w.rnd() * 30; cry(c, '♥'); return null; } if (w.t < c.cool2 || w.rnd() > dt * 0.5) return null;
  c.nibbles = w.t + 5 + w.rnd() * 8; saw(w, 'the goat eats flowers'); return still('graze');
};
const TUNNEL: Way = [1103], HOUSE: Way = [1193];
export const guests: Record<string, Meet> = {
  krill: guest(null), spark: guest(null), sunmoth: guest(null, sunmoth), jelly: guest(null), ray: guest(null), comet: guest(null, comet), pike: guest(null), manta: guest(null),
  star: guest([174]), gem: guest([1472]),                                            // over the edge of its rock; among the crystals, where nobody can tell it from them
  mouse: guest([871], mouse), chick: guest([1118], chick), hare: guest(HOUSE), frog: guest([1172]), owl: guest([1199, 150]), goat: guest(TUNNEL, goat), turtle: guest(TUNNEL), mossbear: guest(TUNNEL),   // a hole behind the plant; the doors of the houses, the pond, a roof, the way to the docks
};
