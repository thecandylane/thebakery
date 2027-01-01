// The Requests app: its rules by themselves (a curl line is run by a real shell and a real curl), then the page as the owner sees it. See apps-three.mjs for how to run it; `node desk/e2e/app-requests.mjs` alone does the first part, with no browser.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { part, stage } from './apps-three.mjs';

const { veil, headersOf, pathOf, requestOf, curlOf, pastOf, pretty, textOf } = await part('bakery.requests', ['veil', 'headersOf', 'pathOf', 'requestOf', 'curlOf', 'pastOf', 'pretty', 'textOf']);
// A host that says what it heard
export const echo = async () => {
  const heard = [], s = createServer(async (q, a) => {
    const parts = []; for await (const c of q) parts.push(c); const got = { method: q.method, url: q.url, headers: q.headers, body: Buffer.concat(parts).toString() }; heard.push(got); const p = new URL(q.url, 'http://x').pathname;
    if (p === '/page') { a.writeHead(200, { 'content-type': 'text/html' }); return a.end('<h1>Hello</h1><img src=x onerror="document.title=1"><script>document.body.innerHTML="owned"</script>'); }
    if (p === '/picture') { a.writeHead(200, { 'content-type': 'image/png' }); return a.end(Buffer.from([0x89, 0x50, 0, 1, 255])); } if (p === '/slow') { await new Promise((r) => setTimeout(r, 900)); a.end('late'); return; }
    if (p === '/gone') { a.writeHead(404, { 'content-type': 'application/json' }); return a.end('{"error":"No such book"}'); } if (p === '/away') { a.writeHead(302, { location: 'http://localhost:9/' }); return a.end(); } if (p === '/none') { a.writeHead(204); return a.end(); }
    if (p === '/books') { a.writeHead(200, { 'content-type': 'application/json', 'x-total': '2' }); return a.end('{"books":[{"id":12345678901234567890,"title":"The Sea","pages":214,"tags":["blue","deep"]},{"id":2,"title":"Bread at home","pages":180,"tags":[]}],"next":null}'); }
    a.writeHead(200, { 'content-type': 'application/json' }); a.end(JSON.stringify({ heard: q.headers.authorization ?? null, ok: true }));
  }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); return { heard, at: `http://127.0.0.1:${s.address().port}`, end: () => { s.close(); s.closeAllConnections(); } };
};

export async function logic() {
  // What looks like a secret becomes stars, wherever it stands; the rest stays, letter for letter.
  for (const [t, want] of [['/a?token=abc&page=2', '/a?token=***&page=2'], ['/a?page=2&api_key=x#k', '/a?page=2&api_key=***#k'], ['/a?access%5Ftoken=abc', '/a?access%5Ftoken=***'], ['user=ada&password=p%26q', 'user=ada&password=***'], ['{"user":"ada","password":"a\\"b","pin":1234}', '{"user":"ada","password":"***","pin":"***"}'], ['{"clientSecret": "x"}', '{"clientSecret": "***"}'], ['/bot123456789:AAabcdefghijklmnopqrstuvwxyz0123456/getMe', null], ['x Bearer abcdefgh12345 y', 'x *** y'], ['/monkey?keyboard=us&monkey=1&author=me', '/monkey?keyboard=us&monkey=1&author=me'], ['{"title":"token","count":3}', '{"title":"token","count":3}']]) if (want === null) assert.ok(!veil(t).includes('AAabc'), veil(t)); else assert.equal(veil(t), want);
  for (const t of ['eyJhbGciOiJI.eyJzdWIiOjF9.abc-_1', `ghp_${'a1'.repeat(18)}`, 'sk-' + 'proj-abcdefgh1234', 'AKIA' + 'ABCDEFGHIJKLMNOP']) assert.equal(veil(`/x/${t}/y`), '/x/***/y');

  assert.deepEqual(headersOf('Accept: a/b\n\n X-Two :  b: c \nX-Empty:'), [['Accept', 'a/b'], ['X-Two', 'b: c'], ['X-Empty', '']]); assert.throws(() => headersOf('A: 1\nnonsense'), /line 2/); assert.throws(() => headersOf('authorization: Bearer x'), /is a sign-in/); assert.throws(() => headersOf('Cookie: a=b'), /is a sign-in/); assert.throws(() => headersOf('A: é'), /no header can have/); assert.throws(() => headersOf('A: 1\na: 2'), /twice/);
  assert.deepEqual(['', 'a b', '/é?q=ü z', '?a=1', '#x'].map(pathOf), ['', '/a%20b', '/%C3%A9?q=%C3%BC%20z', '?a=1', '']); for (const t of ['https://x.example/a', '//x.example/a', '/a\\b']) assert.throws(() => pathOf(t));
  assert.deepEqual(requestOf({ method: 'POST', path: '/a', headers: '', body: '{"a":1}' }).headers, [['Content-Type', 'application/json']]); assert.deepEqual(requestOf({ method: 'POST', path: '/a', headers: 'content-type: text/csv', body: 'a,b' }).headers, [['content-type', 'text/csv']]); assert.equal(requestOf({ method: 'GET', path: '', headers: '', body: 'left over' }).body, undefined);
  assert.equal(pretty('{"a":[12345678901234567890,{}],"b":"{,}"}'), '{\n  "a": [\n    12345678901234567890,\n    {}\n  ],\n  "b": "{,}"\n}'); assert.equal(pretty('{oops'), null); assert.equal(textOf(Uint8Array.from([0xe9]), 'text/plain; charset=iso-8859-1'), 'é'); assert.equal(textOf(Uint8Array.from([0xe9]), ''), null); assert.equal(textOf(Uint8Array.from([0]), ''), null);

  // The history has nothing of it
  const r = requestOf({ method: 'POST', path: '/login?code=MARKED1', headers: 'X-Api-Key: MARKED2\nX-Note: Bearer MARKED3MARKED\nAccept: a/b', body: '{"password":"MARKED4"}' }), p = pastOf(r, 'one', 'token', { at: 1, status: 200, ms: 5, size: 9 });
  assert.ok(!JSON.stringify(p).includes('MARKED'), JSON.stringify(p)); assert.deepEqual(p.headers[2], ['Accept', 'a/b']); assert.equal(p.body, true); assert.ok(!curlOf(r, 'token').includes('MARKED'), curlOf(r, 'token')); assert.match(curlOf(r, 'login'), /-u "\$LOGIN"/);

  // The line, run by a real shell: the host hears what this app would have sent, and nothing in it is run.
  const h = await echo(), sh = (line) => promisify(execFile)('/bin/sh', ['-c', line.replace(/^curl /, 'curl -s -m 5 ')], { env: { PATH: '/usr/bin:/bin', ADDRESS: h.at, TOKEN: 't0', LOGIN: 'ada:pw' } });
  try {
    for (const [method, path, headers, body, as] of [['GET', "/a?q=it's&x=[1]&y={2,3}", "X-A: $(touch /tmp/no) `id` \"'\\\nX-Empty:", '', ''], ['POST', '/b', '', '{"it\'s": "$HOME `id` !! \\n"}', 'token'], ['PUT', '/c', 'Content-Type: text/plain', '@/etc/hosts\nline two', 'login'], ['DELETE', '/d', '', '', ''], ['PATCH', '', '', 'x', ''], ['HEAD', '/e', '', '', ''], ['POST', '/f', '', '', '']]) {
      const q = requestOf({ method, path, headers, body }), n = h.heard.length; await sh(curlOf(q, as)); const g = h.heard[n]; assert.equal(h.heard.length, n + 1, 'one call');
      assert.deepEqual([g.method, g.url, g.body], [method, q.path || '/', body], curlOf(q, as)); for (const [k, v] of q.headers) assert.equal(g.headers[k.toLowerCase()], v, k); assert.equal(g.headers.authorization, as === 'token' ? 'Bearer t0' : as === 'login' ? `Basic ${Buffer.from('ada:pw').toString('base64')}` : undefined);
    }
  } finally { h.end(); }
  console.log('requests: the stars, the history and 7 curl lines run by a shell hold');
}
export default async (browser) => {
  await logic(); const ID = 'bakery.requests', s = await stage(browser, ID, { w: 680, h: 680 }), h = await echo(), $ = (id) => `document.getElementById('${id}')`, store = (b) => s.book.call(ID, 'bakery.store', b, { kind: 'owner' }), past = () => store({ op: 'get', key: 'past' });
  const put = async (id, words) => { await s.press($(id)); await s.inside(`(${$(id)}.select(), true)`); if (words) await s.type(words); else await s.key('Backspace', 8); }, set = (id, v) => s.inside(`(${$(id)}.value = ${JSON.stringify(v)}, ${$(id)}.dispatchEvent(new Event('change')), true)`), status = (like) => s.until(async () => like.test(await s.inside(`${$('answer')}.hidden ? '' : ${$('status')}.textContent`)), () => s.text());
  const address = (name, a) => s.book.press({ op: 'address', id: ID, right: `typed:${name}`, address: a });
  try {
    assert.deepEqual(s.asks, ['storage', 'typed:one', 'typed:two', 'secret:token-one', 'secret:login-one', 'secret:token-two', 'secret:login-two']); await s.place(); await s.shows(/Type an address in Mods/); await s.shows(/Nothing sent yet/); await s.pic('requests-empty');
    await s.button('Send'); await s.shows(/It may not connect to “Address 1”/); await s.grant('typed:one'); await s.button('Send'); await s.shows(/Type “Address 1” in Mods/); await address('one', `${h.at}/`);
    // Without storage it works and says what is missing.
    await put('path', '/books'); await s.key('Enter', 13); await status(/^200 OK$/); await s.shows(/may not keep anything/); await s.shows(/"id": 12345678901234567890/); await s.shows(/\d+ ms, 159 bytes/); await s.shows(/Headers \(\d+\)/); assert.ok(!(await s.text()).includes('127.0.0.1'), 'the address is not known to it'); assert.deepEqual(h.heard.map((x) => x.url), ['/books'], 'one press, one call'); await s.grant('storage');
    await put('named', 'Book shop'); await put('path', '/books?page=1'); await s.button('Send'); await status(/^200/); await s.until(async () => (await past())?.length === 2, 'the history is kept'); assert.equal((await store({ op: 'get', key: 'names' })).one, 'Book shop');
    // An answer that is a page is shown as its letters.
    await put('path', '/page'); await s.button('Send'); await s.shows(/<h1>Hello<\/h1>/); assert.deepEqual(await s.inside(`[document.querySelectorAll('h1, #got *, img').length, document.title]`), [0, 'Requests']);
    await put('path', '/gone'); await s.button('Send'); await status(/^404 Not found$/); await put('path', '/picture'); await s.button('Send'); await s.shows(/Not text: 5 bytes/); await put('path', '/none'); await s.button('Send'); await status(/^204/); await s.shows(/has no body/); await put('path', '/away'); await s.button('Send'); await s.shows(/sent on to another address/); await put('path', 'https://example.com/'); await s.button('Send'); await s.shows(/Only a path goes here/);
    // Two presses while it waits are one call.
    const n = h.heard.length; await put('path', '/slow'); await s.button('Send'); await s.button('Send'); await status(/^200/); assert.equal(h.heard.length, n + 1);

    // A sign-in: the desk puts it on. It is in no history, no curl line and nowhere in the page.
    await set('as', 'token'); await put('path', '/me?token=MARKED-q'); await s.button('Send'); await s.shows(/may not use this sign-in/); await s.grant('secret:token-one'); await s.button('Send'); await s.shows(/This sign-in is empty/); const slot = (await s.book.list()).apps.find((a) => a.id === ID).rights.find((r) => r.right === 'secret:token-one').slot; s.book.keys.call({ op: 'put', slot, key: 'MARKED-sign-in-1' });
    await set('method', 'POST'); await put('headers', 'X-Api-Key: MARKED-h'); await put('body', '{"title":"Tides","password":"MARKED-b"}'); await s.button('Send'); await status(/^200/); const last = h.heard.at(-1); assert.deepEqual([last.method, last.url, last.headers.authorization, last.headers['x-api-key'], last.body], ['POST', '/me?token=MARKED-q', 'Bearer MARKED-sign-in-1', 'MARKED-h', '{"title":"Tides","password":"MARKED-b"}']); await s.shows(/"heard": "Bearer \*\*\*"/);
    await s.until(async () => (await past())[0].method === 'POST', 'it is in the history'); assert.ok(!JSON.stringify(await past()).includes('MARKED'), JSON.stringify((await past())[0])); await s.button('Copy as curl'); await s.shows(/Copied\. Fill in \$ADDRESS and \$TOKEN, and what is \*\*\* yourself/); await put('headers', ''); await s.key('v', 86, { commands: ['Paste'] }); const line = await s.inside(`${$('headers')}.value`); assert.match(line, /^curl -L -H "Authorization: Bearer \$TOKEN" -H 'X-Api-Key: \*\*\*'/); assert.ok(!line.includes('MARKED') && !line.includes('127.0.0.1'), line);
    await put('headers', 'Authorization: Bearer x'); await s.button('Send'); await s.shows(/is a sign-in\. Enter it in Mods/);
    // From the history: filled in, not sent
    const before = h.heard.length; await s.button('GET /books?page=1'); await s.shows(/Nothing is sent yet/); assert.equal(await s.inside(`${$('path')}.value`), '/books?page=1'); await s.nap(300); assert.equal(h.heard.length, before); await s.key('Enter', 13, { text: '\r' }); await status(/^200/); assert.equal(h.heard.length, before + 1); await s.key('Tab', 9); await s.ring(); await s.inside('(scrollTo(0, 0), true)'); await s.pic('requests-used');

    await s.phone(true); await s.fits(); await s.phonePic('requests-phone-past'); await put('path', '/books'); await s.button('Send'); await status(/^200/); assert.ok(await s.fits() <= 390); await s.inside(`(document.activeElement.blur(), scrollTo(0, 0), true)`); await s.phonePic('requests-phone');
    await s.button('Clear history'); await s.shows(/Press again to clear/); assert.ok((await past()).length); await s.button('Press again to clear'); await s.until(async () => !(await past()).length, 'it is empty'); await s.phone(true); await s.phonePic('requests-phone-empty'); console.log('ok');
  } finally { s.end(); h.end(); }
};
if (import.meta.main) await logic();
