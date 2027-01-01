// People, drawn finer than the engine's own: about thirty rows of two pixels, as tall as the doors of Neon rain and of Orbit ask. One maker for both worlds. The engine keeps their minds, days and loads (folk.ts);
// here is only what one looks like while doing something. A figure is made from its dress once for each step of each act and kept. Nose to the right, the feet on the last row. No canvas here.
import { h2, hashText, mix } from '../core.ts';
import { bar, pic, rows, set, sheet, stamp } from './neon-rig.ts';
import type { Grid, Rows } from './neon-rig.ts';

// size: 1 grown up, 0.6 to 0.8 a child. long: how far the coat falls below the hip. wide: a heavy one. hold: what is in the hand while nothing else is. on: what is worn over the coat.
export interface Look { coat: string; trim?: string; legs?: string; skin?: string; hair?: string; cut?: 'short' | 'long' | 'bun' | 'bald' | 'curl' | 'tail'; head?: string; headCol?: string; hold?: string; brolly?: string; size?: number; long?: number; wide?: number; old?: boolean; chair?: boolean; child?: boolean; skirt?: boolean; on?: 'pack' | 'box' | 'apron' | 'scarf' | 'bag' | 'suit' | 'vest'; beard?: boolean; glow?: string }
export interface Figure { rows: Rows; pal: Record<string, string>; hand: [number, number] }
export const PX = 2, FW = 44, FH = 50, CX = 20;   // the size of every picture, and the column of the body

const HATS: Record<string, [string, number, number]> = { // over the head, whose upper left corner is 0, 0; it is seven wide
  cap: [`
    .HHHHH...
    HHHHHHH..
    HHHHHHHHH`, -1, -1], beanie: [`
    ..HHHH.
    .HHHHHH
    .HJHJHJ`, -1, -1], straw: [`
    ....HH....
    ..HHHHHH..
    HHHHHHHHHH
    .JJJJJJJJ.`, -2, -2], brim: [`
    ..HHHHH..
    ..HHHHH..
    ..JJJJJ..
    HHHHHHHHH`, -1, -3], cook: [`
    .HHHHHH.
    HHHHHHHH
    HHHHHHHH
    .JJJJJJ.`, -1, -3], hood: [`
    ..HHHHH..
    .HHHHHHH.
    .HHHJJJJ.
    HHHJ.....
    HHHJ.....
    HHHJ.....
    HHHHJ....
    .HHHHJ...`, -2, -1], hard: [`
    ..HHHH...
    .HHJHHH..
    .HHJHHHH.
    HHHHHHHHH`, -1, -2], phones: [`
    ..HHH..
    .H...H.
    HH.....
    HH.....`, -1, 1], ears: [`
    .H...H.
    HHH.HHH`, 0, -2], crown: [`
    .H.H.H.
    .HHHHH.`, 0, -1], veil: [`
    .HHHHH..
    HHHHHHH.
    HHH.....
    HHH.....
    HHHH....
    .HHHH...
    .HHHHH..`, -1, -1] };
const WORDS: Record<string, string> = { throw: 'toss', lift: 'kneel', listen: 'stand', give: 'give', sell: 'give', buy: 'give', bring: 'give', cook: 'stir', bake: 'stir', drink: 'eat', wait: 'stand', shelter: 'stand', rest: 'stand', carry: 'walk', drum: 'drum', music: 'strum', repair: 'work', mend: 'work', weld: 'work', dig: 'work', hammer: 'work', clean: 'wipe', wash: 'wipe', polish: 'wipe', plant: 'kneel', pick: 'kneel', pet: 'kneel', feed: 'toss', call: 'phone', photo: 'aim', watch: 'look', study: 'look', guard: 'stand', point: 'wave', greet: 'wave', bow: 'bow', skate: 'skate', slide: 'skate', sleep: 'lie', splash: 'jump' };
export const FRAMES: Record<string, [number, number]> = { walk: [6, 8], run: [6, 12], jump: [2, 3], stand: [4, 0.8], work: [4, 5], sweep: [4, 4], wave: [2, 5], talk: [4, 2.4], dance: [4, 4.4], climb: [4, 6], stir: [4, 5], eat: [4, 2.4], drum: [2, 7], strum: [4, 6], give: [2, 1.2], fish: [2, 0.6], look: [2, 0.5], wipe: [4, 5], kneel: [2, 2], toss: [4, 2.6], phone: [2, 0.6], aim: [2, 0.4], read: [2, 0.4], sit: [2, 0.5], bow: [2, 0.7], skate: [6, 3], lie: [2, 0.7] };
export const actOf = (does: string) => { const a = WORDS[does] ?? does; return FRAMES[a] ? a : 'work'; };

export function draw(d: Look, act: string, f: number, up: boolean, load: boolean): { rows: Rows; hand: [number, number] } {
  const g: Grid = sheet(FW, FH), size = d.size ?? 1, kid = size < 0.85, foot = FH - 1, leg = Math.round((kid ? 13 : 12) * size), body = Math.round(11 * (kid ? size * 0.95 : size)), wide = Math.round((kid ? 7 : 8) * (kid ? Math.max(0.8, size) : 1)) + (d.wide ?? 0), sits = act === 'sit' || act === 'fish' || !!d.chair, suit = d.on === 'suit';
  if (act === 'lie' && !d.chair) return { rows: lying(g, d, f, foot), hand: [30, foot] };
  const low = act === 'kneel' ? leg * 0.55 : sits ? leg * 0.42 : act === 'bow' ? 1 : act === 'skate' ? 2 : act === 'dance' ? (f % 2) * 1.6 : act === 'jump' ? -2 : act === 'walk' ? (f % 3 === 1 ? -0.6 : 0) : act === 'run' ? (f % 3 === 1 ? -1.6 : 0) : 0, hip = Math.round(foot - leg + low - (d.chair ? 2 : 0)), lean = (d.old ? 2 : 0) + (act === 'run' ? 2 : act === 'skate' ? 2 : act === 'bow' ? 4 : act === 'kneel' ? 3 : act === 'wipe' || act === 'sweep' ? 1 : 0), top = hip - body, x0 = CX - (wide >> 1);
  // ---- legs: the far one first. A foot goes round: back along the ground, forward through the air
  const limb = (k: string, shoe: string, hx: number, fx: number, fy: number, bend: number) => { const kx = (hx + fx) / 2 + bend, ky = (hip + fy) / 2 - Math.abs(bend) * 0.2, w = suit ? 4 : 3; bar(g, hx, hip, kx, ky, k, w); bar(g, kx, ky, fx, fy - 1, k, w); bar(g, fx, fy, fx + (kid ? 3 : 4), fy, shoe); };
  const near = CX - 1, far = CX - 2, stride = (kid ? 4 : 5) * (d.old ? 0.6 : 1);
  if (d.chair) { bar(g, near, hip + 1, near + 6, hip + 2, 'l', 3); bar(g, near + 6, hip + 2, near + 8, foot - 3, 'l', 3); bar(g, near + 7, foot - 2, near + 11, foot - 2, 'b'); }
  else if (act === 'kneel') { bar(g, far, hip, far + 5, hip + 2, 'L', 3); bar(g, far + 5, hip + 2, far + 5, foot - 1, 'L', 3); bar(g, far + 5, foot, far + 9, foot, 'b'); bar(g, near, hip, near + 1, foot - 1, 'l', 3); bar(g, near - 6, foot - 1, near + 2, foot - 1, 'l'); bar(g, near - 7, foot, near - 3, foot, 'b'); }
  else if (sits) { for (const [x, k] of [[far, 'L'], [near, 'l']] as const) { bar(g, x, hip + 1, x + 6, hip + 1, k, 2); bar(g, x, hip + 2, x + 6, hip + 2, k, 2); bar(g, x + 5, hip + 2, x + 6, foot - 1, k, 3); bar(g, x + 6, foot, x + 9, foot, 'b'); } }
  else {
    const go = act === 'walk' ? [stride, 2] : act === 'run' ? [stride * 1.5, 5] : null;
    for (const [n, x, k, s] of [[1, far, 'L', 'B'], [0, near, 'l', 'b']] as const) {
      if (go) { const a = (f / 6 + n * 0.5) * Math.PI * 2, fx = x - 1 + Math.cos(a) * go[0]!, lift = Math.max(0, Math.sin(a)) * go[1]!; limb(k, s, x, fx, foot - lift, lift > 0.5 ? (act === 'run' ? 3 : 1.6) : 0.3); }
      else if (act === 'skate') { const a = (f / 6 + n * 0.5) * Math.PI * 2; limb(k, s, x, x - 1 + Math.cos(a) * 5, foot - Math.max(0, Math.sin(a)) * 2, 1.4); }
      else if (act === 'climb') limb(k, s, x, x + 1, foot - ((f + n * 2) % 4 < 2 ? 4 : 0), (f + n * 2) % 4 < 2 ? 3 : 0);
      else if (act === 'jump') limb(k, s, x, x - 3 + n * 5, foot - 3 - n * 2, 3);
      else if (act === 'dance') limb(k, s, x, x - 2 + n * 5 + (f < 2 ? -1 : 1), foot - (f === n * 2 + 1 ? 4 : 0), f === n * 2 + 1 ? 3 : 0.4);
      else limb(k, s, x, x - 1 + n * 3 - (act === 'work' || act === 'sweep' ? 1 - n * 2 : 0), foot, 0.2);
    }
  }
  // ---- the far arm, behind the body
  const sx = CX + lean * 0.8, sy = top + 2, reach = kid ? 0.72 * size + 0.2 : 1, arm = (hx: number, hy: number, k: string, hand = true, w = 3) => { const ex = (sx + hx) / 2 - 1, ey = (sy + hy) / 2 + 1.4; bar(g, sx - 1, sy, ex, ey, k, w); bar(g, ex, ey, hx - 1, hy, k, w - (suit ? 0 : 1)); if (hand) { bar(g, hx, hy, hx + 1, hy, 's'); bar(g, hx, hy + 1, hx + 1, hy + 1, 's'); } };
  const swing = act === 'walk' || act === 'run' ? Math.cos(f / 6 * Math.PI * 2) : 0, long = Math.round(9 * reach), at = (x: number, y: number): [number, number] => [sx + x * reach, sy + y * reach];
  const back: [number, number] | null = act === 'walk' ? at(-swing * -4, 9) : act === 'run' ? at(swing * 6 + 2, 5) : act === 'dance' ? at(f < 2 ? 7 : 5, f % 2 ? -6 : 3) : act === 'climb' ? at(6, f < 2 ? -7 : -1) : act === 'strum' ? at(9, 1) : act === 'drum' ? at(8, f ? 3 : 7) : act === 'aim' || act === 'stir' || act === 'sweep' || act === 'wipe' || act === 'read' ? at(7, 4) : act === 'skate' ? at(-6, 4) : null;
  if (back) arm(back[0], back[1], 'C', true, 2);
  if (d.on === 'pack' || suit) { const w = suit ? 6 : 5; for (let j = 0; j < body - 1; j++) bar(g, x0 - w + 1 + (j < 2 ? lean * 0.8 : lean * 0.4), top + 1 + j, x0 + 1, top + 1 + j, j === 0 ? 'q' : 'Q'); }
  if (d.on === 'box') { for (let j = 0; j < 12; j++) bar(g, x0 - 9 + lean, top - 1 + j, x0 + lean, top - 1 + j, j === 0 ? 'q' : j === 6 ? 'q' : 'Q'); }
  // ---- the coat
  const fall = d.long ?? (d.skirt ? Math.round(leg * 0.55) : 1), flare = d.skirt ? 2.4 : d.long ? 1 : 0;
  for (let j = 0; j <= body + (sits || act === 'kneel' ? 1 : fall); j++) { const u = j / body, w = wide - (j === 0 ? 2 : 0) + (u > 1 ? flare * (j - body) / Math.max(1, fall) * 2 : 0), dx = lean * (1 - Math.min(1, u)) + (j > body ? -swing * 0.8 : 0), x = x0 + (wide - w) / 2 + dx; bar(g, x, top + j, x + w - 1, top + j, 'c'); bar(g, x, top + j, x + 1, top + j, 'C'); set(g, x + w - 1, top + j, 'a'); if (u > 1 && j === body + fall) bar(g, x, top + j, x + w - 1, top + j, 'C'); }
  if (d.trim) { bar(g, x0 + wide / 2 + 1 + lean, top + 1, x0 + wide / 2 + 1, hip, 't'); }
  if (d.on === 'apron') for (let j = 3; j < body + 4; j++) bar(g, x0 + 3 + (j < 5 ? lean * 0.6 : 0), top + j, x0 + wide - 1, top + j, j === 3 ? 'Q' : 'q'); if (d.on === 'vest') for (let j = 1; j < body - 1; j++) { bar(g, x0 + 1 + lean * 0.6, top + j, x0 + wide - 1 + lean * 0.6, top + j, 'q'); if (j === 4 || j === 7) bar(g, x0 + 1 + lean * 0.6, top + j, x0 + wide - 1 + lean * 0.6, top + j, 'Q'); }
  if (d.on === 'bag') { bar(g, x0 + 1 + lean, top + 1, x0 + wide - 1, hip - 2, 'Q'); for (let j = 0; j < 5; j++) bar(g, x0 - 2, hip - 3 + j, x0 + 3, hip - 3 + j, j ? 'Q' : 'q'); } if (suit) { bar(g, x0 + 1, hip, x0 + wide - 1, hip, 'q'); bar(g, x0 + wide - 4 + lean, top + 4, x0 + wide - 2 + lean, top + 4, 'G'); set(g, x0 + wide - 3 + lean, top + 6, 'G'); }
  // ---- the head
  const tilt = act === 'look' ? -1 : act === 'bow' || act === 'kneel' ? 2 : act === 'read' || act === 'phone' ? 1 : 0, nod = (act === 'talk' && f === 1) || (act === 'stand' && f === 3) || (act === 'eat' && f === 1) || (act === 'strum' && f % 2) ? 1 : 0, hx = Math.round(CX - 3 + lean * 1.25 + (tilt < 0 ? -1 : 0)), hy = top - (kid ? 7 : 8) + nod + (tilt > 0 ? 1 : 0), hh = kid ? 7 : 8;
  if (d.cut === 'long' && d.head !== 'hood') for (let j = 3; j < 12; j++) bar(g, hx - 1, hy + j, hx + (j > 7 ? 1 : 2), hy + j, j > 9 ? 'h' : 'j'); if (d.cut === 'tail') { bar(g, hx - 1, hy + 2, hx - 3 - (act === 'run' ? 3 : 0), hy + 7 - (act === 'run' ? 3 : 0), 'j', 2); }
  bar(g, CX - 1 + lean, top - 1, CX + 1 + lean, top - 1, 'S');
  for (let j = 0; j < hh; j++) { const w = j === 0 || j === hh - 1 ? 5 : 7, x = hx + (j === 0 ? 1 : j === hh - 1 ? 1 : 0); bar(g, x, hy + j, x + w - 1, hy + j, 's'); if (j > 1) bar(g, x, hy + j, x + 1, hy + j, 'S'); }
  const face = tilt < 0 ? 1 : 0; set(g, hx + 5, hy + 4 - face, 'e'); set(g, hx + 5, hy + 3 - face, act === 'talk' && f === 2 ? 's' : 'e'); set(g, hx + 7, hy + 5 - face, 's'); if ((act === 'talk' && f % 2) || act === 'wave' || act === 'dance') set(g, hx + 5, hy + 6 - face, 'e');
  if (d.cut !== 'bald') { bar(g, hx + 1, hy, hx + 5, hy, 'h'); bar(g, hx, hy + 1, hx + 6, hy + 1, 'h'); bar(g, hx, hy + 2, hx + (d.cut === 'curl' ? 5 : 3), hy + 2, 'h'); for (let j = 3; j < 6; j++) bar(g, hx, hy + j, hx + 1, hy + j, j < 5 ? 'h' : 'j'); set(g, hx + 4, hy, 'i'); set(g, hx + 5, hy + 1, 'i'); if (d.cut === 'curl') { bar(g, hx, hy - 1, hx + 5, hy - 1, 'h'); bar(g, hx - 1, hy + 1, hx - 1, hy + 5, 'h'); set(g, hx + 2, hy - 1, 'i'); } if (d.cut === 'bun') { bar(g, hx - 1, hy - 2, hx + 1, hy - 2, 'h'); bar(g, hx - 2, hy - 1, hx + 1, hy - 1, 'h'); } }
  if (d.beard) { bar(g, hx + 2, hy + 6, hx + 5, hy + 6, 'j'); bar(g, hx + 3, hy + 7, hx + 5, hy + 7, 'j'); }
  const hat = d.head && HATS[d.head]; if (hat) stamp(g, pic(hat[0]), hx + hat[1], hy + hat[2] - (d.head === 'hood' ? 0 : 1)); if (d.on === 'scarf') { bar(g, CX - 4 + lean, top - 1, CX + 4 + lean, top - 1, 'q'); bar(g, CX - 4 + lean, top, CX + 3 + lean, top, 'Q'); bar(g, CX - 5 + lean, top + 1, CX - 6 - Math.abs(swing) * 2, top + 6, 'q', 2); }
  if (suit) { const cx = hx + 3, cy = hy + 3.5, r = kid ? 6 : 7; for (let a = 0; a < 44; a++) { const q = a / 44 * Math.PI * 2; if (Math.sin(q) < 0.82) set(g, cx + Math.cos(q) * r, cy + Math.sin(q) * r, q > 3.3 && q < 5 ? 'g' : 'k'); } set(g, cx + 3, cy - 4, 'g'); set(g, cx + 4, cy - 3, 'g'); set(g, cx + 4, cy - 2, 'g'); bar(g, CX - 5 + lean, top, CX + 4 + lean, top, 'q'); }
  // ---- the near arm, and what is in its hand
  const tool = act === 'fish' ? 'rod' : act === 'sweep' ? 'broom' : act === 'read' ? 'paper' : act === 'phone' ? 'phone' : act === 'aim' ? 'camera' : act === 'strum' ? 'strings' : act === 'drum' ? 'drum' : act === 'wipe' ? 'cloth' : act === 'toss' ? 'bag' : act === 'eat' ? (d.hold === 'cup' ? 'cup' : 'bowl') : act === 'work' && !WORK.has(d.hold ?? '') ? 'hammer' : act === 'stir' && !d.hold ? 'ladle' : d.hold === 'umbrella' && !['walk', 'stand', 'talk', 'look'].includes(act) ? undefined : d.hold;
  const h: [number, number] = up || load ? at(6, 5) : act === 'walk' ? (tool && !LOW.has(tool) ? at(6, 6) : at(-swing * 4, 9)) : act === 'run' ? at(-swing * 6 + 2, 5) : act === 'work' ? at([5, 8, 9, 8][f]!, [-6, -2, 6, 5][f]!) : act === 'sweep' ? at([5, 7, 9, 7][f]!, 6) : act === 'wave' ? at(6, f ? -8 : -6) : act === 'talk' ? at(f === 3 ? 7 : 5, f === 3 ? 2 : 6) : act === 'dance' ? at(f < 2 ? -6 : 8, f % 2 ? 4 : -7) : act === 'climb' ? at(6, f < 2 ? -1 : -7) : act === 'stir' ? at(8 + (f === 1 ? 1 : f === 3 ? -1 : 0), 5 + (f > 1 ? 1 : 0)) : act === 'eat' ? at(5, f % 2 ? -1 : 4) : act === 'drum' ? at(8, f ? 7 : 3) : act === 'strum' ? at(3, 6 + (f % 2) * 2) : act === 'give' ? at(8, f ? 3 : 4) : act === 'wipe' ? at([7, 9, 8, 6][f]!, [-5, -2, 2, -1][f]!) : act === 'kneel' ? at(6, 8 + f) : act === 'toss' ? at([3, 7, 9, 5][f]!, [6, 3, 0, 4][f]!) : act === 'phone' ? at(4, -3) : act === 'aim' ? at(6, -3) : act === 'read' ? at(6, 3) : act === 'fish' ? at(8, 4) : act === 'jump' ? at(4, -7) : act === 'skate' ? at(6, 3) : act === 'bow' ? at(2, 9) : act === 'sit' ? at(6, 6) : tool && !LOW.has(tool) ? at(6, 6) : at(1, long);
  h[0] = Math.round(h[0]); h[1] = Math.round(h[1]);
  if (tool && BEHIND.has(tool)) item(g, tool, h, f, foot, d, up);
  arm(h[0], h[1], 'a'); bar(g, sx - 1, sy, sx - 1, sy + 3, 'c'); if (d.child) { const cx = CX + 3 + lean, cy = top - 2; bar(g, cx, cy, cx + 3, cy, 'z'); bar(g, cx - 1, cy + 1, cx + 3, cy + 1, 'z'); for (let j = 2; j < 5; j++) bar(g, cx, cy + j, cx + 3, cy + j, 's'); set(g, cx + 3, cy + 3, 'e'); for (let j = 5; j < 11; j++) bar(g, cx - 1, cy + j, cx + 3, cy + j, 'Z'); bar(g, sx, sy + 5, cx + 3, cy + 9, 'a', 2); }
  if (tool && !BEHIND.has(tool)) item(g, tool, h, f, foot, d, up);
  if (up) brolly(g, h[0], h[1], hy - 3);
  if (d.chair) { bar(g, CX - 7, hip - 7, CX - 6, hip + 2, 'x', 2); bar(g, CX - 9, hip - 7, CX - 6, hip - 7, 'x'); bar(g, CX - 6, hip + 3, CX + 4, hip + 3, 'x'); bar(g, CX + 4, hip + 3, CX + 8, foot - 1, 'x'); for (let a = 0; a < 40; a++) { const q = a / 40 * Math.PI * 2; set(g, CX - 2 + Math.cos(q) * 7, foot - 7 + Math.sin(q) * 7, 'm'); } for (let k = 0; k < 3; k++) { const q = k * 1.05 + (act === 'walk' ? f * 0.35 : 0); bar(g, CX - 2 - Math.cos(q) * 6, foot - 7 - Math.sin(q) * 6, CX - 2 + Math.cos(q) * 6, foot - 7 + Math.sin(q) * 6, 'x'); } bar(g, CX + 7, foot - 2, CX + 9, foot - 2, 'm'); bar(g, CX + 7, foot, CX + 9, foot, 'm'); set(g, CX + 6, foot - 1, 'm'); set(g, CX + 10, foot - 1, 'm'); }
  return { rows: rows(g), hand: h };
}
const LOW = new Set(['case', 'basket', 'bucket', 'board', 'umbrella', 'sack']), WORK = new Set(['wrench', 'torch', 'drill', 'ladle', 'hoe', 'pick', 'brush', 'mop']), BEHIND = new Set(['strings', 'drum', 'umbrella', 'board']);
function item(g: Grid, k: string, [x, y]: [number, number], f: number, foot: number, _d: Look, up: boolean) {
  if (k === 'umbrella') { if (!up) { bar(g, x + 1, y - 3, x - 1, Math.min(foot - 1, y + 10), 'U', 2); set(g, x + 2, y - 4, 'w'); } return; }
  if (up && LOW.has(k)) return;
  if (k === 'hammer' || k === 'wrench' || k === 'brush') { bar(g, x + 1, y + 1, x + 3, y - 4, 'w'); bar(g, x + 1, y - 5, x + 5, y - 5, k === 'brush' ? 'P' : 'm'); bar(g, x + 1, y - 4, x + 5, y - 4, 'm'); }
  else if (k === 'pick' || k === 'hoe') { bar(g, x - 2, y + 4, x + 5, y - 8, 'w'); bar(g, x + 1, y - 9, x + 9, y - 6, 'm', 1); bar(g, x + 1, y - 8, x + 3, y - 8, 'm'); }
  else if (k === 'drill') { for (let j = 0; j < 4; j++) bar(g, x - 1, y - 1 + j, x + 5, y - 1 + j, j ? 'Q' : 'q'); bar(g, x + 6, y + (f % 2), x + 11, y + (f % 2), 'm'); set(g, x + 12, y + (f % 2), 'P'); }
  else if (k === 'torch') { bar(g, x + 1, y, x + 5, y + 1, 'm'); if (f % 2) { set(g, x + 7, y + 1, 'Y'); set(g, x + 8, y + 3, 'y'); set(g, x + 9, y, 'y'); } set(g, x + 6, y + 1, 'Y'); }
  else if (k === 'mop' || k === 'broom') { const fx = x + [3, 6, 9, 6][f % 4]!; bar(g, x - 3, y - 8, fx, foot - 3, 'w'); for (let j = 0; j < 4; j++) bar(g, fx - 1 - j, foot - 3 + j, fx + 1 + j, foot - 3 + j, j % 2 ? 'W' : 'P'); }
  else if (k === 'stick') bar(g, x + 1, y - 1, x + 2, foot, 'w');
  else if (k === 'lantern') { bar(g, x + 1, y + 2, x + 1, y + 3, 'w'); for (let j = 0; j < 5; j++) bar(g, x - 1, y + 4 + j, x + 3, y + 4 + j, j === 0 || j === 4 ? 'm' : 'y'); bar(g, x + 1, y + 5, x + 1, y + 7, 'Y'); }
  else if (k === 'basket') { bar(g, x - 2, y + 2, x - 2, y + 5, 'w'); bar(g, x + 4, y + 2, x + 4, y + 5, 'w'); for (let j = 0; j < 5; j++) bar(g, x - 3 + (j > 3 ? 1 : 0), y + 5 + j, x + 5 - (j > 3 ? 1 : 0), y + 5 + j, j % 2 ? 'W' : 'w'); bar(g, x - 1, y + 4, x + 3, y + 4, 'v'); }
  else if (k === 'case' || k === 'sack') { bar(g, x - 1, y + 2, x + 3, y + 2, 'm'); for (let j = 0; j < 7; j++) bar(g, x - 4, y + 3 + j, x + 6, y + 3 + j, j === 0 ? 'q' : j === 3 ? 'm' : 'Q'); }
  else if (k === 'bucket') { bar(g, x - 1, y + 2, x - 2, y + 5, 'm'); bar(g, x + 2, y + 2, x + 3, y + 5, 'm'); for (let j = 0; j < 5; j++) bar(g, x - 2 + (j > 2 ? 1 : 0), y + 5 + j, x + 3 - (j > 2 ? 1 : 0), y + 5 + j, j ? 'q' : 'P'); }
  else if (k === 'can') { for (let j = 0; j < 4; j++) bar(g, x, y + j, x + 5, y + j, 'q'); bar(g, x + 5, y + 2, x + 10, y - 2, 'q'); if (f % 2) { set(g, x + 11, y, 'P'); set(g, x + 12, y + 3, 'P'); } else { set(g, x + 11, y + 1, 'P'); set(g, x + 12, y + 5, 'P'); } }
  else if (k === 'rod') { bar(g, x - 2, y + 2, x + 13, y - 13 - f, 'w'); bar(g, x + 13, y - 13 - f, x + 14, y - 2, 'P'); }
  else if (k === 'paper') { for (let j = 0; j < 6; j++) bar(g, x - 1, y - 5 + j, x + 6, y - 5 + j, j === 2 || j === 4 ? 'm' : 'P'); }
  else if (k === 'phone') { bar(g, x + 1, y - 3, x + 1, y, 'x'); bar(g, x + 2, y - 3, x + 2, y - 1, 'G'); }
  else if (k === 'pad') { for (let j = 0; j < 5; j++) bar(g, x, y - 4 + j, x + 5, y - 4 + j, j === 0 || j === 4 ? 'x' : 'G'); }
  else if (k === 'camera') { for (let j = 0; j < 4; j++) bar(g, x, y - 1 + j, x + 5, y - 1 + j, 'x'); bar(g, x + 6, y, x + 7, y, 'm'); bar(g, x + 6, y + 1, x + 7, y + 1, 'm'); set(g, x + 4, y - 2, f ? 'G' : 'x'); }
  else if (k === 'strings') { for (let j = -3; j <= 3; j++) bar(g, x - 2 - (j % 2 ? 0 : 1), y + j, x + 4, y + j, j === -3 ? 'W' : 'w'); bar(g, x + 4, y - 1, x + 15, y - 8, 'w', 2); bar(g, x + 14, y - 10, x + 16, y - 8, 'W'); set(g, x + 1, y, 'x'); }
  else if (k === 'drum') { for (let j = 0; j < 8; j++) bar(g, CX + 3, foot - 17 + j, CX + 13, foot - 17 + j, j === 0 ? 'P' : j === 1 ? 'm' : 'Q'); }
  else if (k === 'cloth') { bar(g, x + 1, y - 1, x + 5, y - 1, 'P'); bar(g, x + 1, y, x + 5, y + 1, 'P'); }
  else if (k === 'bag') { bar(g, CX - 1, foot - 17, CX + 3, foot - 17, 'q'); for (let j = 0; j < 4; j++) bar(g, CX - 1, foot - 16 + j, CX + 3, foot - 16 + j, 'Q'); if (f === 2) { set(g, x + 3, y, 'P'); set(g, x + 5, y + 2, 'P'); } if (f === 3) { set(g, x + 6, y + 5, 'P'); set(g, x + 9, y + 9, 'P'); } }
  else if (k === 'ladle') { bar(g, x, y, x + 4, y + 5, 'm'); bar(g, x + 3, y + 5, x + 6, y + 5, 'm'); }
  else if (k === 'bowl') { bar(g, x - 1, y - 1, x + 5, y - 1, 'P'); bar(g, x, y, x + 4, y, 'q'); bar(g, x + 1, y + 1, x + 3, y + 1, 'q'); }
  else if (k === 'cup') { for (let j = 0; j < 4; j++) bar(g, x + 1, y - 2 + j, x + 3, y - 2 + j, j ? 'q' : 'P'); }
  else if (k === 'tray') { bar(g, x - 2, y - 1, x + 9, y - 1, 'm'); bar(g, x, y - 3, x + 2, y - 2, 'v'); bar(g, x + 5, y - 3, x + 7, y - 2, 'v'); }
  else if (k === 'loaf') { for (let j = 0; j < 3; j++) bar(g, x - (j === 1 ? 1 : 0), y - 3 + j, x + 6 + (j === 1 ? 1 : 0), y - 3 + j, 'v'); }
  else if (k === 'flower') { bar(g, x + 1, y, x + 2, y - 4, 'V'); bar(g, x + 1, y - 6, x + 3, y - 6, 'v'); bar(g, x + 1, y - 5, x + 3, y - 5, 'v'); }
  else if (k === 'balloon') { bar(g, x + 1, y, x + 3, y - 14, 'P'); for (let j = -5; j <= 5; j++) { const w = Math.round(4.4 * Math.sqrt(1 - (j / 5.6) ** 2)); bar(g, x + 3 - w, y - 19 + j, x + 3 + w, y - 19 + j, 'v'); } bar(g, x + 1, y - 22, x + 1, y - 20, 'P'); }
  else if (k === 'board') { bar(g, x - 1, y - 8, x + 2, y + 6, 'v', 2); }
  else if (k === 'glass') { bar(g, x, y - 1, x + 8, y - 4, 'm', 2); }
}
const brolly = (g: Grid, x: number, y: number, over: number) => { const Y = Math.min(over, y - 16), X = x - 1; bar(g, X, y, X, Y - 5, 'w'); for (let j = 0; j < 7; j++) { const w = Math.round(13.5 * Math.sqrt(1 - ((6.6 - j) / 7.2) ** 2)); for (let i = -w; i <= w; i++) if (j < 5 || (i + 40) % 7 !== (j === 5 ? 0 : 0) || j === 6 && Math.abs(i % 7) < 2) set(g, X + i, Y - 7 + j, j === 0 || i > w - 2 ? 'u' : Math.abs((i + 28) % 7) === 0 ? 'T' : i < -w * 0.4 ? 'T' : 'U'); } set(g, X, Y - 8, 'w'); };
function lying(g: Grid, d: Look, f: number, foot: number): Rows { // asleep on its side, a coat over it that rises and falls
  for (let j = 0; j < 6; j++) bar(g, 8 + (j < 1 ? 2 : 0), foot - 5 + j - (f && j < 1 ? 1 : 0), 27, foot - 5 + j - (f && j < 1 ? 1 : 0), j < 1 ? 'a' : j < 4 ? 'c' : 'C'); bar(g, 3, foot - 2, 8, foot - 1, 'l', 2); bar(g, 3, foot - 1, 8, foot, 'L', 2); bar(g, 1, foot - 3, 1, foot, 'b'); for (let j = 0; j < 7; j++) bar(g, 28, foot - 6 + j, 34 - (j === 0 || j === 6 ? 1 : 0), foot - 6 + j, 's'); bar(g, 31, foot - 6, 35, foot - 6, 'h'); for (let j = -5; j < 1; j++) bar(g, 33, foot + j, 35, foot + j, 'h'); bar(g, 29, foot - 3, 30, foot - 3, 'S'); if (d.on === 'suit') for (let a = 0; a < 30; a++) set(g, 31.5 + Math.cos(a / 30 * 6.283) * 7, foot - 4 + Math.sin(a / 30 * 6.283) * 7, 'k'); return rows(g);
}

const SKIN = ['#F0C4B0', '#D9A08A', '#B97C6C', '#8E5A56', '#6A4248', '#F4D4C6'], HAIR = ['#1C1830', '#3A2440', '#54304A', '#17162A', '#6A5470', '#2A2E52'];
const kept = new WeakMap<Look, { pal: Record<string, string>; at: Map<string, { rows: Rows; hand: [number, number] }> }>();
export function figure(d: Look, does: string, ph: number, up = false, load = false): Figure {
  let k = kept.get(d); if (!k) { const n = hashText(`${d.coat}${d.head ?? ''}${d.hold ?? ''}${d.legs ?? ''}${d.size ?? 1}${d.cut ?? ''}`), pick = (a: string[], s: number) => a[Math.floor(h2(n & 0xFFFF, s, 5) * a.length)]!, skin = d.skin ?? pick(SKIN, 1), hair = d.hair ?? (d.old ? '#C9C6DA' : pick(HAIR, 2)), legs = d.legs ?? '#2C2D55', brolly_ = d.brolly ?? d.trim ?? d.coat, head = d.headCol ?? d.trim ?? d.coat, trim = d.trim ?? mix(d.coat, '#FFFFFF', 0.5);
    k = { at: new Map(), pal: { s: skin, S: mix(skin, '#2A1040', 0.3), e: '#0B0C1A', h: hair, i: mix(hair, '#FFFFFF', 0.28), j: mix(hair, '#000010', 0.3), c: d.coat, C: mix(d.coat, '#06060E', 0.42), a: mix(d.coat, '#FFFFFF', 0.22), t: trim, l: legs, L: mix(legs, '#06060E', 0.4), b: mix(legs, '#06060E', 0.66), B: '#0A0A16', H: head, J: mix(head, '#06060E', 0.35), q: trim, Q: mix(trim, '#06060E', 0.35), U: brolly_, T: mix(brolly_, '#06060E', 0.25), u: mix(brolly_, '#FFFFFF', 0.45), w: '#7C7298', W: '#A89CC4', m: '#AEB9DE', x: '#1A1A3A', P: '#E4E8F8', y: '#92F0E4', Y: '#FFFFFF', G: d.glow ?? '#92F0E4', g: '#E4F4FF', k: '#7F9FC6', v: '#EE3D8A', V: '#4E7A2C', z: mix(hair, '#7A4A8A', 0.4), Z: trim } }; kept.set(d, k); }
  const a = actOf(does), [n, rate] = FRAMES[a]!, f = Math.floor(Math.max(0, ph) * rate) % n, key = `${a} ${f} ${up ? 1 : 0}${load ? 1 : 0}`; let r = k.at.get(key); if (!r) k.at.set(key, r = draw(d, a, f, up, load)); return { rows: r.rows, pal: k.pal, hand: r.hand };
}
