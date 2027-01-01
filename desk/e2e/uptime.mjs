// The Uptime app as the owner sees it, against little servers of this check: see example-apps.mjs for how to run it.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { stage } from './example-apps.mjs';

export default async (browser) => {
  const ID = 'bakery.uptime', s = await stage(browser, ID, { w: 520, h: 560, tile: { id: 'tile', w: 240, h: 180 } }), hits = []; let mode = 'ok';
  const near = createServer((q, a) => { hits.push(`${q.method} ${q.url}`); const code = q.url === '/nohead' ? (q.method === 'HEAD' ? 405 : 200) : q.url === '/shut' ? 403 : q.url === '/on' ? 302 : mode === 'ok' ? 200 : 503; a.writeHead(code, code === 302 ? { location: 'http://localhost:1/' } : {}); a.end('<script>document.title = 1</script>'); }); await new Promise((r) => near.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${near.address().port}`;
  const type = (name, address) => s.book.press({ op: 'address', id: ID, right: `typed:${name}`, address }), store = (b) => s.book.call(ID, 'bakery.store', b, { kind: 'owner' }), log = (name) => store({ op: 'get', key: `log.${name}` });
  const states = () => s.inside(`[...document.querySelectorAll('.site')].map((x) => x.querySelector('.state').textContent)`), check = async (...want) => { await s.until(() => s.inside(`document.querySelector('[data-k=now]')?.textContent === 'Check now'`), 'no check is under way'); await s.button('Check now'); await s.until(async () => JSON.stringify(await states()) === JSON.stringify(want), async () => `not ${want}, but ${JSON.stringify(await s.text())}`); };
  try {
    assert.deepEqual(s.asks, ['storage', 'typed:one', 'typed:two', 'typed:three', 'typed:four', 'widgets']);
    await s.place(); await s.shows(/may not connect to an address/); for (const n of ['one', 'two', 'three', 'four']) await s.grant(`typed:${n}`); await s.button('Look again'); await s.shows(/No address yet/); await s.shows(/only while the Bakery is open/);
    // Without the right to store it works, and says what is missing.
    await type('one', `${base}/a`); await s.button('Look again'); await s.shows(/may not keep anything/); await s.shows(/Up\b/); assert.ok(!JSON.stringify(await s.text()).includes('127.0.0.1'), 'the address is not known to it');
    await s.grant('storage'); await s.grant('widgets'); await type('one', ''); await s.place(); await s.shows(/No address yet/); await s.pic('uptime-empty'); await s.shows(/No address yet/, 'tile');

    // What each answer means. Only a good one is "up".
    await type('one', `${base}/a`); await s.button('Look again'); await s.until(async () => (await states())?.[0] === 'Up', 'the first is up'); assert.equal((await log('one')).length, 1); assert.ok(hits.every((h) => h === 'HEAD /a'), 'only its head is asked for');
    await type('two', `${base}/nohead`); await type('three', `${base}/shut`); await type('four', `${base}/on`); await check('Up', 'Up', 'Not sure', 'Not sure'); await s.shows(/Answers with 403/); await s.shows(/Sends on to another address/); await s.shows(/\d+ ms/);
    mode = 'broken'; await check('Down', 'Up', 'Not sure', 'Not sure'); await s.shows(/Answers with error 503/); mode = 'ok';
    await type('two', 'http://127.0.0.1:1/'); await check('Up', 'Down', 'Not sure', 'Not sure'); await s.shows(/No answer/);
    await type('three', ''); await type('four', ''); await check('Up', 'Down'); await type('one', 'http://127.0.0.1:1/'); await check('Not sure', 'Not sure'); await s.shows(/Perhaps this computer is offline/); await type('one', `${base}/a`);

    // A name, the history, and the tile that hears of both.
    await s.press(`document.querySelector('[data-k="name.one"]')`); await s.inside(`(document.activeElement.select(), true)`); await s.type('<b>Shop</b>'); await check('Up', 'Down'); assert.equal((await store({ op: 'get', key: 'names' })).one, '<b>Shop</b>'); await s.shows(/<b>Shop<\/b>/, 'tile'); await s.shows(/Down/, 'tile');
    const now = Date.now(), day = Array.from({ length: 250 }, (_, i) => ({ at: now - (287 - i) * 300_000, state: i > 100 && i < 108 ? 'down' : i > 150 && i < 156 ? 'unsure' : 'up', ms: 80 })); await store({ op: 'set', key: 'names', value: { one: 'Shop', two: 'Blog' } }); await store({ op: 'set', key: 'log.one', value: day }); await store({ op: 'set', key: 'log.two', value: day.slice(0, 30) }); await store({ op: 'set', key: 'round', value: now });
    await s.place(); await s.shows(/Not checked since/); const bars = await s.inside(`[...document.querySelector('.day').children].map((i) => i.className[0] || '.').join('')`); assert.match(bars, /^u+d+u+n?u+\.+$|^\.?u+d+u+\.+$/, bars.replace(/unsure/g, 'n')); assert.ok(bars.endsWith('.'), 'what was not checked is a gap');
    const before = hits.length; await s.nap(500); await check('Up', 'Down'); assert.ok(hits.length > before); await s.pic('uptime-used'); await s.pic('uptime-tile', 'tile');
    // Two presses clear one history.
    await s.press(`document.querySelector('[data-k="name.two"]')`); await s.key('Tab', 9); assert.match(await s.ring(), /Clear history/); await s.key('Enter', 13, { text: '\r' }); await s.shows(/Press again to clear/); assert.match(await s.ring(), /Press again/, 'it keeps the keyboard'); assert.ok((await log('two')).length); await s.press(`document.querySelector('[data-k="clear.two"]')`); await s.until(async () => !(await log('two')).length, 'it is cleared'); assert.ok((await log('one')).length > 200);
    // A round that is due begins by itself, and once although the window and the tile are both there.
    await store({ op: 'set', key: 'round', value: Date.now() - 400_000 }); const had = hits.length; await s.until(() => hits.length > had, 'a round by itself', 32000); await s.nap(1500); assert.equal(hits.length, had + 1, 'one round, not two');
    // A right that is taken back
    await s.grant('typed:one', false); await s.grant('typed:two', false); await s.grant('typed:three', false); await s.grant('typed:four', false); await s.button('Check now'); await s.shows(/may not connect to an address/); await s.grant('typed:one');
    await s.phone(true); await s.until(() => s.inside(`!!document.querySelector('[data-k=now]')`), 'it is on the phone'); await s.inside(`(document.querySelector('[data-k=now]').click(), true)`); await s.shows(/Shop|24 hours/); const wide = await s.fits(); assert.ok(wide > 340 && wide <= 390, `${wide}`); await s.phonePic('uptime-phone'); await type('one', ''); await store({ op: 'set', key: 'log.one', value: [] }); await s.phone(true); await s.shows(/No address yet/); await s.fits(); await s.phonePic('uptime-phone-empty');
    console.log('ok');
  } finally { s.end(); near.close(); near.closeAllConnections(); }
};
