// The Flashcards app as the owner sees it: see example-apps.mjs for how to run it. The scheduling is held against the numbers in the tests of py-fsrs (tests/test_basic.py).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stage } from './example-apps.mjs';

const page = readFileSync(new URL('../../apps/bakery.flashcards/index.html', import.meta.url), 'utf8'), part = (a, b) => page.slice(page.indexOf(a), page.indexOf(b));
const { rate, fromText, toText } = new Function(`${part('// ---- FSRS', '// ---- what is due')}${part('// ---- cards as text', '// ---- what is kept')}; return { rate, fromText, toText };`)(), DAY = 86_400_000;
{
  let c = {}, now = new Date(2022, 10, 29, 12, 30).getTime(); const waits = []; for (const r of [3, 3, 3, 3, 3, 3, 1, 1, 3, 3, 3, 3, 3]) { c = rate(c, r, now); waits.push(Math.floor((c.due - now) / DAY)); now = c.due; }
  assert.deepEqual(waits, [0, 2, 11, 46, 163, 498, 0, 0, 2, 4, 7, 12, 21]);
  c = {}; now = new Date(2022, 10, 29, 12, 30).getTime(); [1, 3, 3, 3, 3, 3].forEach((r, i) => { now += [0, 0, 1, 3, 8, 21][i] * DAY; c = rate(c, r, now); }); assert.ok(Math.abs(c.stability - 53.62691) < 1e-4 && Math.abs(c.difficulty - 6.3574867) < 1e-4, JSON.stringify(c));
  c = {}; for (let i = 0; i < 10; i++) c = rate(c, 4, now); assert.equal(c.difficulty, 1);
  const min = (c, r) => (rate(c, r, now).due - now) / 60_000; assert.deepEqual([1, 2, 3].map((r) => min({}, r)), [1, 5.5, 10]); assert.equal(min({}, 4), 8 * 1440); const old = { last: now - 9 * DAY, stability: 9, difficulty: 5, step: null }, d = [1, 2, 3, 4].map((r) => min(old, r)); assert.ok(d[0] === 10 && d[1] < d[2] && d[2] < d[3], `${d}`); assert.equal(min(rate(old, 1, now), 2), 15);
  assert.deepEqual(fromText('front,back\r\n"a, ""b""","two\nlines"\r\n\nx,y,z\nalone'), [['a, "b"', 'two\nlines'], ['x', 'y', 'z'], ['alone']]); assert.deepEqual(fromText('a;b\nd;e, f'), [['a', 'b'], ['d', 'e, f']]); assert.deepEqual(fromText('a\tb, c'), [['a', 'b, c']]); const odd = [{ front: 'a,"b"\n;', back: '\tc' }, { front: 'é', back: '=1' }]; assert.deepEqual(fromText(toText(odd)), odd.map((x) => [x.front, x.back.trim()])); console.log('the scheduling and the text are right');
}
export default async (browser) => {
  const ID = 'bakery.flashcards', s = await stage(browser, ID, { w: 540, h: 520, tile: { id: 'tile', w: 220, h: 160 } }), store = (op, key, value) => s.book.call(ID, 'bakery.store', { op, key, value }, { kind: 'owner' }), deck = async () => (await store('get', 'decks'))[0].id, cards = async () => store('get', `cards.${await deck()}`);
  const words = async (label, text) => { await s.press(`document.querySelector('[aria-label="${label}"]')`); await s.type(text); };
  try {
    // Without its one right it works, and says that nothing stays.
    assert.deepEqual(s.asks, ['storage', 'widgets']); await s.place(); await s.shows(/Nothing is kept/); await words('Name of a new deck', 'Trial'); await s.key('Enter', 13, { text: '\r' }); await words('Front', 'a'); await words('Back', 'b'); await s.button('Add card'); await s.shows(/New/); await s.button('All decks'); await s.shows(/1 due today/); assert.equal(s.book.list().apps.find((a) => a.id === ID).rights[0].on, false);
    await s.grant('storage'); await s.grant('widgets'); await s.place(); await s.shows(/Make your first deck/); assert.ok(!/Nothing is kept/.test(await s.text())); await s.shows(/No cards yet/, 'tile'); await s.pic('flashcards-empty');
    await words('Name of a new deck', 'Spanish'); await s.button('Add'); for (const [a, b] of [['el pan', 'bread'], ['<img src=x>', 'a tag'], ['la sal', 'salt']]) { await words('Front', a); await words('Back', b); await s.button('Add card'); await s.until(async () => (await cards())?.at(-1)?.front === a, `${a} is kept`); await s.nap(150); }
    assert.equal(await s.inside(`document.querySelectorAll('img').length`), 0); await s.pic('flashcards-cards'); await s.shows(/3\s*cards due today/, 'tile');

    // By the keyboard alone: Space, then a number.
    await s.button('All decks'); await s.shows(/3 due today/); await s.button('Study Spanish'); await s.shows(/el pan/); assert.ok(!/bread/.test(await s.text()), 'the back is not there yet'); await s.key(' ', 32, { text: ' ', code: 'Space' }); await s.shows(/bread/); assert.match(await s.ring(), /Good/); await s.shows(/Again\s+1 min/); await s.shows(/Easy\s+8 days/); await s.pic('flashcards-study');
    await s.key('4', 52, { text: '4' }); await s.shows(/<img src=x>/); await s.until(async () => (await cards())[0].step === null, 'the answer is kept'); assert.equal((await cards())[0].stability, 8.2956);
    await s.button('Show answer'); await s.press(`document.querySelectorAll('.rates button')[0]`); await s.shows(/la sal/); await s.button('Show answer'); await s.press(`document.querySelectorAll('.rates button')[3]`); await s.shows(/<img src=x>/, 'main'); await s.shows(/1 left/); await s.button('Show answer'); await s.press(`document.querySelectorAll('.rates button')[3]`); await s.shows(/Done for today/); await s.shows(/0\s*cards due today/, 'tile');
    await s.button('All decks'); await s.shows(/Nothing due today, 3 cards/);

    // Change, import, export, delete
    await s.button('Cards of Spanish'); await s.press(`[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Change la sal')`); await words('Back', ' (f)'); await s.button('Save'); await s.until(async () => (await cards())[2].back === 'salt (f)', 'the change is kept'); assert.ok((await cards())[2].last, 'and when it is due stays');
    await s.button('Import and export'); await words('Cards as text', 'front,back\nel pan,bread\n"uno, dos","one,\ntwo"\nalone\nel queso,cheese'); await s.button('Import'); await s.shows(/2 cards added\. 1 there already\. 1 line left out/); assert.equal((await cards()).length, 5); await s.button('Export'); assert.match(await s.inside('csv.value'), /^front,back\nel pan,bread\n<img src=x>,a tag\nla sal,salt \(f\)\n"uno, dos","one,\ntwo"\n/); await s.pic('flashcards-text');
    await s.button('Back to the cards'); await s.press(`[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Change el queso')`); await s.button('Delete card'); await s.button('Press again to delete this card'); await s.until(async () => (await cards()).length === 4, 'one is deleted');
    // Twenty new ones a day, and an old one that is due
    const id = await deck(), many = Array.from({ length: 60 }, (_, i) => ({ id: `n${i}`, front: `front ${i}`, back: `back ${i}` })); await store('set', `cards.${id}`, [...many, { id: 'old', front: 'old', back: 'x', last: Date.now() - 5 * DAY, begun: Date.now() - 9 * DAY, due: Date.now() - DAY, stability: 4, difficulty: 5, step: null }]); await s.place(); await s.shows(/21 due today/); await s.pic('flashcards-decks'); await s.pic('flashcards-tile', 'tile'); await s.button('Study Spanish'); await s.shows(/old/);
    // Its right goes in the middle: nothing is lost on the page, and it is written once it may again.
    await s.grant('storage', false); await s.button('Show answer'); await s.press(`document.querySelectorAll('.rates button')[2]`); await s.shows(/Not saved/); await s.grant('storage'); await s.button('Show answer'); await s.press(`document.querySelectorAll('.rates button')[2]`); await s.until(async () => { const c = await cards(); return c.at(-1).due > Date.now() && c[0].last; }, 'both answers are kept'); assert.ok(!/Not saved/.test(await s.text()));

    await s.phone(true); await s.shows(/due today/); await s.fits(); await s.phonePic('flashcards-phone-decks'); await s.button('Study Spanish'); await s.button('Show answer'); await s.shows(/Again/); const wide = await s.fits(); assert.ok(wide > 340 && wide <= 390, `${wide}`); await s.phonePic('flashcards-phone'); await s.button('All decks'); await s.button('Cards of Spanish'); await s.fits(); await s.button('Delete deck'); await s.button('Press again to delete 61 cards'); await s.shows(/Make your first deck/); await s.fits(); await s.phonePic('flashcards-phone-empty');
    console.log('ok');
  } finally { s.end(); }
};
