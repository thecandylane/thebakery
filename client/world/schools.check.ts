import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, NEAR, ROSTER, START, SWIM, TAKEN, createSchools, drawnBy, dye, looks, plan, projectsOf } from './schools.ts';
import type { Project } from './schools.ts';
import { PAL, SPR, makeWorld, mild, rng, SPECIES, stepWorld, makeScene, SCENES, populate, GUESTS } from './core.ts';

// Made-up projects: as many as asked for, with the chats spread over them
const NAMES = ['atlas', 'bakery', 'cedar', 'delta', 'ember', 'fjord', 'garnet', 'harbor', 'indigo', 'juniper', 'kestrel', 'lantern', 'meadow', 'north', 'opal', 'pepper', 'quartz', 'relay', 'saffron', 'tundra', 'umber', 'velvet', 'willow', 'yonder', 'zephyr'];
function makeProjects(projects: number, chats: number, seed = 7): Project[] {
  const r = rng(seed), out: Project[] = Array.from({ length: projects }, (_, i) => { const name = NAMES[i % NAMES.length]! + (i < NAMES.length ? '' : ` ${1 + Math.floor(i / NAMES.length)}`); return { id: name, name, chats: [] }; });
  for (let i = 0; i < chats; i++) {
    const p = out[i < projects ? i : Math.floor(r() * projects)]!, leads = p.chats.filter((c) => !c.lead && c.doing === 'working');
    const lead = i >= projects && leads.length && r() < 0.3 ? leads[Math.floor(r() * leads.length)] : undefined;
    p.chats.push({ id: `c${i}`, title: `${lead ? 'helper' : 'chat'} ${p.chats.length + 1}`, doing: lead ? 'working' : i % 7 === 4 ? 'needs' : i % 3 === 2 ? 'done' : 'working', lead });
  }
  return out;
}

const of = (n: number, chats: number) => { const ps = makeProjects(n, chats); return { ps, look: looks(ps.map((p) => p.name)) }; };

test('an animal is for good: another project never changes it, and none is shared while there are enough', () => {
  const names = makeProjects(25, 25).map((p) => p.name), a = looks(names);
  assert.equal(new Set(names.map((n) => a[n]!.art)).size, 25);
  const b = looks(['zulu', ...names.slice(5), 'aaa'], a); for (const n of names) assert.deepEqual(b[n], a[n]);
  assert.equal(Object.keys(looks(Array.from({ length: 60 }, (_, i) => `p${i}`))).length, 60, 'more projects than animals still get one');
  assert.deepEqual(looks(['x'], { x: { art: 'no such', col: 'red' } }), looks(['x']), 'what was kept badly is given anew');
  for (const art of ROSTER) { assert.ok(SPR[art] && PAL[art], art); for (const c of COLORS) for (const v of Object.values(dye(art, c))) assert.match(v, /^#[0-9a-f]{6}$/i, art); assert.ok(Object.values(dye(art, '#123456')).includes('#123456'), `${art} wears the colour`); }
});

test('the mix: who waits is always shown at the glass, one alone is bigger than one of a school, and it never gets crowded', () => {
  for (const [W, H] of [[1440, 900], [1920, 1080], [390, 844]] as const) for (const [n, chats] of [[1, 1], [3, 60], [8, 60], [25, 60], [50, 200]] as const) {
    const { ps, look } = of(n, chats), p = plan(ps, look, W, H, 96), at = `${n} projects, ${chats} chats at ${W}`;
    const glass = p.list.filter((s) => s.plane === 'glass'); assert.equal(glass.length, ps.flatMap((q) => q.chats).filter((c) => !c.lead && c.doing === 'needs').length, at);
    const swim = p.list.filter((s) => (s.plane === 'near' || s.plane === 'far') && !s.chat.lead), busy = ps.filter((q) => q.chats.some((c) => !c.lead && c.doing === 'working'));
    assert.ok(swim.length <= Math.max(SWIM, busy.length * 2), `${at}: ${swim.length} swim`); assert.ok(new Set(p.list.filter((s) => s.plane === 'near').map((s) => s.p)).size <= NEAR, at);
    assert.equal(new Set(swim.map((s) => s.p)).size, busy.length, `${at}: every busy project is seen`);
    assert.equal(swim.length + p.more.reduce((a, m) => a + m.n, 0), ps.flatMap((q) => q.chats).filter((c) => !c.lead && c.doing === 'working').length, `${at}: what is not shown is counted`);
    for (const s of p.list) { assert.ok(s.x > -40 && s.x < W + 40 && s.y > 60 && s.y < H, `${at}: ${s.plane} at ${s.x}, ${s.y}`); assert.ok(Number.isInteger(s.g) && s.g >= 1 && s.g <= 6); }
  }
  const { ps, look } = of(8, 60), p = plan(ps, look, 1440, 900, 96), swims = (i: number) => p.list.filter((s) => s.p === i && s.plane === 'near' && !s.chat.lead);
  const one = ps.map((_, i) => swims(i)).find((s) => s.length === 1)!, many = ps.map((_, i) => swims(i)).find((s) => s.length > 2)!;
  assert.ok(one[0]!.g > many[0]!.g);
});

const thread = (id: string, project: string, status: string, lead?: string) => ({ id, title: `chat ${id}`, project, status, ...(lead ? { lead } : {}) }) as never;
test('the real chats: who waits is never hidden behind another, a helper stays with its chat, and a project without a chat has no animal', () => {
  const ps = projectsOf({ projects: [{ id: 'b', color: 'red', x: 0, title: 'Beta' }, { id: 'a', color: 'red', x: 0 }, { id: 'empty', color: 'red', x: 0 }], threads: [
    thread('1', 'a', 'working'), thread('2', 'a', 'working', '1'), thread('3', 'a', 'needs', '1'), thread('4', 'a', 'idle'), thread('5', 'a', 'working', '4'), thread('6', 'a', 'working', '2'), thread('7', 'b', 'done'), thread('8', 'b', 'idle', '7'), thread('9', 'b', 'working', 'gone'), thread('x', 'a', 'working', 'x')] });
  assert.deepEqual(ps.map((p) => [p.id, p.name]), [['a', 'a'], ['b', 'Beta']]);
  assert.deepEqual(ps[0]!.chats.map((c) => [c.id, c.doing, c.lead?.id]), [['1', 'working', undefined], ['2', 'working', '1'], ['3', 'needs', undefined], ['4', 'done', undefined], ['5', 'working', undefined], ['6', 'working', undefined], ['x', 'working', undefined]]);
  assert.deepEqual(ps[1]!.chats.map((c) => [c.id, c.doing, c.lead?.id]), [['7', 'done', undefined], ['8', 'done', '7'], ['9', 'working', undefined]]);
});

test('a press on an animal opens its chat, beside the sidebar too, and one on the bare sea is not taken', () => {
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? (s: string) => ({ width: s.length * 7 }) : () => {}), set: () => true });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } });
  const went: string[][] = [], state = { projects: [{ id: 'a', color: 'red', x: 0 }], threads: [thread('w', 'a', 'needs')] }; let left = 280;
  const l = createSchools({ state: () => state as never, nav: (k, id) => went.push([k, id]), left: () => left }), w = { W: 1440, H: 900, top: 96, scene: SCENES[0], ptr: { in: false }, over: false };
  l.draw(ctx as never, w, 0, 0.016);
  const at = plan(projectsOf(state as never), looks(['a']), 1160, 900, 96).list[0]!; assert.equal(at.plane, 'glass');
  l.hit({ x: at.x + 280, y: at.y })!(); assert.deepEqual(went, [['thread', 'w']]); assert.equal(l.hit({ x: 300, y: 130 }), null);
  assert.equal(l.hit({ x: 280 + 580, y: 895 }), null, 'the floor opens nothing');
  state.threads = []; l.look(); l.draw(ctx as never, w, 1, 0.016); assert.equal(l.hit({ x: at.x + 280, y: at.y }), null, 'the chat is gone, and its animal'); left = 0;
});

test('a tame sea takes in nobody that could be taken for a project, and a wild one does again', () => {
  const w: any = Object.assign(makeWorld(5), { W: 1440, H: 900, top: 96, scene: makeScene(SCENES[0]) }); populate(w); assert.ok(w.list.some((c: any) => c.until) && GUESTS > 0);
  w.tame = true; w.list = w.list.filter((c: any) => mild(c.sp)); w.groups = [];
  for (let i = 0; i < 1200; i++) stepWorld(w, 0.05); assert.deepEqual(w.list.filter((c: any) => !mild(c.sp)), []); assert.ok(Object.keys(SPECIES).some((sp) => !mild(sp)));
  w.tame = false; for (let i = 0; i < 200; i++) stepWorld(w, 0.05); assert.ok(w.list.some((c: any) => !mild(c.sp)));
});

test('a name shows only where the pointer is on an animal, or where a chat waits for the owner; the floor has none, wide or narrow', () => {
  const said: string[] = [], bars: number[] = [], ctx = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? (s: string) => ({ width: s.length * 7 }) : k === 'fillText' ? (s: string) => said.push(s) : k === 'fillRect' ? (_x: number, y: number) => bars.push(y) : () => {}), set: () => true });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) } });
  const state = { projects: ['a', 'b', 'c'].map((id) => ({ id, color: 'red', x: 0 })), threads: [thread('1', 'a', 'done'), thread('2', 'b', 'working'), thread('3', 'c', 'idle')] as never[] };
  for (const [W, H] of [[1440, 900], [390, 800], [2560, 1300]] as const) {
    const l = createSchools({ state: () => state as never, nav: () => {}, left: () => 0 }), w = { W, H, top: 96, scene: SCENES[0], ptr: { in: false, x: 0, y: 0 }, over: false }, ps = projectsOf(state as never), rest = plan(ps, looks(['a', 'b', 'c']), W, H, 96).list.find((s) => s.chat.id === '1')!;
    said.length = bars.length = 0; l.draw(ctx as never, w, 0, 0.016); assert.deepEqual([said, bars], [[], []], `${W}: no name and no bar`);
    Object.assign(w.ptr, { in: true, x: rest.x, y: rest.y }); l.draw(ctx as never, w, 0, 0.016); assert.deepEqual(said, ['a · chat 1 · done']); assert.equal(bars.length, 1, 'only the dark behind the name');
  }
  state.threads.push(thread('4', 'b', 'needs')); const l = createSchools({ state: () => state as never, nav: () => {}, left: () => 0 });
  said.length = 0; l.draw(ctx as never, { W: 1440, H: 900, top: 96, scene: SCENES[0], ptr: { in: false }, over: false }, 0, 0.016); assert.ok(said.includes('b') && !said.includes('a') && !said.includes('c'), said.join());
});

test('the cursor: a calm one draws a chat\'s animal near, a quick one makes it start back by less than its width, and one over a window, far away or at work does nothing', () => {
  for (const d of [20, 60, 100, 180, 250]) { const [x] = drawnBy(d, 0, 0, true); assert.ok(x > 0 && x < d, `${d}: nearer, never past it: ${x}`); const [y] = drawnBy(0.6 * d, 0, 0, true); assert.ok(0.6 * d - y < d - x || d > 160, 'who goes to it gets there'); }
  assert.deepEqual(drawnBy(TAKEN + 1, 0, 0, true), [0, 0]); assert.ok(drawnBy(40, 0, 1, true)[0] < 0 && drawnBy(40, 0, 1, true)[0] >= -START);
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 7 }) : () => {}), set: () => true });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } });
  const state = { projects: [{ id: 'a', color: 'red', x: 0 }], threads: [thread('w', 'a', 'working')] }, home = plan(projectsOf(state as never), looks(['a']), 1440, 900, 96).list[0]!;
  const where = (more: object) => { // after 2 s, in px from its place without a cursor
    const l = createSchools({ state: () => state as never, nav: () => {}, left: () => 0 }), w = { W: 1440, H: 900, top: 96, scene: SCENES[0], work: 0, over: false, calm: false, ptr: { in: true, x: home.x + 150, y: home.y + 60, v: 50, idle: 0.1 }, ...more };
    for (let i = 0; i < 120; i++) l.draw(ctx as never, w, 0, 1 / 60);
    let at = 0, n = 0; for (let x = 0; x < 1440; x += 2) if (l.hit({ x, y: home.y }) || l.hit({ x, y: home.y + 30 })) { at += x; n++; } return at / n - home.x;
  };
  const alone = where({ ptr: { in: false, x: 0, y: 0, v: 0, idle: 9 } });
  assert.ok(where({}) > alone + 30, 'it comes'); for (const off of [{ over: true }, { calm: true }, { work: 1 }]) assert.ok(Math.abs(where(off) - alone) < 1, JSON.stringify(off));
});
