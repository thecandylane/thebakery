// How the animals treat each other: a pod drives a shark away, the whale hunts the giant squid (seldom it is the squid that takes hold), and small things one notices only after a while.
// The two big moments start only while nobody works and the sea is not calm, and only where they are seen. Whatever only shows uses w.dice, never w.rnd.
import { G, JAW, PAL, SPR, TAU, WORK_AT, WW, bub, clamp, disc, dry, floorY, gape, kill, ln, mix, snap, spr } from './core.ts';

type C = CanvasRenderingContext2D;
interface Move { gx: number; gy: number; k: number; mode: string; turn?: number; first?: boolean }   // k: times its own speed; first: it comes before any fear
const ease = (u: number) => { const v = clamp(u, 0, 1); return v * v * (3 - 2 * v); };
export const hushed = (w: any): boolean => w.calm || w.work > WORK_AT;   // no big moment now
const shown = (w: any, c: any, by = 60) => c.x > w.cam + by && c.x < w.cam + w.W - by;
const mixed = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k);
const fizz = (w: any, x: number, y: number, n: number, wide = 24) => { for (let i = 0; i < n; i++) w.bubbles.push(bub({ rnd: w.dice }, x + (w.dice() - 0.5) * wide, y + (w.dice() - 0.5) * wide * 0.7)); };

// ---- ink: a cloud that opens, hangs and thins out
const INK = 7;
export function ink(w: any, x: number, y: number, n: number, size = 1) {
  for (let i = 0; i < n; i++) { const a = w.dice() * TAU, v = w.dice() * 26 * size; w.ink.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, t: w.t, r: (7 + w.dice() * 9) * size }); }
}

// ---- the pod and the shark
export const SHARKS = ['shark', 'hammerhead'], POD = 3;
const podOf = (w: any) => w.list.filter((o: any) => o.sp === 'dolphin');
const middle = (cs: any[]) => ({ x: cs.reduce((a, c) => a + c.x, 0) / cs.length, y: cs.reduce((a, c) => a + c.y, 0) / cs.length });
function stepMob(w: any, dt: number) {
  const m = w.mob;
  if (m) {
    m.t += dt; m.pod = m.pod.filter((c: any) => !c.dead);
    if (!hushed(w) && !m.shark.dead && m.pod.length >= POD && m.t < 16 && m.hits < m.most) return;
    const s = m.shark, a = m.pod.length ? middle(m.pod).x : s.x;   // it has had enough, and leaves
    s.shy = w.t + 70; s.tx = clamp(s.x < a ? w.cam - 500 : w.cam + w.W + 500, 40, WW - 40); s.t = 30; s.hunger = Math.min(s.hunger, 0.3);
    w.mob = null; w.mobAt = w.t + 300 + w.dice() * 400;
  } else if (w.t > w.mobAt && !hushed(w)) {
    w.mobAt = w.t + 0.5;
    let pod: any[] = [];
    const shark = w.list.find((o: any) => { // whoever of them is together near it; one that is far off does not count
      if (!SHARKS.includes(o.sp) || !shown(w, o, 200)) return false;
      pod = podOf(w).filter((c: any) => !c.air && Math.hypot(c.x - o.x, c.y - o.y) < 460); if (pod.length < POD) return false;
      const at = middle(pod); pod = pod.filter((c: any) => Math.hypot(c.x - at.x, c.y - at.y) < 340); return pod.length >= POD;
    });
    if (shark) { w.mob = { shark, pod, t: 0, hits: 0, most: 3 + Math.floor(w.dice() * 5) }; pod.forEach((c: any, i: number) => { c.peel = i * 0.7; c.side = i % 2 ? 1 : -1; c.perch = null; }); }
  }
}
function dolphin(w: any, c: any, dt: number): Move | null {
  const m = w.mob;
  if (m?.pod.includes(c)) {
    const s = m.shark; c.dive = 0.5; c.dz = s.z; c.peel -= dt;   // they fight on one layer
    if (c.peel > 0) return { gx: s.x - s.dir * 90 + c.side * 60 - c.x, gy: s.y + c.side * 110 - c.y, k: 1.7, mode: 'hunt', turn: 1.6, first: true };   // it turns wide, for the next run
    const gx = s.x - s.dir * 8 - c.x, gy = s.y + c.side * 8 - c.y;
    if (Math.hypot(gx, gy) < 30) { // the snout into its flank
      m.hits++; c.peel = 1.3 + w.dice() * 0.8; c.side = -c.side;
      s.vx += Math.sign(gx || 1) * 80; s.vy += Math.sign(gy || 1) * 60; s.jolt = 0.4; fizz(w, s.x, s.y, 7);
    }
    return { gx, gy, k: 2.6, mode: 'hunt', turn: 2, first: true };
  }
  let near: any = null, nd = 300;
  for (const o of w.list) if (SHARKS.includes(o.sp)) { const d = Math.hypot(o.x - c.x, o.y - c.y); if (d < nd) { nd = d; near = o; } }
  if (!near) return null;
  const mates = podOf(w).filter((o: any) => o !== c), by = mates.filter((o: any) => Math.hypot(o.x - c.x, o.y - c.y) < 340);
  if (by.length >= POD - 1) return nd < 130 ? { gx: c.x - near.x, gy: (c.y - near.y) * 0.5, k: 0.9, mode: 'roam' } : null;   // together they only keep it at arm's length
  const home = mates.sort((a: any, b: any) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0], l = nd || 1;
  const hx = home ? home.x - c.x : 0, hy = home ? home.y - c.y : 0, hl = Math.hypot(hx, hy) || 1;   // alone: away from it, and to the others
  return { gx: (c.x - near.x) / l * 1.4 + hx / hl, gy: (c.y - near.y) / l * 0.8 + hy / hl, k: nd < 180 ? 1.8 : 1.1, mode: 'flee' };
}
function shark(w: any, c: any, dt: number): Move | null {
  const m = w.mob; c.jolt = Math.max(0, (c.jolt ?? 0) - dt);
  if (m?.shark === c) { const a = middle(m.pod); return { gx: Math.sign(c.x - a.x || c.dir) * 100, gy: clamp(c.y - a.y, -40, 40), k: c.jolt > 0 ? 0.6 : 1.5, mode: 'flee', turn: 2.4, first: true }; }
  if (!(w.t < c.shy)) return null;
  const pod = podOf(w); if (!pod.length) return null;
  const a = middle(pod); return Math.hypot(c.x - a.x, c.y - a.y) < 420 ? { gx: Math.sign(c.x - a.x || 1) * 100, gy: (c.y - a.y) * 0.2, k: 1.3, mode: 'flee' } : null;
}

// ---- the giant squid and the whale. Both are drawn by drawDuel for as long as it lasts, on the whale's plane: far arms, whale, squid, near arms.
// Mostly the whale hunts: dive, bite, climb (it has eaten) or loose (the squid got free in its ink). Seldom the squid attacks: rise, grip, loose.
export const RISE = 7, GRIP = 13, LOOSE = 6, DOWN = 9, BITE = 8, CLIMB = 12, DUEL_GAP = [1300, 1000], GRABS = 0.1, FLEES = 0.35;   // of the lot: below GRABS the squid attacks, below FLEES it gets free
const STEEP = 1.15;   // how far the whale's nose points down at the bite, in radians
const on = (a: any, u: number, v: number): [number, number] => { const th = Math.atan(a.pitch || 0), c = Math.cos(th) * 6, s = Math.sin(th) * 6; return [a.x + a.dir * (u * c - v * s), a.y + u * s + v * c]; };   // a place on the whale: cells ahead of its middle, and below it
const mouth = (a: any) => on(a, 16, 3);
function stepDuel(w: any, dt: number) {
  const d = w.duel, tr = w.scene.trench;
  if (!d) {
    if (w.t < w.duelAt || hushed(w) || !tr) return;
    w.duelAt = w.t + 0.5;
    const mid = (tr.a + tr.b) / 2, q = w.list.find((o: any) => o.sp === 'squid' && o.y > w.H - 190 && o.y < w.H + 60 && Math.abs(o.x - mid) < 60), a = w.list.find((o: any) => o.sp === 'whale' && Math.abs(o.x + o.dir * 160 - mid) < 170 && shown(w, o, 260));
    if (!q || !a) return;
    const lot = w.dice(), sx = mid + a.dir * clamp((a.x - mid) * a.dir + 170, -60, 10), sy = w.H - 130, [mx, my] = mouth({ ...a, pitch: Math.tan(STEEP) });   // sx, sy: where they meet, in the mouth of the trench
    w.duel = { squid: q, whale: a, p: lot < GRABS ? 'rise' : 'dive', win: lot >= FLEES, left: w.dice() < 0.65 ? [2, 8] : [], t: 0, x: q.x, y: q.y, ang: q.dir > 0 ? 0 : Math.PI, hold: 0, roll: 0, fizz: 0, sx, sy, x0: a.x, y0: a.y, x1: sx - mx + a.x, y1: sy - my + a.y, top: a.y };
    return;
  }
  const { whale: a, squid: q } = d; d.t += dt; d.fizz -= dt; q.ph += dt; a.ph += dt; q.act = 'duel'; q.mode = 'hunt'; q.z = 0; q.bubble = '';
  if (a.dead || !tr || (d.p !== 'climb' && !w.list.includes(q))) { q.act = ''; w.duel = null; w.duelAt = w.t + DUEL_GAP[0]!; return; }
  const letGo = () => { d.p = 'loose'; d.t = 0; d.x = q.x; d.y = q.y; d.from = d.ang; };
  if (d.p !== 'loose' && d.p !== 'climb' && hushed(w)) letGo();   // the owner is at work: they part, without a cloud
  const under = { x: a.x + a.dir * 30, y: a.y + 78 }, down = Math.PI / 2 + Math.sin(w.t * 1.3) * 0.16;
  a.vx += (a.dir * (d.p === 'loose' ? 13 : 12) - a.vx) * Math.min(1, dt);
  if (d.p === 'rise') { // up out of the deep, arms first
    const u = ease(d.t / RISE); a.x += a.vx * dt; a.close = Math.max(a.close ?? 0, u);
    q.x = d.x + (under.x - d.x) * u; q.y = d.y + (under.y - d.y) * u; d.ang += (down - d.ang) * Math.min(1, dt * 1.6);
    if (d.t > RISE) { d.p = 'grip'; d.t = 0; d.y0 = a.y; fizz(w, q.x, q.y - 30, 16, 90); }
  } else if (d.p === 'grip') { // the whale dives, rolls over, heaves up, and at last shakes it off
    const u = d.t / GRIP, shake = u > 0.82 ? Math.sin(d.t * 15) * 0.16 : 0, low = Math.min(w.H - 310, d.y0 + 150);   // the squid hangs below it, clear of the edge of the trench
    d.hold = Math.min(1, d.hold + dt / 1.1); d.roll = u > 0.26 && u < 0.72 ? (u - 0.26) / 0.46 * 2 % 1 : 0;
    a.x += a.vx * dt; a.y = d.y0 + (low - d.y0) * Math.sin(Math.PI * ease(u)); a.pitch = Math.cos(Math.PI * ease(u)) * Math.sin(Math.PI * u) * 0.34 + shake;
    q.x += (under.x + Math.sin(w.t * 2.1) * 10 - q.x) * Math.min(1, dt * 5); q.y += (under.y + Math.sin(w.t * 2.7) * 7 - q.y) * Math.min(1, dt * 5); d.ang = down + a.dir * a.pitch * 0.8 + shake * 2;
    if (d.fizz < 0) { d.fizz = 0.16; fizz(w, a.x, a.y, 2, 170); }
    if (d.t > GRIP) { ink(w, q.x, q.y - 12, 16, 2.1); fizz(w, q.x, q.y, 14, 80); letGo(); a.scars = w.t + 480; a.rush = w.t + 9; }
  } else if (d.p === 'dive') { // the whale tips over and goes down steeply, nose first; the squid turns its arms against it
    const u = ease(d.t / DOWN), kx = d.x0 + (d.x1 - d.x0) * 0.6, dx = (kx - d.x0) * (1 - u) + (d.x1 - kx) * u, dy = (d.y1 - d.y0) * u, s = ease(d.t / DOWN * 1.4);
    a.x = d.x0 * (1 - u) ** 2 + 2 * kx * u * (1 - u) + d.x1 * u * u; a.y = d.y0 + (d.y1 - d.y0) * u * u; a.close = Math.max(a.close ?? 0, u);
    a.pitch = Math.tan(mixed(Math.atan(a.pitch || 0), Math.min(STEEP, Math.atan2(dy, Math.max(1, dx * a.dir))), dt * 2));
    q.x = mixed(d.x, d.sx, s); q.y = mixed(d.y, d.sy, s); d.ang += (down - d.ang) * Math.min(1, dt * 1.6);
    if (d.t > DOWN) { d.p = 'bite'; d.t = 0; d.y0 = a.y; fizz(w, q.x, q.y, 6, 70); }
  } else if (d.p === 'bite') { // it has the squid in its jaw, the squid has its arms round the whale's head; the whale levels out and lifts it off
    const u = d.t / BITE, up = ease((u - 0.4) / 0.6), pull = Math.sin(Math.PI * clamp(u, 0, 1)), th = STEEP * (1 - up) + Math.sin(d.t * 5) * 0.07 * pull, lie = th + 1 + Math.sin(d.t * 3.1) * 0.2, [mx, my] = mouth(a);
    d.hold = Math.min(1, d.hold + dt / 0.9); a.x += a.dir * 3 * dt; a.y = d.y0 - 60 * up + Math.sin(d.t * 1.9) * 8 * pull; a.pitch = Math.tan(mixed(Math.atan(a.pitch), th, dt * 6));
    q.x = mixed(q.x, mx, dt * 9); q.y = mixed(q.y, my, dt * 9); d.ang = mixed(d.ang, a.dir > 0 ? lie : Math.PI - lie, dt * 3);
    if (d.fizz < 0) { d.fizz = 0.3; fizz(w, q.x, q.y, 2, 70); }
    if (d.t > BITE) {
      a.scars = w.t + 480;
      if (!d.win) { ink(w, q.x, q.y, 18, 2.2); fizz(w, q.x, q.y, 12, 80); letGo(); }
      else { ink(w, q.x, q.y, 4); kill(w, q); w.squidAt = w.t + 600 + w.dice() * 400; d.p = 'climb'; d.t = 0; }   // the next one comes up after a good while (core.ts, the newcomers)
    }
  } else if (d.p === 'climb') { // it swallows, and rises to where it came from; what hangs from its mouth goes last
    const s = 12 + 36 * ease(d.t / 3), th = mixed(Math.atan(a.pitch), a.y > d.top + 30 ? -0.55 : 0, dt * 0.9);
    d.hold = Math.max(0, d.hold - dt / 1.6); a.pitch = Math.tan(th); a.vx = a.dir * Math.cos(th) * s; a.x += a.vx * dt; a.y += Math.sin(th) * s * dt; [q.x, q.y] = mouth(a);
    if (d.t > CLIMB) { w.duel = null; w.duelAt = w.t + DUEL_GAP[0]! + w.dice() * DUEL_GAP[1]!; }
  } else { // it lets go and sinks back; the whale goes on by itself (stepCruise)
    d.hold = Math.max(0, d.hold - dt / 0.7); d.roll = 0;
    const u = ease(d.t / LOOSE), mid = (tr.a + tr.b) / 2; q.x = mixed(d.x, mid, ease(d.t / LOOSE * 1.6)); q.y = mixed(d.y, w.H - 20, ease(d.t / LOOSE * 1.6 - 0.6));   // over the trench first, then down: its edge stands in the way
    d.ang = d.from * (1 - u) + (q.dir > 0 ? 0 : Math.PI) * u;
    if (d.t > LOOSE) { q.vx = q.vy = 0; q.t = 0; q.act = ''; q.hunger = 0; w.duel = null; w.duelAt = w.t + DUEL_GAP[0]! + w.dice() * DUEL_GAP[1]!; }
  }
}
export const inDuel = (w: any, c: any): boolean => !!w.duel && (c === w.duel.squid || (c === w.duel.whale && w.duel.p !== 'loose'));

const rolled = (rows: string[], roll: number): string[] => { // a body that turns about its own length: its side, its belly, upside down, its back
  const q = Math.round(roll * 4) % 4;
  return q === 0 ? rows : q === 2 ? [...rows].reverse() : rows.map((r, j) => r.replace(/[kb]/g, (ch) => (q === 3 ? 'k' : j > 2 && j < rows.length - 3 ? 'b' : ch)).replace('e', 'k'));
};
export const whalePal = (w: any, c: any) => { const far = w.farPal ?? PAL.whale; return c.close > 0 ? { k: mix(far.k, '#4A6C90', c.close * 0.8), b: mix(far.b, '#86A9C6', c.close * 0.8), e: far.e } : far; };   // nearer: less water lies in front of it, and its grey stands out from the dark below
export function turned(c2: C, rows: string[], pal: Record<string, string>, x: number, y: number, dir: number, g: number, slope: number) { // spr with the whole body turned, nose up or down: for a dive too steep to lean
  const th = Math.atan(slope), cs = Math.cos(th), sn = Math.sin(th), n = rows[0]!.length, m = rows.length, R = Math.ceil(Math.hypot(n, m) / 2), X = snap(x), Y = snap(y);
  for (let j = -R; j < R; j++) {
    let was: string | undefined, from = 0;
    for (let i = -R; i <= R; i++) {
      const dx = (i + 0.5) * dir, dy = j + 0.5, col = i < R ? pal[rows[Math.floor(dy * cs - dx * sn + m / 2)]?.[Math.floor(dx * cs + dy * sn + n / 2)] ?? '.'] : undefined;
      if (col !== was) { if (was) { c2.fillStyle = was; c2.fillRect(X + from * g, Y + j * g, (i - from) * g, g); } was = col; from = i; }
    }
  }
}
const RINGS = [[7, -2], [9, 0], [6, 1], [11, -1], [3, -1], [4, 2], [13, 1]];   // where the suckers sat, in cells from the middle
export function scars(c2: C, c: any, w: any) {
  if (!(w.t < c.scars)) return;
  c2.fillStyle = mix(whalePal(w, c).b, '#FFFFFF', 0.4); c2.globalAlpha = clamp((c.scars - w.t) / 120, 0, 0.7);
  for (const [u, v] of RINGS) { const [sx, sy] = on(c, u!, v!), x = snap(sx), y = snap(sy + (Math.abs(c.pitch || 0) > 0.05 ? 0 : Math.sin(c.ph * 0.5) * 6)); c2.fillRect(x, y - G, G, G); c2.fillRect(x, y + G, G, G); c2.fillRect(x - G, y, G, G); c2.fillRect(x + G, y, G, G); }
  c2.globalAlpha = 1;
}
function mantle(c2: C, x: number, y: number, ang: number, seed: number, tint: (h: string) => string, cut = 0) { // the squid's body pointing along ang, laid on the pixel grid; cut: how much of it, from the head on, is in the whale's mouth
  const col = { skin: tint('#A8394A'), lit: tint('#D9604F'), dark: tint('#6E2430'), spot: tint('#F2A08E'), fin: tint('#8A2F40') }, cs = Math.cos(ang), sn = Math.sin(ang), X = snap(x - cs * cut * G), Y = snap(y - sn * cut * G);
  for (let j = -29; j <= 29; j++) {
    let was = '', from = 0;
    for (let i = -29; i <= 30; i++) {
      const u = i * cs + j * sn, v = -i * sn + j * cs, hh = u < cut - 1 || u > 27 ? -1 : u < 4 ? 4 + u * 0.4 : 6 * Math.sqrt(Math.max(0, 1 - ((u - 4) / 24) ** 2)), fin = u > Math.max(17, cut) && u < 27 ? hh + (27 - u) * 0.5 + (u - 17) * 0.55 : 0, a = Math.abs(v);
      const s = i > 29 ? '' : a <= hh ? ((Math.round(u) * 3 + Math.round(v) * 5 + seed) % 11 === 0 ? col.spot : i * 0.6 + j < -hh * 0.4 ? col.lit : v * cs - u * 0.02 > hh * 0.45 ? col.dark : col.skin) : a <= fin ? col.fin : '';
      if (s !== was) { if (was) { c2.fillStyle = was; c2.fillRect(X + from * G, Y + j * G, (i - from) * G, G); } was = s; from = i; }
    }
  }
  if (cut > 2) return;
  c2.fillStyle = tint('#FFE9A8'); c2.fillRect(X + snap(cs * 3) - G, Y + snap(sn * 3) - G, 3 * G, 3 * G); c2.fillStyle = '#0A0608'; c2.fillRect(X + snap(cs * 3), Y + snap(sn * 3), G, G);
}
export function drawDuel(c2: C, w: any) {
  const { whale: a, squid: q, hold, ang, roll, p, t, left } = w.duel, hunt = p === 'dive' || p === 'bite' || p === 'climb', gone = p === 'climb' ? ease(t / 2.4) : 0, coming = p === 'rise' ? t / RISE : p === 'dive' ? (t - DOWN + 3) / 3 : 0, fog = mix(w.scene.water[1], w.scene.water[2], 0.5), tint = (h: string) => mix(h, fog, 0.3 * (p === 'rise' || p === 'dive' ? clamp(w.duel.t / 3, 0, 1) : p === 'loose' ? clamp((LOOSE - w.duel.t) / 3, 0, 1) : 1));
  const at = (u: number, v: number) => on(a, u, v), hang = p === 'climb' ? (a.dir > 0 ? -0.9 : Math.PI + 0.9) : ang, bx = -Math.cos(hang), by = -Math.sin(hang);   // hang: what is left of it trails down and back
  const arm = (i: number) => { // from the head to the body, and round it: a free arm and a holding one are the same arm, bent more or less
    const near = i % 2 === 0, long = i > 7, s = long ? (i === 8 ? -0.5 : 0.5) : (i - 3.5) / 3.5, u0 = hunt ? (long ? (i === 8 ? 5 : 16) : 9 + i) : long ? (i === 8 ? -9 : 15) : -4 + i * 2.1, n = long ? 20 : 15, size = p === 'bite' || p === 'grip' ? 1 : p !== 'climb' ? 0.62 + 0.38 * clamp(p === 'loose' ? 1 - t / LOOSE * 2 : coming, 0, 1) : left.includes(i) ? 1 - ease((t - CLIMB + 4) / 3.5) : 1 - gone, wob = (k: number) => Math.sin(q.ph * 2.6 - k * 0.45 + i * 1.3);
    if (size <= 0) return;
    let px = 0, py = 0;
    for (let k = 0; k <= n; k++) {
      const v = k / n, open = p === 'rise' || p === 'dive' ? 0.4 + 0.8 * clamp(coming, 0, 1) : p === 'climb' ? 0.1 : 0.5, len = (long ? 34 : 19) * k / n * G * 1.25, fx = q.x + bx * len - by * (s * (6 + len * open * 0.45) + wob(k) * k * 0.4), fy = q.y + by * len + bx * (s * (6 + len * open * 0.45) + wob(k) * k * 0.4);
      const [ex, ey] = at(u0, 5), over = near || long ? 1 : 0.25, [tx, ty] = at(u0 + Math.sin(v * 5 + i) * 1.4 + (v - 0.4) * (i % 4 < 2 ? 5 : -3), v < 0.4 ? 5 : 5 - (v - 0.4) / 0.6 * (over === 1 ? 9.5 : 11.5));
      const hx = v < 0.4 ? q.x + (ex - q.x) * v / 0.4 + wob(k) * 4 * Math.sin(v / 0.4 * Math.PI) : tx, hy = v < 0.4 ? q.y + (ey - q.y) * v / 0.4 : ty, h = ease(hold), x = q.x + (fx + (hx - fx) * h - q.x) * size, y = q.y + (fy + (hy - fy) * h - q.y) * size;
      if (k) {
        c2.fillStyle = tint(near ? '#B8424F' : '#7E2B3B'); ln(c2, px, py, x, y); if (k < n * 0.8) ln(c2, px + G, py, x + G, y);
        if (near && k % 2 === 0 && k > 3) { c2.fillStyle = tint('#F6C0B0'); c2.fillRect(snap(x) + G, snap(y), G, G); }
        if (long && k > n - 4) { c2.fillStyle = tint('#F2A08E'); c2.fillRect(snap(x) - G, snap(y), 3 * G, 2 * G); }
      }
      px = x; py = y;
    }
  };
  for (const i of [1, 3, 5, 7]) arm(i);
  if (p !== 'loose') { // set free, the whale is drawn like any other again
    const F = SPR.whale!, rows = rolled(F[Math.floor(a.ph * 0.9 * F.length / 2) % F.length]!, roll), jaw = p === 'dive' ? clamp(Math.round((t - DOWN + 1.5) * 2), 0, 2) : p === 'bite' || (p === 'climb' && t < 2.6) ? 1 : 0;
    turned(c2, jaw ? gape(rows, [...JAW.whale!.slice(0, 2), jaw]) : rows, whalePal(w, a), a.x, a.y, a.dir, 6, a.pitch || 0); scars(c2, a, w);
  }
  if (gone < 1) mantle(c2, q.x, q.y, ang, q.seed, tint, gone * 28);
  for (const i of [0, 2, 4, 6, 8, 9]) arm(i);
}

// ---- small things. A puffer that blows itself up, an octopus that leaves a cloud, a turtle that lets itself be cleaned, a hermit crab that moves house.
const FEARED = new Set(['shark', 'hammerhead', 'barracuda', 'grouper', 'orca', 'seal', 'tuna']);
function puffer(w: any, c: any, dt: number, fd: number): Move | null {
  let from: any = null; for (const o of w.list) if (FEARED.has(o.sp) && Math.hypot(o.x - c.x, o.y - c.y) < 105) { from = o; break; }
  if (from || fd < Infinity) c.big = w.t + 5;
  const big = w.t < c.big; c.puff = clamp((c.puff ?? 0) + (big ? dt / 0.5 : -dt / 2.5), 0, 1);
  return c.puff > 0.1 ? { gx: from ? c.x - from.x : c.dir, gy: Math.sin(c.ph * 1.4), k: 0.35, mode: big ? 'flee' : 'rest', first: true } : null;   // round as a ball it can hardly swim
}
function octopus(w: any, c: any, _dt: number, fd: number): Move | null {
  if (fd < Infinity && !w.calm && !(w.t < c.inked)) { c.inked = w.t + 40; ink(w, c.x, c.y, w.work > WORK_AT ? 3 : 9); }
  return null;   // and then it flees like anyone
}
function turtle(w: any, c: any, dt: number, fd: number): Move | null {
  c.cleanAt ??= w.t + 50 + c.seed % 150;
  if (c.clean > 0) { c.clean = fd < Infinity ? 0 : c.clean - dt; return { gx: 0, gy: 0, k: 0, mode: 'rest' }; }
  if (w.t > c.cleanAt && c.mode === 'roam' && shown(w, c) && !w.calm) { c.clean = 15; c.cleanAt = w.t + 260 + c.seed % 120; }
  return null;
}
export const SHELLS = [{}, { b: '#8FB7C9', t: '#4F7C93', l: '#E6F4FA' }, { b: '#C98AA8', t: '#8A4A6B', l: '#F8DCE8' }, { b: '#8FA86A', t: '#55703A', l: '#E4F0C8' }] as Record<string, string>[];
function hermit(w: any, c: any, dt: number, fd: number): Move | null {
  c.swapAt ??= w.t + 30 + c.seed % 60; c.shell ??= c.seed % SHELLS.length;
  if (!c.new) {
    if (w.t < c.swapAt || !shown(w, c, 160) || w.calm) return null;
    const x = dry(w, clamp(c.x + (c.seed % 2 ? 80 : -80), 60, WW - 60)); c.swapAt = w.t + 150;
    if (Math.abs(x - c.x) < 200) { c.new = { x, shell: (c.shell + 1 + c.seed % 3) % SHELLS.length || 1, until: w.t + 90 }; c.out = 0; w.shells.push(c.new); }
    return null;
  }
  if (fd < Infinity || w.t > c.new.until) { c.new.until = Math.min(c.new.until, w.t + 20); c.new = null; c.out = 0; return null; }   // not now
  if (!c.out && Math.abs(c.new.x - c.x) > 26) return { gx: c.new.x - c.x, gy: 0, k: 1, mode: 'roam' };
  c.out = (c.out || 0) + dt;
  if (c.out > 2.6) { const old = { x: c.x, shell: c.shell, until: w.t + 60 }; w.shells = w.shells.filter((s: any) => s !== c.new); w.shells.push(old); c.shell = c.new.shell; c.x = c.new.x; c.pal = { ...PAL.hermit, ...SHELLS[c.shell] }; c.new = null; c.out = 0; return null; }
  return { gx: 0, gy: 0, k: 0, mode: 'rest' };
}
export const MEETS: Record<string, (w: any, c: any, dt: number, fd: number) => Move | null> = { dolphin, shark, hammerhead: shark, puffer, octopus, turtle, hermit };

export function stepMeets(w: any, dt: number) {
  stepMob(w, dt); stepDuel(w, dt);
  if (w.ink.length) { for (const i of w.ink) { i.x += i.vx * dt; i.y += i.vy * dt; i.vx -= i.vx * 0.9 * dt; i.vy -= i.vy * 0.9 * dt; } w.ink = w.ink.filter((i: any) => w.t - i.t < INK); }
  if (w.shells.length) w.shells = w.shells.filter((s: any) => s.until > w.t);
}

// ---- drawing
const only = (rows: string[], keep: string) => rows.map((r) => [...r].map((ch) => (keep.includes(ch) ? ch : '.')).join(''));
export function dress(c: any, rows: string[]): string[] { // the picture of one whose shape changes
  if (c.sp === 'puffer' && !(c.puff > 0.35)) return SPR.pufferlean![Math.floor(c.ph * 4) % 2]!;
  if (c.sp === 'hermit' && c.out > 0.3) return SPR.hermitbare![Math.floor(c.ph * 3) % 2]!;   // out of its house, soft behind
  return rows;
}
const REMORA = ['.ttttt....', 'bbbbbbbbb.', '.bbbbbbbeb', '...ll.....'], WRASSE = ['.bbbbb.', 'tkkkkek', '.bbbbb.'];
const RPAL = { t: '#4A5866', b: '#7F8E9C', l: '#C9D3DC', e: '#0B0F16' }, WPAL = { b: '#6FB8FF', t: '#2B5FD0', k: '#14204A', e: '#FFFFFF' };
export function company(c2: C, c: any, w: any) { // who travels with it: they are no animals of their own, they never leave it
  if ((c.S.body === 'ray' || SHARKS.includes(c.sp)) && c.seed % 3) {
    const n = c.seed % 3, low = c.sp === 'ray' ? 20 : c.sp === 'shark' ? 22 : 20;
    for (let k = 0; k < n; k++) { const off = Math.max(0, Math.sin(c.ph * 0.21 + k * 2 + c.seed)) ** 6 * 14, dx = -c.dir * (k * 34 - 12 + Math.sin(c.ph * 0.9 + k) * 3), x = c.x + dx, y = c.y + low + off + dx * c.dir * (c.pitch || 0); if (y < floorY(w, x) - 8) spr(c2, REMORA, RPAL, x, y, c.dir, 2); }
  }
  if (c.clean > 0) for (let k = 0; k < 3; k++) { // cleaner fish: in from the reef, round the shell, and off again
    const far = clamp(c.clean - 13, 0, 2) * 60 + clamp(1.6 - c.clean, 0, 1.6) * 80, a = c.ph * (0.7 + k * 0.23) + k * 2.1, x = c.x + Math.cos(a) * (30 + far), y = c.y + Math.sin(a * 1.7) * (15 + far * 0.4) + far * 0.5;
    if (y < floorY(w, x) - 6) spr(c2, WRASSE, WPAL, x, y, Math.sin(a) > 0 ? -1 : 1, 2);
  }
}
const SHELL_AT = 9;   // columns of the hermit's picture that are its shell stand this far behind its middle
export function drawSmall(c2: C, w: any) { // empty shells on the bed, and ink in the water
  const a = w.cam - 60, b = w.cam + w.W + 60;
  for (const s of w.shells) if (s.x > a && s.x < b) { const rows = only(SPR.hermit![0]!, 'btl'); spr(c2, rows, { ...PAL.hermit, ...SHELLS[s.shell] }, s.x + SHELL_AT, floorY(w, s.x) - rows.length + 3, 1, 2); }
  if (!w.ink.length) return;
  c2.fillStyle = '#120E1E';
  for (const i of w.ink) if (i.x > a && i.x < b) { const u = (w.t - i.t) / INK; c2.globalAlpha = 0.55 * (1 - u); disc(c2, i.x, i.y, i.r * (0.7 + ease(u * 3) * 1.6)); }
  c2.globalAlpha = 1;
}
export const NEW_WORLD = () => ({ mob: null, mobAt: 45, duel: null, duelAt: 600, squidAt: 0, ink: [], shells: [] });
