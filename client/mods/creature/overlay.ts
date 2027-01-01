// The creature over the desk. It lives on its own clock and never reads the feed.
// The host concatenates lib/creature-core.ts in front of this file; its functions are globals here.
(() => {
  const SPEED = [0.6, 1, 1.6];
  const stored = (key: string, lo: number, hi: number, d: number) => {
    const v = bakery.store.get(key);
    return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : d;
  };
  const rnd = rng((bakery.seed ^ 0x5bd1e995) >>> 0);
  let c: Creature;
  let target = { x: 0, y: 0 };
  let pause = 1;
  let held = -1;      // seconds left standing at the target; -1 while walking
  let atClock = 0;
  let blipClock = 0;

  const area = () => ({ w: bakery.width, h: bakery.height });
  const rest = (p: CreaturePlan) => ({ x: bakery.width * 0.62, y: (bakery.geo ? bakery.geo.shelfY : bakery.height) - p.leg * 0.7 - 4 });
  const onScreen = (x: number, y: number) => x >= 0 && y >= 0 && x <= bakery.width && y <= bakery.height;

  function form() {
    const seed = stored('seed', -2147483648, 4294967295, bakery.seed);
    const size = stored('size', 2, 3, 0);
    const p = plan(seed, size ? { scale: size } : {});
    const from = c ? c.segs[0]! : rest(p);
    c = create(p, from.x, from.y, area());
    c.speed = p.speed * SPEED[stored('speed', 1, 3, 2) - 1]!;
    target = { x: from.x, y: from.y };
    held = 0.5;
  }

  bakery.store.onChange((key) => { if (key === 'seed' || key === 'size' || key === 'speed') form(); });
  form();

  bakery.frame((_t, dt) => {
    c.area = area();
    if (bakery.reduced) {
      // Stands still at the resting spot: no steps, no ripples, no sound.
      const r = rest(c.plan), h = c.segs[0]!;
      if (Math.hypot(r.x - h.x, r.y - h.y) > 1) c = create(c.plan, r.x, r.y, c.area);
      drawCreature(bakery.ctx, c);
      return;
    }
    dt = Math.min(dt, 0.05);
    const h = c.segs[0]!;
    if (Math.hypot(target.x - h.x, target.y - h.y) < Math.max(3, c.plan.scale * 2)) {
      if (held < 0) held = pause;
      held -= dt;
      if (held <= 0) { const w = wander(c, bakery.geo, rnd); target = w; pause = w.pause; held = -1; }
    }
    const landed = step(c, dt, target);
    atClock += dt; blipClock += dt;
    if (c.moving && atClock >= 0.1 && onScreen(h.x, h.y)) { atClock = 0; bakery.at(h.x, h.y, 22); }
    if (landed && blipClock >= 0.15 && onScreen(h.x, h.y)) { blipClock = 0; bakery.blip(c.plan.pitch, 20); }
    drawCreature(bakery.ctx, c);
  });
})();
