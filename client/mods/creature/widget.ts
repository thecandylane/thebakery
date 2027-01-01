// The creature drawn large in its own window, with the three controls. It needs no grant to work;
// with storage the choices also reach the overlay and survive a reload.
// The host concatenates lib/creature-core.ts in front of this file; its functions are globals here.
(() => {
  const SPEED = [0.6, 1, 1.6];
  const SPEEDS = ['slow', 'walk', 'fast'];
  const SIZES = [{ label: 'small', scale: 2 }, { label: 'large', scale: 3 }];
  const stored = (key: string, lo: number, hi: number, d: number) => {
    const v = bakery.store.get(key);
    return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : d;
  };
  const st = {
    seed: stored('seed', -2147483648, 4294967295, bakery.seed),
    speed: stored('speed', 1, 3, 2),
    size: stored('size', 2, 3, 0) || plan(stored('seed', -2147483648, 4294967295, bakery.seed)).scale,
  };
  const rnd = rng((bakery.seed ^ 0x1b873593) >>> 0);

  const style = document.createElement('style');
  style.textContent = `
    html,body{margin:0;height:100%}
    body{display:flex;flex-direction:column;background:#fff;color:#000}
    .view{flex:1;min-height:0;position:relative}
    canvas{position:absolute;left:0;top:0;width:100%;height:100%;image-rendering:pixelated}
    .name{padding:4px 8px;border-top:2px solid #555}
    .row{display:flex;flex-wrap:wrap;gap:6px 12px;padding:6px 8px;border-top:2px solid #555}
    .grp{display:flex;gap:2px}
    button{font:inherit;color:#000;background:#fff;border:2px solid #000;padding:0 8px;cursor:pointer}
    button[aria-pressed=true]{background:#000;color:#fff}
    button:focus-visible{outline:2px solid #0000AA;outline-offset:2px}`;
  document.head.append(style);

  const el = (tag: string, cls: string, ...kids: Node[]) => {
    const e = document.createElement(tag);
    e.className = cls;
    e.append(...kids);
    return e;
  };
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const nameEl = el('div', 'name');
  const press: (() => void)[] = [];
  const button = (label: string, onClick: () => void, pressed?: () => boolean) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (pressed) {
      const sync = () => b.setAttribute('aria-pressed', String(pressed()));
      press.push(sync); sync();
    }
    b.addEventListener('click', () => { onClick(); press.forEach((f) => f()); });
    return b;
  };
  const group = (label: string, ...bs: HTMLElement[]) => {
    const g = el('div', 'grp', ...bs);
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', label);
    return g;
  };
  const save = (key: keyof typeof st) => bakery.store.set(key, st[key]);

  let c: Creature;
  let target = { x: 0, y: 0 };
  let pause = 1;
  let held = -1;
  let W = 0, H = 0;

  function form() {
    const p = plan(st.seed, { scale: st.size * 2 });
    const from = c ? c.segs[0]! : { x: W / 2, y: H / 2 };
    c = create(p, from.x, from.y, { w: W, h: H });
    c.speed = p.speed * SPEED[st.speed - 1]!;
    target = { x: from.x, y: from.y };
    held = 0.4;
    nameEl.textContent = p.name;
  }

  document.body.append(
    el('div', 'view', canvas),
    nameEl,
    el('div', 'row',
      // Hatch saves the size too, so the overlay keeps this one.
      button('Hatch', () => { st.seed = (Math.random() * 4294967296) >>> 0; save('seed'); save('size'); form(); }),
      group('speed', ...SPEEDS.map((l, i) => button(l, () => { st.speed = i + 1; save('speed'); c.speed = c.plan.speed * SPEED[i]!; }, () => st.speed === i + 1))),
      group('size', ...SIZES.map((s) => button(s.label, () => { st.size = s.scale; save('size'); form(); }, () => st.size === s.scale))),
    ),
  );

  bakery.store.onChange((key, value) => {
    if (typeof value !== 'number' || !Number.isInteger(value)) return;
    if (key === 'seed') st.seed = value;
    else if (key === 'speed' && value >= 1 && value <= 3) st.speed = value;
    else if (key === 'size' && value >= 2 && value <= 3) st.size = value;
    else return;
    form(); press.forEach((f) => f());
  });

  bakery.frame((_t, dt) => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w !== W || h !== H) {
      W = canvas.width = w; H = canvas.height = h;
      if (c) {
        c.area = { w, h };
        const hd = c.segs[0]!;
        if (hd.x < 0 || hd.x > w || hd.y < 0 || hd.y > h) { target = { x: w / 2, y: h / 2 }; held = -1; }
      }
    }
    if (!c) form();
    ctx.clearRect(0, 0, W, H);
    if (!bakery.reduced) {
      const head = c.segs[0]!;
      if (Math.hypot(target.x - head.x, target.y - head.y) < Math.max(3, c.plan.scale * 2)) {
        if (held < 0) held = pause;
        held -= Math.min(dt, 0.05);
        if (held <= 0) { const n = wander(c, null, rnd); target = n; pause = n.pause; held = -1; }
      }
      step(c, dt, target);
    }
    drawCreature(ctx, c);
  });
})();
