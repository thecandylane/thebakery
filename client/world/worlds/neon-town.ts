// The districts of Neon rain on both sides of the chosen picture: the old park and the canal on the left, the station, the roofs and the docks on the right. All in cells of the world.
// Each has a sight of its own (the gate among the blossoms, the hump bridge, the platform, the gardens on the roofs, the cranes) and its own mix of the same cold lights; none has a warm one.
import { clamp, dith, h2, lift, noise2 } from './paper.ts';
import type { Table } from './paper.ts';
import { A, C, GY, L, N, P, RAIL, T, V, box, dot, floor, halo, line, oval, pick, word } from './neon-ink.ts';
import type { View } from './neon-ink.ts';
import { CANAL, DOCK, HUMP, PLAT, ROOFS, ground } from './neon-paint.ts';
import type { Pane, Sign } from './neon-paint.ts';

type Board = (x: number, y: number, bw: number, bh: number, s: string, down: boolean, hue: number[], k: number, way: number, z?: number, full?: boolean) => void;
export interface Kit { p: View; pal: string[]; signs: Sign[]; panes: Pane[]; cold: Table[]; pinks: Table[]; board: Board; tube: (x: number, y: number, rows: string[], o: number, t: number, hue: Table[], way: number, z?: number) => void }

// A head of leaves or blossoms: many small rounds that hide each other, each lit from (sx, sy). ramp: from dark to bright.
function crown(p: View, cx: number, cy: number, rx: number, ry: number, ramp: number[], seed: number, z: number, sx = 0.5, sy = -0.8, n = 34) {
  const all = Array.from({ length: n }, (_, i) => { const a = h2(i, 1, seed) * 6.283, d = Math.sqrt(h2(i, 2, seed)); return { x: cx + Math.cos(a) * d * rx, y: cy + Math.sin(a) * d * ry, r: 4 + h2(i, 3, seed) * 5 }; }).sort((a, b) => (a.x - cx) * sx + (a.y - cy) * sy < (b.x - cx) * sx + (b.y - cy) * sy ? -1 : 1);
  for (const o of all.reverse()) for (let j = -Math.ceil(o.r); j <= o.r; j++) for (let i = -Math.ceil(o.r); i <= o.r; i++) {
    const d = Math.hypot(i, j) / o.r; if (d > 1 + (h2(Math.round(o.x) + i, Math.round(o.y) + j, seed + 4) - 0.5) * 0.35) continue;
    const lit = 0.44 + (i * sx + j * sy) / o.r * 0.34 + ((o.x - cx) * sx / rx + (o.y - cy) * sy / ry) * 0.3 + (dith(Math.round(o.x) + i, Math.round(o.y) + j + 400) - 0.5) * 0.16;
    dot(p, o.x + i, o.y + j, pick(ramp, clamp(lit, 0, 0.99) * ramp.length), z);
  }
}
const lamp = (k: Kit, x: number, y: number, tall: number) => { const { p } = k; box(p, x, y - tall, 2, tall, N[1]!, 7); box(p, x + 1, y - tall, 1, tall, N[4]!, 7); box(p, x - 1, y - 2, 4, 2, N[3]!, 7); box(p, x - 2, y - tall - 5, 6, 5, V[2]!, 7); box(p, x - 1, y - tall - 4, 4, 3, C[4]!, 7); box(p, x - 3, y - tall - 6, 8, 1, N[3]!, 7); halo(p, x + 1, y - tall - 3, 24, 22, k.cold.slice(0, 2), 7, 0.6); };
const paperLamp = (k: Kit, x: number, y: number, hue: number[]) => { const { p } = k; dot(p, x + 2, y - 1, N[0]!, 8); box(p, x + 1, y, 3, 1, hue[2]!, 8); box(p, x, y + 1, 5, 3, hue[3]!, 8); box(p, x + 1, y + 1, 2, 2, hue[4]!, 8); box(p, x + 1, y + 4, 3, 1, hue[2]!, 8); };

function park(k: Kit) {
  const { p } = k, end = CANAL[0]! - 4, R = (n: number, s: number) => h2(n, s, 301);
  // hedges and trees far in, then the earth and the path along its top
  for (let X = 0; X < end; X++) { const top = GY - 30 - noise2(X / 13, 1, 302) * 26 - noise2(X / 4, 2, 302) * 5; for (let y = Math.round(top); y < GY + 4; y++) { const u = (y - top) / 20; dot(p, X, y, u < 0.12 ? C[1]! : u < 0.5 && noise2(X / 3, y / 3, 303) > 0.62 ? C[1]! : u < 1.4 ? C[0]! : N[1]!, 5); } }
  for (let X = 0; X < end; X++) for (let y = ground(X); y < p.h - p.oy; y++) { const d = y - ground(X), n = noise2(X / 6, y / 3, 304); dot(p, X, y, d === 0 ? N[6]! : d < 3 ? N[4]! : d === 3 ? N[2]! : d < 14 && n > 0.55 ? C[1]! : n > 0.72 ? N[3]! : d > 34 ? N[1]! : C[0]!, 5); }
  for (let i = 0; i < 90; i++) { const X = R(i, 1) * (end - 2), y = ground(X) + 6 + R(i, 2) * 54, a = R(i, 3); if (a < 0.6) { dot(p, X, y, C[2]!, 5); dot(p, X + 1, y - 1, C[1]!, 5); dot(p, X - 1, y - 1, L[0]!, 5); } else dot(p, X, y, a < 0.85 ? P[3]! : P[4]!, 5); }
  // steps up the hill, and the gate with no sign on it
  const gx = 65, gy = ground(gx);
  for (const [a, b] of [[24, 46], [84, 112]] as const) for (let X = a; X < b; X += 4) box(p, X, ground(X + 2), 4, 2, N[5]!, 6);
  halo(p, gx, gy - 26, 58, 46, k.pinks.slice(0, 2), 5, 0.6);
  for (const s of [-1, 1]) { const x = gx + s * 19; box(p, x - 2, gy - 48, 5, 48, P[2]!, 7); box(p, x + (s < 0 ? 2 : -2), gy - 48, 1, 48, P[3]!, 7); box(p, x - (s < 0 ? 2 : -2), gy - 48, 1, 48, P[1]!, 7); box(p, x - 3, gy - 5, 7, 5, N[2]!, 7); box(p, x - 3, gy - 5, 7, 1, N[5]!, 7); }
  box(p, gx - 24, gy - 40, 49, 3, P[2]!, 7); box(p, gx - 24, gy - 38, 49, 1, P[1]!, 7); box(p, gx - 1, gy - 48, 3, 9, P[2]!, 7);
  for (let i = -31; i <= 31; i++) { const up = Math.round((Math.abs(i) / 31) ** 3 * 5); box(p, gx + i, gy - 52 - up, 1, 2, N[2]!, 7); box(p, gx + i, gy - 50 - up, 1, 3, P[3]!, 7); box(p, gx + i, gy - 47 - up, 1, 1, P[1]!, 7); }
  for (let i = -16; i <= 16; i++) { const y = gy - 36 + Math.sin((i + 16) / 32 * Math.PI) * 5; box(p, gx + i, y, 1, 2, i % 4 ? V[1]! : N[7]!, 7); if (i % 8 === 0) box(p, gx + i, y + 2, 1, 4, A[1]!, 7); }   // the rope with paper strips
  // the trees: blossom, one green one
  const tree = (X: number, tall: number, ramp: number[], seed: number, rx: number, z: number) => { const y = ground(X); for (let j = 0; j < tall; j++) { const u = j / tall, hw = 3.4 - u * 1.8 + (j < 4 ? 2 - j / 2 : 0), c = X + Math.sin(u * 3 + seed) * 4; box(p, c - hw, y - j, hw * 2, 1, N[1]!, z); box(p, c + hw - 1, y - j, 1, 1, N[4]!, z); } for (const s of [-1, 1]) line(p, X + Math.sin(2 + seed) * 4, y - tall * 0.62, X + s * rx * 0.6, y - tall - 6, N[1]!, z, 2); crown(p, X, y - tall - 12, rx, 17, ramp, seed, z, -s0(X), -0.7, 46); };
  const s0 = (X: number) => (X < gx ? -0.4 : 0.5), pink = [P[0]!, P[1]!, P[2]!, P[3]!, P[4]!], rose = [N[2]!, P[1]!, P[1]!, P[2]!, P[3]!], green = [N[1]!, C[0]!, C[1]!, C[2]!, L[0]!];
  tree(2, 62, rose, 311, 26, 6); tree(26, 44, pink, 312, 24, 6); tree(104, 52, pink, 313, 30, 6); tree(147, 60, green, 314, 26, 6);
  for (const X of [41, 90, 126, 163]) { const y = ground(X); box(p, X - 3, y - 2, 7, 2, N[3]!, 7); box(p, X - 1, y - 9, 3, 7, N[4]!, 7); box(p, X - 3, y - 15, 7, 6, N[3]!, 7); box(p, X - 2, y - 14, 5, 4, X % 2 ? C[4]! : V[2]!, 7); box(p, X, y - 14, 1, 4, N[4]!, 7); box(p, X - 5, y - 17, 11, 2, N[5]!, 7); box(p, X - 2, y - 19, 5, 2, N[4]!, 7); halo(p, X, y - 12, 25, 20, k.cold.slice(0, 2), 7, 0.6); }
  for (const X of [110, 133]) { const y = ground(X); box(p, X, y - 7, 15, 2, V[0]!, 7); box(p, X, y - 11, 15, 2, N[6]!, 7); for (const i of [1, 12]) box(p, X + i, y - 11, 2, 11, N[2]!, 7); }   // benches
  // the pond has stones round it, pads and flowers on it (its water is in neon-paint.ts)
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, x = 128 + Math.cos(a) * 42, y = GY + 36 + Math.sin(a) * 16; oval(p, x, y, 2 + R(i, 5) * 2.4, 1.4, N[3]!, 6); box(p, x - 1, y - 1, 3, 1, N[5]!, 6); }
  box(p, end - 5, GY - 24, 6, 24, N[2]!, 7); box(p, end, GY - 24, 1, 24, N[5]!, 7); box(p, end - 7, GY - 27, 10, 3, N[4]!, 7);
}

function canal(k: Kit) {
  const { p } = k, [a, b] = CANAL as [number, number], tiles = [N[2]!, N[3]!, N[4]!];
  // the quay: stones, a bright edge, stairs down to the boats, rings
  box(p, a, GY, b - a, 7, N[2]!, 5); for (let y = 0; y < 2; y++) for (let X = a + y * 5; X < b; X += 10) box(p, X, GY + 1 + y * 3, 9, 2, N[3]!, 5); box(p, a, GY, b - a, 1, N[6]!, 5); box(p, a, GY + 6, b - a, 1, N[0]!, 5);
  // old houses: low, with tiled roofs that turn up at the ends, lattice windows, a curtain in the door
  const old = (x: number, w: number, tall: number, seed: number, hue: number[], sign = '') => {
    const y = GY - tall, r = (n: number) => h2(n, seed, 321); box(p, x, y, w, tall, N[1]!, 5); for (let i = x; i < x + w; i += 7) box(p, i, y, 1, tall, N[3]!, 5); box(p, x + w - 1, y, 1, tall, N[5]!, 5); box(p, x, y + Math.round(tall / 2), w, 2, N[3]!, 5);
    for (let j = 0; j < 9; j++) { const out = 4 - j * 0.9; for (let i = -out; i < w + out; i++) { const up = Math.max(0, Math.abs((i - w / 2) / (w / 2 + 4)) ** 6 * 3); dot(p, x + i, y - j - up + 1, j === 0 ? N[0]! : Math.round(i) % 3 === 0 ? tiles[0]! : j > 6 ? tiles[2]! : tiles[1]!, 6); } } box(p, x + 3, y - 9, w - 6, 2, N[5]!, 6);
    for (let i = 0, n = Math.floor((w - 4) / 11); i < n; i++) { const wx = x + 3 + i * 11, on = r(i) < 0.62, c = r(i + 9) < 0.7 ? hue : C; box(p, wx, y + 6, 9, 11, N[0]!, 6); if (on) { k.panes.push({ x: wx + 1, y: y + 7, w: 7, h: 9, v: r(i + 5), hue: c }); box(p, wx + 1, y + 7, 7, 9, c[2]!, 6); box(p, wx + 1, y + 7, 7, 4, c[3]!, 6); if (r(i + 5) < 0.4) { oval(p, wx + 4, y + 12, 1.4, 1.5, N[0]!, 6); box(p, wx + 2, y + 13, 5, 3, N[0]!, 6); } } for (let q = 3; q < 9; q += 3) box(p, wx + q - 1, y + 7, 1, 9, on ? c[1]! : N[2]!, 6); box(p, wx + 1, y + 11, 7, 1, on ? c[1]! : N[2]!, 6); }
    const dx = x + 4 + Math.round(r(20) * (w - 24)), dy = GY - 26; box(p, dx, dy, 15, 26, N[0]!, 6); box(p, dx + 1, dy + 1, 13, 25, hue[1]!, 6); box(p, dx + 1, dy + 9, 13, 17, hue[0]!, 6); for (let q = 0; q < 3; q++) box(p, dx + 1 + q * 5, dy + 1, 4, 9, hue[3]!, 7); box(p, dx + 1, dy + 1, 14, 1, hue[4]!, 7); halo(p, dx + 7, GY - 8, 26, 20, hue === P ? k.pinks.slice(0, 2) : k.cold.slice(0, 2), 6, 0.6);
    for (let i = 0; i < w - 6; i += 9) paperLamp(k, x + 1 + i, GY - 34 + (i % 2), hue); box(p, x - 2, GY - 36, w + 4, 1, N[4]!, 7);
    if (sign) k.board(x + w - 12, y + 18, 9, sign.length * 6 + 6, sign, true, hue, 1, 0, 8);
  };
  old(181, 36, 66, 1, C); old(219, 38, 54, 2, P, 'TEA'); old(341, 25, 60, 4, C);
  // the side canal under the bridge: walls that go back into the haze, water between them
  const m = (HUMP[0]! + HUMP[1]!) / 2; for (let d = 0; d < 12; d++) for (const s of [-1, 1]) { const x = m + s * (37 - d * 2.4), top = GY - 44 - d * 1.5 + (s > 0 ? 6 : 0); box(p, s < 0 ? x - 3 : x, top, 3, GY - top + 2, pick(N, 1.4 + d * 0.42), 5); if (d % 3 === 1) for (let y = top + 6; y < GY - 12; y += 7) box(p, s < 0 ? x - 2 : x + 1, y, 1, 3, h2(d, y, 322) < 0.5 ? C[3]! : C[1]!, 5); }
  for (let X = HUMP[0]! - 6; X < HUMP[1]! + 6; X++) { // the bridge: an arch, a parapet with posts
    const y = ground(X), u = (X - m) / 27, under = Math.abs(u) < 1 ? GY + 5 - Math.sqrt(1 - u * u) * 15 : GY + 7; for (let j = y; j < under; j++) dot(p, X, j, j === y ? N[6]! : j < y + 2 ? N[4]! : under - j < 3 ? N[5]! : (j + (X >> 3) * 2) % 4 === 0 || (X + (j >> 2) * 4) % 8 === 0 ? N[1]! : N[3]!, 7);
    if (Math.abs(u) < 1) for (let j = Math.ceil(under); j < GY + 7; j++) dot(p, X, j, Math.abs(u) > 0.7 ? N[0]! : j > GY + 1 ? C[1]! : V[(j + X) % 5 ? 0 : 1]!, 6);
    dot(p, X, y - 9, N[5]!, 6); dot(p, X, y - 8, N[2]!, 6); if (X % 6 === 0) box(p, X, y - 9, 1, 9, N[3]!, 6);
  }
  for (const X of [HUMP[0]! + 4, HUMP[1]! - 6]) lamp(k, X, ground(X), 24); lamp(k, 176, GY, 24);
  // a willow leans over the water
  for (let j = 0; j < 40; j++) { const c = 258 - j * 0.16 + Math.sin(j / 9) * 2; box(p, c - 2 + j / 26, GY - j, 4 - j / 18, 1, N[1]!, 7); dot(p, c + 1, GY - j, N[4]!, 7); }
  for (let i = 0; i < 46; i++) { const x = 226 + i * 1.35, top = GY - 47 - Math.sin(i / 45 * Math.PI) * 16 + h2(i, 1, 323) * 5, len = 14 + h2(i, 2, 323) * 26; for (let j = 0; j < len; j++) { const c = j < 4 ? C[2]! : (j + i) % 5 === 0 ? L[0]! : j > len - 5 ? C[2]! : C[1]!; if ((j + i) % 7 !== 6) dot(p, x + Math.sin(j / 9 + i) * 1.2, top + j, c, 7); } }
  // boats that are always moored here
  const boat = (x: number, w: number, hue: number[]) => { const y = GY + 13; for (let j = 0; j < 8; j++) box(p, x + j * 0.7, y + j, w - j * 1.4, 1, j < 1 ? N[6]! : j < 3 ? hue[1]! : j < 6 ? N[2]! : N[0]!, 8); box(p, x + 7, y - 9, w - 16, 9, N[1]!, 8); for (let i = 0; i < w - 20; i += 7) box(p, x + 9 + i, y - 7, 5, 4, hue[3]!, 8); box(p, x + 5, y - 11, w - 12, 2, N[4]!, 8); box(p, x + w - 6, y - 5, 1, 5, N[4]!, 8); };
  boat(184, 38, C); boat(326, 34, P);
}

function station(k: Kit) {
  const { p } = k, { a, b } = PLAT, y = RAIL;
  // the hall below: tiled wall, a wide lit mouth with gates, machines that sell drinks, the shaft of the lift, stairs
  box(p, a, y + 8, b - a, GY - y - 8, N[1]!, 5); for (let j = y + 12; j < GY; j += 5) box(p, a, j, b - a, 1, N[2]!, 5);
  box(p, a - 1, y, b - a + 3, 9, N[3]!, 6); box(p, a - 1, y, b - a + 3, 1, N[7]!, 6); box(p, a - 1, y + 2, b - a + 3, 1, C[2]!, 6); box(p, a - 1, y + 8, b - a + 3, 1, N[0]!, 6); for (let X = a + 6; X < b; X += 12) box(p, X, y + 4, 6, 2, N[2]!, 6);
  const hx = a + 44, hw = 56; box(p, hx - 2, GY - 38, hw + 4, 38, N[4]!, 6); box(p, hx, GY - 36, hw, 36, C[0]!, 6); box(p, hx, GY - 36, hw, 14, C[1]!, 6); box(p, hx, GY - 36, hw, 2, C[4]!, 6); box(p, hx, GY - 34, hw, 2, C[3]!, 6);
  for (let i = 0; i < 6; i++) { box(p, hx + 4 + i * 9, GY - 10, 4, 10, N[2]!, 6); box(p, hx + 4 + i * 9, GY - 10, 4, 1, N[6]!, 6); dot(p, hx + 5 + i * 9, GY - 8, i % 3 ? L[1]! : P[3]!, 6); } for (let i = 0; i < 4; i++) { box(p, hx + 5 + i * 13, GY - 29, 10, 7, N[0]!, 6); for (let q = 0; q < 3; q++) box(p, hx + 6 + i * 13, GY - 28 + q * 2, 3 + h2(i, q, 331) * 5, 1, q === i % 3 ? P[3]! : C[3]!, 6); }
  halo(p, hx + hw / 2, GY - 6, 60, 42, k.cold, 6, 0.6); k.board(hx + 5, GY - 52, 46, 11, 'STATION', false, C, 1, 0, 7);
  for (const [i, hue] of [P, C, [N[2]!, N[4]!, L[0]!, L[1]!, C[4]!]].entries()) { const X = a + 20 + i * 8; if (X + 8 > hx - 2) break; box(p, X, GY - 19, 8, 19, N[0]!, 7); box(p, X, GY - 19, 7, 18, hue[2]!, 7); box(p, X + 1, GY - 18, 5, 8, hue[4]!, 7); for (let q = 0; q < 6; q++) dot(p, X + 1 + (q % 3) * 2, GY - 16 + (q > 2 ? 3 : 0), hue[1]!, 7); box(p, X + 1, GY - 8, 3, 3, hue[0]!, 7); box(p, X + 5, GY - 9, 1, 3, hue[4]!, 7); }
  halo(p, a + 31, GY - 10, 26, 24, k.pinks.slice(0, 2), 7, 0.6);
  box(p, a + 4, y - 26, 13, GY - y + 26, N[2]!, 6); box(p, a + 6, y - 24, 9, GY - y + 24, C[0]!, 6); for (let j = y - 24; j < GY; j += 8) box(p, a + 5, j, 11, 1, N[4]!, 6); box(p, a + 4, y - 27, 13, 2, N[6]!, 6); box(p, a + 16, y - 26, 1, GY - y + 26, N[6]!, 6);   // the shaft
  for (let i = 0; i < 60; i++) { const X = b + 1 - i * 0.8, j = GY - i; box(p, X - 16, j, 17, 1, i % 4 === 0 ? N[6]! : i % 4 === 1 ? N[4]! : N[2]!, 7); if (i % 4 === 0) box(p, X, j - 9, 1, 9, N[4]!, 7); dot(p, X, j - 9, N[6]!, 7); }
  // the platform: a roof on posts, strips of light, benches, boards that say when
  const top = y - 40; for (let X = a + 24; X < b; X += 36) { box(p, X, top, 3, 40, N[2]!, 5); box(p, X + 2, top, 1, 40, N[5]!, 5); for (let q = 0; q < 6; q++) { dot(p, X - 1 - q, top + 6 - q, N[3]!, 5); dot(p, X + 3 + q, top + 6 - q, N[3]!, 5); } }
  for (let i = -6; i < b - a + 6; i++) { const up = Math.round(Math.abs(((i + 6) % 36) - 18) / 6); box(p, a + i, top - 4 - up, 1, 5 + up, N[2]!, 6); dot(p, a + i, top - 5 - up, N[6]!, 6); } for (let X = a + 8; X < b - 14; X += 18) { box(p, X, top + 1, 12, 1, C[4]!, 6); halo(p, X + 6, top + 4, 16, 26, k.cold.slice(0, 2), 5, 0.6); }
  for (const X of [a + 34, a + 106]) { box(p, X, y - 7, 18, 2, C[2]!, 5); box(p, X, y - 12, 18, 2, C[1]!, 5); for (const i of [1, 15]) box(p, X + i, y - 7, 2, 7, N[2]!, 5); }
  box(p, a + 76, top + 8, 30, 10, N[0]!, 6); for (let q = 0; q < 3; q++) box(p, a + 78, top + 10 + q * 3, [22, 15, 19][q]!, 1, [L[1]!, C[4]!, C[3]!][q]!, 6); oval(p, a + 66, top + 12, 5, 5, N[2]!, 6); oval(p, a + 66, top + 12, 4, 4, V[2]!, 6); line(p, a + 66, top + 12, a + 66, top + 9, N[0]!, 6); line(p, a + 66, top + 12, a + 68, top + 13, N[0]!, 6); box(p, a + 66, top + 1, 1, 6, N[3]!, 6);
  { const x = a + 150; box(p, x, top - 40, 2, 36, N[2]!, 5); box(p, x - 6, top - 38, 14, 1, N[3]!, 5); box(p, x - 3, top - 46, 8, 7, N[1]!, 5); }   // the mast of the red light (neon.ts, alarm)
}

function roofs(k: Kit) {
  const { p } = k, names = ['PLAY', 'WASH', 'BOOKS'], hues = [P, C, [N[2]!, N[4]!, V[0]!, V[1]!, V[2]!]];
  for (const [n, { a, b, y }] of ROOFS.entries()) {
    const w = b - a, hue = hues[n]!, tone = n === 1 ? 2 : 1; box(p, a, y, w, GY - y, N[tone]!, 5); box(p, a, y, 1, GY - y, N[tone + 2]!, 5); box(p, a, y, 5, GY - y, N[tone + 1]!, 5); box(p, a, y, 1, GY - y, N[6]!, 5); box(p, b - 3, y, 3, GY - y, N[0]!, 5);
    box(p, a - 1, y, w + 2, 3, N[3]!, 6); box(p, a - 1, y, w + 2, 1, N[7]!, 6); box(p, a, y + 3, w, 1, N[0]!, 6);   // the edge of the roof, where one walks
    for (let f = y + 10, j = 0; f < floor - 14; f += 20, j++) for (let X = a + 9, i = 0; X < b - 12; X += 15, i++) { const on = h2(i, j, 341 + n) < 0.45, c = h2(i, j, 344 + n) < 0.55 ? C : h2(i, j, 344 + n) < 0.8 ? [N[3]!, V[0]!, V[1]!, V[2]!, V[2]!] : P; box(p, X - 1, f - 1, 11, 13, N[0]!, 5); box(p, X, f, 9, 11, on ? c[1]! : N[2]!, 5); if (on) { k.panes.push({ x: X, y: f, w: 9, h: 11, v: h2(i, j, 347 + n), hue: c }); box(p, X, f, 9, 5, c[2]!, 5); box(p, X + 1, f, 7, 2, c[3]!, 5); if (h2(i, j, 347 + n) < 0.35) { oval(p, X + 4, f + 6, 1.4, 1.5, N[0]!, 5); box(p, X + 2, f + 8, 5, 3, N[0]!, 5); } } else line(p, X + 1, f + 9, X + 7, f + 2, N[3]!, 5); box(p, X + 4, f, 1, 11, N[0]!, 5); box(p, X - 2, f + 12, 13, 1, N[4]!, 5); if (h2(i, j, 350 + n) < 0.3) for (let q = 0; q < 9; q += 2) { dot(p, X + q, f + 11, L[0]!, 6); dot(p, X + q + 1, f + 10, q % 4 ? C[2]! : P[3]!, 6); } }
    // the shop at its foot
    box(p, a, floor, w, 44, N[1]!, 6); box(p, a, floor, w, 2, N[4]!, 6); box(p, a, floor + 2, w, 1, N[0]!, 6); const sx = a + 8, sw = w - 32; box(p, sx - 1, floor + 14, sw + 2, 27, N[0]!, 6); box(p, sx, floor + 15, sw, 25, hue[1]!, 6); box(p, sx, floor + 15, sw, 9, hue[2]!, 6); box(p, sx, floor + 15, sw, 1, hue[4]!, 6);
    if (n === 0) for (let i = 0; i < 4; i++) { const X = sx + 2 + i * 11; box(p, X, floor + 20, 8, 20, N[1]!, 6); box(p, X + 1, floor + 22, 6, 6, [C[4]!, L[1]!, P[4]!, V[2]!][i]!, 6); box(p, X + 2, floor + 23, 2, 2, N[1]!, 6); dot(p, X + 5, floor + 26, N[1]!, 6); box(p, X, floor + 30, 8, 2, N[4]!, 6); dot(p, X + 2, floor + 29, P[3]!, 6); }
    if (n === 1) for (let i = 0; i < 4; i++) { const X = sx + 2 + i * 12; box(p, X, floor + 21, 11, 19, N[5]!, 6); box(p, X, floor + 21, 11, 1, N[7]!, 6); oval(p, X + 5, floor + 31, 4, 4, N[1]!, 6); oval(p, X + 5, floor + 31, 3, 3, C[2]!, 6); box(p, X + 1, floor + 23, 4, 1, L[1]!, 6); }
    if (n === 2) for (let j = 0; j < 3; j++) { box(p, sx, floor + 24 + j * 7, sw, 1, N[1]!, 6); for (let i = 0; i < sw - 2; i += 2) if (h2(i, j, 353) > 0.16) box(p, sx + i, floor + 24 + j * 7 - 3 - Math.round(h2(i, j, 354) * 2), 1, 5, [C[3]!, P[3]!, N[6]!, C[1]!, P[1]!, V[2]!][Math.floor(h2(i, j, 355) * 6)]!, 6); }
    const dx = b - 20; box(p, dx, floor + 10, 13, 34, N[0]!, 6); box(p, dx + 1, floor + 11, 11, 33, hue[1]!, 6); box(p, dx + 2, floor + 13, 9, 14, hue[2]!, 6); dot(p, dx + 10, floor + 29, hue[4]!, 6); halo(p, sx + sw / 2, GY - 8, 52, 34, n === 1 ? k.cold.slice(0, 2) : k.pinks.slice(0, 2), 6, 0.6);
    k.board(a + 10, floor + 2, names[n]!.length * 5 + 7, 10, names[n]!, false, hue, 1, n === 0 ? 2 : 0, 7);
  }
  const [r0, r1, r2] = ROOFS as [typeof ROOFS[0], typeof ROOFS[0], typeof ROOFS[0]];
  // the garden: beds in boxes, a glass house with its violet light, a barrel, strings of small lamps
  { const { a, y } = r0; for (const [X, w] of [[a + 4, 14], [a + 21, 12]] as const) { box(p, X, y - 4, w, 4, N[2]!, 6); box(p, X, y - 4, w, 1, N[5]!, 6); for (let i = 0; i < w; i++) { const t = 3 + h2(X + i, 1, 361) * 6; for (let j = 0; j < t; j++) dot(p, X + i, y - 5 - j, j > t - 2 ? (h2(X + i, 2, 361) < 0.3 ? P[3 + (i % 2)]! : L[1]!) : (i + j) % 3 ? L[0]! : C[1]!, 6); } }
    const gx = a + 38, gw = 34; for (let i = 0; i <= gw; i++) { const up = Math.round((1 - Math.abs(i - gw / 2) / (gw / 2)) * 8); box(p, gx + i, y - 16 - up, 1, 16 + up, i % 8 === 0 || i === gw ? N[6]! : P[1]!, 5); dot(p, gx + i, y - 17 - up, N[7]!, 5); } box(p, gx, y - 16, gw, 1, N[6]!, 5); for (let i = 1; i < gw; i++) if (i % 8) { const t = 3 + h2(i, 3, 361) * 7; for (let j = 0; j < t; j++) dot(p, gx + i, y - 1 - j, (i + j) % 3 ? L[0]! : j > 5 ? L[1]! : C[2]!, 5); if (h2(i, 4, 361) < 0.2) dot(p, gx + i, y - 4, P[4]!, 5); } box(p, gx + 3, y - 17, gw - 6, 1, P[4]!, 5); halo(p, gx + gw / 2, y - 10, 34, 24, k.pinks.slice(0, 2), 6, 0.6); }
  // the loft with its holes, the tank on legs, a line with washing
  { const { a, y } = r1; box(p, a + 5, y - 19, 26, 14, V[0]!, 6); box(p, a + 5, y - 19, 26, 1, V[2]!, 6); for (let i = -1; i < 28; i++) box(p, a + 4 + i, y - 20 - Math.round((1 - Math.abs(i - 13) / 14) * 5), 1, 2, N[5]!, 6); for (const i of [2, 9, 16, 21]) { box(p, a + 6 + i, y - 15, 4, 4, N[0]!, 6); box(p, a + 5 + i, y - 11, 6, 1, V[2]!, 6); } for (const i of [2, 23]) box(p, a + 5 + i, y - 5, 2, 5, N[3]!, 6); box(p, a + 12, y - 9, 4, 4, V[1]!, 6);
    box(p, a + 58, y - 26, 18, 15, N[2]!, 6); box(p, a + 58, y - 26, 5, 15, N[5]!, 6); box(p, a + 58, y - 20, 18, 1, N[0]!, 6); for (let j = 0; j < 5; j++) box(p, a + 58 + j * 1.8, y - 27 - j, 18 - j * 3.6, 1, N[4]!, 6); for (const i of [0, 8, 16]) box(p, a + 59 + i, y - 11, 1, 11, N[3]!, 6); line(p, a + 59, y - 11, a + 75, y - 2, N[3]!, 6);
    box(p, a + 34, y - 17, 1, 17, N[4]!, 6); box(p, a + 55, y - 17, 1, 17, N[4]!, 6); line(p, a + 34, y - 16, a + 55, y - 16, N[5]!, 6); }
  // the high one: dishes, a sky light, a hut with the door to the stairs, chairs under a string of lamps
  { const { a, b, y } = r2; box(p, a + 3, y - 24, 19, 24, N[2]!, 6); box(p, a + 3, y - 24, 3, 24, N[5]!, 6); box(p, a + 2, y - 26, 21, 2, N[4]!, 6); box(p, a + 9, y - 18, 9, 18, N[0]!, 6); box(p, a + 10, y - 17, 7, 17, C[1]!, 6); box(p, a + 11, y - 15, 5, 5, C[3]!, 6); for (const [X, r] of [[a + 32, 7], [b - 9, 5]] as const) { box(p, X, y - 8, 1, 8, N[4]!, 6); for (let j = -r; j <= r; j++) { const h = Math.sqrt(r * r - j * j) * 0.5; box(p, X - h + j * 0.4, y - 13 + j, h * 2, 1, j < 0 ? N[6]! : N[4]!, 6); } line(p, X, y - 13, X - 6, y - 17, N[6]!, 6); }
    for (let i = 0; i < 28; i++) { const yy = y - 22 + Math.sin(i / 27 * Math.PI) * 5; dot(p, a + 42 + i, yy, N[4]!, 6); if (i % 4 === 2) { box(p, a + 42 + i, yy + 1, 1, 2, i % 8 === 2 ? C[4]! : P[4]!, 6); } } box(p, a + 41, y - 23, 1, 23, N[3]!, 6); box(p, a + 70, y - 23, 1, 23, N[3]!, 6); for (const X of [a + 45, a + 57]) { line(p, X, y - 8, X + 3, y - 3, C[3]!, 6, 2); box(p, X + 3, y - 4, 6, 1, C[3]!, 6); box(p, X + 1, y - 2, 1, 2, N[4]!, 6); box(p, X + 8, y - 3, 1, 3, N[4]!, 6); } halo(p, a + 56, y - 14, 30, 20, k.cold.slice(0, 2), 6, 0.6); }
  // from roof to roof: planks and ladders
  box(p, r0.b - 2, r0.y + 1, 10, 1, N[5]!, 7); for (const [x, y0, y1] of [[r1.a + 1, r0.y - 3, r1.y], [r2.a - 6, r2.y - 4, r1.y]] as const) { for (const q of [0, 5]) box(p, x + q, y0, 1, y1 - y0, N[6]!, 8); for (let y = y0 + 3; y < y1; y += 4) box(p, x, y, 6, 1, N[5]!, 8); }
}

function docks(k: Kit) {
  const { p } = k, a = DOCK[0]!, b = p.w, R = (i: number, s: number) => h2(i, s, 371);
  box(p, a - 11, GY, b - a + 11, 7, N[2]!, 5); box(p, a - 11, GY, b - a + 11, 1, N[6]!, 5); for (let X = a; X < b; X += 14) { box(p, X, GY + 1, 1, 6, N[0]!, 5); if ((X - a) % 28 === 0) { box(p, X + 5, GY + 1, 4, 5, N[0]!, 5); box(p, X + 6, GY + 2, 2, 3, N[3]!, 5); } } for (let X = a + 8; X < b; X += 40) { box(p, X, GY - 3, 5, 3, N[3]!, 7); box(p, X - 1, GY - 4, 7, 1, N[6]!, 7); }
  // the hall the trains sleep in, with its saw roof
  const hx = 1339, hw = 62, hy = GY - 88; box(p, hx, hy, hw, 88, N[1]!, 5); box(p, hx, hy, 1, 88, N[5]!, 5); for (let i = 0; i < 4; i++) for (let j = 0; j < 15; j++) { box(p, hx + i * 15.5 + j, hy - Math.round((15 - j) * 0.7), 1, 11, N[2]!, 5); if (j < 3) box(p, hx + i * 15.5, hy - 9, 3, 9, C[2]!, 5); dot(p, hx + i * 15.5 + j, hy - Math.round((15 - j) * 0.7), N[5]!, 5); }
  for (let y = hy + 6; y < GY; y += 4) box(p, hx + 2, y, hw - 4, 1, N[2]!, 5); box(p, hx, RAIL - 22, 8, 32, N[0]!, 5); box(p, hx + 10, GY - 34, 34, 34, N[0]!, 6); for (let y = GY - 33; y < GY; y += 3) box(p, hx + 11, y, 32, 2, y < GY - 18 ? N[3]! : C[0]!, 6); box(p, hx + 11, GY - 17, 32, 17, C[1]!, 6); box(p, hx + 11, GY - 17, 32, 1, C[4]!, 6); for (let i = 0; i < 3; i++) box(p, hx + 14 + i * 10, GY - 8 - i * 2, 8, 8 + i * 2, N[1]!, 6); halo(p, hx + 27, GY - 6, 40, 26, k.cold.slice(0, 2), 6, 0.6); word(p, 'DOCK', hx + 12, hy + 14, N[6]!, 6, 2);
  // boxes, stacked, in the cold colours of the town
  const cols = [[C[1]!, C[2]!, C[0]!], [P[1]!, P[2]!, P[0]!], [N[4]!, N[6]!, N[2]!], [V[0]!, V[1]!, N[4]!], [C[2]!, C[3]!, C[1]!]]; for (const [x, n] of [[1406, 3], [1430, 2], [1508, 4], [1532, 2], [1556, 3], [1604, 4], [1628, 2]] as const) for (let i = 0; i < n; i++) { const c = cols[Math.floor(R(x, i) * 5)]!, y = GY - 12 * (i + 1); box(p, x, y, 23, 12, N[0]!, 6); box(p, x, y, 22, 11, c[0]!, 6); for (let q = 2; q < 21; q += 3) box(p, x + q, y + 2, 1, 8, c[2]!, 6); box(p, x, y, 22, 1, c[1]!, 6); box(p, x, y, 1, 11, c[1]!, 6); }
  // two cranes that stand over all of it (the arm of the near one moves, and carries: neon-move.ts)
  const crane = (x: number, top: number, wide: number, z: number, tone: number) => { const c = N[tone]!, e = N[tone + 2]!; for (const q of [0, wide]) { box(p, x + q, top, 4, GY - top, c, z); box(p, x + q, top, 1, GY - top, e, z); box(p, x + q - 2, GY - 4, 8, 4, N[1]!, z); } for (let y = top + 12; y < GY - 30; y += 26) { line(p, x + 3, y, x + wide, y + 25, c, z); line(p, x + 3, y + 25, x + wide, y, c, z); box(p, x, y, wide + 3, 2, c, z); } box(p, x - 46, top - 4, wide + 84, 4, c, z); box(p, x - 46, top - 4, wide + 84, 1, e, z); for (let i = 0; i < wide + 80; i += 6) line(p, x - 46 + i, top, x - 43 + i, top - 4, e, z); line(p, x + wide / 2, top - 26, x - 44, top - 4, c, z); line(p, x + wide / 2, top - 26, x + wide + 36, top - 4, c, z); box(p, x + wide / 2 - 1, top - 27, 4, 24, c, z); box(p, x + wide / 2 - 8, top, 12, 10, N[1]!, z); box(p, x + wide / 2 - 7, top + 2, 10, 4, C[3]!, z); dot(p, x + wide / 2, top - 28, T, z); dot(p, x - 46, top - 5, T, z); };
  crane(1556, 96, 34, 4, 2); crane(CRANE.x, CRANE.top, CRANE.wide, 7, 2);
  for (const X of [1400, 1498, 1590]) lamp(k, X, GY, 32);
}
function market(k: Kit) {
  const { p } = k;
  // the noodle stall: a striped cloth on poles, a board, a counter with pots and bowls (the cook is in neon-move.ts)
  { const { x, w } = STALL, y = GY; halo(p, x + w / 2, y - 18, 46, 32, k.pinks.slice(0, 2), 7, 0.6); box(p, x, y - 32, w, 32, N[0]!, 7); box(p, x + 1, y - 29, w - 2, 15, P[0]!, 7); box(p, x + 1, y - 29, w - 2, 3, P[1]!, 7); for (const i of [0, w - 2]) { box(p, x + i, y - 38, 2, 38, N[2]!, 8); box(p, x + i, y - 38, 1, 38, N[5]!, 8); }
    box(p, x - 2, y - 14, w + 4, 2, N[5]!, 8); box(p, x, y - 12, w, 12, N[2]!, 8); for (let i = 3; i < w - 2; i += 6) box(p, x + i, y - 11, 1, 10, N[1]!, 8); box(p, x - 2, y - 12, w + 4, 1, N[0]!, 8);
    for (let i = -3; i < w + 3; i++) { const s = Math.floor((i + 3) / 6) % 2; for (let j = 0; j < 7; j++) dot(p, x + i, y - 39 + j, s ? (j < 2 ? P[4]! : P[3]!) : j < 2 ? N[6]! : N[4]!, 9); if ((i + 3) % 6 !== 0) dot(p, x + i, y - 32, s ? P[2]! : N[3]!, 9); }
    k.board(x + 2, y - 52, 42, 11, 'NOODLES', false, P, 1, 1, 9); for (const i of [4, 18]) { box(p, x + i, y - 20, 9, 6, N[4]!, 8); box(p, x + i, y - 20, 9, 1, N[7]!, 8); box(p, x + i - 1, y - 18, 11, 1, N[6]!, 8); } for (let i = 0; i < 4; i++) box(p, x + w - 6, y - 15 - i * 2, 5, 1, i % 2 ? C[4]! : A[1]!, 8);
    for (const i of [7, 20, 33]) { box(p, x + i, y - 7, 7, 1, P[2]!, 9); box(p, x + i + 3, y - 6, 1, 6, N[4]!, 9); } }   // stools
  // fruit and flowers under a big umbrella, right of the bakery
  { const x = STAND.x, y = GY; box(p, x + 15, y - 34, 1, 34, N[4]!, 7); for (let j = 0; j < 9; j++) { const hw = Math.round(Math.sqrt(1 - ((8 - j) / 9.2) ** 2) * 20); box(p, x + 15 - hw, y - 42 + j, hw * 2 + 1, 1, j < 3 ? C[3]! : C[2]!, 8); for (const q of [-1, 1]) box(p, x + 15 + q * Math.round(hw * 0.45), y - 42 + j, 2, 1, C[1]!, 8); } box(p, x - 4, y - 33, 39, 1, C[4]!, 8); halo(p, x + 15, y - 14, 36, 26, k.cold.slice(0, 2), 7, 0.6);
    for (const [i, hue] of [L[1]!, P[3]!, V[2]!].entries()) { const X = x + i * 11; box(p, X, y - 11, 10, 5, N[4]!, 8); box(p, X, y - 11, 10, 1, N[6]!, 8); for (let q = 0; q < 9; q++) { dot(p, X + q, y - 12, q % 2 ? hue : N[2]!, 8); if (q % 3) dot(p, X + q, y - 13, hue, 8); } box(p, X, y - 6, 10, 6, N[2]!, 8); box(p, X + 1, y - 5, 3, 5, N[3]!, 8); } }
  bins(k, 739); bins(k, 1069); bins(k, 1319); lamp(k, 571, GY, 34); lamp(k, 700, GY, 34); lamp(k, 924, GY, 34);
}
export const STALL = { x: 453, w: 46 }, STAND = { x: 866 };
export const BINS = [739, 1069, 1319];
const bins = (k: Kit, x: number) => { const { p } = k, y = GY; for (const [i, c] of [N, C].entries()) { const X = x + i * 8, col = c === N ? [N[2]!, N[4]!, N[6]!] : [C[0]!, C[1]!, C[2]!]; box(p, X, y - 11, 7, 11, col[0]!, 8); box(p, X, y - 11, 1, 11, col[1]!, 8); box(p, X + 3, y - 9, 1, 8, N[0]!, 8); box(p, X - 1, y - 13, 9, 2, col[1]!, 8); box(p, X - 1, y - 13, 9, 1, col[2]!, 8); } oval(p, x + 18, y - 3, 3, 3, N[1]!, 8); dot(p, x + 17, y - 6, N[4]!, 8); };
export const CRANE = { x: 1452, top: 74, wide: 44 };   // the near one: its left leg, the height of its beam, how wide it stands

export function districts(k: Kit) { park(k); market(k); canal(k); station(k); roofs(k); docks(k); }
