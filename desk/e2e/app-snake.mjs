// Snake: BROWSER_ARGS=--disable-features=IsolateSandboxedIframes node desk/e2e/browser.mjs desk/e2e/app-snake.mjs <folder for pictures>. First the rules (part 1 of its script), then the app as the owner sees it. No engine. PART=rules, desk or phone: only that one.
import assert from 'node:assert/strict';
import { appDesk, partOne } from './apps-one.mjs';

const R = partOne('bakery.snake', ['SIDE', 'fresh', 'turn', 'step', 'shrimp']), N = R.SIDE, half = () => .5;
function rules() {
  let g = R.fresh(half); assert.equal(g.eel.length, 4); assert.ok(!g.eel.includes(g.food)); const head = g.eel[0]; assert.equal(R.step(g, half).eel[0], head + 1); assert.equal(R.step(g, half).eel.length, 4);
  assert.equal(R.turn(g, 'left'), g, 'not back on itself'); assert.equal(R.turn(g, 'right'), g); let t = R.turn(R.turn(R.turn(g, 'up'), 'left'), 'down'); assert.deepEqual(t.turns, ['up', 'left'], 'two quick turns are kept, a third is not'); t = R.step(R.step(t, half), half); assert.deepEqual([t.eel[0], t.way], [head - N - 1, 'left']);
  g = { ...g, food: head + 1 }; const ate = R.step(g, half); assert.deepEqual([ate.eel.length, ate.score, ate.eel.includes(ate.food)], [5, 1, false]); let w = g; for (let i = 0; i < N && w.state === 'ready'; i++) w = R.step({ ...w, food: 0 }, half); assert.deepEqual([w.state, w.eel[0] % N], ['wall', N - 1]);
  const at = (x, y) => y * N + x, ring = [at(5, 5), at(5, 6), at(6, 6), at(6, 5)]; assert.equal(R.step({ ...g, eel: ring, way: 'right', food: 0 }, half).state, 'ready', 'the end of the tail moves on'); assert.equal(R.step({ ...g, eel: [...ring, at(7, 5)], way: 'right', food: 0 }, half).state, 'bite');
  const all = Array.from({ length: N * N }, (_, i) => i).filter((i) => i !== 1), full = [0, ...all.filter((i) => i)]; assert.deepEqual([R.step({ ...g, eel: full, way: 'right', food: 1 }, half).state, R.shrimp([...full, 1], half)], ['full', -1]);
}

export default async (hand) => {
  const part = (p) => !process.env.PART || process.env.PART === p; if (part('rules')) { rules(); console.log('the rules are right'); }
  const { js, nap, send } = hand, app = await appDesk(hand, 'bakery.snake', { size: [460, 580] }), { has, tap, where, key, inside, kept, keep, grant, open, pic, sound, words, until, fill } = app;
  // Chance is taken out, so we know where the shrimp comes.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'if (self !== top) Math.random = () => .5' }); const score = async () => Number(await inside(`document.getElementById('score').textContent`)), go = () => inside(`document.getElementById('go').textContent`), calm = (on) => send('Emulation.setEmulatedMedia', { features: on ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [] });
  // The keys that lead the eel to the shrimp, one square a press.
  const path = (g) => { const x = g.food % N - g.eel[0] % N, y = Math.floor(g.food / N) - Math.floor(g.eel[0] / N), up = Array(Math.abs(y)).fill(y < 0 ? 'ArrowUp' : 'ArrowDown'), side = Array(Math.abs(x)).fill(x < 0 ? 'ArrowLeft' : 'ArrowRight'); return x > 0 ? [...side, ...up] : [...up, ...side]; };
  try {
    if (part('desk')) {
      await open(); await has(/Press Start, or steer/); await sound('ready'); await pic('empty'); await tap('Start'); await until(async () => await go() === 'Stop', 'it swims'); await has(/The eel swam into the rock/); assert.equal(await go(), 'New game');
      // One square a press: under Reduce motion it is so from the start, and nothing moves by itself.
      await calm(true); await grant('storage'); app.forget(); await open(); assert.equal(await inside(`document.getElementById('pace').value`), 'press'); await tap('#sea'); const steps = path(R.fresh(half)); for (const k of steps.slice(0, -1)) await key(k); const still = await inside(`document.getElementById('sea').toDataURL()`); await nap(900); assert.equal(await inside(`document.getElementById('sea').toDataURL()`), still, 'it stands still'); assert.equal(await score(), 0); await key(steps.at(-1)); await until(async () => await score() === 1, 'a shrimp'); await pic('press');
      const last = steps.at(-1), out = last === 'ArrowUp' || last === 'ArrowDown' ? 'ArrowRight' : 'ArrowDown'; for (let i = 0; i < N && !/rock/.test(await words()); i++) await key(out); await has(/Shrimps: 1\. Your best so far/); await until(async () => (await kept('best'))?.press === 1, 'the best is kept'); await open(); await has(/Best 1/); await calm(false);
      // A higher best from elsewhere is not lost.
      await keep('best', { press: 9, normal: 4 }); await open(); await fill('#pace', 'normal'); await has(/Best 4/); await fill('#pace', 'slow'); await until(async () => await kept('pace') === 'slow', 'the speed is kept');
      // It stops when the window is not in front, and Space stops it too.
      await tap('Start'); await until(async () => await go() === 'Stop', 'it swims'); await js(`(()=>{const f=document.activeElement;f?.blur();window.focus()})()`); await until(async () => await go() === 'Go on', 'it stops when you go elsewhere'); await has(/It stands still/); await sound('stopped'); await pic('stopped'); await tap('#sea'); await key('ArrowUp'); await until(async () => await go() === 'Stop', 'a key goes on'); await key(' '); assert.equal(await go(), 'Go on'); await key('Tab', { modifiers: 8 }); await key('Tab'); assert.equal(await inside('document.activeElement.id'), 'sea'); assert.equal(await inside(`getComputedStyle(document.activeElement).outlineStyle`), 'solid'); await pic('focus');
      app.letters('pixel'); await open(); await sound('pixel letters'); await pic('pixel');
    }
    if (part('phone')) {
      app.letters('plain'); await app.phone(); await grant('storage'); app.forget(); await open(); await sound('phone'); await pic('empty'); await fill('#pace', 'press'); await app.into('#keys'); const [x, y] = await where('#sea'), swipe = async (dx, dy) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (const f of [.5, 1]) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * f, y: y + dy * f }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(80); };
      const TO = { ArrowUp: [0, -30], ArrowDown: [0, 30], ArrowLeft: [-30, 0], ArrowRight: [30, 0] }; for (const k of path(R.fresh(half))) await swipe(...TO[k]); await until(async () => await score() === 1, 'a finger steers it to the shrimp'); await sound('phone, on'); await pic('play');
    }
    console.log('ok');
  } catch (e) { console.log('the page:', await words().catch(() => '')); await hand.shot('snake-failed'); throw e; } finally { app.end(); }
};
