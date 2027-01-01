// node alive.mjs <tree> [minutes] [seed]: how much is seen of the sea: animals and kinds on the screen, and what they do
import { join } from 'node:path';
const [tree, mins = '10', seed = '20261127'] = process.argv.slice(2), C = await import(join(tree, 'client/world/core.ts'));
const W = 1440, H = 900, w = C.makeWorld(Number(seed));
w.scene = C.makeScene(C.SCENES[0]); Object.assign(w, { W, H, top: 96, cam: 1180, day: 20818, night: 0, projects: [], amp: 6 });
C.populate(w);
const dt = 1 / 20, N = Number(mins) * 60 * 20, kinds = new Set(), S = [], ev = {}, was = new Map(); let dir = 1, cam = 1180;
const on = (c) => (c.S.space === 'glass' || (c.x > w.cam - 20 && c.x < w.cam + W + 20)) && c.y > 0 && c.y < H + 10, nm = (c) => c.g?.art || (c.sp === 'fisher' ? `fisher ${c.gear}` : c.sp), hit = (k) => { ev[k] = (ev[k] || 0) + 1; };
for (let i = 0; i < N; i++) {
  cam += dir * 4 * dt; if (cam > C.WW - W) dir = -1; w.cam = Math.round(cam);
  const before = new Set(w.list.filter((c) => on(c)));
  C.stepWorld(w, dt);
  for (const c of before) if (c.dead) hit('eaten or caught');
  for (const c of w.list) { if (!on(c)) { was.delete(c); continue; } const m = c.air ? 'leap' : c.mode, p = was.get(c); if (p !== undefined && p !== m && ['hunt', 'flee', 'leap', 'dive', 'breathe', 'hide', 'perch', 'graze'].includes(m)) hit(m); was.set(c, m); }
  if (i % 20 === 0) { const v = w.list.filter(on), k = new Set(v.map(nm)); for (const x of k) kinds.add(x); S.push([v.length, k.size, v.filter((c) => Math.hypot(c.vx || 0, c.vy || 0) > 4).length]); }
}
const col = (j) => S.map((s) => s[j]).sort((a, b) => a - b), q = (a, u) => a[Math.floor(u * (a.length - 1))];
for (const [n, j] of [['on the screen', 0], ['kinds on the screen', 1], ['moving', 2]]) { const a = col(j); console.log(n.padEnd(22), 'least', q(a, 0), 'p10', q(a, 0.1), 'middle', q(a, 0.5), 'most', q(a, 1)); }
console.log('kinds seen in all', kinds.size, [...kinds].sort().join(' ')); console.log('all in the world', w.list.length);
console.log('per minute:', Object.entries(ev).map(([k, n]) => `${k} ${(n / Number(mins)).toFixed(1)}`).join(', '));
