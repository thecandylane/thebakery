// A spider drops on a thread at 75.8% of the width (the gutter right of the Thread window in the
// default layout) at load, then every 20 minutes.
const LEGS_A = [
  '0.........0',
  '.0..000..0.',
  '..0000000..',
  '0000C0C0000',
  '....000....',
  '.000000000.',
  '0..00000..0',
  '..0.....0..',
  '.0.......0.',
];
// Same body, the other pair of legs.
const LEGS_B = LEGS_A.map((row, i) => (i === 0 ? '...........' : i === 1 ? '00..000..00' : row));

const PERIOD = 1200;
const OUT = -32; // thread end when the spider is out of sight above the top
const easeOut = (x: number) => 1 - (1 - x) ** 2;
const easeInOut = (x: number) => x * x * (3 - 2 * x);

bakery.frame((t) => {
  const rest = Math.min(bakery.height * 0.3, 260);
  const p = t % PERIOD;
  let end: number; // y of the thread end
  if (bakery.reduced) end = rest;
  else if (p < 2) end = OUT + (rest + 14 - OUT) * easeOut(p / 2); // drop, a little past rest
  else if (p < 3) end = rest + 14 - 14 * easeInOut(p - 2); // settle
  else if (p < 13) end = rest; // hang
  else if (p < 17) end = OUT + (rest - OUT) * (1 - easeInOut((p - 13) / 4)); // climb
  else return;

  const ctx = bakery.ctx;
  ctx.save();
  ctx.translate(Math.round(bakery.width * 0.758), 0);
  if (!bakery.reduced) ctx.rotate(Math.sin(t * 1.4) * 0.035);
  ctx.fillStyle = '#555555';
  ctx.fillRect(-1, 0, 2, end);
  bakery.sprite(Math.floor(t * 4) % 2 ? LEGS_B : LEGS_A, -16, end - 4, 3);
  ctx.restore();
});
