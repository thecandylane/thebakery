// The File inspector app as the owner sees it, on files this check makes: see example-apps.mjs for how to run it.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, linkSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stage } from './example-apps.mjs';

// What only works things out, by itself: the checksums against Node's own at every edge of a block, and what a kind is told by.
const html = readFileSync(join(import.meta.dirname, '../../apps/bakery.hex/index.html'), 'utf8'), L = new Function(`${/<script id="logic">([\s\S]*?)<\/script>/.exec(html)[1]}; return { summer, MD5, SHA1, SHA256, kindOf, oddName, entropy, stringer, needleOf, placeOf };`)();
for (const n of [0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 128, 4097]) { const b = randomBytes(n); for (const [k, name] of [[L.MD5, 'md5'], [L.SHA1, 'sha1'], [L.SHA256, 'sha256']]) for (const cut of [13, 64, 9999]) { const s = L.summer(k); for (let i = 0; i < n; i += cut) s.add(new Uint8Array(b.subarray(i, i + cut))); assert.equal(s.end(), createHash(name).update(b).digest('hex'), `${name} of ${n}`); } }
const kind = (hex) => L.kindOf(new Uint8Array(Buffer.from(hex, 'hex'))).what, words = (s) => new TextEncoder().encode(s);
assert.deepEqual(['89504e470d0a1a0a', 'cafebabe00000034', 'cafebabe00000002', '7f454c46', '504b0304', '00ff00ff', '', '4d5a'].map(kind), ['PNG picture', 'Java class', 'Mac program for several processors', 'Linux program (ELF)', 'ZIP archive. Office files, apps and jar files are ZIPs too', 'Not a kind this app knows', 'Empty file', 'DOS or Windows program']);
assert.match(L.oddName('a.jpg', L.kindOf(words('MZ and more'))), /another kind/); assert.match(L.oddName('a.pdf', L.kindOf(words('hello there'))), /plain text/); assert.equal(L.oddName('a.docx', L.kindOf(new Uint8Array([0x50, 0x4b, 3, 4]))), ''); assert.equal(L.oddName('a.sh', L.kindOf(words('echo 1'))), '');
assert.equal(L.entropy([5, 0, 0]), 0); assert.equal(L.entropy(Array(256).fill(1)), 8); assert.deepEqual([L.placeOf('0x1F'), L.placeOf('496'), Number.isNaN(L.placeOf('-1'))], [31, 496, true]); assert.equal(L.needleOf('hex', '4d5'), null);

export default async (browser) => {
  const ID = 'bakery.hex', s = await stage(browser, ID, { w: 700, h: 580 });
  const pick = (path) => s.book.press({ op: 'choose', id: ID, name: 'file', path }), rows = () => s.inside(`document.getElementById('rows').innerText`), value = (id, v) => s.inside(`(document.getElementById('${id}').value = ${JSON.stringify(v)}, document.getElementById('${id}').dispatchEvent(new Event('input')), true)`);
  try {
    assert.deepEqual(s.asks, ['files:file']); await s.place(); await s.shows(/may not see your file/); await s.grant('files:file'); await s.button('Look again'); await s.shows(/No file yet/); await s.pic('hex-empty');

    // A file that is made to be nasty: html in its text, two-byte letters, a name of another kind. Nothing of it runs.
    const evil = '<img src=x onerror="document.title=1;window.hit=1">', bytes = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(62), Buffer.from(evil), Buffer.alloc(300), Buffer.from('wide words here', 'utf16le'), Buffer.alloc(20), randomBytes(6000), Buffer.from('NEEDLE'), Buffer.alloc(2000, 65)]), file = join(s.home, '<b>holiday<b>.jpg'); writeFileSync(file, bytes);
    await pick(file); await s.focus(); await s.shows(/<b>holiday<b>\.jpg, 8\.\d KB/); await s.shows(/By its first bytes: DOS or Windows program/); await s.shows(/ends in \.jpg, but the first bytes are of another kind/); await s.shows(/The whole file is read/);
    assert.match(await rows(), /^00000000 {2}4d 5a 00/); await s.pic('hex-bytes');
    await s.button('Checksums'); for (const a of ['sha256', 'sha1', 'md5']) await s.shows(new RegExp(createHash(a).update(bytes).digest('hex')));
    await s.button('Text in it'); await s.shows(/onerror/); await s.shows(/wide words here/); assert.equal(await s.inside(`document.querySelectorAll('img').length + (window.hit ?? 0)`), 0, 'its text is only text'); await s.pic('hex-text');
    await value('only', 'WIDE'); await s.shows(/1 of \d/); await s.press(`document.querySelector('#strings button')`); await s.until(async () => /i·d·e/.test(await rows()), 'it goes to where the text is'); assert.ok(await s.inside(`document.querySelectorAll('#rows mark').length > 10`));
    await s.button('Entropy'); await s.shows(/Whole file: [5-7]\.\d\d of 8 bits/); await s.press(`document.getElementById('bars')`); await s.key('Home', 36); await s.shows(/0 to \d+: \d\.\d\d bits/); for (let i = 0; i < 40; i++) await s.key('ArrowRight', 39); await s.pic('hex-entropy'); const part = Number((await s.inside(`document.getElementById('part').textContent`)).split(' ')[0].replace(',', '')); await s.key('Enter', 13); await s.until(async () => (await rows()).startsWith((part - part % 16).toString(16).padStart(8, '0')), 'Enter shows those bytes');

    // Find, by words and by bytes; not there; jump; the keys
    const hop = async (as, what) => { await s.inside(`(document.getElementById('as').value = '${as}', true)`); await value('what', what); await s.press(`document.getElementById('what')`); await s.key('Enter', 13, { text: '\r' }); };
    await s.press(`document.getElementById('rows')`); await s.key('Home', 36); await s.until(async () => (await rows()).startsWith('00000000'), 'Home is the start'); await hop('text', 'NEEDLE'); await s.shows(new RegExp(`Found at ${(bytes.indexOf('NEEDLE')).toLocaleString('en-US')} `)); await s.key('Enter', 13, { text: '\r' }); await s.shows(/Not from here to the end/); await hop('text', 'NEEDLE'); await s.shows(/Found at/);
    await hop('hex', '4e 45 45 44 4c 45'); await s.shows(/Found at/); await hop('hex', '4e4'); await s.shows(/Bytes are pairs/); await hop('text', 'nowhere at all'); await s.shows(/Not (in this file|from here)/);
    await value('where', '0x40'); await s.button('Go'); await s.until(async () => (await rows()).startsWith('00000040'), 'it jumps'); await value('where', '999999'); await s.button('Go'); await s.shows(/Not a place in this file/); await s.press(`document.getElementById('rows')`); await s.key('PageDown', 34); await s.key('End', 35); await s.until(async () => /AAAA/.test(await rows()), 'End is the end'); assert.match(await s.ring(), /id="rows"/); assert.deepEqual(readFileSync(file), bytes, 'the file is as it was');

    // Changed under it, gone, and one with a second name
    appendFileSync(file, 'more'); await value('where', '0'); await s.button('Go'); await s.button('Read again'); await s.shows(new RegExp(`of ${(bytes.length + 4).toLocaleString('en-US')}`)); await s.shows(/The whole file is read/);
    linkSync(file, join(s.home, 'second')); await s.button('Read again'); await s.shows(/second name elsewhere/); writeFileSync(join(s.home, 'none'), ''); await pick(join(s.home, 'none')); await s.button('Look again'); await s.shows(/Empty file/); await s.shows(/No bytes in it/); await s.button('Checksums'); await s.shows(/d41d8cd98f00b204e9800998ecf8427e/);

    // A big one is not read whole by itself, is found through in parts, and a piece's edge hides nothing.
    const big = join(s.home, 'big.bin'), b = Buffer.alloc(9_000_000, 7); b.write('ACROSS', 1_999_997); writeFileSync(big, b); await pick(big); await s.button('Read again'); await s.shows(/8\.6 MB/); await s.shows(/Not read yet/); await s.button('Bytes'); await value('where', '999997'); await s.button('Go'); await hop('text', 'ACROSS'); await s.shows(/Found at 1,999,997/); await s.button('Read whole file'); await s.shows(/The whole file is read/); await s.button('Checksums'); await s.shows(new RegExp(createHash('sha256').update(b).digest('hex')));
    await pick(file).catch(() => {}); const plainFile = join(s.home, 'holiday.jpg'); writeFileSync(plainFile, bytes); await pick(plainFile); await s.phone(true); await s.shows(/holiday\.jpg/); await s.fits(); await s.phonePic('hex-phone'); for (const v of ['words', 'mix', 'sums']) { await s.inside(`(document.querySelector('[data-view=${v}]').click(), true)`); await s.nap(200); await s.fits(); } await s.inside(`(document.querySelector('[data-view=mix]').click(), true)`); await s.phonePic('hex-phone-entropy');
    await s.grant('files:file', false); await s.phone(true); await s.shows(/may not see your file/); await s.fits(); await s.phonePic('hex-phone-empty');
    console.log('ok');
  } finally { s.end(); }
};
