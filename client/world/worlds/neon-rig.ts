// How the animals of Neon rain are put together: body and head are drawn by hand as rows of letters, legs, tails and wings are set in their joints for each frame. No canvas here.
export type Rows = string[];
export type Grid = string[][];
export const pic = (s: string): Rows => { const a = s.split('\n').filter((r) => r.trim()).map((r) => r.trim()), n = Math.max(...a.map((r) => r.length)); return a.map((r) => r.padEnd(n, '.')); };
export const sheet = (w: number, h: number): Grid => Array.from({ length: h }, () => Array<string>(w).fill('.'));
export const rows = (g: Grid): Rows => g.map((r) => r.join(''));
export const set = (g: Grid, x: number, y: number, k: string) => { x = Math.round(x); y = Math.round(y); if (g[y] && x >= 0 && x < g[y]!.length) g[y]![x] = k; };
export const stamp = (g: Grid, r: Rows, x: number, y: number) => { x = Math.round(x); y = Math.round(y); r.forEach((s, j) => { for (let i = 0; i < s.length; i++) if (s[i] !== '.') set(g, x + i, y + j, s[i]!); }); };
export const bar = (g: Grid, x0: number, y0: number, x1: number, y1: number, k: string, w = 1) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) for (let q = 0; q < w; q++) set(g, x0 + (x1 - x0) * i / n + q, y0 + (y1 - y0) * i / n, k); };
export const tri = (g: Grid, a: [number, number], b: [number, number], c: [number, number], k: string) => { // a filled triangle
  const y0 = Math.floor(Math.min(a[1], b[1], c[1])), y1 = Math.ceil(Math.max(a[1], b[1], c[1])), side = (p: [number, number], q: [number, number], x: number, y: number) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  for (let y = y0; y <= y1; y++) for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.ceil(Math.max(a[0], b[0], c[0])); x++) { const u = side(a, b, x, y), v = side(b, c, x, y), w = side(c, a, x, y); if ((u >= -1.2 && v >= -1.2 && w >= -1.2) || (u <= 1.2 && v <= 1.2 && w <= 1.2)) set(g, x, y, k); }
};

// A body that bends along its length, as a wave that runs to the tail. still: from there to the nose it keeps straight.
const shift = (r: Rows, by: (x: number) => number): Rows => r.map((s, y) => [...s].map((_, x) => r[y - Math.round(by(x))]?.[x] ?? '.').join(''));
export const swim = (s: string, amp: number, long: number, still: number, n = 4): Rows[] => {
  const p = pic(s), pad = Array.from({ length: Math.ceil(amp) }, () => '.'.repeat(p[0]!.length)), a = [...pad, ...p, ...pad];
  return Array.from({ length: n }, (_, f) => shift(a, (x) => (x >= still ? 0 : Math.sin((x / long + f / n) * Math.PI * 2) * amp * Math.min(1, (still - x) / (still * 0.7)))));
};

// ---- on four legs
export interface Beast {
  size: [number, number]; torso: string; body: [number, number]; head: string; at: [number, number]; low: [number, number];   // size of every picture of it; where torso and head stand in it; low: the head at the food
  legs: { front: number; back: number; y: number; w?: number; step: number; run: number; k: string; d: string; foot?: string };                                             // hips; y: where the legs begin; step, run: how far a foot reaches; k near, d far
  tail?: { x: number; y: number; len: number; up: number; curl: number; k: string; w?: number; tip?: string; sway?: number; bush?: boolean };                                              // up: 0 straight back, 1 straight up; bush: thick nearly to its end
  down?: string; neck?: [number, number, number, number, number];   // down: the head as it looks at the food; neck: from the shoulder (x, y) to that head (x, y), and how thick
  sit?: string; sleep?: string;
}
export function beast(b: Beast): Record<'walk' | 'run' | 'still' | 'eat' | 'sit' | 'sleep', Rows[]> {
  const [W, H] = b.size, torso = pic(b.torso), head = pic(b.head), l = b.legs, foot = H - 1, long = foot - l.y;
  const tail = (g: Grid, f: number, wag: number) => { const t = b.tail; if (!t) return; let x = t.x, y = t.y; for (let i = 0; i < t.len; i++) { const u = i / t.len, a = t.up * Math.PI / 2 + t.curl * u + Math.sin(f * Math.PI / 2 + u * 2.4) * (t.sway ?? 0.35) * wag * u; const w = t.w ? Math.max(1, Math.round(t.w * Math.sin(Math.min(1, t.bush ? u * 0.8 + 0.12 : u * 1.25 + 0.2) * Math.PI) + 0.4)) : 1; for (let q = 0; q < w; q++) { const o = q - (w >> 1), st = Math.abs(Math.sin(a)) > 0.7; set(g, x + (st ? o : 0), y + (st ? 0 : o), t.tip && u > 0.72 ? t.tip : t.k); } x -= Math.cos(a); y -= Math.sin(a); } };
  const leg = (g: Grid, hip: number, ph: number, step: number, k: string, lift: number, back: boolean) => { const a = ph * Math.PI * 2, fx = hip + Math.cos(a) * step, up = Math.max(0, Math.sin(a)) * lift, fy = foot - up, kx = (hip + fx) / 2 + (back ? -1 : 0.6) * (up > 0.4 ? 1.4 : 0.4), ky = l.y + long * 0.5 - up * 0.4; bar(g, hip, l.y, kx, ky, k, l.w ?? 2); bar(g, kx, ky, fx, fy, k, Math.max(1, (l.w ?? 2) - 1)); set(g, fx, fy, l.foot ?? k); set(g, fx + 1, fy, l.foot ?? k); };
  const one = (f: number, step: number, lift: number, bob: number, low: number, wag: number, gallop = false) => { const g = sheet(W, H), dy = bob; tail(g, f, wag); const p = f / 4, q = gallop ? [0, 0.1, 0.5, 0.62] : [0, 0.5, 0.25, 0.75]; leg(g, l.front + 1, p + q[1]!, step, l.d, lift, false); leg(g, l.back + 1, p + q[3]!, step, l.d, lift, true); stamp(g, torso, b.body[0], b.body[1] + dy); leg(g, l.front, p + q[0]!, step, l.k, lift, false); leg(g, l.back, p + q[2]!, step, l.k, lift, true); const hx = b.at[0] + (b.low[0] - b.at[0]) * low, hy = b.at[1] + (b.low[1] - b.at[1]) * low; stamp(g, head, hx, hy + dy); return rows(g); };
  const stand = (f: number, low: number) => { const g = sheet(W, H); tail(g, f, 1); for (const [h, k] of [[l.front + 2, l.d], [l.back + 2, l.d]] as const) bar(g, h, l.y, h, foot, k, l.w ?? 2); stamp(g, torso, b.body[0], b.body[1]); for (const h of [l.front, l.back]) { bar(g, h, l.y, h, foot, l.k, l.w ?? 2); set(g, h + (l.w ?? 2) - 1 + 1, foot, l.foot ?? l.k); } if (low > 0.5 && b.neck) bar(g, b.neck[0], b.neck[1], b.neck[2], b.neck[3], l.k, b.neck[4]); stamp(g, low > 0.5 && b.down ? pic(b.down) : head, b.at[0] + (b.low[0] - b.at[0]) * low, b.at[1] + (b.low[1] - b.at[1]) * low); return rows(g); };
  const own = (s: string | undefined, low: number): Rows[] => { if (!s) return [stand(0, low)]; const r = pic(s), g = sheet(W, H); stamp(g, r, (W - r[0]!.length) / 2, H - r.length); return [rows(g)]; };
  return { walk: [0, 1, 2, 3].map((f) => one(f, l.step, 1.6, f % 2 ? 0 : 1, 0, 1)), run: [0, 1, 2, 3].map((f) => one(f, l.run, 2.6, [0, -1, 0, 1][f]!, 0.15, 0.5, true)), still: [stand(0, 0), stand(1, 0), stand(2, 0), stand(3, 0)], eat: [stand(0, 1), stand(1, 1), stand(2, 0.86), stand(3, 1)], sit: own(b.sit, 0), sleep: own(b.sleep, 1) };
}

// ---- with wings. One stroke in four frames: up, half way, down, back.
export interface Wings { size: [number, number]; body: string; at: [number, number]; root: [number, number]; span: number; chord: number; back: number; k: string; d: string; tip?: string; bat?: boolean }   // chord: how deep the wing is at the shoulder; back: how far its end lies behind it
export function wings(b: Wings): Rows[] {
  const [W, H] = b.size, body = pic(b.body);
  return [1, 0.25, -0.8, -0.1].map((a, f) => { const g = sheet(W, H), dy = [0.6, 0, -0.6, 0][f]!, wing = (x: number, y: number, k: string, s: number) => { const tx = x - b.back - (a < 0 ? 0 : 1), ty = y - b.span * s * a; tri(g, [x + b.chord / 2, y], [x - b.chord / 2, y], [tx, ty], k); if (b.bat) for (const u of [0.35, 0.7]) { const px = x - b.chord / 2 + (tx - x + b.chord / 2) * u, py = y + (ty - y) * u; tri(g, [px - 1, py], [px + b.chord * 0.6, py], [px - b.chord * 0.7, py + (a > 0 ? 2 : -2)], k); } if (b.tip) bar(g, tx, ty, tx + (x - tx) * 0.3, ty + (y - ty) * 0.3, b.tip, 2); }; wing(b.at[0] + b.root[0] + 2, b.at[1] + b.root[1] + dy, b.d, 0.92); stamp(g, body, b.at[0], b.at[1] + dy); wing(b.at[0] + b.root[0], b.at[1] + b.root[1] + dy, b.k, 1); return rows(g); });
}
