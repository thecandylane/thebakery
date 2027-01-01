// One chat: a picture goes with a message, the Up key brings back what was said, a fork knows the chat so far, and the chat goes back to before a message.
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { bridge, dom, finish, make, P, press, q, rows, S, spin, T } from './e2e.ts';

// A red picture, 64 by 64, made here.
const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const part = (name: string, data: Buffer) => { const b = Buffer.concat([Buffer.from(name, 'latin1'), data]); return Buffer.concat([u32(data.length), b, u32(crc32(b))]); };
const line = Buffer.concat([Buffer.from([0]), Buffer.alloc(192, Buffer.from([230, 0, 0]))]), lines = Buffer.concat(Array.from({ length: 64 }, () => line));
const red = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), part('IHDR', Buffer.concat([u32(64), u32(64), Buffer.from([8, 2, 0, 0, 0])])), part('IDAT', deflateSync(lines)), part('IEND', Buffer.alloc(0))]).toString('base64');

const name = `Chat ${Date.now() % 1e7}`, id = await make(name), pane = (t: string) => `${P} .apane[data-thread="${t}"]`;
const ta = () => q(`${pane(id)} textarea`), yours = () => dom.$$(`${pane(id)} .you`).length, rest = () => T(id).status === 'idle';
const r = await bridge.agents.send(id, 'Which colour is this picture? One word.', { images: [{ type: 'image/png', data: red }] });
assert.ok(r.ok, JSON.stringify(r));
await spin(() => rest() && rows().some((x: string) => /^\s*red/i.test(x)), 'it sees the picture');
assert.ok(q(`${pane(id)} .you .pic`), 'the chat shows it');
console.log('PICTURE OK');

// Enter: the words are in the chat at once, marked, and the real message takes their place within two seconds; one that did not go is back in the box.
{
  const mark = () => dom.$$(`${pane(id)} .you.going`), text = 'The code word is walnut. Reply only: ok', t = performance.now();
  ta().value = text; press(`${pane(id)} [data-k="send"]`); await dom.idle(1); const seen = performance.now() - t;
  assert.equal(ta().value, ''); assert.equal(mark().length, 1); assert.ok(mark()[0].textContent.startsWith(text)); assert.ok(seen < 150, `in the chat after ${Math.round(seen)} ms`);
  await spin(() => !mark().length && yours() === 2, 'the real one', 10000); const real = performance.now() - t; assert.ok(real < 2000, `real after ${Math.round(real)} ms`);
  console.log(`SENT OK ${Math.round(seen)} ms, ${Math.round(real)} ms`);
  await spin(() => rest() && rows().some((x: string) => /^\s*ok/i.test(x)), 'the second answer');
  const send = bridge.agents.send; let no: any; bridge.agents.send = () => new Promise((done) => { no = done; });
  ta().value = 'never goes'; press(`${pane(id)} [data-k="send"]`); await dom.idle(1); assert.equal(mark().length, 1);
  no({ ok: false, error: 'no line' }); await spin(() => !mark().length, 'it is off the chat');
  assert.equal(ta().value, 'never goes', 'the words are back'); assert.match(q(`${pane(id)} .cerr`).textContent, /no line/); bridge.agents.send = send; ta().value = '';
}
const key = (k: string) => dom.fire(ta(), 'keydown', { key: k });
key('ArrowUp'); assert.match(ta().value, /walnut/, 'Up brings back the last one');
key('ArrowUp'); assert.match(ta().value, /colour/);
key('ArrowDown'); key('ArrowDown'); assert.equal(ta().value, '');

const one = dom.$$(`${pane(id)} .alog > .md`)[0];
assert.ok(one.querySelector('[data-k="it-fork"]'), 'the first answer can be forked');
dom.press(one.querySelector('[data-k="it-fork"]'));
const fork = () => S().threads.find((t) => t.title === `${name} (fork)`);
await spin(() => fork() && q(`${pane(fork()!.id)} .cb-chip`), 'the fork opens with the chat attached');
const f = fork()!.id, box = q(`${pane(f)} textarea`);
box.value = 'Which colour did the picture have? One word.';
press(`${pane(f)} [data-k="send"]`);
await spin(() => T(f).status === 'idle' && dom.$$(`${pane(f)} .alog > .md`).length > 0, 'the fork answers');
const said = dom.$$(`${pane(f)} .alog > .md`).at(-1).textContent;
assert.match(said, /red/i);
console.log('FORK OK', said);

dom.press(q(`[data-thread="${id}"]:not(.apane)`));
await spin(() => yours() === 2, 'back in the first');
dom.press(dom.$$(`${pane(id)} .you [data-k="it-rewind"]`).at(-1));
press('.k-menu [data-value="conversation"]');
assert.ok(q('.k-menu [data-value="yes"]'), 'it asks first');
press('.k-menu [data-value="yes"]');
await spin(() => yours() === 1 && /walnut/.test(ta().value), 'the chat is back before it, and its words are in the box');
console.log('REWIND OK');
await bridge.agents.kill(f); await bridge.agents.kill(id);
finish();
