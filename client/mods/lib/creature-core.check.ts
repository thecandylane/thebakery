import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rng, plan, create, step, wander, attachPoint, drawCreature } from './creature-core.ts';
import type { Creature, GeoLike } from './creature-core.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 3);
const BAD = ['#FFFFFF', '#FFFF55', '#55FFFF'];

test('same seed gives the same plan, and the plans differ and are well formed', () => {
  assert.deepEqual(plan(42), plan(42));
  assert.notDeepEqual(plan(42), plan(43));
  const kinds = new Set<string>();
  for (const seed of SEEDS) {
    const p = plan(seed);
    kinds.add(p.kind);
    assert.ok(p.scale === 2 || p.scale === 3);
    assert.equal(p.legs.length, p.kind === 'spider' ? 8 : p.kind === 'beetle' ? 6 : 2 * p.gaps.length);
    assert.equal(p.gaps.length, p.kind === 'spider' ? 2 : p.kind === 'beetle' ? 3 : p.gaps.length);
    if (p.kind === 'centipede') assert.ok(p.gaps.length >= 7 && p.gaps.length <= 14);
    assert.ok(p.colors.length === 2 || p.colors.length === 3);
    assert.equal(new Set(p.colors).size, p.colors.length);
    for (const c of p.colors) assert.ok(!BAD.includes(c));
    assert.match(p.name, /^[A-Z][a-z]+ [A-Z][a-z]+$/);
  }
  assert.equal(kinds.size, 3);
  assert.equal(plan(42, { scale: 3 }).kind, plan(42).kind); // a size override keeps the body
});

function walk(c: Creature, targets: { x: number; y: number }[], seconds: number, each: (c: Creature) => void): number {
  let landed = 0;
  for (let t = 0, i = 0; t < seconds; t += 1 / 60) {
    const h = c.segs[0]!;
    if (Math.hypot(targets[i]!.x - h.x, targets[i]!.y - h.y) < 4) i = (i + 1) % targets.length;
    landed += step(c, 1 / 60, targets[i]!);
    each(c);
  }
  return landed;
}

test('a creature walks toward a far target and stops there', () => {
  for (const seed of SEEDS) {
    const c = create(plan(seed), 50, 50);
    const target = { x: 420, y: 280 };
    const start = Math.hypot(target.x - 50, target.y - 50);
    walk(c, [target], 4, () => {});
    assert.ok(Math.hypot(target.x - c.segs[0]!.x, target.y - c.segs[0]!.y) < start - 60, `seed ${seed} made no progress`);
    walk(c, [target], 40, () => {});
    assert.ok(Math.hypot(target.x - c.segs[0]!.x, target.y - c.segs[0]!.y) < 3);
  }
});

test('segments keep their distance, legs keep their reach, the gait holds', () => {
  const route = [{ x: 400, y: 60 }, { x: 80, y: 260 }, { x: 380, y: 270 }, { x: 60, y: 40 }];
  for (const seed of SEEDS) {
    const c = create(plan(seed), 200, 150);
    let planted = 0, movedPlanted = 0;
    const was = c.feet.map((f) => ({ x: f.x, y: f.y, swing: f.swing }));
    const landed = walk(c, route, 30, (cr) => {
      cr.segs.forEach((s, i) => {
        if (i) assert.ok(Math.abs(Math.hypot(cr.segs[i - 1]!.x - s.x, cr.segs[i - 1]!.y - s.y) - cr.plan.gaps[i]!) < 1e-6);
      });
      cr.feet.forEach((f, j) => {
        const a = attachPoint(cr, j);
        assert.ok(Math.hypot(f.x - a.x, f.y - a.y) <= cr.plan.leg + 1e-6, `seed ${seed} leg ${j} too long`);
        if (j % 2 === 0) assert.ok(!(f.swing && cr.feet[j + 1]!.swing), `seed ${seed} opposite feet swing together`);
        if (j >= 2) assert.ok(!(f.swing && cr.feet[j - 2]!.swing), `seed ${seed} neighbours swing together`);
        const w = was[j]!;
        if (!f.swing && !w.swing) { planted++; if (f.x !== w.x || f.y !== w.y) movedPlanted++; }
        w.x = f.x; w.y = f.y; w.swing = f.swing;
      });
    });
    assert.ok(landed > 20, `seed ${seed} barely stepped`);
    assert.ok(movedPlanted / planted < 0.05, `seed ${seed}: planted feet slide too often (${movedPlanted}/${planted})`);
  }
});

test('wander never returns a point inside a guard rect, and pauses 1 to 4 s', () => {
  const geo: GeoLike = {
    w: 1000, h: 700, shelfY: 660,
    wins: [{ x: 50, y: 50, w: 300, h: 250 }, { x: 400, y: 100, w: 400, h: 400 }, { x: 100, y: 350, w: 200, h: 200 }],
    guard: [{ x: 400, y: 100, w: 400, h: 400 }, { x: 0, y: 600, w: 1000, h: 100 }],
  };
  const inGuard = (x: number, y: number) => geo.guard.some((g) => x > g.x && x < g.x + g.w && y > g.y && y < g.y + g.h);
  for (const seed of SEEDS.slice(0, 10)) {
    const c = create(plan(seed), 500, 300, { w: 1000, h: 700 });
    const rnd = rng(seed);
    let off = 0;
    for (let i = 0; i < 300; i++) {
      const w = wander(c, geo, rnd);
      assert.ok(!inGuard(w.x, w.y), `seed ${seed}: ${w.x},${w.y} is in a guard`);
      assert.ok(w.pause >= 1 && w.pause <= 4);
      if (w.x < 0 || w.x > 1000) off++;
    }
    assert.ok(off > 0 && off < 100, 'sometimes leaves the screen, not always');
    const free = wander(create(plan(seed), 5, 5, { w: 300, h: 200 }), null, rnd); // no geo: the whole area
    assert.ok(free.x >= 0 && free.x <= 300 && free.y >= 0 && free.y <= 200);
  }
  // a screen covered by guards still gives a safe answer
  const covered: GeoLike = { ...geo, guard: [{ x: 0, y: 0, w: 1000, h: 700 }] };
  const w = wander(create(plan(1), 500, 300), covered, rng(9));
  assert.ok(w.x < 0 || w.x > 1000);
});

test('drawing snaps every rectangle to the pixel scale', () => {
  for (const seed of SEEDS.slice(0, 10)) {
    const c = create(plan(seed), 103, 77);
    walk(c, [{ x: 300, y: 200 }], 2, () => {});
    const s = c.plan.scale;
    const pen = { fillStyle: '', calls: 0, fillRect(x: number, y: number, w: number, h: number) {
      this.calls++;
      assert.ok(x % s === 0 && y % s === 0 && w % s === 0 && h % s === 0 && w > 0 && h > 0);
    } };
    drawCreature(pen, c);
    assert.ok(pen.calls > 20);
  }
});
