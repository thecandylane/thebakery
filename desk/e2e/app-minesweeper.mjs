// Minesweeper: BROWSER_ARGS=--disable-features=IsolateSandboxedIframes node desk/e2e/browser.mjs desk/e2e/app-minesweeper.mjs <folder for pictures>. First the rules (part 1 of its script), then the app as the owner sees it. No engine. PART=rules, desk or phone: only that one.
import assert from 'node:assert/strict';
import { appDesk, partOne } from './apps-one.mjs';

const R = partOne('bakery.minesweeper', ['SIZES', 'fresh', 'around', 'open', 'flag', 'openRound', 'count', 'packed', 'unpacked', 'clock']);
// A field with its mines where we want them: one mine in the corner of a small field, or more.
const laid = (w, h, mines) => { const g = R.fresh(w, h, mines.length); for (const i of mines) g.mine[i] = 1; R.count(g); g.state = 'play'; return g; };
function rules() {
  let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const { w, h, n } of Object.values(R.SIZES)) for (let k = 0; k < 60; k++) { const g = R.fresh(w, h, n), first = Math.floor(rnd() * w * h); R.open(g, first, rnd); assert.equal(g.mine.reduce((a, b) => a + b), n); assert.ok([first, ...R.around(g, first)].every((i) => !g.mine[i]), 'the first and those round it are clear'); assert.equal(g.near[first], 0); assert.ok(R.around(g, first).every((i) => g.open[i])); assert.ok(g.open.every((o, i) => !o || !g.mine[i])); }
  let g = laid(9, 9, [0]); R.open(g, 80, rnd); assert.deepEqual([g.state, g.open.filter(Boolean).length], ['won', 80], 'all clear ones are open: won'); assert.deepEqual(g.flag, g.mine, 'and every mine has its flag');
  g = laid(9, 9, [0, 2]); R.flag(g, 1); R.open(g, 1, rnd); assert.equal(g.open[1], 0, 'a flag is not opened'); R.flag(g, 1); R.open(g, 0, rnd); assert.deepEqual([g.state, g.hit], ['lost', 0]); R.open(g, 80, rnd); assert.equal(g.open[80], 0, 'nothing goes on after it');
  // Round a number: only with as many flags as it says; a wrong flag costs the game.
  g = laid(9, 9, [0, 40]); R.open(g, 1, rnd); R.openRound(g, 1, rnd); assert.equal(g.open[2], 0); R.flag(g, 0); R.openRound(g, 1, rnd); assert.equal(g.open[2], 1); assert.equal(g.state, 'won'); g = laid(9, 9, [0, 40]); R.open(g, 1, rnd); R.flag(g, 2); R.openRound(g, 1, rnd); assert.deepEqual([g.state, g.hit], ['lost', 0]);
  const back = R.unpacked(JSON.parse(JSON.stringify(R.packed(g, 'small', 5)))); assert.deepEqual([back.open, back.flag, back.near, back.state], [g.open, g.flag, g.near, 'lost']); for (const bad of [null, {}, { size: 'small', w: 9, h: 9, mine: '01' }, { size: 'x' }]) assert.equal(R.unpacked(bad), null); assert.deepEqual([R.clock(0), R.clock(61999), R.clock(3600000)], ['0:00', '1:01', '60:00']);
}

export default async (hand) => {
  const part = (p) => !process.env.PART || process.env.PART === p; if (part('rules')) { rules(); console.log('the rules are right'); }
  const { nap, send } = hand, app = await appDesk(hand, 'bakery.minesweeper', { size: [420, 520] }), { has, tap, where, mouse, fill, key, inside, kept, keep, grant, open, pic, sound, words, until } = app;
  const label = (i) => inside(`document.querySelectorAll('#field button')[${i}].ariaLabel`), sq = (i) => `#field button:nth-child(${i + 1})`, left = () => inside(`document.getElementById('left').textContent`), time = () => inside(`document.getElementById('time').textContent`);
  const game = (g, ms = 0) => keep('game', R.packed(g, g.w === 9 ? 'small' : 'medium', ms));
  try {
    if (part('desk')) {
      await open(); await has(/The first is always clear/); await sound('empty'); await tap(sq(40)); await until(async () => /clear/.test(await label(40)), 'it opens'); await has(/not kept\. Switch on its data in Mods/); await grant('storage'); app.forget(); await open(); await pic('empty');
      // The hand: open, flag with the other button, open round a number, win, and the best time stays.
      await game(laid(9, 9, [0, 2, 40]), 61000); await open(); assert.match(await time(), /^1:0[1-9]$/); await tap(sq(1)); assert.match(await label(1), /: 2$/); await mouse(...await where(sq(0)), { button: 'right' }); await until(async () => /a flag/.test(await label(0)), 'a flag'); assert.equal(await left(), '2'); await tap(sq(0)); assert.match(await label(0), /a flag/, 'a flag is not opened by a press');
      await tap('Flag'); await tap(sq(2)); await until(async () => await left() === '1', 'the Flag button'); await tap('Flag'); await tap(sq(1)); await until(async () => /clear|: \d/.test(await label(10)), 'round a number'); await pic('play');
      const was = await time(); await open(); assert.equal(await left(), '1', 'it goes on after a close'); assert.ok(await time() >= was); for (let i = 80; i >= 0; i--) if (i !== 40 && /closed/.test(await label(i))) await tap(sq(i)); await has(/Clear in .*Your best time/); const best = (await kept('best')).small; assert.ok(best > 61000 && best < 200000, String(best)); assert.equal(await left(), '0'); await sound('won'); await pic('won');
      await game(laid(9, 9, [0]), 300000); await open(); await tap(sq(80)); await has(/Clear in 5:0/); assert.ok(!/best time/.test(await words())); assert.equal((await kept('best')).small, best, 'a slower one is not the best');
      await game(laid(9, 9, [0, 3])); await open(); await tap(sq(0)); await has(/That was a mine/); assert.match(await label(3), /a mine/); await sound('lost'); await pic('lost');
      // Keys alone. Another size.
      await game(laid(9, 9, [0, 40])); await open(); await tap(sq(1)); await key('ArrowLeft'); await key('f'); await until(async () => /a flag/.test(await label(0)), 'F sets a flag'); assert.equal(await inside(`getComputedStyle(document.activeElement).outlineStyle`), 'solid'); await key('ArrowRight'); await key('Enter'); await until(async () => /clear|: \d/.test(await label(11)), 'Enter on a number opens round it');
      for (const [k, n] of [['medium', 256], ['large', 480]]) { await fill('#size', k); await until(async () => await inside(`document.querySelectorAll('#field button').length`) === n, k); await tap(sq(100)); await until(async () => /clear/.test(await label(100)), 'open'); await sound(k); await pic(k); } await tap('New game'); assert.equal(await left(), '99');
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await open(); await tap(sq(100)); await until(async () => /clear/.test(await label(100)), 'it plays under Reduce motion'); await send('Emulation.setEmulatedMedia', { features: [] });
      app.silent(true); await tap('New game'); await has(/Not kept/); app.silent(false); app.letters('pixel'); await open(); await sound('pixel letters'); await pic('pixel');
    }
    if (part('phone')) {
      app.letters('plain'); await app.phone(); await grant('storage'); app.forget(); await game(laid(9, 9, [0, 40])); await open(); await sound('phone');
      const touch = async (i, ms) => { const [x, y] = await where(sq(i)); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await nap(ms); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(300); };
      await touch(1, 40); await until(async () => /: 1$/.test(await label(1)), 'a touch opens'); await touch(0, 700); assert.match(await label(0), /a flag/, 'a long press sets a flag, once'); await touch(1, 40); await until(async () => /clear|: \d/.test(await label(11)), 'and round the number'); await pic('play'); await fill('#size', 'large'); await until(async () => await inside(`document.querySelectorAll('#field button').length`) === 480, 'large'); await sound('phone, large'); await pic('large');
    }
    console.log('ok');
  } catch (e) { console.log('the page:', await words().catch(() => '')); await hand.shot('minesweeper-failed'); throw e; } finally { app.end(); }
};
