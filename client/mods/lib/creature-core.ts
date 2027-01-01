// The creature: a body grown from a seed, feet that plant and step, and a wander of its own.
// Pure, no DOM and no clock, so Node can check it. The host concatenates mod files after
// stripping a leading `export` from each line, so `export` stays at line starts here, never
// `export default` or `export {}`, and the overlay and widget call these as globals.

export interface Pt { x: number; y: number }
export interface Area { w: number; h: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface GeoLike { w: number; h: number; wins: Box[]; guard: Box[]; shelfY: number }
export type Kind = 'spider' | 'beetle' | 'centipede';
// af/hf: forward offset of the attach point / home spot along the segment, hl: sideways offset of home. All px.
export interface LegSpec { seg: number; side: -1 | 1; af: number; hf: number; hl: number }
export interface Plan {
  seed: number; kind: Kind; scale: number;
  radii: number[]; gaps: number[];        // per segment, px; gaps[i] is the fixed distance to segment i-1
  legs: LegSpec[]; leg: number;           // legs come in pairs: 2k left, 2k+1 right, front to back
  stride: number; speed: number; turn: number;
  colors: string[]; name: string; pitch: number;
}
export interface Foot { x: number; y: number; swing: boolean; t: number; fx: number; fy: number; tx: number; ty: number }
export interface Creature { plan: Plan; segs: Pt[]; ang: number; feet: Foot[]; speed: number; area: Area; moving: boolean }
export interface Pen { fillStyle: string | CanvasGradient | CanvasPattern; fillRect(x: number, y: number, w: number, h: number): void }

export const SWING = 0.12; // seconds a foot spends in the air at the planned speed; faster walking swings quicker

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Dark enough to read on white and on a light green title bar. No white, yellow or light cyan.
const COLORS = ['#000000', '#0000AA', '#AA0000', '#AA00AA', '#AA5500', '#555555', '#5555FF'];
const ONSET = ['b', 'd', 'f', 'g', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'z', 'sk', 'tr'];
const VOWEL = ['a', 'e', 'i', 'o', 'u', 'y'];
const CODA = ['n', 'x', 'l', 'm', 'r', 'th', 'sk', 'p'];

const pick = <T>(list: T[], v: number): T => list[Math.floor(v * list.length)]!;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// opts.scale overrides the pixel scale without changing anything else drawn from the seed.
export function plan(seed: number, opts: { scale?: number } = {}): Plan {
  const r = rng(seed);
  const kindV = r(), scaleV = r(), legV = r(), strideV = r(), speedV = r(), segV = r(), turnV = r();
  const c0 = r(), c1 = r(), c2 = r(), pitchV = r();
  const nm = [r(), r(), r(), r(), r(), r(), r()];
  const s = opts.scale ?? (scaleV < 0.5 ? 2 : 3);
  const kind: Kind = kindV < 1 / 3 ? 'spider' : kindV < 2 / 3 ? 'beetle' : 'centipede';
  const legs: LegSpec[] = [];
  const pair = (seg: number, af: number, hf: number, hl: number) => {
    legs.push({ seg, side: -1, af, hf, hl }, { seg, side: 1, af, hf, hl });
  };
  let radii: number[], gaps: number[], L: number;
  if (kind === 'spider') {
    radii = [3, 4]; gaps = [0, 6]; L = (7 + legV * 3) * s;
    [[1.5, 0.35], [0.5, 0.12], [-0.5, -0.12], [-1.5, -0.35]].forEach(([af, b]) => pair(0, af! * s, af! * s + b! * L, 0.5 * L));
  } else if (kind === 'beetle') {
    radii = [2, 3, 4]; gaps = [0, 4, 6]; L = (5 + legV * 2) * s;
    [[1, 0.35], [0, 0], [-1, -0.35]].forEach(([af, b]) => pair(1, af! * s, af! * s + b! * L, 0.5 * L));
  } else {
    const n = 7 + Math.floor(segV * 8);
    radii = [3]; gaps = [0]; L = (4 + legV * 2) * s;
    for (let i = 1; i < n; i++) { radii.push(2); gaps.push(i === 1 ? 4 : 3); }
    for (let i = 0; i < n; i++) pair(i, 0, 0, 0.55 * L);
  }
  const i0 = Math.floor(c0 * COLORS.length), i1 = (i0 + 1 + Math.floor(c1 * (COLORS.length - 1))) % COLORS.length;
  const colors = [COLORS[i0]!, COLORS[i1]!];
  if (c2 < 0.5) {
    let i2 = Math.floor(c2 * 2 * COLORS.length);
    while (i2 === i0 || i2 === i1) i2 = (i2 + 1) % COLORS.length;
    colors.push(COLORS[i2]!);
  }
  const stride = L * (0.4 + strideV * 0.1);
  return {
    seed, kind, scale: s,
    radii: radii.map((v) => v * s), gaps: gaps.map((v) => v * s),
    legs, leg: L,
    // Capped so the gait can keep up: a foot is in the air SWING of every ~(1.4 stride + speed * SWING) / speed seconds
    // and at most half the feet on a side may be in the air together.
    stride, speed: Math.min((16 + speedV * 12) * s, stride * 7), turn: 3 + turnV * 2,
    colors,
    name: cap(pick(ONSET, nm[0]!) + pick(VOWEL, nm[1]!) + pick(ONSET, nm[2]!) + pick(VOWEL, nm[3]!)) + ' ' +
      cap(pick(ONSET, nm[4]!) + pick(VOWEL, nm[5]!) + pick(CODA, nm[6]!)),
    pitch: 140 + pitchV * 220,
  };
}

function fwd(c: Creature, i: number): Pt {
  if (i > 0) {
    const a = c.segs[i - 1]!, b = c.segs[i]!;
    const l = Math.hypot(a.x - b.x, a.y - b.y);
    if (l > 1e-6) return { x: (a.x - b.x) / l, y: (a.y - b.y) / l };
  }
  return { x: Math.cos(c.ang), y: Math.sin(c.ang) };
}

// Where leg j joins the body, and the spot under the body its foot comes back to.
export function attachPoint(c: Creature, j: number): Pt {
  const l = c.plan.legs[j]!, f = fwd(c, l.seg), s = c.segs[l.seg]!, side = l.side * c.plan.radii[l.seg]! * 0.7;
  return { x: s.x + f.x * l.af - f.y * side, y: s.y + f.y * l.af + f.x * side };
}
export function homePoint(c: Creature, j: number): Pt {
  const l = c.plan.legs[j]!, f = fwd(c, l.seg), s = c.segs[l.seg]!;
  return { x: s.x + f.x * l.hf - f.y * l.side * l.hl, y: s.y + f.y * l.hf + f.x * l.side * l.hl };
}

export function create(p: Plan, x: number, y: number, area: Area = { w: 400, h: 300 }): Creature {
  const segs: Pt[] = [{ x, y }];
  for (let i = 1; i < p.gaps.length; i++) segs.push({ x: segs[i - 1]!.x - p.gaps[i]!, y });
  const c: Creature = { plan: p, segs, ang: 0, feet: [], speed: p.speed, area, moving: false };
  c.feet = p.legs.map((_, j) => {
    const h = homePoint(c, j);
    return { x: h.x, y: h.y, swing: false, t: 0, fx: h.x, fy: h.y, tx: h.x, ty: h.y };
  });
  return c;
}

function angDiff(a: number, b: number): number {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Moves the head toward `target`, drags the body along, and steps the feet. Returns how many feet landed.
export function step(c: Creature, dt: number, target: Pt): number {
  dt = Math.min(Math.max(dt, 0), 0.05);
  const p = c.plan, head = c.segs[0]!;
  const dx = target.x - head.x, dy = target.y - head.y, d = Math.hypot(dx, dy);
  let vel = 0;
  c.moving = false;
  const sw = SWING * Math.min(1, p.speed / c.speed);
  if (d > 1.5 && dt > 0) {
    const diff = angDiff(Math.atan2(dy, dx), c.ang), maxTurn = p.turn * dt;
    c.ang += Math.max(-maxTurn, Math.min(maxTurn, diff));
    // Slow in a sharp turn and ease into the target, so the head never orbits it.
    const v = c.speed * Math.min(1, d / (p.stride * 2)) * (Math.abs(diff) > 1.2 ? 0.3 : 1);
    const m = Math.min(v * dt, d);
    head.x += Math.cos(c.ang) * m; head.y += Math.sin(c.ang) * m;
    vel = m / dt; c.moving = m > 0.01;
  }
  for (let i = 1; i < c.segs.length; i++) {
    const a = c.segs[i - 1]!, b = c.segs[i]!, g = p.gaps[i]!;
    const l = Math.hypot(a.x - b.x, a.y - b.y);
    const ux = l > 1e-6 ? (a.x - b.x) / l : Math.cos(c.ang), uy = l > 1e-6 ? (a.y - b.y) / l : Math.sin(c.ang);
    b.x = a.x - ux * g; b.y = a.y - uy * g;
  }

  let landed = 0;
  const due: { j: number; d: number; h: Pt }[] = [];
  c.feet.forEach((f, j) => {
    if (f.swing) {
      f.t += dt;
      const u = Math.min(1, f.t / sw), e = u * u * (3 - 2 * u);
      f.x = f.fx + (f.tx - f.fx) * e; f.y = f.fy + (f.ty - f.fy) * e;
      if (u >= 1) { f.swing = false; landed++; }
    } else {
      const h = homePoint(c, j), off = Math.hypot(h.x - f.x, h.y - f.y);
      if (off > p.stride) due.push({ j, d: off, h });
    }
  });
  // The gait: the foot farthest from home goes first, and only while its opposite foot and
  // its neighbours on the same side are planted. Feet marked swinging here count for the next.
  due.sort((a, b) => b.d - a.d);
  for (const k of due) {
    const f = c.feet[k.j]!;
    if (c.feet[k.j ^ 1]?.swing || c.feet[k.j - 2]?.swing || c.feet[k.j + 2]?.swing) continue;
    const F = fwd(c, p.legs[k.j]!.seg), lead = c.moving ? p.stride * 0.4 + vel * sw : 0;
    const A = attachPoint(c, k.j);
    let tx = k.h.x + F.x * lead, ty = k.h.y + F.y * lead;
    const l = Math.hypot(tx - A.x, ty - A.y), max = p.leg * 0.9;
    if (l > max) { tx = A.x + (tx - A.x) / l * max; ty = A.y + (ty - A.y) / l * max; }
    f.fx = f.x; f.fy = f.y; f.tx = tx; f.ty = ty; f.t = 0; f.swing = true;
  }
  // A leg is never longer than its reach: a foot that falls behind is dragged.
  c.feet.forEach((f, j) => {
    const A = attachPoint(c, j), l = Math.hypot(f.x - A.x, f.y - A.y);
    if (l > p.leg) { f.x = A.x + (f.x - A.x) / l * p.leg; f.y = A.y + (f.y - A.y) / l * p.leg; }
  });
  return landed;
}

// The next place to go, and how long to stand there (1 to 4 s). With a Geo it likes title bars,
// window edges and the top of the shelf, sometimes crosses open desk, sometimes leaves the screen.
// ponytail: only the target keeps out of guard rects, not the straight walk to it; the overlay is
// clipped out of guarded windows anyway. Route around them if that ever shows.
export function wander(c: Creature, geo: GeoLike | null, rnd: () => number): Pt & { pause: number } {
  const W = geo ? geo.w : c.area.w, H = geo ? geo.h : c.area.h;
  const guards = geo ? geo.guard : [];
  const p = c.plan, m = p.scale * 4, head = c.segs[0]!;
  const pause = 1 + rnd() * 3;
  const gone = head.x < 0 || head.x > W || head.y < 0 || head.y > H;
  const bodyLen = p.gaps.reduce((a, b) => a + b, 0) + p.leg + 12;
  const free = (x: number, y: number) => !guards.some((g) => x >= g.x - m && x <= g.x + g.w + m && y >= g.y - m && y <= g.y + g.h + m);
  const ok = (x: number, y: number) => x >= m && x <= W - m && y >= m && y <= H - m && free(x, y);
  const open = (): Pt => ({ x: m + rnd() * Math.max(0, W - 2 * m), y: m + rnd() * Math.max(0, H - 2 * m) });
  for (let tries = 0; tries < 20; tries++) {
    const roll = rnd();
    let q: Pt;
    if (!geo) q = open();
    else if (roll < 0.1 && !gone) {
      q = { x: rnd() < 0.5 ? -bodyLen : W + bodyLen, y: m + rnd() * Math.max(0, H - 2 * m) };
      if (free(q.x, q.y)) return { ...q, pause };
      continue;
    } else if (roll < 0.4 && geo.wins.length) {
      const w = pick(geo.wins, rnd());
      q = { x: w.x + rnd() * w.w, y: w.y + 11 };
    } else if (roll < 0.65 && geo.wins.length) {
      const w = pick(geo.wins, rnd());
      q = { x: rnd() < 0.5 ? w.x - p.leg * 0.6 : w.x + w.w + p.leg * 0.6, y: w.y + rnd() * w.h };
    } else if (roll < 0.85) q = { x: m + rnd() * Math.max(0, W - 2 * m), y: geo.shelfY - p.leg * 0.7 };
    else q = open();
    if (ok(q.x, q.y)) return { ...q, pause };
  }
  return { x: -bodyLen, y: H / 2, pause }; // nothing free: step off the screen
}

// Pixels only: every rectangle sits on the pixel scale grid.
function cellLine(pen: Pen, s: number, x0: number, y0: number, x1: number, y1: number): void {
  let cx = Math.round(x0 / s), cy = Math.round(y0 / s);
  const ex = Math.round(x1 / s), ey = Math.round(y1 / s);
  const dx = Math.abs(ex - cx), dy = -Math.abs(ey - cy), sx = cx < ex ? 1 : -1, sy = cy < ey ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    pen.fillRect(cx * s, cy * s, s, s);
    if (cx === ex && cy === ey) return;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; cx += sx; }
    if (e2 <= dx) { err += dx; cy += sy; }
  }
}
function cellDisc(pen: Pen, s: number, x: number, y: number, rPx: number): void {
  const R = Math.max(1, Math.round(rPx / s)), cx = Math.round(x / s), cy = Math.round(y / s);
  for (let dy = -R; dy <= R; dy++) {
    const half = Math.round(Math.sqrt(Math.max(0, R * R + 0.5 - dy * dy)));
    pen.fillRect((cx - half) * s, (cy + dy) * s, (2 * half + 1) * s, s);
  }
}

export function drawCreature(pen: Pen, c: Creature): void {
  const p = c.plan, s = p.scale, [body, accent, stripe] = p.colors;
  pen.fillStyle = accent!;
  c.feet.forEach((f, j) => {
    const A = attachPoint(c, j), l = p.legs[j]!, F = fwd(c, l.seg);
    const mx = (A.x + f.x) / 2, my = (A.y + f.y) / 2, bulge = Math.hypot(f.x - A.x, f.y - A.y) * 0.3 + s;
    const kx = mx - F.y * l.side * bulge, ky = my + F.x * l.side * bulge; // the knee bends outward
    cellLine(pen, s, A.x, A.y, kx, ky);
    cellLine(pen, s, kx, ky, f.x, f.y);
  });
  for (let i = c.segs.length - 1; i >= 0; i--) {
    pen.fillStyle = i === 0 ? accent! : stripe && i % 2 === 1 ? stripe : body!;
    cellDisc(pen, s, c.segs[i]!.x, c.segs[i]!.y, p.radii[i]!);
  }
  const h = c.segs[0]!, F = fwd(c, 0), r = p.radii[0]!;
  pen.fillStyle = '#FFFFFF';
  for (const side of [-1, 1]) {
    const e = r * 0.5, fx = h.x + F.x * r * 0.55 - F.y * side * e, fy = h.y + F.y * r * 0.55 + F.x * side * e;
    pen.fillRect(Math.round(fx / s) * s, Math.round(fy / s) * s, s, s);
  }
}
