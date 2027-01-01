// When the pictures pane of a chat is asked for: with the first picture of an answer, once for all of them, not again for that answer when it was closed, and never for old pictures.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opensBook } from './docs-open.ts';
import { picsBook, picturesIn } from './pics-open.ts';

const T0 = Date.parse('2026-12-27T10:00:00Z'), src = (p: string) => `/live/pic?id=c1&path=${encodeURIComponent(p)}`;
const e = (s: number, turnId: string | undefined, item: object) => ({ seqStart: s, turnId, timestamp: new Date(T0 + s * 1000).toISOString(), item });
const you = (s: number, t?: string) => e(s, t, { type: 'user_message', text: 'go' }), say = (s: number, t: string | undefined, text: string) => e(s, t, { type: 'assistant_message', text });
const tool = (s: number, t: string, name: string, input: object, output: string, status = 'completed') => e(s, t, { type: 'tool_call', callId: `c${s}`, name, status, error: null, detail: { type: 'unknown', input, output } });
const K = (c: string) => c.repeat(16);

test('the three ways a picture comes, and what is none', () => {
  const l = picturesIn('c1', [you(1, 'a'), tool(2, 'a', 'mcp__paseo__bakery_show', { picture: '/tmp/x/first.png' }, `show-${K('a')}`), tool(3, 'a', 'mcp__paseo__bakery_output', { file: 'made/two.png', text: 'Two' }, `out-${K('b')} 30 two.png\nTwo`),
    tool(4, 'a', 'mcp__paseo__bakery_output', { file: 'song.mp3', text: 'A song' }, `out-${K('c')} 30 song.mp3\nA song`), tool(5, 'a', 'mcp__paseo__bakery_show', { page: 'https://x.example/' }, `show-${K('d')} https://x.example/`), tool(6, 'a', 'mcp__paseo__bakery_show', { picture: 'no.png' }, 'No such file', 'failed'),
    e(7, 'a', { type: 'tool_call', callId: 'r', name: 'Read', status: 'completed', detail: { type: 'read', filePath: '/w/read.png' } }), you(8, 'b'),
    say(9, 'b', '![three](/tmp/th%20ree.png) and ![](sub/four.webp)\n\n![web](https://x.example/p.png) ![film](a.mp4) `![code](code.png)`\n\n```\n![code](code.png)\n```')], false);
  assert.deepEqual(l.map((p) => [p.src, p.name, p.turn]), [[src('/tmp/th ree.png'), 'three', 'b'], [src('sub/four.webp'), 'four.webp', 'b'], [`/live/show?id=c1&k=show-${K('a')}`, 'first.png', 'a'], [`/live/media?id=c1&out=out-${K('b')}`, 'two.png', 'a']]);
  // given again: once, at its last answer. With no turns an answer is what comes after the owner's words
  assert.deepEqual(picturesIn('c1', [you(1), say(2, undefined, '![a](a.png) ![b](b.png)'), you(3), say(4, undefined, '![a](a.png)')], false).map((p) => p.name), ['a', 'b']);
});

test('the pane is asked for once an answer; closed, it stays closed until a later one; old pictures never ask; it waits over a new start', () => {
  let opens = '[]', pics = 'null';
  const start = () => { const book = opensBook({ rows: JSON.parse(opens), save: (r) => { opens = JSON.stringify(r); }, near: () => true }); return { book, pics: picsBook({ saved: JSON.parse(pics), save: (b) => { pics = JSON.stringify(b); }, want: (c, more) => book.pictures(c, more) }) }; };
  pics = JSON.stringify({ since: T0, chats: {} }); let d = start();
  const look = (l: any[], epoch = 'e1', made = T0) => d.pics.look('c1', made, epoch, picturesIn('c1', l, false)), take = () => { const l = d.book.list(); for (const w of l) assert.ok(d.book.opened(w.id, 'screen')); return l.filter((w) => !w.more).length; };   // the wishes for a pane; `more` only marks
  const chat: any[] = [you(1, 'a'), say(2, 'a', 'Soon')]; look(chat); assert.equal(take(), 0);
  chat.push(say(3, 'a', '![one](one.png)')); look(chat); look(chat); assert.deepEqual(d.book.list().map((w) => [w.chat, w.doc, w.pics]), [['c1', '', true]], 'one wish');
  chat.push(say(4, 'a', '![two](two.png) ![three](three.png)')); look(chat); assert.equal(d.book.list().length, 1, 'more pictures, the same wish'); d = start(); assert.equal(d.book.list().length, 1, 'it waits over a new start');
  const w = d.book.list()[0]!; assert.equal(d.book.opened(w.id, 'screen'), true); assert.equal(d.book.opened(w.id, 'screen'), false, 'a second window gets nothing');
  // the owner closes it now: nothing more comes for this answer
  look(chat); chat.push(say(5, 'a', '![four](four.png)')); look(chat); assert.deepEqual(d.book.list().map((w) => w.more), [true], 'they only mark'); d = start(); look(chat); assert.equal(take(), 0, 'closed stays closed');
  chat.push(say(5.5, 'a', '![five](5.png)')); look(chat); d.book.looked('c1'); assert.equal(d.book.list().length, 0, 'looked at: no mark');
  chat.push(you(6, 'b'), say(7, 'b', 'No picture')); look(chat); assert.equal(take(), 0); chat.push(say(8, 'b', '![one](one.png)')); look(chat); assert.equal(take(), 1, 'a later answer, also with the same file');
  // the engine starts anew and gives the same chat other turns and later times
  const again = chat.map((x, i) => ({ ...x, turnId: x.turnId && `new-${x.turnId}`, timestamp: new Date(T0 + (100 + i) * 1000).toISOString() })); look(again, 'e2'); assert.equal(take(), 0, 'the same pictures'); again.push(you(200, 'c'), say(201, 'c', '![five](five.png)')); look(again, 'e2'); assert.equal(take(), 1);
  // a chat from before this book, opened for the first time: its pictures are old. The next answer's are not
  const old: any[] = [you(1, 'a'), say(2, 'a', '![one](one.png)')], far = (l: any[]) => d.pics.look('old', T0 - 1, 'x', picturesIn('old', l, false)); far(old); far(old); assert.equal(take(), 0, 'an old chat'); old.push(you(3, 'b'), say(4, 'b', '![two](two.png)')); far(old); assert.equal(take(), 1);
  // an old chat seen at work: what came since then is new, also when the book never saw it. A mark becomes a wish with the next answer
  const seen = (l: any[], began: number) => d.pics.look('seen', T0 - 1, 'x', picturesIn('seen', l, false), began), was: any[] = [you(1, 'a'), say(2, 'a', '![one](one.png)'), you(30, 'b'), say(31, 'b', '![two](two.png)')]; seen(was, T0 + 20000); assert.equal(take(), 1, 'new since it was at work');
  was.push(say(32, 'b', '![three](three.png)')); seen(was, Infinity); assert.equal(d.book.list()[0]!.more, true); was.push(you(40, 'c'), say(41, 'c', '![four](four.png)')); seen(was, Infinity); assert.deepEqual(d.book.list().map((w) => w.more), [undefined]); assert.equal(take(), 1);
  // pictures and documents wait side by side
  d.book.pictures('c1'); void d.book.ask('c1', 'doc'); assert.equal(d.book.list().length, 2);
});

test('a test machine that a chat opened wants its tab once, and nothing more when it has ended', () => {
  let n = 0; const book = opensBook({ rows: [], save: () => { n++; }, near: () => false }), t = { id: 't-0123abcd', chat: 'c' }, is = () => book.list().map((w) => [w.chat, w.doc, w.test]);
  book.tests([t]); book.tests([t]); assert.deepEqual(is(), [['c', t.id, true]]); assert.equal(n, 1); assert.ok(book.opened(book.list()[0]!.id, 'tab')); book.tests([t]); assert.deepEqual(is(), [], 'closed, it stays closed');
  const u = { id: 't-89abcdef', chat: 'c' }; book.tests([t, u]); assert.equal(is().length, 1); book.tests([t]); assert.deepEqual(is(), []);
});
