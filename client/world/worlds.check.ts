// Does each world make sense, and does it leave room? Who walks stands on something, who flies flies or sits, who swims is in water that is cut open; and there are few enough of them to be a background. Every world prints its row of the table and what is wrong with it.
// The usual run takes one minute of one day. COUNT=full: four minutes, three seeds, by day and by night. WORLD=north,neon: only those.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as core from './core.ts';
import { feet, land, lay, levelOf, visit } from './land.ts';
import { WORLDS } from './worlds/list.ts';
import { many } from './many.ts';
import type { Realm } from './realm.ts';

const full = process.env.COUNT === 'full', only = process.env.WORLD?.split(','), W = 1440, H = 900, STEP = 1 / 20, MIN = full ? 4 : 1, FAR = core.WW - W;
const RUNS = full ? [20261127, 7, 4242].flatMap((seed) => [12, 23].map((hour) => ({ seed, hour }))) : [{ seed: 7, hour: 12 }, { seed: 7, hour: 23 }];
const ROOM = { least: 8, middle: 45, most: 65, all: 170, flock: 8 };   // living things on one screen, in the whole world, and in one flock
const CUT = new Set(['north']);   // the worlds whose water is painted cut open, so that one sees who swims from the side. Elsewhere one looks down on it: there boats and ducks are on it and nobody is seen in it
const at = (a: number[], u: number) => a[Math.floor(u * (a.length - 1))] ?? 0, up = (a: number[]) => a.sort((x, y) => x - y);
const nm = (c: any): string => c.g?.art || c.sp;
const lives = (c: any) => c.S.body !== 'ride' && !c.gone && !c.rides;
const on = (w: any, c: any) => c.x > w.cam - 20 && c.x < w.cam + W + 20 && c.y - (w.dip || 0) > 0 && c.y - (w.dip || 0) < H + 10;

// what no rule can know, and what no kind may be called when there are more of them
const OWN = /\b(who|its|his|her|watch|post)\b/, WRONG = /(gooses|mouses|mooses|mans|childs|persons|wolfs|calfs|leafs|thiefs|\boxe?s|fishe?s|sheeps|deers|krills|squids|bys|[^aeiou]ys|xs|chs|shs)\b/;
let realm: Realm;
function world(seed: number, hour: number, cam: number): any {
  const w: any = core.makeWorld(seed); w.saw = new Map();
  Object.assign(w, { realm, W, H, cam, day: 20818, hour, night: hour > 20 || hour < 6 ? 1 : 0, storm: 0, projects: [], amp: 6, rects: [] }); core.populate(w); return w;
}
function whole(w: any, id: string) { for (const c of w.list) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y), `${id}: ${c.sp} (${c.mode}) is nowhere`); }

// what is wrong with where one is. was: where it was two seconds ago
function odd(w: any, c: any, was: any): string {
  const S = c.S; if (!lives(c) || S.far || !on(w, c)) return '';
  if (S.space === 'glass') return 'walks on nothing';
  if (S.space === 'water') return CUT.has(realm.id) ? '' : 'swims where one looks down on the water';
  if (S.space === 'floor') { if (c.via || c.scene || S.brain && !S.folk) return ''; const l = levelOf(w, c.on); return !l ? 'is on no level' : Math.abs(feet(w, l, c.x, c.row || 0) - c.y) > 26 ? `does not stand on ${l.id}` : ''; }
  if (S.space !== 'air' || c.on || S.hovers || realm.weightless || c.mode === 'hang') return '';
  if (S.brain && lay(w).all.some((l) => c.x > l.a - 12 && c.x < l.b + 12 && Math.abs(l.y(w, c.x) - c.y) < 40)) return '';   // who has a mind of its own sits without saying on what
  if (c.mode === 'sleep') return 'sleeps in the air';
  return was && !was.on && Math.hypot(c.x - was.x, c.y - was.y) < 7 && Math.hypot(c.vx || 0, c.vy || 0) < 7 ? 'stands still in the air' : '';
}
function count(id: string) {
  const S: number[][] = [], all: number[] = [], spots: number[][] = [[], [], [], [], []], ms: number[] = [], bad = new Map<string, number>(), kinds = new Set<string>(); let looks = 0;
  for (const [i, { seed, hour }] of RUNS.entries()) { // a walk along the whole world, each from another end
    const w = world(seed, hour, 0); let was = new Map<any, any>(); core.stepWorld(w, STEP);
    for (let n = 0, N = MIN * 1200; n < N; n++) {
      const u = n / N; w.cam = Math.round(FAR * (i % 2 ? 1 - u : u)); const t = performance.now(); core.stepWorld(w, STEP); ms.push(performance.now() - t);
      if (n % 20 === 0) { const v = w.list.filter((c: any) => lives(c) && !c.S.far && on(w, c)); for (const c of v) kinds.add(nm(c)); S.push([v.length, new Set(v.map(nm)).size]); all.push(w.list.filter((c: any) => lives(c)).length); spots[Math.min(4, Math.floor(w.cam / FAR * 5))]!.push(v.length); }
      if (n % 40 === 39) { lay(w); for (const c of w.list) { const o = odd(w, c, was.get(c)); if (o) bad.set(`${nm(c)} ${o}`, (bad.get(`${nm(c)} ${o}`) ?? 0) + 1); } looks++; was = new Map(w.list.map((c: any) => [c, { x: c.x, y: c.y, on: c.on }])); whole(w, id); }
    }
  }
  return { live: up(S.map((s) => s[0]!)), kinds: up(S.map((s) => s[1]!)), all: up(all), spots: spots.map((s) => at(up(s), 0.5)), ms: up(ms), bad, looks, names: kinds };
}

const table: Record<string, Record<string, string | number>> = {}, lacks: string[] = [];
for (const d of WORLDS) if (!only || only.includes(d.id)) {
  const r: Realm | undefined = (await d.load()).realm, wrong: string[] = [], most = (what: string, got: number, bar: number) => { if (got > bar) wrong.push(`${what} ${got}, at most ${bar}`); };
  if (!r) { table[d.name] = { now: 'only painted' }; continue; }
  const inside = (name: string, f: () => void) => test(`${d.name}: ${name}`, () => { core.use(land(realm = r)); try { f(); } finally { core.use(core.SEA); } });

  inside('who lives there', () => {
    for (const f of r.flocks) most(`in the flock of ${f.art ?? f.sp}`, f.n, ROOM.flock);
    const w = world(7, 12, 0), kinds = new Set(lay(w).all.map((l) => l.kind)); for (const [k, S] of Object.entries(r.cast)) { for (const on of [...(S.rests ?? []), ...(S.on ?? [])]) if (!kinds.has(on)) wrong.push(`${k} would be on "${on}", and no level is of that kind`); }
    for (const k of r.roster) if (!r.cast[k]) wrong.push(`the roster names "${k}", who does not live here`);
    for (const [k, S] of Object.entries(core.SPECIES) as [string, any][]) if (S.body !== 'ride') { const n: string = core.R.called?.[k] ?? S.called ?? k, m = many(n, r.many); if (!r.many?.[n] && OWN.test(n) || WRONG.test(m)) wrong.push(`a word for more than one "${n}" (Realm.many), now "${m}"`); }
  });

  inside('everybody is where they can be, and there is room', () => {
    const c = count(d.id), row = (a: number[]) => [0, 0.1, 0.5, 0.9, 1].map((u) => at(a, u)).join(' ');
    table[d.name] = { 'on screen': row(c.live), kinds: row(c.kinds), places: c.spots.join(' '), 'in the world': at(c.all, 0.5), 'kinds in all': c.names.size, 'step ms': `${(c.ms.reduce((a, b) => a + b, 0) / c.ms.length).toFixed(2)} ${at(c.ms, 0.95).toFixed(2)}` };
    most('living things on a screen, in the middle', at(c.live, 0.5), ROOM.middle); most('living things on a screen, one in ten', at(c.live, 0.9), ROOM.most); most('living things in the world', at(c.all, 0.5), ROOM.all);
    if (at(c.live, 0.5) < ROOM.least) wrong.push(`only ${at(c.live, 0.5)} living things on a screen`);
    for (const [k, n] of [...c.bad].sort((a, b) => b[1] - a[1])) if (n > c.looks / 200) wrong.push(`${k} (${n} times in ${c.looks} looks)`);
  });

  inside('each guest comes, is where it can be, and leaves', () => {
    for (const [k, S] of Object.entries(core.SPECIES) as [string, any][]) if (S.guest > 0) {
      if (S.min) wrong.push(`${k} is a guest and lives here (min ${S.min})`); if (S.flock) most(`in the flock of guests ${k}`, S.cap, ROOM.flock);
      const [a, b] = S.wakes ?? [12, 12], [p, q] = S.at?.[0] ?? [1180, 2620], w = world(7, (a + ((b - a + 24) % 24) / 2) % 24, core.clamp((p + q - W) / 2, 0, FAR)), gone = () => w.list.every((c: any) => c.sp !== k);
      for (const c of w.list.filter((c: any) => c.sp === k)) core.kill(w, c);
      const came = visit(w, w.rnd, true, k); if (!came.length) { wrong.push(`the guest ${k} never comes`); continue; }
      w.cam = core.clamp(came[0].x - W / 2, 0, FAR);
      let was = new Map<any, any>(), bad = 0, looks = 0, why = '', seen = 0; for (const c of came) c.until = w.t + 60;
      for (let n = 0; n < 60 / STEP; n++) { core.stepWorld(w, STEP); if (n % 40 === 39) { lay(w); for (const c of came) if (!c.dead) { const o = odd(w, c, was.get(c)); looks++; if (o) { bad++; why = o; } if (on(w, c)) seen++; } was = new Map(came.map((c: any) => [c, { x: c.x, y: c.y, on: c.on }])); } }
      if (bad > looks / 20) wrong.push(`the guest ${k} ${why} (${bad} times in ${looks} looks)`); if (!seen) wrong.push(`nobody sees the guest ${k}`);
      if (full) { w.stock = { [k]: 0 }; for (const c of came) c.until = 1e-3; for (let n = 0; n < 240 / STEP && !gone(); n++) core.stepWorld(w, STEP); if (!gone()) wrong.push(`the guest ${k} does not leave`); }
    }
  });

  inside("the owner's numbers hold: none of a kind that is set to 0, never more than the number of the others", () => {
    const w = world(7, 12, 1180), kinds = Object.keys(core.SPECIES).filter((k) => core.SPECIES[k].body !== 'ride'), n = (sp: string) => w.list.filter((c: any) => c.sp === sp).length;
    w.stock = Object.fromEntries(kinds.map((k, i) => [k, i % 2 ? 0 : n(k) + 2])); core.restock(w);
    for (let i = 0; i < 40 / STEP; i++) { core.stepWorld(w, STEP); if (i % 20 === 0) for (const k of kinds) assert.ok(n(k) <= w.stock[k], `${k}: ${n(k)} for ${w.stock[k]}`); }
  });

  inside("the animals of the owner's chats stand, sit or fly, each in its own place", () => {
    for (const cam of [0, 900, 1800, 2700, FAR]) for (const k of r.roster) for (const rests of [true, false]) {
      const w = world(7, 12, cam), S: any = core.SPECIES[k], taken: [number, number, number][] = [], kinds: string[] = (S.space === 'air' ? S.rests : S.on) ?? [lay(w).all[0]!.kind];
      for (const x of [200, 230, 260, 700, 730, 1200]) {
        const [px, py, sits, step]: [number, number, boolean, ((x: number) => [number, number])?] = core.R.berth(w, k, x, rests ? H - 40 : 400, 20, rests, 40, taken), floor = S.space === 'floor';
        if (!floor && !(sits && S.space === 'air')) continue;
        if (!step) { if (floor) wrong.push(`${k} of a chat hangs in the open at ${cam + x}`); continue; }
        for (const by of sits ? [0] : [-90, 0, 90]) { const to: [number, number] = step(px + by), X = to[0] + cam; assert.ok(lay(w).all.some((l): boolean => kinds.includes(l.kind) && X >= l.a && X <= l.b && Math.abs(l.y(w, X) - (w.dip || 0) - to[1] - 20) < 1), `${k} at ${X}, ${to[1]} stands on nothing`); }
        assert.ok(py < H, k);
      }
      for (const [i, a] of taken.entries()) for (const b of taken.slice(0, i)) assert.ok(Math.abs(a[0] - b[0]) >= 40 || Math.abs(a[1] - b[1]) >= 40, `two ${k} in one place at ${cam}`);
    }
  });

  inside('the cursor is noticed: people greet it, and who is near a quick one goes', () => {
    const w = world(7, 12, 1180), to = (c: any, v: number) => Object.assign(w.ptr, { x: c.x - w.cam + 30, y: c.y - 16, v, in: true, idle: 0 }), run = (c: any, v: number, good: string[]) => { for (let i = 0; i < 3 / STEP; i++) { to(c, v); core.stepWorld(w, STEP); if (good.includes(c.mode)) return true; } return false; };
    const all = w.list.filter((c: any) => lives(c) && !c.S.far && on(w, c)), folk = all.filter((c: any) => c.S.folk && c.mode !== 'sleep'), shy = all.filter((c: any) => !c.S.folk && !c.S.brain && c.S.mind <= 2);
    assert.ok(!folk.length || folk.some((c: any) => run(c, 60, ['wave'])), 'nobody greets it'); assert.ok(!shy.length || shy.some((c: any) => run(c, 300, ['flee'])), 'nobody is shy of it');
    Object.assign(w.ptr, { x: 700, y: 400, v: 300, in: true }); core.stepWorld(w, STEP); assert.ok(w.scare.some((s: any) => s.hand), 'those with a mind of their own can see it'); w.ptr.in = false; core.stepWorld(w, STEP); assert.ok(!w.scare.some((s: any) => s.hand));
  });

  inside('the weather, rides and big moments', () => {
    const w = world(7, 12, 1180), run = (secs: number) => { for (let i = 0; i < secs / STEP; i++) core.stepWorld(w, STEP); whole(w, d.id); };
    run(20); w.asked = 1; run(30); assert.equal(w.storm, 1, 'the storm of the Scenes tile comes here too'); w.asked = 0;
    for (const m of r.moments) { w.want = m.id; run(STEP); assert.equal(w.moment?.id, m.id, `${m.id} comes when it is asked for`); run(m.secs + 1); assert.ok(w.moment?.id !== m.id, `${m.id} ends`); }
    w.work = 1; w.lull = 0; w.moment = null; for (const k in w.due) w.due[k] = 0; run(1); assert.equal(w.moment, null, 'no big moment while the owner works');
  });

  test(`${d.name}: it makes sense`, () => { if (wrong.length) lacks.push(`${d.name}:\n  ${wrong.join('\n  ')}`); assert.deepEqual(wrong, []); });
}
after(() => { console.table(table); for (const l of lacks) console.log(l); });
test('there is a list of worlds', () => assert.ok(WORLDS.length));
test('more than one of each in the sea', () => { for (const k of Object.keys(core.SPECIES)) { const n = (core.CALLED as Record<string, string>)[k] ?? k; assert.doesNotMatch(many(n), WRONG); assert.doesNotMatch(many(k), WRONG); } assert.deepEqual(['goose', 'dog on a walk', 'musk ox', 'parent and child', 'ferryman', 'midges', 'finch', 'neighbour in a wheelchair'].map((n) => many(n)), ['geese', 'dogs on a walk', 'musk oxen', 'parents and children', 'ferrymen', 'midges', 'finches', 'neighbours in wheelchairs']); });
