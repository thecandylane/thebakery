// Three fish swim across at different heights and turn at the edges.
// Template: b body, t tail, m mid fin, l belly, e eye. Faces right.
const TEMPLATE = [
  '...bbbb...',
  't.bbbbbbb.',
  'ttbbbbbebb',
  'ttbbmmbbbb',
  't.lllllll.',
  '...llll...',
];
const paint = (c: Record<string, string>) => TEMPLATE.map((row) => row.replace(/./g, (ch) => c[ch] ?? ch));

const RED = paint({ b: 'C', t: '4', m: '4', l: 'C', e: '0' });
const BROWN = paint({ b: '6', t: '6', m: 'E', l: 'E', e: '0' });
const CYAN = paint({ b: '3', t: '1', m: '1', l: '3', e: '0' });
const GREEN = paint({ b: 'A', t: '2', m: '2', l: 'A', e: '0' });

const SCALE = 3;
const WIDTH = 10 * SCALE;
// y: fraction of the height, v: px per second, o: start offset in px, bob: bob speed
const school = [
  { g: RED, y: 0.55, v: 26, o: 0, bob: 2.6 },
  { g: BROWN, y: 0.82, v: 20, o: 500, bob: 2 },
  { g: CYAN, y: 0.68, v: 34, o: 250, bob: 3 },
];
const extra: { t0: number; y: number; left: boolean }[] = []; // fish added by an approval, each swims across once

let now = 0; // the frame clock, so a new fish starts on the same time base as the frame callback
bakery.on((event) => {
  if (bakery.reduced || event.type !== 'approval.resolved') return;
  extra.push({ t0: now, y: 0.3 + 0.4 * Math.random(), left: Math.random() < 0.5 });
});

bakery.frame((t) => {
  now = t;
  const W = bakery.width, H = bakery.height;
  const span = Math.max(W - WIDTH, 1);
  for (const f of school) {
    const u = (f.v * t + f.o) % (2 * span);
    const right = u < span;
    bakery.sprite(f.g, right ? u : 2 * span - u, H * f.y + Math.sin(t * f.bob) * 5, SCALE, !right);
  }
  for (let i = extra.length - 1; i >= 0; i--) {
    const e = extra[i]!;
    const d = (t - e.t0) * 90;
    if (d > W + WIDTH) { extra.splice(i, 1); continue; }
    bakery.sprite(GREEN, e.left ? W - d : d - WIDTH, H * e.y + Math.sin(t * 2) * 5, SCALE, e.left);
  }
});
