// node --test client/unsent.check.ts: words not sent yet outlive the page, and sending them takes them away.
import assert from 'node:assert/strict';
import test from 'node:test';

const disk = new Map<string, string>(), heard: Record<string, ((e: any) => void)[]> = {};
const page: any = { full: 0, active: null, chips: false };
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { if (page.full && v.length > page.full) throw new Error('full'); disk.set(k, v); } },
  document: { addEventListener: (t: string, f: any) => (heard[t] ??= []).push(f), get activeElement() { return page.active; }, querySelectorAll: () => (page.chips ? [{}] : []) },
  addEventListener: (t: string, f: any) => (heard[t] ??= []).push(f),
});
let n = 0;
const load = (): Promise<typeof import('./unsent.ts')> => import(`./unsent.ts?${++n}`);   // the page loaded anew, on the same disk
const leave = () => heard.pagehide!.splice(0).forEach((f) => f({}));

test('a message, and the picks and words on a card, are there after the page was loaded anew', async () => {
  const a = await load();
  a.unsent('chat').set('c1', 'a long\nmessage'); a.keepAnswers('q1', 'sign', { picks: [[1], []], texts: ['', 'a paragraph'] }); leave();
  const b = await load();
  assert.equal(b.unsent('chat').get('c1'), 'a long\nmessage'); assert.equal(b.unsent('commit').get('c1'), undefined);
  assert.deepEqual(b.answersOf('q1', 'sign'), { sign: 'sign', picks: [[1], []], texts: ['', 'a paragraph'] });
  assert.equal(b.answersOf('q1', 'another question'), null, 'the same id for another question brings nothing back');
  b.dropAnswers('q1'); b.unsent('chat').delete('c1'); leave();
  const c = await load();
  assert.equal(c.answersOf('q1', 'sign'), null); assert.equal(c.unsent('chat').get('c1'), undefined);
});

test('two windows keep each other\'s words; what was emptied is gone; old words and a full disk are no trouble', async () => {
  const a = await load(), b = await load();
  a.unsent('chat').set('one', 'from a'); a.flush(); b.unsent('chat').set('two', 'from b'); b.flush();
  assert.deepEqual(Object.keys(JSON.parse(disk.get('bakery.unsent.v1')!)).sort(), ['chat:one', 'chat:two']);
  a.unsent('chat').set('one', '  '); a.flush();
  const all = JSON.parse(disk.get('bakery.unsent.v1')!); assert.deepEqual(Object.keys(all), ['chat:two']);
  all['chat:two'].at -= 31 * 86400_000; disk.set('bakery.unsent.v1', JSON.stringify(all));
  assert.equal((await load()).unsent('chat').get('two'), undefined);
  const c = await load(); page.full = 200; c.unsent('chat').set('old', 'x'.repeat(100)); c.flush(); await new Promise((r) => setTimeout(r, 3));
  c.unsent('chat').set('new', 'y'.repeat(100)); c.flush(); page.full = 0;
  assert.deepEqual(Object.keys(JSON.parse(disk.get('bakery.unsent.v1')!)), ['chat:new'], 'the newest stay');
  disk.set('bakery.unsent.v1', 'not json'); assert.equal((await load()).unsent('chat').get('new'), undefined);
});

test('the page waits while the owner writes, on a card too, and no longer than that', async (t) => {
  heard.input = []; const { typing } = await load(), now = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now });
  assert.equal(typing(), false);
  heard.input.forEach((f) => f({})); assert.equal(typing(), true, 'typed a moment ago');
  t.mock.timers.tick(61_000); assert.equal(typing(), false);
  page.active = { matches: () => true, value: 'half an answer' }; assert.equal(typing(), true, 'the cursor stands in it');
  page.active = null; page.chips = true; assert.equal(typing(), true, 'a file on a message is not kept'); page.chips = false;
});
