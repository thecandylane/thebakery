import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bakerDo } from './tiles.ts';
import { stepBomb, stickBomb } from './world-view.ts';
import type { Bomb } from './world-view.ts';
import { defaults, mergeSettings } from './settings.ts';
import { SCENES, SPECIES, recipeFromText, sceneFromText } from './world/core.ts';
import { many } from './world/many.ts';
import { WORLDS } from './world/worlds/list.ts';

// a view that only records what the Baker asks of it
function host(open: Record<string, string> = {}) {
  let settings = defaults();
  const calls: string[] = [], species: Record<string, any> = { ...SPECIES };
  const view: any = {
    add: (sp: string, n = 1) => { calls.push(`add ${sp} ${n}`); return Array.from({ length: n }, () => ({})); },
    recipe: (name: string) => (species[name] ??= recipeFromText(name)),
    addScene: (words: string) => sceneFromText(words), scenes: () => [...SCENES, ...WORLDS], sea: () => true, kinds: () => Object.keys(SPECIES).map((sp) => ({ sp, name: sp, many: many(sp) })),
  };
  return { calls, get settings() { return settings; }, h: { view, settings: () => settings, set: (p: any) => { settings = mergeSettings({ ...settings, ...p }); }, open: (t: string) => open[t] ?? null } };
}

test('the Baker spawns creatures by name, plural or not, and caps the number', () => {
  const x = host();
  assert.deepEqual(bakerDo('spawn 12 fish', x.h), ['12 fish in the water.']);
  assert.deepEqual(bakerDo('add jellyfish', x.h), ['1 jelly in the water.']);
  assert.deepEqual(bakerDo('add 999 crabs', x.h), ['40 crabs in the water.']);
  assert.deepEqual(bakerDo('spawn 2 wolves', { ...x.h, view: { ...x.h.view, add: () => [1, 2], sea: () => false, kinds: () => [{ sp: 'wolf', name: 'wolf', many: many('wolf') }] } } as never), ['2 wolves here.']);
  assert.deepEqual(x.calls, ['add fish 12', 'add jelly 1', 'add crab 40']);
});

test('the name of a scene or another world shows it, and any other words make a scene of the sea', () => {
  const x = host();
  assert.deepEqual(bakerDo('background: the glow forest', x.h), ['Glow forest is on the desk.']); assert.equal(x.settings.scene, 'forest'); assert.deepEqual(x.settings.made, []);
  assert.deepEqual(bakerDo('background sunken city', x.h), ['Sunken city is on the desk.']); assert.equal(x.settings.scene, 'city');
  bakerDo('background: a volcano far away', x.h); assert.equal(x.settings.made.length, 1);
});

test('the Baker makes a creature from a name and three of it swim', () => {
  const x = host();
  const [line] = bakerDo('creature: glow worm', x.h);
  assert.match(line!, /^Made glow worm: \w+ body, mind \d, layer \d, eats .+\. Three are in the water\.$/);
  assert.deepEqual(x.calls, ['add glow worm 3']);
});

test('the Baker turns calm on, opens a window by title, and makes a scene from any other words', () => {
  const x = host({ status: 'Status' });
  assert.deepEqual(bakerDo('calm down', x.h), ['Calm is on.']);
  assert.equal(x.settings.calm, true);
  assert.deepEqual(bakerDo('open status', x.h), ['Status is open.']);
  const id = sceneFromText('atlantis').id;
  assert.match(bakerDo('background: atlantis', x.h)[0]!, /^Built "Atlantis"/);
  assert.equal(x.settings.scene, id);
  assert.deepEqual(x.settings.made, ['atlantis']);
  assert.match(bakerDo('open nothing here', x.h)[0]!, /^Built /);   // an unknown window is a scene, as in the mockup
});

test('the Baker never lets words become anything but plain text, and ignores empty ones', () => {
  const x = host();
  assert.deepEqual(bakerDo('   ', x.h), []);
  const [line] = bakerDo('<img src=x onerror=alert(1)> & "y"', x.h);
  assert.ok(!/[<>&"]{1}/.test(line!.replace(/"/g, '')), line);   // the name keeps only letters, digits, spaces, colon and dash
  assert.ok(x.settings.made.every((w) => /^[a-z0-9 :-]+$/.test(w)));
  assert.deepEqual(bakerDo('spawn 3 constructor', x.h).length, 1);   // not a species: a scene, never a prototype member
});

const bomb = (o: Partial<Bomb> = {}): Bomb => ({ x: 100, y: 100, vx: 300, vy: 0, secs: 12, st: 'fly', due: 0, left: 0, ...o });

test('a bomb flies, slows, bounces off the edges and sticks where it stops', () => {
  const b = bomb({ vx: 900 });
  let landed = 0;
  for (let i = 0; i < 600 && b.st === 'fly'; i++) { if (stepBomb(b, 0.016, 1000 + i * 16, 800, 600).landed) landed++; assert.ok(b.x >= 20 && b.x <= 780 && b.y >= 20 && b.y <= 576); }
  assert.equal(b.st, 'tick');
  assert.equal(landed, 1);
  assert.equal(b.vx + b.vy, 0);
});

test('a ticking bomb counts the wall clock, beeps each second then each half second, and goes off at zero', () => {
  const b = bomb({ st: 'tick' });
  stickBomb(b, 0);
  assert.equal(b.left, 12);
  const beeps: number[] = []; let boomed = -1;
  for (let ms = 16; ms <= 13000 && boomed < 0; ms += 16) {
    const r = stepBomb(b, 0.016, ms, 800, 600);
    if (r.beep) beeps.push(r.beep);
    if (r.boom) boomed = ms;
  }
  assert.ok(boomed >= 12000 && boomed < 12020, `went off at ${boomed}`);
  assert.deepEqual([...new Set(beeps)], [880, 1320]);
  assert.equal(beeps.filter((f) => f === 880).length, 2);     // at 11 s and 10 s left
  assert.ok(beeps.filter((f) => f === 1320).length >= 19);    // twice a second for the last ten
});

test('a long gap between frames still counts the real time', () => {
  const b = bomb({ secs: 300 });
  stickBomb(b, 0);
  assert.equal(stepBomb(b, 0.05, 299000, 800, 600).boom, false);
  assert.equal(stepBomb(b, 0.05, 300001, 800, 600).boom, true);
});
