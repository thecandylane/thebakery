// The Decoder app: its steps by themselves, held against Node's own, then the page as the owner sees it. See apps-three.mjs for how to run it; `node desk/e2e/app-decoder.mjs` alone does the first part, with no browser.
import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync, deflateSync, gunzipSync, gzipSync, inflateSync } from 'node:zlib';
import { part, stage } from './apps-three.mjs';

const { STEPS, chain, guess } = await part('bakery.decoder', ['STEPS', 'chain', 'guess']);
const run = async (v, ...ids) => { const r = await chain(v, ids.map((x) => (Array.isArray(x) ? { id: x[0], key: x[1] } : { id: x }))); if (r.at >= 0) throw new Error(`${r.at}: ${r.error}`); return r.value; };
const b = (...x) => Uint8Array.from(x), text = (v) => Buffer.from(v).toString(), bad = (v, id, why) => assert.rejects(run(v, id), { message: `0: ${why}` });
export const token = (says) => [{ alg: 'HS256', typ: 'JWT' }, says].map((x) => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.') + '.' + Buffer.alloc(32, 7).toString('base64url');

export async function logic() {
  for (let n = 0; n < 200; n++) {
    const r = new Uint8Array(randomBytes(n)), B = Buffer.from(r);
    for (const [id, want] of [['toBase64', B.toString('base64')], ['toBase64url', B.toString('base64url')], ['toHex', B.toString('hex').replace(/..(?=.)/g, '$& ')], ...[['sha1'], ['sha256'], ['sha512'], ['md5']].map(([h]) => [h, createHash(h).update(B).digest('hex')])]) assert.equal(await run(r, id), want, `${id} ${n}`);
    for (const [to, from] of [['toBase64', 'base64'], ['toBase64url', 'base64url'], ['toHex', 'hex'], ['toUrl', 'url'], ...(n ? [['gzip', 'gunzip'], ['deflate', 'inflate']] : [])]) assert.deepEqual(await run(r, to, from), r, `${to} and back, ${n}`);
    if (n) for (const [id, h] of [['hmac1', 'sha1'], ['hmac256', 'sha256'], ['hmac512', 'sha512']]) assert.equal(await run(r, [id, `0x${B.toString('hex')}`]), createHmac(h, B).update(B).digest('hex'));
    if (n) assert.deepEqual(await run(r, ['xor', 'kéy'], ['xor', 'kéy']), r);
  }
  assert.equal(await run('Jefe', 'md5'), createHash('md5').update('Jefe').digest('hex')); assert.equal(await run('what do ya want for nothing?', ['hmac256', 'Jefe']), '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843', 'RFC 4231, case 2');
  assert.equal(text(gunzipSync(await run('héllo', 'gzip'))), 'héllo'); assert.equal(text(inflateSync(await run('héllo', 'deflate'))), 'héllo'); assert.equal(text(await run(new Uint8Array(deflateRawSync('raw one')), 'inflate')), 'raw one');
  assert.equal(await run('Grüße 😀 \\ "x"\n', 'toUnicode', 'unicode'), 'Grüße 😀 \\ "x"\n'); assert.equal(await run('\\u{1F600}\\x41\\t\\"', 'unicode'), '😀A\t"'); assert.equal(await run('<a href="x">&\'</a>', 'toHtml', 'html'), '<a href="x">&\'</a>'); assert.equal(await run('Uryyb', 'rot13'), 'Hello');
  assert.equal(text(await run('a b/é?&', 'toUrl', 'url')), 'a b/é?&'); assert.equal(await run('a b/é', 'toUrl'), encodeURIComponent('a b/é')); assert.equal(text(await run('aGk\n gdGhl\ncmU', 'base64')), 'hi there'); assert.deepEqual(await run('0xde 0xAD:be,ef \\x01', 'hex'), b(0xde, 0xad, 0xbe, 0xef, 1)); assert.deepEqual(await run('A', ['xor', '0x01']), b(0x40));
  assert.equal(await run('{"a":[1,{}],"b":12345678901234567890,"c":[],"d":"x, {y}\\""}', 'json'), '{\n  "a": [\n    1,\n    {}\n  ],\n  "b": 12345678901234567890,\n  "c": [],\n  "d": "x, {y}\\""\n}');
  for (const [t, say] of [['0', '1970-01-01T00:00:00.000Z'], ['1700000000', '2023-11-14T22:13:20.000Z'], ['1700000000000', '2023-11-14T22:13:20.000Z'], ['1700000000000000', '2023-11-14T22:13:20.000Z'], ['1700000000000000000', '2023-11-14T22:13:20.000Z'], ['-1', '1969-12-31T23:59:59.000Z']]) assert.ok((await run(t, 'time')).startsWith(say), t);
  const opened = await run(token({ sub: 'ada', exp: 1700000000 }), 'jwt'); assert.match(opened, /^Read, not verified/); assert.match(opened, /"sub": "ada"/); assert.match(opened, /Ends: 2023-11-14T22:13:20\.000Z \(over\)/); assert.match(opened, /32 bytes, not checked/);

  // What is wrong, and where
  await bad('aGVs*G8=', 'base64', 'Character 5, “*”, is not Base64'); await bad('aGVs\nbG_v', 'base64', 'Line 2, character 3, “_”, is not Base64'); await bad('aGVsbA=', 'base64', 'The end is missing: 7 characters do not come out even'); await bad('aGVsb', 'base64', 'The end is missing: 5 characters do not come out even'); await bad('aG=k', 'base64', 'Character 3, “=”, is the end, but more follows'); await bad('a===', 'base64', 'Character 2, “=”, is too early for the end');
  await bad('4g', 'hex', 'Character 2, “g”, is not hex'); await bad('41 4', 'hex', 'Character 4, “4”, stands alone: a byte has two hex digits'); await bad('100%', 'url', 'Character 4, “%”, needs two hex digits after it'); await bad('a\\q', 'unicode', 'Character 2, “\\”, begins no escape that is known'); await bad('x &nope; y', 'html', 'Character 3, “&”, begins “&nope;”, which is no HTML sign');
  await bad(b(65, 66, 0xff, 67), 'rot13', 'This step needs text, and byte 3 is not UTF-8 text'); await bad(b(65, 0xe2, 0x82), 'rot13', 'This step needs text, and byte 2 is not UTF-8 text'); await bad('a\ud800', 'sha256', 'Character 2, “\ud800”, is half of a character and has no bytes'); await bad('abc', 'gunzip', 'Byte 1 is 61: gzip begins with 1f 8b 08'); await assert.rejects(run(new Uint8Array(gzipSync('hello hello')).slice(0, 15), 'gunzip'), /damaged, cut off/); await bad('x', ['xor', ''][0], 'Type a key'); await assert.rejects(run('x', ['hmac256', '0x1']), /The key: Character 1, “1”, stands alone/);
  await bad('{"a":1,}', 'json', 'Not JSON: Character 8, “}” is not right there'); await bad('{"a":', 'json', 'Not JSON: it ends too early'); await bad('12a', 'time', 'Character 3, “a”, is not a digit'); await bad('a.b', 'jwt', 'A JWT has three parts with a dot between them, this has 2'); await assert.rejects(run(new Uint8Array(gzipSync(Buffer.alloc(9_000_000))), 'gunzip'), /bigger than 8 MB/);

  // The guess: a chain of them is taken apart one by one, and plain words are left alone.
  const packed = gzipSync('{"hello":"world"}').toString('base64'); let v = Buffer.from(encodeURIComponent(packed)).toString('hex'); const way = []; for (let i = 0; i < 9; i++) { const g = guess(v); if (!g?.[0]) break; assert.ok(g[1].length > 10); way.push(g[0]); v = await run(v, g[0]); } assert.deepEqual(way, ['hex', 'url', 'base64', 'gunzip', 'json']); assert.equal(v, '{\n  "hello": "world"\n}');
  for (const [t, id] of [[token({ a: 1 }), 'jwt'], [`Bearer ${token({ a: 1 })}`, 'jwt'], ['1700000000', 'time'], ['Tom &amp; Jerry', 'html'], ['caf\\u00e9', 'unicode'], ['SGVsbG8gd29ybGQ=', 'base64'], ['w7_Dv8O_w78gaXMgdGV4dA', 'base64url'], ['Gur dhvpx oebja sbk vf va gur tneqra', 'rot13'], [new Uint8Array(deflateSync('hello')), 'inflate']]) assert.equal(guess(t)?.[0], id, `${t}`);
  for (const t of ['', 'Hello world', 'password', 'the quick brown fox is in the garden', 'internationalization', 'a%', '42', 'https://example.com/a?b=c', '[draft] notes', b(1, 2, 3, 0xff)]) assert.equal(guess(t), null, `${t}`); assert.deepEqual([guess(createHash('sha256').update('x').digest('hex'))[0], guess(createHash('sha256').update('x').digest('hex'))[1].includes('SHA-256')], [null, true]);
  const big = new Uint8Array(randomBytes(2_000_000)), t0 = performance.now(); await run(big, 'toBase64', 'base64', 'md5'); const ms = performance.now() - t0; assert.ok(ms < 4000, `${ms}`);
  console.log(`decoder: ${Object.keys(STEPS).length} steps hold against Node's own; 2 MB to Base64, back and MD5 in ${ms.toFixed(0)} ms`);
}
export default async (browser) => {
  await logic(); const ID = 'bakery.decoder', s = await stage(browser, ID, { w: 620, h: 660 }), $ = (id) => `document.getElementById('${id}')`, store = (b) => s.book.call(ID, 'bakery.store', b, { kind: 'owner' }), result = () => s.inside(`${$('result')}.value`), gives = (want) => s.until(async () => { const r = await result(); return typeof want === 'string' ? r === want : want.test(r); }, async () => JSON.stringify([await result(), await s.text()]));
  const put = async (id, words) => { await s.press($(id)); await s.inside(`(${$(id)}.select(), true)`); await s.type(words); }, add = async (id) => { await s.inside(`(${$('which')}.value = '${id}', true)`); await s.button('Add step'); }, clear = async () => { for (;;) { const n = await s.inside(`${$('steps')}.children.length`); if (!n) break; await s.press(`document.querySelector('#steps li:last-child .tiny:last-child')`); } };
  try {
    assert.deepEqual(s.asks, ['storage']); await s.place(); await s.shows(/Paste a text above/); await s.pic('decoder-empty');
    // The guess leads through it.
    await put('input', Buffer.from(gzipSync('{"greeting":"Good morning","from":"the lighthouse","year":2026}')).toString('base64')); await s.shows(/Only letters of Base64, and gives gzip/); await s.button('Add “From Base64”'); await s.shows(/It begins with 1f 8b/); await s.shows(/not text: shown as hex/); await s.button('Add “Unpack gzip”'); await s.button('Add “JSON in lines”'); await gives('{\n  "greeting": "Good morning",\n  "from": "the lighthouse",\n  "year": 2026\n}'); await s.shows(/No guess/); await s.pic('decoder-used');
    await s.button('Copy'); await s.shows(/Copied\./);
    // Kept steps: without the right it says so; with it they are there again after a reload, and no key is in them.
    await add('hmac256'); await s.shows(/Type a key/); await s.shows(/Stopped at step 4/); await s.type('MARKED'); await gives(/^[0-9a-f]{64}$/); await s.press($('name')); await s.type('Morning <b>post</b>'); await s.button('Keep steps'); await s.shows(/may not keep anything/); await s.grant('storage'); await s.press($('name')); await s.type('Morning <b>post</b>'); await s.key('Enter', 13); await s.until(async () => (await store({ op: 'get', key: 'kept' }))?.length === 1, 'they are kept'); assert.deepEqual(await store({ op: 'get', key: 'kept' }), [{ name: 'Morning <b>post</b>', steps: ['base64', 'gunzip', 'json', 'hmac256'] }]);
    await clear(); await s.shows(/Only letters of Base64/); await s.button('Morning <b>post</b>'); await s.until(() => s.inside(`${$('steps')}.children.length === 4 && document.querySelector('#steps input').value === ''`), 'four steps, no key'); await clear();
    // Up and down, by the keyboard
    await put('input', 'Hello'); await add('toHex'); await add('rot13'); await gives('48 65 6p 6p 6s'); await s.press(`document.querySelectorAll('#steps .tiny')[3]`); await gives('55 72 79 79 62'); await s.key('Tab', 9); await s.ring(); await clear();
    // What only the browser knows: HTML's names; and what is wrong
    await put('input', 'caf&eacute; &hearts; &#128512; &lt;img src=x onerror=1&gt;'); await add('html'); await gives('café ♥ 😀 <img src=x onerror=1>'); await put('input', 'a &nope; b'); await s.shows(/Character 3, “&”, begins “&nope;”/); await s.shows(/Stopped at step 1/); await clear();
    await put('input', token({ sub: 'ada', name: 'Ada', exp: 1900000000 })); await s.button('Add “Open a JWT”'); await gives(/^Read, not verified: nobody checked/); await s.pic('decoder-jwt'); await clear(); for (const [id, h] of [['sha1', 'sha1'], ['sha256', 'sha256'], ['sha512', 'sha512'], ['md5', 'md5']]) { await put('input', 'grüße'); await add(id); await gives(createHash(h).update('grüße').digest('hex')); await clear(); }

    // A file, through the browser's own dialog: its bytes and not its letters
    const path = join(s.dir, 'note.gz'); writeFileSync(path, gzipSync('from a file')); await browser.send('Page.setInterceptFileChooserDialog', { enabled: true }); await s.button('Open a file'); const asked = await s.until(() => browser.seen.get('Page.fileChooserOpened'), 'the dialog for a file'); await browser.send('DOM.setFileInputFiles', { files: [path], backendNodeId: asked.backendNodeId }); await s.shows(/note\.gz, 31 bytes/); await s.button('Add “Unpack gzip”'); await gives('from a file'); await s.button('Close the file'); await s.shows(/Paste a text above/); assert.equal(await s.inside(`${$('input')}.readOnly`), false);

    await s.phone(true); await s.fits(); await s.phonePic('decoder-phone-empty'); await put('input', 'Good%20morning%2C%20lighthouse%21'); await s.button('Add “From URL”'); await gives('Good morning, lighthouse!'); await add('toBase64'); assert.ok(await s.fits() <= 390); await s.inside(`(document.activeElement.blur(), scrollTo(0, 0), true)`); await s.phonePic('decoder-phone');
    await s.button('Remove Morning <b>post</b>'); await s.until(async () => (await store({ op: 'get', key: 'kept' })).length === 0, 'they are gone'); console.log('ok');
  } finally { s.end(); }
};
if (import.meta.main) await logic();
