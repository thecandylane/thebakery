import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from './core.ts';
import * as deep from './deep.ts';
import * as meet from './meet.ts';

const { G, T, WW, COLS } = core;

// a canvas context that only knows what the world may use: anything else throws
function ctx(): any {
  let rects = 0;
  const known = new Set(['fillStyle', 'strokeStyle', 'font', 'textAlign', 'textBaseline', 'globalAlpha', 'globalCompositeOperation', 'lineWidth']);
  const fn: Record<string, any> = {
    fillRect: (...a: number[]) => { for (const v of a) assert.ok(Number.isFinite(v), `fillRect got ${v}`); rects++; }, clearRect() {}, fillText() {}, measureText: (s: unknown) => ({ width: String(s).length * 8 }),
    save() {}, restore() {}, translate() {}, rotate() {}, createRadialGradient: (...a: number[]) => { for (const v of a) assert.ok(Number.isFinite(v), `gradient got ${v}`); return { addColorStop() {} }; },
  };
  return new Proxy({} as Record<string, any>, {
    get: (o, k: string) => (k === 'rects' ? rects : k in fn ? fn[k] : known.has(k) ? o[k] : assert.fail(`context has no ${String(k)}`)),
    set: (o, k: string, v) => { if (!known.has(k)) assert.fail(`context has no ${String(k)}`); if (k === 'globalAlpha') assert.ok(v >= 0 && v <= 1, `alpha ${v}`); o[k] = v; return true; },
  });
}

const texts = ['atlantis', 'titanic wreck', 'kelp forest', 'the abyss', 'coral garden', 'x', 'my lagoon at dusk', 'zzz 123'];
const scenes = [...core.SCENES.map(core.makeScene), ...texts.map((s) => core.makeScene(core.sceneFromText(s)))];

test('every name the shell needs is exported and the globe is gone', () => {
  for (const n of ['TAU', 'G', 'T', 'WW', 'COLS', 'clamp', 'snap', 'rng', 'h2', 'noise', 'hashText', 'mix', 'spr', 'say', 'mark', 'bombPix', 'skyAt', 'SCENES', 'sceneFromText', 'makeScene', 'drawGround', 'drawStill', 'drawLive',
    'wave', 'drawSky', 'drawWater', 'drawFar', 'drawRays', 'drawSnow', 'drawBuoy', 'drawFlag', 'lightsOf', 'drawLight', 'SPR', 'PAL', 'FISHPAL', 'SPECIES', 'recipeFromText', 'makeWorld', 'floorY',
    'onScreen', 'bub', 'spawn', 'kill', 'feed', 'place', 'school', 'join', 'addFish', 'slot', 'nearestGroup', 'mood', 'populate', 'settle', 'fit', 'stepWorld', 'drawCritter', 'drawFood', 'drawBubbles',
    'stepWork', 'poke', 'mayFollow', 'settled', 'awayFrom', 'mineNew', 'mineOpen', 'mineFlag', 'TIMES', 'sector', 'sectorVec', 'fmt', 'GREENFISH']) assert.ok(n in core, `no export ${n}`);
  for (const n of ['LAND', 'isLand', 'project', 'drawGlobe', 'globeHit', 'tone']) assert.ok(!(n in core), `${n} should be gone`);
});

test('sprites: every row of a frame has the same width, and every letter has a colour', () => {
  for (const [name, frames] of Object.entries(core.SPR) as [string, string[][]][]) for (const rows of frames) {
    for (const r of rows) assert.equal(r.length, rows[0].length, `${name}: row "${r}"`);
    const pal: any = name === 'fish' ? core.FISHPAL[0] : core.PAL[name];
    for (const ch of new Set(rows.join(''))) if (ch !== '.') assert.ok(pal[ch], `${name}: no colour for ${ch}`);
  }
});

test('the sky at every half hour', () => {
  for (let h = 0; h <= 24; h += 0.5) { const s = core.skyAt(h); assert.match(s.top, /^#[0-9a-f]{6}$/); assert.match(s.low, /^#[0-9a-f]{6}$/); assert.ok(s.night >= 0 && s.night <= 1 && s.sx >= 0 && s.sx <= 1 && s.sy >= -0.001 && s.sy <= 1, `sky ${h}`); }
  assert.equal(core.skyAt(12).day, true); assert.equal(core.skyAt(23).day, false);
});

test('scenes: the three that ship, and scenes from words', () => {
  for (const sc of scenes) {
    for (let i = 0; i < COLS; i++) assert.ok(sc.floor[i] >= 0 && sc.floor[i] <= 10, `${sc.name}: floor ${sc.floor[i]} at ${i}`);
    for (const p of sc.pieces) assert.ok(p.col >= 2 && p.col < COLS - 2 && sc.floor[p.col] > 0, `${sc.name}: ${p.k} at ${p.col}`);
    if (sc.trench) { assert.ok(sc.trench.b > sc.trench.a); assert.equal(sc.floor[Math.floor((sc.trench.a + sc.trench.b) / 2 / T)], 0); }
    const c = ctx();
    core.drawGround(c, sc, 0, COLS, 384); core.drawStill(c, sc, 384);
    assert.ok(c.rects > 1500, `${sc.name}: only ${c.rects} rects`);
  }
  assert.deepEqual(core.sceneFromText('Atlantis'), core.sceneFromText('atlantis '));
  assert.ok(core.makeScene(core.sceneFromText('atlantis')).pieces.some((p: any) => p.k === 'temple'));
  assert.ok(core.makeScene(core.sceneFromText('titanic')).pieces.some((p: any) => p.k === 'hull'));
  assert.deepEqual(core.recipeFromText('glow worm'), core.recipeFromText('Glow Worm'));
});

test('a school keeps a place for each fish in every shape', () => {
  for (const form of ['stream', 'ball', 'ring', 'arrow']) for (let n = 1; n <= 14; n++) {
    const seen = new Set();
    for (let i = 0; i < n; i++) { const [x, y] = core.slot(form, i, n, 0.7); assert.ok(Number.isFinite(x) && Number.isFinite(y) && Math.hypot(x, y) < 120, `${form} ${i}/${n}`); seen.add(`${Math.round(x)},${Math.round(y)}`); }
    assert.equal(seen.size, n, `${form} of ${n}: two fish share a place`);
  }
  const [x, y] = core.slot('arrow', 5, 10, 0); assert.ok(x === 44 && y === 0, 'the tip of the arrow');
});

test('fishing boats: each gear takes what it takes, holds it, and lets the rest swim', () => {
  for (const [seed, gear, prey, safe] of [[3, 'line', 'grouper', 'turtle'], [4, 'net', 'mullet', 'shark'], [5, 'pots', 'crab', 'octopus']] as const) {
    const w: any = core.makeWorld(1); Object.assign(w, { W: 1440, H: 860, top: 96, cam: 0 }); w.scene = core.makeScene(core.SCENES[0]);
    const b: any = core.spawn(w, 'fisher', 700, 96, seed); assert.equal(b.gear, gear);
    Object.assign(b, { out: 1, rest: 0, cool: 0 }); core.stepFisher(w, b, 1 / 30);
    const at = (sp: string) => { const c: any = core.spawn(w, sp, b.gx, b.gy, 9); c.x = b.gx; c.y = b.gy; return c; }, no = at(safe), yes = at(prey);
    core.stepFisher(w, b, 1 / 30);
    assert.ok(!w.list.includes(yes) && b.hold.length === 1, `${gear} takes a ${prey}`); assert.ok(w.list.includes(no), `${gear} leaves a ${safe}`);
  }
});

test('not every fish schools: the grouper and the barracuda belong to no group, and no group mixes kinds', () => {
  const w: any = core.makeWorld(7); Object.assign(w, { W: 1440, H: 860, top: 96, cam: 1180 }); w.scene = core.makeScene(core.SCENES[0]); core.settle(w); core.populate(w);
  for (const c of w.list) { if (['grouper', 'barracuda'].includes(c.sp)) assert.ok(!c.g, c.sp); if (c.g) assert.equal(c.g.sp, c.sp); }
});

test('the bomb ring', () => {
  assert.deepEqual([[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([x, y]) => core.sector(x, y)), [0, 1, 2, 3, 4, 5, 6, 7]);
  for (let i = 0; i < 8; i++) { const v = core.sectorVec(i); assert.equal(core.sector(v.x, v.y), i); }
  assert.equal(core.fmt(90 * 60), '90:00'); assert.equal(core.fmt(59.2), '1:00'); assert.equal(core.fmt(-3), '0:00');
});

test('Urchins: 200 seeded games; the first cell is always clear and a finished game has every safe cell open', () => {
  for (let s = 1; s <= 200; s++) {
    const r = core.rng(s), g = core.mineNew(9, 9, 10), first = Math.floor(r() * 81);
    core.mineOpen(g, first, r); assert.notEqual(g.state, 'lost'); assert.equal(g.mine.reduce((a: number, b: number) => a + b, 0), 10);
    for (let i = 0; i < 81 && g.state === 'play'; i++) if (!g.mine[i]) core.mineOpen(g, i, r);
    assert.equal(g.state, 'won');
  }
});

test('a dolphin and a whale have a level tail that goes up and down; a shark and a fish keep an upright one', () => {
  const tail = (rows: string[]) => { const at = rows.flatMap((r, j) => (/[^.]/.test(r.slice(0, 3)) ? [j] : [])); return { tall: at.length, mid: (at[0] + at[at.length - 1]) / 2 }; };
  for (const k of ['dolphin', 'whale'] as const) {
    const f = core.SPR[k].map(tail), n = core.SPR[k][0].length;
    for (const r of core.SPR[k]) assert.ok(r.length === n && r.every((s) => s.length === r[0].length), `${k}: every frame has one size`);
    assert.ok(f.every((t) => t.tall <= 2), `${k}: a blade, not a fork`); assert.ok(f[f.length / 2].mid - f[0].mid >= 4, `${k}: up, then down`);
  }
  assert.ok(tail(core.SPR.shark[0]).tall >= 5 && tail(core.SPR.fish[0]).tall >= 4);
});

test('the new kinds: whales, seals and their like beat a flat tail up and down; fish and sharks sweep an upright one', () => {
  const at = (rows: string[]) => { const j = rows.flatMap((r, y) => (/[^.]/.test(r.slice(0, 2)) ? [y] : [])); return { tall: j.at(-1)! - j[0]! + 1, mid: (j[0]! + j.at(-1)!) / 2 }; };
  for (const k of ['orca', 'narwhal', 'beluga', 'manatee', 'walrus', 'seal']) { const f = core.SPR[k]!.map(at); assert.equal(f.length, 4, k); assert.ok(f[2]!.mid - f[0]!.mid >= 3, `${k}: up, then down`); if (['orca', 'narwhal', 'beluga'].includes(k)) assert.ok(f.every((t) => t.tall <= 3), `${k}: a blade, not a fork`); }
  for (const k of ['tuna', 'sailfish', 'hammerhead']) assert.ok(at(core.SPR[k]![0]!).tall >= 7, `${k}: a fork`);
});

test('guests: every one that may come swims in some day, five at once, no more animals than before, and they leave where nobody looks', () => {
  const came = new Set<string>(), reefs = new Set<string>();
  for (let day = 0; day < 60; day++) {
    const w: any = core.makeWorld(20261127); Object.assign(w, { W: 1440, H: 900, cam: 1180, top: 96, day, scene: scenes[0], rects: [] }); core.populate(w);
    const g = w.list.filter((c: any) => c.until); assert.equal(g.length, core.GUESTS); assert.ok(w.list.length <= 171, `${w.list.length} animals`);
    for (const c of g) { came.add(c.sp); if (c.S.space === 'water') assert.ok(c.y > w.top && c.y < core.floorY(w, c.x), `${c.sp} at ${c.y}`); }
    for (const q of w.groups) if (q.sp === 'fish') { reefs.add(q.art); for (const c of w.list) if (c.g === q) assert.ok([...new Set(core.SPR[q.art]!.flat().join(''))].every((ch) => ch === '.' || (core.GREENFISH as any)[ch]), `${q.art} in green`); }
  }
  for (const [k, S] of Object.entries(core.SPECIES)) if (S.guest > 0) assert.ok(came.has(k), `${k} never came`);
  assert.deepEqual([...reefs].sort(), [...core.SPECIES.fish.arts].sort());
  const w: any = core.makeWorld(3); Object.assign(w, { W: 1440, H: 900, cam: 1180, top: 96, scene: scenes[0], rects: [] }); core.populate(w);
  let was = w.list.filter((c: any) => c.until);
  for (let i = 0; i < 20 * 400; i++) { core.stepWorld(w, 1 / 20); const now = w.list.filter((c: any) => c.until); assert.ok(now.length <= core.GUESTS); for (const c of was) if (c.dead && c.until < w.t && !now.includes(c)) assert.ok(Math.abs(c.x - w.cam - 720) > 720, `${c.sp} went in plain sight`); was = now; }
});

test('the same species and seed give the same creature', () => {
  const w = core.makeWorld(1); Object.assign(w, { W: 1400, H: 700, cam: 1200, scene: scenes[0] });
  for (const sp of Object.keys(core.SPECIES)) {
    const a: any = core.spawn(w, sp, 500, 300, 4242), b: any = core.spawn(w, sp, 500, 300, 4242);
    for (const k of ['dir', 'hunger', 'ph', 'lane', 'art']) assert.equal(a[k], b[k], `${sp}.${k}`);
    assert.deepEqual(a.pal, b.pal); assert.deepEqual(a.cols, b.cols);
  }
});

test('the world is deterministic: two worlds from one seed step the same', () => {
  const mk = () => { const w = core.makeWorld(77); Object.assign(w, { W: 1400, H: 700, cam: 1200, top: 84, scene: scenes[0], rects: [] }); core.populate(w); return w; };
  const a = mk(), b = mk();
  for (let i = 0; i < 600; i++) { core.stepWorld(a, 1 / 60); core.stepWorld(b, 1 / 60); }
  assert.deepEqual(a.list.map((c: any) => [c.sp, c.x, c.y]), b.list.map((c: any) => [c.sp, c.x, c.y]));
});

// ---- manners: the owner at work
const tick = (w: any, secs: number, f?: () => void) => { for (let i = 0; i < Math.round(secs * 60); i++) { f?.(); core.stepWork(w, 1 / 60); } };
const quietWorld = (seed = 5) => { const w = core.makeWorld(seed); Object.assign(w, { W: 1400, H: 700, cam: 0, top: 84, scene: scenes[0], rects: [] }); return w; };

test('work: up in about 0.3 s from a click, down in about 20 s over open water, held while the pointer rests on a window', () => {
  const w = quietWorld();
  core.poke(w); tick(w, 0.35); assert.equal(w.work, 1, 'a click lifts it fast');
  tick(w, 0.65); assert.ok(w.work > 0.9, 'and it does not fall while the click is fresh'); tick(w, 10); assert.ok(w.work > 0.3 && w.work < 0.7, `half way after 10 s: ${w.work}`);
  tick(w, 10.1); assert.equal(w.work, 0, 'about 20 s to nothing');
  w.over = true; tick(w, 0.4); assert.equal(w.work, 1, 'a pointer on a window is work'); tick(w, 30); assert.equal(w.work, 1, 'for as long as it stays');
  w.over = false; tick(w, 3); assert.ok(w.work < 1 && w.work > 0.8);
});

test('work: after a minute everyone settles, and they come out one by one over 10 s once it is over; calm halves the minute', () => {
  for (const calm of [false, true]) {
    const w = quietWorld(); w.calm = calm; w.over = true;
    const limit = calm ? 30 : 60;
    tick(w, limit - 1); assert.equal(w.hush, 0, 'not yet');
    tick(w, 1.5); assert.equal(w.hush, 1, 'settled');
    w.over = false; tick(w, 3.5); assert.equal(w.hush, 1, 'a quiet moment does not bring them out while it still counts as work');
    while (w.work > 0) tick(w, 0.05);
    const cs = [3, 30, 60, 78].map((seed) => ({ seed })); tick(w, 0.1);
    assert.ok(cs.every((c) => core.settled(w, c)), 'all still in');
    tick(w, 5); const mid = cs.filter((c) => core.settled(w, c)).length; assert.ok(mid > 0 && mid < cs.length, `some are out after 5 s: ${mid} still in`);
    tick(w, 5.5); assert.ok(cs.every((c) => !core.settled(w, c)), 'all out after 10 s');
  }
  const w = quietWorld(); w.over = true; tick(w, 40); w.over = false; tick(w, 25); assert.equal(w.hush, 0, 'a short spell of work never settles anyone');
  const f = quietWorld(); f.over = true; tick(f, 61); assert.equal(f.hush, 1);
  core.feed(f, 200, 200); assert.equal(f.hush, 0, 'feeding is play: settled creatures come out for the food at once');
});

test('work: a cursor that left the desk over a window is not work, so work falls while the owner is away', () => {
  const w: any = quietWorld(); w.rects = [{ id: 'a', x: 100, y: 100, w: 300, h: 200 }]; Object.assign(w.ptr, { x: 200, y: 200, in: true });
  core.stepWorld(w, 0.5); assert.equal(w.over, true); assert.equal(w.work, 1);
  w.ptr.in = false; for (let i = 0; i < 21 * 10; i++) core.stepWorld(w, 0.1);
  assert.equal(w.over, false); assert.equal(w.work, 0);
});

test('work: the cursor is of interest only over open water while the owner is not working', () => {
  const w: any = quietWorld(); Object.assign(w.ptr, { in: true });
  assert.equal(core.mayFollow(w), true);
  w.work = 0.19; assert.equal(core.mayFollow(w), true); w.work = 0.2; assert.equal(core.mayFollow(w), false);
  w.work = 0; w.over = true; assert.equal(core.mayFollow(w), false); w.over = false; w.calm = true; assert.equal(core.mayFollow(w), false); w.calm = false; w.ptr.in = false; assert.equal(core.mayFollow(w), false);
});

test('work: after a window the cursor is of interest again within a second over open water, and not on its way from window to window, nor while the owner types', () => {
  const w: any = quietWorld(); Object.assign(w.ptr, { in: true }); w.over = true; tick(w, 5); assert.equal(core.mayFollow(w), false);
  w.over = false; tick(w, 0.5); assert.equal(core.mayFollow(w), false, 'only passing'); tick(w, 0.5); assert.equal(core.mayFollow(w), true); assert.ok(w.work > 0.8, 'the big moments still wait');
  core.poke(w); tick(w, 0.1); assert.equal(core.mayFollow(w), false, 'a key is work'); w.over = true; tick(w, 1); w.over = false; tick(w, 0.5); assert.equal(core.mayFollow(w), false, 'it starts anew');
});

test('give room: away from a window, from the nearest edge, out from the middle inside it, nothing beyond 160 px', () => {
  const r = { x: 300, y: 200, w: 400, h: 200 };
  assert.equal(core.awayFrom(r, 300 - 161, 300), null); assert.equal(core.awayFrom(r, 500, 400 + 161), null);
  assert.deepEqual(core.awayFrom(r, 250, 300), { x: -1, y: 0 }); assert.deepEqual(core.awayFrom(r, 500, 450), { x: 0, y: 1 });
  const corner = core.awayFrom(r, 750, 450)!; assert.ok(corner.x > 0.7 && corner.y > 0.7 && Math.abs(Math.hypot(corner.x, corner.y) - 1) < 1e-9);
  const inside = core.awayFrom(r, 600, 300)!; assert.ok(inside.x > 0.9 && Math.abs(inside.y) < 0.01);
  assert.deepEqual(core.awayFrom(r, 500, 300), { x: 0, y: -1 }, 'dead centre still has a way out');
});

test('manners: a dolphin plays with the cursor over open water, and stops when the owner works; a click in a window moves nobody behind it', () => {
  const mk = () => { const w: any = quietWorld(9); core.populate(w); w.list = []; w.groups = []; w.food = []; return w; };
  const modeAfter = (work: number, over: boolean) => {
    const w = mk(); const d = core.spawn(w, 'dolphin', 700, 300, 1); d.hunger = 0;
    Object.assign(w.ptr, { x: 760, y: 320, v: 100, idle: 0, in: true }); w.work = work; w.rects = over ? [{ id: 'a', x: 700, y: 280, w: 200, h: 100, col: '#fff' }] : [];
    for (let i = 0; i < 30; i++) { w.work = work; w.poke = work > 0 ? 1 : 0; core.stepWorld(w, 1 / 60); }
    return d.mode;
  };
  assert.equal(modeAfter(0, false), 'play'); assert.notEqual(modeAfter(1, false), 'play'); assert.notEqual(modeAfter(0, true), 'play');
  const w = mk(); const t = core.spawn(w, 'turtle', 300, 300, 3), far = core.spawn(w, 'turtle', 1000, 300, 4); t.hunger = far.hunger = 0;
  const win = { id: 'a', x: 320, y: 200, w: 300, h: 200, col: '#fff' }; w.rects = [win];
  core.poke(w, win); const x0 = t.x, f0 = far.x;
  for (let i = 0; i < 120; i++) { core.poke(w, win); core.stepWorld(w, 1 / 60); }
  assert.ok(Math.abs(t.x - x0) < 60 && Math.abs(far.x - f0) < 60, `both go on as they were: ${x0} to ${t.x}`); assert.notEqual(t.mode, 'flee'); assert.equal(t.bubble, '', 'no panic mark');
  tick(w, 4); assert.equal(w.room, null, 'the room is given for a few seconds only');
});

test('a bite can be seen: a shark opens its mouth, scales and bubbles, the school bursts and closes; small after any other hunter, and while the owner works', () => {
  const hunt = (work: boolean) => {
    const w: any = quietWorld(3); w.ptr.in = work; if (work) { w.rects = [{ id: 'a', x: 0, y: 500, w: 100, h: 100 }]; Object.assign(w.ptr, { x: 50, y: 550 }); }
    const g = core.school(w, 'fish', 700, 300, 5, 12, 'fish'), h = core.spawn(w, 'shark', 560, 300, 3); h.hunger = 1; w.tide = -999;
    let gaped = false, i = 0; for (; i < 1800 && !h.fed; i++) { w.cam = core.clamp(h.x - 700, 0, WW - w.W); core.stepWorld(w, 1 / 60); gaped ||= h.gape > 0; }
    assert.ok(h.fed && gaped, 'it opened its mouth and ate');
    return { w, g, h, scales: w.bubbles.filter((b: any) => b.col) };
  };
  const a = hunt(false); assert.equal(a.scales.length, 9); assert.ok(a.scales.some((b: any) => b.col === a.g.pal.b), 'in the colour of the prey'); assert.ok(a.g.burst > 0); assert.equal(a.h.bubble, '♥');
  a.g.burst = 0; core.bitten(a.w, { sp: 'dolphin' }, a.w.list.find((c: any) => c.g)); assert.equal(a.g.burst, 0); assert.equal(a.w.bubbles.filter((b: any) => b.col).length, 12, 'after a dolphin it is small');
  a.w.list = a.w.list.filter((c: any) => c !== a.h);
  for (let i = 0; i < 300; i++) core.stepWorld(a.w, 1 / 60);
  assert.equal(a.w.bubbles.filter((b: any) => b.col).length, 0, 'the scales are gone'); assert.equal(a.g.burst, 0, 'and the school is one again');
  const b = hunt(true); assert.equal(b.scales.length, 3); assert.equal(b.g.burst, 0); assert.equal(b.h.bubble, '');
  for (const [k, j] of Object.entries(core.JAW)) for (const r of core.SPR[k as 'shark']) assert.ok(core.gape(r, j).every((s, y) => s.length === r[y].length), k);
});

test('twenty minutes of the world, with everything that can happen to it', { timeout: 600_000 }, () => {
  const machines = [{ id: 'mini', kind: 'node' }, { id: 'laptop', kind: 'node' }, { id: 'homelab', kind: 'node' }, { id: 'phone', kind: 'client' }, { id: 'vps-1', kind: 'node' }];
  const w = core.makeWorld(20261127), sk = core.skyAt(13), pick = core.rng(7);
  Object.assign(w, { W: 1400, H: 700, cam: 1200, top: 84, scene: scenes[0] });
  w.farPal = { k: '#112233', b: '#223344', e: '#000000' };
  core.populate(w);
  const moored = new Map<string, number>();   // every machine has a vessel; an island stays at its mooring
  for (const m of machines) {
    const b = core.spawn(w, 'boat', 1300 + pick() * 1000, w.top, 7);
    Object.assign(b, { tag: m.id, m: { ...m, role: m.id === 'homelab' ? 'island' : undefined, online: m.id !== 'vps-1' }, tone: '#55FF55', fixed: m.id === 'homelab' });
    moored.set(m.id, b.home);
  }
  const count = () => { const n: Record<string, number> = {}; for (const c of w.list) n[c.sp] = (n[c.sp] || 0) + 1; return n; };
  const rects = [{ id: 'thread', x: 282, y: 104, w: 780, h: 262, col: '#00AAAA' }, { id: 'needs', x: 1094, y: 104, w: 290, h: 150, col: '#AA0000' }, { id: 'threads', x: 16, y: 104, w: 250, h: 206, col: '#0000AA' }];
  const seenModes = new Set<string>(), forms = new Set<string>(), log: string[] = [];
  let camDir = 1, eaten = 0, minFish = Infinity, leaps = 0, offscreen = 0, back = 0;
  const wasOff = new Set();
  const dt = 1 / 60, steps = 20 * 60 * 60;
  for (let i = 0; i < steps; i++) {
    const t = i * dt, min = t / 60;
    w.cam += camDir * 4 * dt; if (w.cam <= 0 || w.cam >= WW - w.W) camDir = -camDir; w.cam = core.clamp(w.cam, 0, WW - w.W);
    if (i === 5 * 3600) w.cam = 3000;            // the sonar jumps to the trench
    if (i === 9 * 3600) w.cam = 0;
    w.rects = min > 14 && min < 15 ? [] : rects; // a minute with no window open
    w.guard = (min >= 2 && min < 2.5) || (min > 11 && min < 11.3) ? rects[1] : null;
    if (i === 2 * 3600) { const g = core.nearestGroup(w, rects[1].x + w.cam, 180); assert.ok(g, 'a school to point'); g.duty = true; for (const c of w.list) if (c.S.brain === 'crawler') core.mood(c, 'knock', 0, '!'); }
    if (i === Math.round(2.5 * 3600)) for (const g of w.groups) g.duty = false;
    w.calm = min > 6 && min < 7;
    w.amp = min > 12 && min < 13 ? 14 : 6;
    // the cursor: resting, slow, fast, over the sky, and away
    const ph = min % 2;
    w.ptr.in = ph < 1.6;
    if (ph < 0.5) Object.assign(w.ptr, { x: w.W / 2, y: 420, v: 0, idle: ph * 60 });
    else if (ph < 1) Object.assign(w.ptr, { x: w.W / 2 + Math.sin(t) * w.W * 0.22, y: 400 + Math.cos(t * 0.7) * 150, v: 200, idle: 0 });
    else if (ph < 1.3) Object.assign(w.ptr, { x: w.W / 2 + Math.sin(t * 9) * w.W * 0.36, y: 380 + Math.cos(t * 7) * 250, v: 1500, idle: 0 });
    else Object.assign(w.ptr, { x: w.W / 2 + Math.sin(t) * w.W * 0.3, y: 30, v: 300, idle: 0 });
    if (i % 600 === 0) core.feed(w, w.cam + 300 + (i % 700), 300);
    if (i % 900 === 0) { w.crumb = { x: 100 + (i % 700), y: 500 }; for (const c of w.list) if (c.S.brain === 'crawler' && c.mode !== 'knock') core.mood(c, 'crumb'); }
    if (i % 4000 === 0) w.scare.push({ x: w.cam + 700, y: 400, r: 300, until: w.t + 1.4, big: true });
    if (i % 5000 === 0) w.surge = 4;
    if (i === 8 * 3600) { w.scene = scenes[2]; core.settle(w); }   // hot change of the scene
    if (i === 16 * 3600) { w.scene = scenes[1]; core.settle(w); }
    if (i === 10 * 3600) { Object.assign(w, { W: 900, H: 660 }); core.fit(w); core.settle(w); } // the window gets smaller
    if (i === 13 * 3600) { Object.assign(w, { W: 1400, H: 720 }); core.fit(w); core.settle(w); }
    if (i === 4 * 3600) { core.SPECIES['glow worm'] = core.recipeFromText('glow worm'); for (let k = 0; k < 3; k++) core.place(w, 'glow worm', w.cam + 400 + k * 60, 77 + k); }
    const before = w.list.length;
    core.stepWorld(w, dt);
    if (w.list.length < before) eaten += before - w.list.length;
    if (i % 60 === 0) {
      for (const c of w.list) {
        assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.vx) && Number.isFinite(c.vy), `${c.sp} lost its place at ${min.toFixed(2)} min`);
        assert.ok([0, 1, 2].includes(c.z), `${c.sp} on layer ${c.z}`);
        if (w.calm) assert.equal(c.z, 0, `${c.sp} in front while calm`);
        if (c.S.space === 'glass') assert.ok(c.x >= -30 && c.x <= w.W + 30 && c.y >= -30 && c.y <= w.H + 30, `the crawler left the glass: ${c.x.toFixed(0)}, ${c.y.toFixed(0)} in ${w.W} by ${w.H}, ${c.mode}, ${min.toFixed(2)} min`);
        if (c.S.space === 'floor') assert.ok(w.scene.floor[core.clamp(Math.floor(c.x / T), 0, COLS - 1)] > 0, 'a crab in the trench');
        if (c.S.space === 'water' && !c.air) assert.ok(c.y >= w.top + 9, `${c.sp} above the water`);
        seenModes.add(`${c.sp}:${c.mode}`);
        if (c.air) leaps++;
        const sx = core.onScreen(w, c), off = sx < -40 || sx > w.W + 40;
        if (off && !wasOff.has(c.id)) { wasOff.add(c.id); offscreen++; } else if (!off && wasOff.has(c.id)) { wasOff.delete(c.id); back++; }
      }
      for (const g of w.groups) forms.add(g.form);
      const n = count();
      minFish = Math.min(minFish, n.fish || 0);
      assert.ok(w.list.length < 260, `too many: ${w.list.length}`);
      assert.ok(w.food.length <= 300 && w.bubbles.length <= 240);
    }
    if (i % 7200 === 0) log.push(`${String(Math.round(min)).padStart(2)} min  ${Object.entries(count()).map(([k, v]) => `${k} ${v}`).join('  ')}  food ${w.food.length}`);
    if (i % 240 === 0) { // draw a frame of everything
      const c = ctx(), ls = core.lightsOf(w);
      core.drawSky(c, w, sk, w.t, min > 12 && min < 13); core.drawWater(c, w); core.drawFar(c, w, 0, '#123456'); core.drawFar(c, w, 1, '#123456'); core.drawRays(c, w, sk, w.t); core.drawSnow(c, w, w.t);
      core.drawBuoy(c, w, w.scene.buoy, w.t, !!w.guard); core.drawLive(c, w, w.t); core.drawFood(c, w); core.drawBubbles(c, w);
      for (const cr of w.list) core.drawCritter(c, cr, w.t, w);
      core.drawLight(c, w, core.skyAt((i / 240) % 24), ls, 12);
      for (const l of ls) assert.ok(Number.isFinite(l.x) && Number.isFinite(l.y) && l.r > 0);
    }
  }
  const end = count();
  for (const c of w.list) if (c.sp === 'boat') { const moved = Math.abs(c.x - moored.get(c.tag)!) > 1; assert.equal(moved, c.tag !== 'homelab', `${c.tag}: only the island stays at its mooring`); }
  for (const sp of Object.keys(core.SPECIES)) if (core.SPECIES[sp].min) assert.ok(end[sp] >= 1, `no ${sp} left`);
  for (const sp of Object.keys(end)) if (core.SPECIES[sp].breed) assert.ok(end[sp] <= core.SPECIES[sp].cap + 8, `${sp}: ${end[sp]} over its cap`);
  assert.ok(minFish >= 15, `fish fell to ${minFish}`);
  for (const f of ['stream', 'ball', 'ring', 'arrow']) assert.ok(forms.has(f), `no school ever made a ${f}`);
  for (const m of ['crawler:knock', 'crawler:crumb', 'crawler:sit', 'crawler:flee', 'octopus:perch', 'octopus:hide', 'dolphin:play', 'dolphin:leap', 'shark:hunt', 'fish:ring', 'fish:arrow', 'fish:ball', 'crab:graze', 'turtle:curious', 'sub:cruise', 'boat:sail', 'jelly:drift'])
    assert.ok(seenModes.has(m), `never saw ${m}`);
  assert.ok(offscreen > 50 && back > 50, `left the screen ${offscreen} times, came back ${back}`);
  console.log(log.join('\n'));
  console.log(`eaten ${eaten}, least fish ${minFish}, leaps seen ${leaps}, left the screen ${offscreen}, came back ${back}`);
});

test('a window hides the cursor: what swims behind it goes on as if nobody were there', () => {
  const runWorld = (cursor: boolean) => {
    const w: any = quietWorld(), r = { id: 'a', x: 100, y: 60, w: w.W - 200, h: w.H - 120 }; w.rects = [r];
    for (let i = 0; i < 300; i++) {
      w.list = w.list.filter((c: any) => c.sp !== 'crawler');   // the crawler walks on the glass, over the windows: it alone makes room
      if (cursor) { Object.assign(w.ptr, { x: r.x + 20 + (i * 97) % (r.w - 40), y: r.y + 20 + (i * 53) % (r.h - 40), v: 1500, idle: 0, in: true }); if (i % 20 === 0) core.poke(w, r); }   // dragging over text, pressing and typing
      core.stepWorld(w, 0.05);
    }
    return w.list.map((c: any) => [c.sp, Math.round(c.x * 1000), Math.round(c.y * 1000)]);
  };
  const seen = runWorld(true); assert.ok(seen.length > 5); assert.deepEqual(seen, runWorld(false));
});
test('off the windows the cursor still scares', () => {
  const w: any = quietWorld(); Object.assign(w.ptr, { x: 300, y: 300, v: 1500, idle: 0, in: true }); w.rects = []; core.stepWorld(w, 0.05); assert.equal(core.sees(w), true);
  w.ptr.cover = true; core.stepWorld(w, 0.05); assert.equal(core.sees(w), false, 'the sidebar or a menu hides it too');
});

// ---- the bed holds everyone up
test('no swimmer lies in the bed: ten minutes, every picture at most 2 px deep, and nobody jumps', () => {
  const inkOf = (rows: string[]) => rows.flatMap((r, j) => [...r].flatMap((ch, i) => (ch === '.' ? [] : [[i, j]] as [number, number][])));
  const pics = new Map<string[], [number, number][]>(), bad: Record<string, number> = {}, seen = new Set<string>(); let far = 0;
  for (const seed of [20261127, 4]) {
    const w: any = core.makeWorld(seed); Object.assign(w, { W: 1440, H: 900, cam: 1180, top: 96, day: seed % 5, scene: scenes[0], rects: [] }); core.populate(w);
    for (const k of ['hammerhead', 'stingray', 'sawfish', 'walrus', 'manatee', 'orca', 'parrotfish', 'boxfish']) core.place(w, k, 1300 + w.rnd() * 2600, 7).until = undefined;
    const was = new Map<any, number>();
    for (let i = 0; i < 300 * 30; i++) {
      w.cam = 1180 + 900 * Math.sin(i / 3000); core.stepWorld(w, 1 / 30);
      for (const c of w.list) { if (c.S.space === 'water' && !c.S.far && !c.air && was.has(c) && w.t > 1) far = Math.max(far, Math.abs(c.y - was.get(c)!)); was.set(c, c.y); }
      if (i % 10) continue;
      for (const c of w.list) {
        if (c.S.space !== 'water' || c.S.far || c.S.body !== 'sprite' || c.air) continue;
        const art = c.g?.art || c.art, F = core.SPR[art]!, rows = F[Math.floor(i / 10) % F.length]!, px = c.S.px || G, n = rows[0]!.length, lean = Math.abs(c.pitch || 0) > 0.05 && n > 14; seen.add(art);
        if (!pics.has(rows)) pics.set(rows, inkOf(rows));
        for (const [x, y] of pics.get(rows)!) { const at = c.x + (x + 0.5 - n / 2) * px * c.dir, low = c.y + (y + 1 - rows.length / 2) * px + (lean ? Math.round((x - n / 2) * c.pitch) * px : 0), deep = low - core.floorY(w, at); if (deep > 2) bad[art] = Math.max(bad[art] ?? 0, Math.round(deep)); }
      }
    }
  }
  assert.ok(seen.size > 14, [...seen].join(' ')); assert.deepEqual(bad, {}); assert.ok(far < 16, `${far} px in one step`);
});

// ---- how the animals treat each other
const open = (seed = 3) => { const w: any = core.makeWorld(seed); Object.assign(w, { W: 1440, H: 900, cam: 1180, top: 96, scene: scenes[0], rects: [], tide: -1e9 }); return w; };
const sea = (w: any, secs: number, f?: () => void | boolean) => { for (let i = 0; i < secs * 30; i++) { core.stepWorld(w, 1 / 30); if (f?.()) return true; } return false; };
const near = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);

test('a pod of three drives a shark away, a hammerhead too; never while the owner works or the sea is calm', () => {
  for (const kind of ['shark', 'hammerhead']) for (const how of ['free', 'work', 'calm']) {
    const w = open(); w.mobAt = 0; w.calm = how === 'calm';
    const s = core.spawn(w, kind, 1900, 420, 5), pod = [0, 1, 2].map((i) => core.spawn(w, 'dolphin', 1650 - i * 50, 330 + i * 15, 6 + i)); for (const c of [s, ...pod]) c.hunger = 0; if (how === 'work') w.work = w.poke = 1;
    let hits = 0, mobbed = false, fled = false; sea(w, 20, () => { if (how === 'work') w.work = w.poke = 1; if (w.mob) { mobbed = true; hits = Math.max(hits, w.mob.hits); fled ||= s.mode === 'flee'; } });
    assert.equal(mobbed, how === 'free', `${kind}, ${how}`);
    if (mobbed) { assert.ok(hits >= 3 && fled, `${hits} hits`); assert.equal(w.mob, null, 'it ends'); assert.ok(w.t < s.shy, 'and the shark stays away'); assert.ok(Math.min(...pod.map((c) => near(c, s))) > 150, 'it is gone'); }
  }
});
test('a dolphin alone keeps its distance from a shark; a shark and a dolphin get out of the way of an orca', () => {
  const least = (a: string, b: string) => { const w = open(), x = core.spawn(w, a, 1750, 400, 5), y = core.spawn(w, b, 1950, 400, 6); x.hunger = y.hunger = 0; let d = Infinity; sea(w, 12, () => { d = Math.min(d, near(x, y)); }); return [d, near(x, y)]; };
  assert.ok(least('dolphin', 'shark')[0]! > 90, 'the dolphin came too near');
  for (const k of ['shark', 'dolphin', 'hammerhead']) assert.ok(least(k, 'orca')[1]! > 220, k);
});
const lot = (w: any, v: number) => { const dice = w.dice; w.dice = () => v; core.stepWorld(w, 1 / 30); w.dice = dice; };   // how a duel ends is drawn when it starts
test('the giant squid takes hold of the whale, the whale shakes it off, both live; it is rare, and it stops when the owner works', () => {
  const start = () => { const w = open(), m = (w.scene.trench.a + w.scene.trench.b) / 2; w.cam = m - 720; w.duelAt = 0; const q = core.spawn(w, 'squid', m, w.H - 30, 3), a = core.spawn(w, 'whale', m - 100, 400, 4); a.dir = 1; lot(w, 0); assert.equal(w.duel?.p, 'rise'); return { w, q, a }; };
  const x = start(), c = ctx(); let held = 0, rolled = 0, step = 0, y = x.q.y;
  sea(x.w, 30, () => { core.drawBubbles(c, x.w); if (!x.w.duel) return true; meet.drawDuel(c, x.w); held = Math.max(held, x.w.duel.hold); rolled = Math.max(rolled, x.w.duel.roll); step = Math.max(step, Math.abs(x.q.y - y)); y = x.q.y; });
  assert.ok(held === 1 && rolled > 0.8 && c.rects > 1000); assert.ok(step < 12, `${step} px in one step`); assert.equal(x.w.duel, null); assert.ok(x.w.list.includes(x.q) && x.w.list.includes(x.a)); assert.ok(x.q.y > x.w.H - 60, 'it sank back'); assert.ok(x.a.scars > x.w.t, 'the whale keeps the marks'); assert.ok(x.w.ink.length || x.w.t > 20); assert.ok(x.w.duelAt - x.w.t >= 1200, 'and not again for long');
  const b = start(); sea(b.w, 9); assert.equal(b.w.duel.p, 'grip'); sea(b.w, 1, () => { b.w.work = b.w.poke = 1; }); assert.equal(b.w.duel.p, 'loose'); assert.equal(b.w.ink.length, 0, 'no cloud');
  const n = open(); n.duelAt = 0; n.calm = true; n.cam = (n.scene.trench.a + n.scene.trench.b) / 2 - 720; core.spawn(n, 'squid', n.cam + 720, 880, 3); core.spawn(n, 'whale', n.cam + 620, 400, 4).dir = 1; sea(n, 3); assert.equal(n.duel, null);
});
// what drawDuel paints, as rectangles, and how deep any of it lies in the bed
const painted = (w: any) => { const c = ctx(), rects: number[][] = [], spy = new Proxy(c, { get: (o, k) => (k === 'fillRect' ? (...a: number[]) => { o.fillRect(...a); rects.push(a); } : o[k]), set: (o, k, v) => { o[k] = v; return true; } }); meet.drawDuel(spy, w); return rects; };
const bedAt = (w: any, x: number) => { const y = core.floorY(w, x); return y > w.H ? deep.deepFloor(w, x) : y; };   // over the trench it is the floor of the cave
const sunk = (w: any, rects: number[][]) => Math.max(...rects.map(([x, y, a, h]) => y! + h! - Math.min(bedAt(w, x!), bedAt(w, x! + a! - 1))));
const hunt = (v: number, dir = 1, off = 100, y = 400) => { const w = open(), m = deep.midOf(w); w.cam = m - 720; w.duelAt = 0; const q = core.spawn(w, 'squid', m, w.H - 30, 3), a = core.spawn(w, 'whale', m - dir * off, y, 4); a.dir = dir; lot(w, v); assert.equal(w.duel?.p, 'dive'); return { w, q, a }; };

test('the whale hunts the giant squid: mostly it eats it and another comes up after a good while, sometimes the squid gets free in its ink; the whale goes on, nobody is in the bed', () => {
  for (const [v, end] of [[0.2, 'loose'], [0.5, 'climb'], [0.9, 'climb']] as [number, string][]) for (const dir of [1, -1]) for (const [off, y] of [[0, 300], [150, 540], [320, 400]] as [number, number][]) {
    const { w, q, a } = hunt(v, dir, off, y), seen = new Set<string>(), what = `${end} ${v}, ${dir}, ${off}, ${y}`; let step = 0, low = -Infinity, steep = 0, most = 0, at = [a.x, a.y], inked = 0;
    assert.equal(w.duel.left.length, v < 0.65 ? 2 : 0);
    assert.ok(sea(w, 45, () => { if (!w.duel) return true; seen.add(w.duel.p); const r = painted(w); most = Math.max(most, r.length); low = Math.max(low, sunk(w, r)); step = Math.max(step, Math.hypot(a.x - at[0]!, a.y - at[1]!)); at = [a.x, a.y]; steep = Math.max(steep, a.pitch); inked = Math.max(inked, w.ink.length); }), `${what}: it ends`);
    assert.deepEqual([...seen], ['dive', 'bite', end], what); assert.ok(steep > 1.7, `${what}: steep ${steep}`); assert.ok(step < 5, `${what}: ${step} px in one step`); assert.ok(low <= 3, `${what}: ${low} px in the bed`); assert.ok(most < 1800, `${what}: ${most} rectangles`);
    assert.ok(a.scars > w.t && w.list.includes(a) && w.duelAt - w.t >= 1200, what);
    const x = a.x; sea(w, 20); assert.ok(a.mode === 'cruise' && (a.x - x) * dir > 200 && Math.abs(a.pitch) < 0.01 && a.close === 0, `${what}: back in its cruise`);
    const squids = () => w.list.filter((c: any) => c.sp === 'squid');
    if (end === 'loose') { assert.deepEqual(squids(), [q]); assert.ok(inked >= 18, 'a cloud'); }
    else { assert.ok(q.dead); assert.deepEqual(squids(), []); assert.ok(w.squidAt > w.t + 500, 'a good while'); w.squidAt = w.t + 5; w.tide = 0; assert.ok(!sea(w, 4, () => squids().length > 0), 'not yet'); assert.ok(sea(w, 6, () => squids().length > 0), 'another one'); assert.ok(squids()[0].y > w.H + 60, 'out of the deep'); }
  }
});
test('the hunt stops when the owner works, and an animal that was set aside ends it; most hunts are won', () => {
  for (const secs of [4, 8, 12]) { const { w, q, a } = hunt(0.9); sea(w, secs); sea(w, 1, () => { w.work = w.poke = 1; }); assert.equal(w.duel.p, 'loose'); assert.ok(w.list.includes(q)); let low = -Infinity; sea(w, 12, () => { w.work = w.poke = 1; low = Math.max(low, a.y + 40 - core.floorY(w, a.x)); }); assert.equal(w.duel, null); assert.ok(low < 0 && Math.abs(a.pitch) < 0.01); }
  const { w, q } = hunt(0.9); sea(w, 10); w.list = w.list.filter((c: any) => c !== q); sea(w, 1); assert.equal(w.duel, null); assert.ok(!q.dead);
  assert.ok(meet.GRABS <= 0.15 && meet.FLEES - meet.GRABS >= 0.15 && meet.FLEES < 0.5);
});
test('ten minutes of one hunt after the other in a full sea: every outcome comes, nothing the duel draws lies in the bed, and there is never a second squid', () => {
  const w = open(9), ends = new Set<string>(); core.populate(w); w.cam = deep.midOf(w) - 720; w.tide = 0; let low = -Infinity, n = 0, where = '';
  for (let i = 0; i < 600 * 20; i++) {
    if (!w.duel && i % 20 === 0) { w.duelAt = 0; w.squidAt = Math.min(w.squidAt, w.t + 3); const a = w.list.find((c: any) => c.sp === 'whale'); if (Math.abs(a.x - deep.midOf(w)) > 345) Object.assign(a, { x: deep.midOf(w) - a.dir * 340, y: 420, close: 0 }); }
    const free = !w.duel, dice = w.dice; if (free) w.dice = () => [0.9, 0.2, 0][n % 3]!; core.stepWorld(w, 1 / 20); w.dice = dice; if (free && w.duel) n++;   // the three kinds in turn
    assert.ok(w.list.filter((c: any) => c.sp === 'squid').length < 2);
    if (w.duel) { ends.add(`${w.duel.p} ${w.duel.win}`); if (i % 4 === 0) { const s = sunk(w, painted(w)); if (s > low) { low = s; where = `${w.duel.p} at ${w.duel.t.toFixed(1)} s, squid ${Math.round(w.duel.squid.x - deep.midOf(w))} ${Math.round(w.duel.squid.y)}, whale ${Math.round(w.duel.whale.x - deep.midOf(w))} ${Math.round(w.duel.whale.y)}`; } } }
  }
  assert.ok(n > 4, `${n} duels`); for (const e of ['bite true', 'climb true', 'bite false', 'loose false', 'grip false']) assert.ok(ends.has(e), `never ${e}: ${[...ends]}`); assert.ok(low <= 3, `${low} px in the bed, ${where}`);
});
test('small things: a puffer swells near a hunter and shrinks again, an octopus leaves ink, a turtle is cleaned, a hermit crab changes its shell', () => {
  const w = open(), p = core.spawn(w, 'puffer', 1800, 500, 5), b = core.spawn(w, 'barracuda', 1850, 500, 6); b.hunger = 0; sea(w, 1); assert.ok(p.puff > 0.9); assert.notEqual(meet.dress(p, core.SPR.puffer![0]!), core.SPR.pufferlean![0]); core.kill(w, b); sea(w, 9); assert.equal(p.puff, 0); assert.equal(meet.dress(p, core.SPR.puffer![0]!).length, core.SPR.pufferlean![0]!.length);
  const o = core.spawn(w, 'octopus', 1500, 700, 5), s = core.spawn(w, 'shark', 1450, 690, 6); s.hunger = 0; let fled = false; sea(w, 1, () => { fled ||= o.mode === 'flee'; }); assert.ok(w.ink.length >= 9 && fled); sea(w, 9); assert.equal(w.ink.length, 0);
  const t = core.spawn(w, 'turtle', 2000, 400, 5); t.cleanAt = 0; t.mode = 'roam'; sea(w, 2); assert.ok(t.clean > 0 && t.mode === 'rest'); sea(w, 16); assert.ok(!(t.clean > 0));
  const h = core.place(w, 'hermit', 1900, 6); h.swapAt = 0; let bare = false; const was = h.shell ?? 6 % 4; sea(w, 40, () => { bare ||= h.out > 0.3; return h.pal !== core.PAL.hermit && !h.new; }); assert.ok(bare); assert.notEqual(h.shell, was); assert.equal(w.shells.length, 1, 'the old house stays behind');
  const c = ctx(); meet.drawSmall(c, w); for (const q of w.list) core.drawCritter(c, q, w.t, w);
});
test('the trench: its own animals keep to its walls, lanternfish rise by night, the submarine goes down and comes up, something large passes; none in a sea without one', () => {
  const w = open(9), m = deep.midOf(w); core.populate(w); w.cam = m - 720; Object.assign(w, { tide: 0, shadeAt: 0 });
  const lantern = w.list.find((c: any) => c.sp === 'lantern'), sub = w.list.find((c: any) => c.sp === 'sub'); Object.assign(sub, { x: m - 6, dir: 1, dives: 0 }); let low = 0, shade = false; const c = ctx();
  const inside = () => { low = Math.max(low, sub.y); shade ||= !!w.shade; for (const q of w.list) if (q.S.brain === 'deep') { assert.ok(q.y > w.top && q.y < deep.deepFloor(w, q.x), q.sp); if (q.y > w.H) { const [l, r] = deep.wallsAt(w, q.y); assert.ok(q.x > l && q.x < r, `${q.sp} in the wall`); } } };
  sea(w, 60, inside); assert.ok(lantern.y > w.H + 60, 'down by day'); assert.ok(low > w.H + 100, 'the submarine went down'); assert.ok(shade); w.night = 1; sea(w, 60, inside); assert.ok(lantern.y < w.H - 120, 'up by night'); assert.ok(sub.y < w.H - 180, 'and came up');
  for (const dip of [0, 300, deep.DEEP]) { w.dip = dip; w.shade = { t: w.t - 13, dir: 1 }; deep.drawCave(c, w, 5); deep.drawMarine(c, w, 5); deep.drawShade(c, w); for (const q of w.list) core.drawCritter(c, q, 5, w); for (const l of [...core.lightsOf(w), ...deep.caveLights(w, w.cam)]) assert.ok(Number.isFinite(l.x + l.y + l.r)); }
  deep.paintCave(ctx(), ctx(), w); w.dip = 0;
  w.scene = core.makeScene({ ...core.SCENES[0], trench: false }); core.settle(w); sea(w, 6); assert.ok(!w.list.some((q: any) => q.S.abyss));
});

test("the owner's numbers: that many of a kind are kept, no more and no fewer, and a guest among them stays", () => {
  const w: any = core.makeWorld(5), n = (sp: string) => w.list.filter((c: any) => c.sp === sp).length; Object.assign(w, { W: 1440, H: 900, cam: 1180, top: 96, day: 3, scene: scenes[0], rects: [], stock: { shark: 0, jelly: 0, tuna: 2, turtle: 5, fish: 20 } });
  core.populate(w); core.restock(w);
  for (const [sp, k] of Object.entries(w.stock)) assert.equal(n(sp), k, sp);
  for (let i = 0; i < 400 * 20; i++) { core.stepWorld(w, 1 / 20); assert.equal(n('shark') + n('jelly'), 0); assert.ok(n('fish') <= 20 && n('turtle') <= 5 && n('tuna') <= 2); }
  for (const c of w.list.filter((q: any) => q.sp === 'turtle').slice(1)) core.kill(w, c);
  for (let i = 0; i < 20 * 20; i++) core.stepWorld(w, 1 / 20);
  assert.equal(n('turtle'), 5, 'they come back'); assert.equal(n('tuna'), 2, 'the guests did not leave');
});
