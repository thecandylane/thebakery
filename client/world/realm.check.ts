// The sea is one world among others, and it stays the sea: the same seed gives the same ten minutes as before the engine learned of other worlds, to the last bit.
// SEA=full runs all nine (three seeds, three scenes; SEED=0, 1 or 2 only those of one seed); the usual run takes three of them. SEA=print prints the hashes in place of comparing them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from './core.ts';
import { drawDuel, drawSmall } from './meet.ts';

const full = process.env.SEA === 'full' || process.env.SEA === 'print', SEEDS = [20261127, 7, 4242];
const buf = new Float64Array(1), bytes = new Uint32Array(buf.buffer);
function hasher() {
  let h = 2166136261;
  return { n(v: number) { buf[0] = v; h = Math.imul(h ^ bytes[0]!, 16777619); h = Math.imul(h ^ bytes[1]!, 16777619); }, s(s: string) { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); }, get: () => (h >>> 0).toString(16) };
}
type Hash = ReturnType<typeof hasher>;
const pen = (h: Hash): any => { // a canvas that only remembers what was asked of it
  const o: Record<string, any> = { globalAlpha: 1 };
  return new Proxy(o, {
    get: (_, k: string) => (k === 'measureText' ? (s: string) => ({ width: s.length * 8 }) : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k in o ? o[k] : (...a: unknown[]) => { h.s(k); for (const v of a) if (typeof v === 'number') h.n(v); else h.s(String(v)); }),
    set: (_, k: string, v) => { o[k] = v; h.s(k + String(v)); return true; },
  });
};
function sea(seed: number, scene: number): string {
  const w: any = core.makeWorld(seed), W = 1440, H = 900, h = hasher(), c = pen(h), dice = core.rng(seed + 9), use = (n: number) => { w.scene = core.makeScene(core.SCENES[n % 3]); };
  use(scene); Object.assign(w, { farPal: { k: '#123456', b: '#234567', e: '#345678' }, W, H, top: 96, cam: 1180, day: 20818, projects: [], amp: 6 });
  core.populate(w);
  for (let i = 0; i < 6000; i++) {   // the owner looks about, works in a window for a while, feeds, startles, is asked for something, goes away
    const m = i / 600;
    w.night = m > 4 && m < 7 ? 1 : 0; w.cam = Math.round(1180 + Math.sin(i / 900) * 1100); w.calm = m > 8.5 && m < 9;
    w.rects = m > 2 ? [{ id: 'a', x: 300, y: 200, w: 500, h: 300, col: '#55FF55' }, { id: 'needs', x: 900, y: 420, w: 300, h: 240, col: '#FF5555' }] : []; w.guard = m > 5 && m < 6 ? w.rects[1] : null;
    if (i % 40 === 0) { const was = { ...w.ptr }; w.ptr = dice() < 0.4 ? { ...was, v: 0, idle: was.idle + 4 } : { x: dice() * W, y: dice() * H, v: dice() * 900, idle: 0, in: m < 6.5 }; } else { w.ptr.v *= 0.8; w.ptr.idle += 0.1; }
    if (i % 700 === 350) core.feed(w, w.cam + dice() * W, 300);
    if (i % 900 === 500) w.scare.push({ x: w.cam + dice() * W, y: 400, r: 300, until: w.t + 1.4, big: true });
    if (i === 3000) { core.nearestGroup(w, w.cam + 900, 500).duty = true; for (const q of w.list) if (q.sp === 'crawler') core.mood(q, 'knock', 0, '!'); }
    if (i === 3600) { core.addFish(w, 1500, 99); core.place(w, 'octopus', 1700, 5); }
    if (i === 4000) { use(scene + 1); core.settle(w); use(scene); core.settle(w); }
    if (i === 4500) { Object.assign(w, { W: 900, H: 700 }); core.fit(w); core.settle(w); }
    core.stepWorld(w, 0.1);
    if (i % 10 === 0) { for (const q of w.list) { h.s(q.sp + q.mode + q.z); h.n(q.x); h.n(q.y); h.n(q.hunger); } for (const f of w.food) { h.s(f.k); h.n(f.x); h.n(f.y); } for (const b of w.bubbles) h.n(b.y); }
    if (i % 200 === 0) { for (const q of w.list) { core.drawCritter(c, q, w.t, w); h.s(core.nameOf(q)); } core.drawFood(c, w); core.drawBubbles(c, w); core.drawGear(c, w); drawSmall(c, w); if (w.duel) drawDuel(c, w); core.drawLight(c, w, core.skyAt(12), core.lightsOf(w), 12); }
  }
  return h.get();
}
const SEA: Record<string, string> = {
  '20261127 reef': '2a486093',
  '20261127 city': 'a86cc711',
  '20261127 liner': 'cb6a66fe',
  '7 reef': 'd6b8cb38',
  '7 city': '3011c711',
  '7 liner': '5a63c75f',
  '4242 reef': 'dcae70b2',
  '4242 city': '97df4d37',
  '4242 liner': '2dde8294',
};
test('the sea does what it did: positions, kinds, modes, food and every pixel of its animals', () => {
  for (const [i, seed] of SEEDS.entries()) for (let s = 0; s < 3; s++) if ((full || i === s) && (process.env.SEED ?? String(i)) === String(i)) { const got = sea(seed, s), k = `${seed} ${core.SCENES[s]!.id}`; if (process.env.SEA === 'print') console.log(`  '${k}': '${got}',`); else assert.equal(got, SEA[k], k); }
});

// ---- a second world, in plain node: the made-up meadow
const { meadow } = await import('./meadow.ts'), { feet, land, levelOf } = await import('./land.ts');
function field(seed: number, hour = 12): any {
  core.use(land(meadow)); const w: any = core.makeWorld(seed); Object.assign(w, { W: 1440, H: 900, top: 96, cam: 1400, day: 3, hour, saw: new Map() }); core.populate(w); return w;
}
const run = (w: any, secs: number, each?: () => void) => { for (let i = 0; i < secs * 20; i++) { core.stepWorld(w, 0.05); each?.(); } };
test('a world with levels: walkers stand on them, flyers keep to the air, fish to the pond, and somebody hunts, climbs, trades and rides', () => {
  try {
    const w = field(5), c = pen(hasher()), modes = new Set<string>(), on = new Set<string>(); let caught = 0; const hares = () => w.list.filter((q: any) => q.sp === 'hare').length; let had = hares();
    run(w, 240, () => {
      const n = hares(); if (n < had) caught++; had = n;
      for (const q of w.list) {
        assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y), `${q.sp} is somewhere`); modes.add(`${q.sp} ${q.mode}`);
        if (q.S.space === 'floor' && !q.via && q.on && !q.rides) { const l = levelOf(w, q.on)!; on.add(`${q.sp} ${q.on}`); assert.ok(Math.abs(feet(w, l, q.x, q.row || 0) - q.y) < 26, `${q.sp} stands on ${q.on}: ${q.y}`); assert.ok(!(q.x > 3010 && q.x < 3190), `${q.sp} is not over the hole`); }
        if (q.sp === 'carp') assert.ok(q.x > 1490 && q.x < 1910 && q.y > w.H - 52, 'a carp keeps to the pond');
      }
    });
    for (const q of w.list) { core.drawCritter(c, q, w.t, w); assert.ok(core.nameOf(q).length > 4); } core.drawFood(c, w); core.drawBubbles(c, w);
    assert.ok(caught > 1, `the fox catches (${caught})`); assert.ok(on.has('farmer shed'), 'a farmer went up the stairs'); assert.ok([...modes].some((m) => m === 'lark perch'), 'the larks come down');
    for (const s of ['two greet', 'people take bundle', 'people bring bundle', 'someone gets on', 'a flock comes down']) assert.ok(w.saw.has(s), `${s}: ${[...w.saw.keys()].join(', ')}`);
  } finally { core.use(core.SEA); }
});
test('hours, weather, a big moment by its name, and windows', () => {
  try {
    const w = field(7), folk = () => w.list.filter((q: any) => q.sp === 'farmer'); run(w, 20); assert.ok(folk().some((q: any) => !q.gone), 'they are out by day');
    w.asked = 1; run(w, 40); assert.ok(folk().filter((q: any) => q.gone).length >= 1 && w.saw.has('people take shelter'), 'they go in from the rain'); w.asked = 0;
    w.hour = 23; run(w, 90); assert.ok(folk().every((q: any) => q.gone), 'they sleep at night'); assert.ok(!w.list.some((q: any) => q.sp === 'lark' && q.x > w.cam && q.x < w.cam + w.W), 'the larks are away'); w.hour = 12; run(w, 40); assert.ok(folk().some((q: any) => !q.gone), 'and come out again');
    w.want = 'rainbow'; run(w, 1); assert.equal(w.moment?.id, 'rainbow'); run(w, 13); assert.equal(w.moment, null);
    w.rects = [{ id: 'a', x: 700, y: 560, w: 500, h: 200, col: '#FFFFFF' }]; let up = false; run(w, 200, () => { up ||= w.list.some((q: any) => q.sp === 'cat' && q.on === 'win a'); }); assert.ok(up, 'a cat sits on a window'); w.rects = []; run(w, 3); assert.ok(!w.list.some((q: any) => q.on === 'win a'), 'and comes down when it is closed');
    Object.assign(w, { W: 390, H: 700 }); core.fit(w); core.settle(w); run(w, 10); for (const q of w.list) assert.ok(q.y < 900, `${q.sp} ${q.y}`);
  } finally { core.use(core.SEA); }
});
test('the same seed gives the same meadow', () => { try { const at = () => { const w = field(11); run(w, 60); return w.list.map((q: any) => `${q.sp} ${q.x} ${q.y} ${q.mode}`).join(); }; assert.equal(at(), at()); } finally { core.use(core.SEA); } });
