// The Focus timer: BROWSER_ARGS=--disable-features=IsolateSandboxedIframes node desk/e2e/browser.mjs desk/e2e/app-focus.mjs <folder for pictures>. First the timer as plain data (part 1 of its script), then the app as the owner sees it. No engine. PART=timer, desk or phone: only that one.
import assert from 'node:assert/strict';
import { appDesk, partOne } from './apps-one.mjs';

const MIN = 60000;
function timer() {
  const { fresh, settle, start, pause, skip, retask, reset, leftOf, between, minutes, clock } = partOne('bakery.focus', ['fresh', 'settle', 'start', 'pause', 'skip', 'retask', 'reset', 'leftOf', 'between', 'minutes', 'clock']), T = 1_800_000_000_000, all = (s, now) => between(s, 0, 9e15, now);
  // A round that ended while nobody looked: it ended when it ended, whenever that is seen, and once.
  let s = start({ ...fresh(), task: 'Dough' }, T); assert.equal(s.end, T + 25 * MIN); assert.equal(settle(s, T + 24 * MIN), s); assert.equal(leftOf(s, T + 10 * MIN), 15 * MIN); const late = settle(s, T + 600 * MIN);
  assert.deepEqual([late.kind, late.round, late.end, late.left, late.over, late.log], ['rest', 1, null, 5 * MIN, { kind: 'work', at: T + 25 * MIN }, [[T, T + 25 * MIN, 'Dough', true]]]); assert.equal(settle(late, T + 700 * MIN), late); assert.deepEqual(settle(s, T + 25 * MIN), late, 'seen at once or hours later, it is the same');
  assert.deepEqual([all(late, T + 900 * MIN).all, all(late, 0).rounds], [25 * MIN, 1], 'the hours after it are no work');
  // Paused and gone on: the pause does not count, and nothing is lost.
  s = pause(s, T + 10 * MIN); assert.deepEqual([s.end, s.left, all(s, T + 60 * MIN).all], [null, 15 * MIN, 10 * MIN]); s = start(s, T + 60 * MIN); assert.equal(s.end, T + 75 * MIN); s = settle(s, T + 80 * MIN); assert.deepEqual([all(s, 0).all, all(s, 0).rounds], [25 * MIN, 1]);
  assert.equal(start(late, T + 1).end, T + 1 + 5 * MIN); assert.equal(pause(start(fresh(), T), T + 26 * MIN).kind, 'rest', 'a pause that comes too late finds the round done');
  // Four rounds, then the long break, then from the start.
  s = fresh(); let now = T; const kinds = []; for (let i = 0; i < 9; i++) { kinds.push(s.kind); s = start(s, now); now = s.end; s = settle(s, now); } assert.equal(kinds.join(' '), 'work rest work rest work rest work long work'); assert.equal(s.round, 1); assert.equal(all(s, now).all, 125 * MIN);
  s = skip(start(fresh(), T), T + 3 * MIN); assert.deepEqual([s.kind, s.round, all(s, T).all, all(s, T).rounds], ['rest', 0, 3 * MIN, 0]); assert.equal(skip(s, T).kind, 'work');
  // Another task in the middle; a round over midnight belongs to both days; a clock that was turned back.
  s = settle(retask(start({ ...fresh(), task: 'A' }, T), T + 5 * MIN, 'B'), T + 99 * MIN); assert.deepEqual(all(s, 0).tasks, [['B', 20 * MIN], ['A', 5 * MIN]]); assert.equal(all(s, 0).rounds, 1);
  s = settle(start(fresh(), T), T + 25 * MIN); assert.deepEqual([between(s, T - 1440 * MIN, T + 10 * MIN, now).all, between(s, T + 10 * MIN, T + 1450 * MIN, now).all, between(s, T - 1440 * MIN, T + 10 * MIN, now).rounds, between(s, T + 10 * MIN, T + 1450 * MIN, now).rounds], [10 * MIN, 15 * MIN, 0, 1]);
  s = start(fresh(), T); assert.equal(leftOf(s, T - 90 * MIN), 25 * MIN); assert.equal(pause(s, T - 90 * MIN).left, 25 * MIN); assert.equal(all(pause(s, T - 90 * MIN), T).all, 0);
  assert.equal(reset(fresh(), { work: 50 }).left, 50 * MIN); assert.equal(reset(pause(start(fresh(), T), T + MIN), { work: 50 }).left, 24 * MIN, 'a round that has begun keeps its length'); assert.deepEqual([minutes(59.9 * MIN), minutes(125 * MIN), clock(25 * MIN), clock(1), clock(0), clock(90 * MIN)], ['59 min', '2 h 5 min', '25:00', '00:01', '00:00', '90:00']);
}

export default async (hand) => {
  const part = (p) => !process.env.PART || process.env.PART === p; if (part('timer')) { timer(); console.log('the timer is right'); }
  const { js, nap, send } = hand, app = await appDesk(hand, 'bakery.focus', { size: [380, 480] }), { has, tap, fill, key, inside, kept, keep, grant, open, close, pic, sound, words, until } = app, TILE = 'Focus';
  const at = () => inside(`document.getElementById('time').textContent`), secs = async () => { const [m, s] = (await at()).split(':').map(Number); return m * 60 + s; };
  // Counts the tones the page makes. The page's own AudioContext is wrapped before its script runs.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const A=window.AudioContext;if(!A)return;window.AudioContext=class extends A{constructor(){super();document.documentElement.dataset.audio='1'}createOscillator(){document.documentElement.dataset.tones=String(Number(document.documentElement.dataset.tones||0)+1);return super.createOscillator()}}})()` }); const tones = async () => Number(await inside(`document.documentElement.dataset.tones ?? '0'`));
  try {
    if (part('desk')) {
      // With no right it works until it is closed, and says so.
      await open(); await has(/Switch on its data in Mods/); assert.equal(await at(), '25:00'); await tap('Start'); await until(async () => await secs() < 1500, 'it runs'); await tap('Pause'); await has(/Work, paused/); await tap('Go on');
      await grant('storage'); await grant('widgets'); await inside(`(window.dispatchEvent(new Event('focus')), 1)`); await until(async () => !/Switch on/.test(await words()) && (await kept('timer'))?.end, 'the right is given: what runs is kept'); app.forget(); await open(); assert.ok(!/Switch on/.test(await words())); await has(/Nothing yet\. Press Start/); await has(/Ready/, TILE); await sound('empty'); await sound('the tile', TILE); await pic('empty'); await pic('tile-empty', app.T);
      // It runs; the window is closed and the desk is gone for six seconds; it goes on as if nobody had left.
      await fill('#task', 'Sourdough'); await tap('Start'); const end = (await kept('timer')).end; await until(async () => await secs() < 1499, 'it runs'); await close(); await nap(6000); await open(); const left = await secs(), real = (end - Date.now()) / 1000; assert.ok(Math.abs(left - real) < 1.5 && left < 1493, `${left} is shown, ${real} is right`); assert.equal((await kept('timer')).end, end); await has(/25 min/, TILE); await has(/Sourdough/, TILE); await pic('runs'); await pic('tile', app.T);
      // The tile and the window are one timer.
      await tap('Pause', TILE); await has(/Work, paused/); assert.equal((await kept('timer')).log.length, 1); const stands = await at(); await nap(1300); assert.equal(await at(), stands); await tap('Go on'); await until(async () => /Pause/.test(await words(TILE)), 'the tile hears it');
      // A round that ended while it was closed: done once, at its own time, and the break waits.
      const now = Date.now(), s = await kept('timer'), from = Math.max(now - 40 * MIN, new Date(now).setHours(0, 0, 1, 0)), over = Math.max(now - 15 * MIN, from + 1000); await close(); await keep('timer', { ...s, from, end: over, left: 25 * MIN, log: [] }); await open(); await has(/Start break/); await has(new RegExp(`Work ended at ${new Date(over).toTimeString().slice(0, 5)}`)); assert.equal(await at(), '05:00'); await nap(2500); const after = await kept('timer'); assert.equal(after.log.length, 1, 'the window and the tile both saw it, and it counts once'); assert.deepEqual([after.round, after.log[0][1]], [1, over]); await has(/, 1 round/); assert.equal(await tones(), 0); await has(/Time for a break/, TILE); await pic('break');
      await sound('a break'); await tap('Start break'); await has(/Pause/); await tap('Skip break'); assert.equal(await at(), '25:00');
      // No sound unless it is switched on: a round ends before our eyes, first without, then with.
      const soon = async () => { const t = await kept('timer'); await close(); await keep('timer', { ...t, kind: 'work', from: Date.now() - MIN, end: Date.now() + 6500, over: null }); await open(); await tap('#kind').catch(() => {}); };
      await soon(); await tap('#task'); await has(/Start break/); await nap(600); assert.deepEqual([await tones(), await inside(`document.documentElement.dataset.audio ?? 'none'`)], [0, 'none'], 'no sound was made, and none was made ready');
      await tap('summary'); await tap('#sound'); await until(async () => await tones() === 3, 'you hear what it is'); assert.equal((await kept('timer')).set.sound, true); { const t = await kept('timer'); await keep('timer', { ...t, kind: 'work', end: null, from: null, left: 2500 }); } await open(); await tap('Go on'); await has(/Start break/); await until(async () => await tones() === 3, 'three tones at the end');
      // Settings: whole minutes alone; and keys alone are enough.
      await tap('summary'); await tap('Skip break'); await fill('#work', '50'); await until(async () => await at() === '50:00', 'another length'); await fill('#work', '0'); assert.equal((await kept('timer')).set.work, 50); assert.equal(await inside(`document.getElementById('work').value`), '50'); await fill('#work', '2.5'); assert.equal((await kept('timer')).set.work, 50); for (const n of [6, 4]) { await fill('#rounds', String(n)); await until(async () => (await kept('timer')).set.rounds === n && await inside(`document.getElementById('dots').children.length`) === n, 'another number of rounds'); } await sound('settings'); await pic('settings');
      await inside(`(document.getElementById('task').focus(), 1)`); await key('Tab', { modifiers: 8 }); await key('Tab', { modifiers: 8 }); assert.equal(await inside('document.activeElement.id'), 'go'); assert.equal(await inside(`getComputedStyle(document.activeElement).outlineStyle`), 'solid'); await pic('focus'); await key('Enter'); await until(async () => (await kept('timer')).end, 'Enter starts it');
      app.silent(true); await tap('Pause'); await has(/Not kept: the desk does not answer/); app.silent(false); await inside(`(window.dispatchEvent(new Event('focus')), 1)`); await until(async () => (await kept('timer')).end === null, 'and it is kept when the desk is back');
      app.letters('pixel'); await open(); await sound('pixel letters'); await pic('pixel');
    }
    if (part('phone')) {
      await app.phone(); await grant('storage'); app.forget(); await open(); await sound('phone, empty'); await pic('empty'); await fill('#task', 'Sourdough'); await tap('Start'); await sound('phone, it runs');
      const t = await kept('timer'), now = Date.now(), log = [[now - 130 * MIN, now - 105 * MIN, 'Order the flour', true], [now - 100 * MIN, now - 75 * MIN, 'A task with a very long name that has to go over more than one line on a phone', true]].filter((l) => l[0] > new Date().setHours(0, 0, 0, 0)); await keep('timer', { ...t, round: 2, log, from: now - 7 * MIN, end: now + 18 * MIN }); await open(); await tap('summary'); await sound('phone, a day'); await pic('runs');
    }
    console.log('ok');
  } catch (e) { console.log('the page:', await words().catch(() => '')); await hand.shot('focus-failed'); throw e; } finally { app.end(); }
};
