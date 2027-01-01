// The Compare app: its rules by themselves (against the shortest difference there is, and against the system's own `patch`), then the page as the owner sees it. See apps-three.mjs for how to run it; `node desk/e2e/app-compare.mjs` alone does the first part, with no browser.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { part, stage } from './apps-three.mjs';

const { common, linesOf, compare, words, pairs, patchOf, sorted } = await part('bakery.compare', ['common', 'linesOf', 'compare', 'words', 'pairs', 'patchOf', 'sorted']);
let seed = 4711; const n = (k) => (seed = (seed * 1103515245 + 12345) % 2147483648) % k, one = (l) => l[n(l.length)];

export function logic() {
  // As short as it can be: the length of what is in common, by the slow and sure way
  const longest = (a, b) => { const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0)); for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? 1 + t[i + 1][j + 1] : Math.max(t[i + 1][j], t[i][j + 1]); return t[0][0]; };
  for (let i = 0; i < 30000; i++) {
    const k = 1 + n(6), a = Array.from({ length: n(14) }, () => n(k)), b = Array.from({ length: n(14) }, () => n(k)), to = common(a, b); let last = -1, c = 0;
    to.forEach((j, x) => { if (j < 0) return; assert.ok(j > last && a[x] === b[j], 'in order, and the same'); last = j; c++; }); assert.equal(c, longest(a, b), `${a} / ${b}`);
  }

  // What the patch says is what the system's patch makes of it, to the last byte.
  const dir = mkdtempSync(join(tmpdir(), 'compare-')), line = () => one(['', 'a', 'b', 'the same line', '  indented', 'x = 1;', '-- sign', '++ sign', 'é 😀', '\ttab']);
  try {
    for (let i = 0; i < 60; i++) {
      const end = one(['\n', '\n', '\r\n']), a = Array.from({ length: n(40) }, line), b = a.flatMap((l) => (n(6) ? [l] : one([[], [line()], [l, line()], [line(), line(), l]]))), x = a.join(end) + (a.length && n(3) ? end : ''), y = b.join(end) + (b.length && n(3) ? end : ''), A = linesOf(x), B = linesOf(y), p = patchOf(compare(A, B, false), A, B);
      assert.equal(p === '', x === y); if (!p) continue; writeFileSync(join(dir, 'f'), x); writeFileSync(join(dir, 'p'), p); execFileSync('/usr/bin/patch', ['-s', '-p0', '--binary', join(dir, 'f'), join(dir, 'p')], { cwd: dir, stdio: 'pipe' }); let got = ''; try { got = readFileSync(join(dir, 'f'), 'utf8'); } catch { /* patch takes a file away that became empty */ } assert.equal(got, y, p);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }

  // Spaces, words, pairs
  const rows = (a, b, s) => compare(linesOf(a), linesOf(b), s).map((r) => (r.a === undefined ? `+${r.b}` : r.b === undefined ? `-${r.a}` : `${r.a}=${r.b}`)).join(' ');
  assert.equal(rows('a b\nc\n', 'ab\n c\r\n', true), '0=0 1=1'); assert.equal(rows('a b\nc\n', 'ab\nc\n', false), '-0 +0 1=1'); assert.equal(rows('', 'a', false), '+0'); assert.equal(rows('a', 'a\n', false), '-0 +0');
  assert.deepEqual(words('const a = 1;', 'const b = 1;', false), [[['const ', false], ['a', true], [' = 1;', false]], [['const ', false], ['b', true], [' = 1;', false]]]);
  assert.deepEqual(pairs([0, 1], [0, 1, 2], ['let one = 1', 'let two = 2'], ['something new here', 'let one = 11', 'let two = 22']), [[0, 1], [1, 2]]);

  // JSON by its content
  const eq = (a, b) => sorted(a) === sorted(b);
  assert.ok(eq('{"b":[1,{"d":2,"c":3}],"a":"\\u0041"}', ' {"a":"A", "b":[1.0,{"c":30e-1,"d":2}]}')); assert.ok(!eq('[1,2]', '[2,1]')); assert.ok(!eq('12345678901234567890', '12345678901234567891')); assert.ok(!eq('{"a":1,"a":2}', '{"a":2}')); assert.ok(eq('0.10', '1e-1') && eq('-0.0', '0') && eq('100', '1E2') && !eq('1e400', '1e401') && !eq('"1"', '1') && !eq('1', '-1')); assert.equal(sorted('{"b":1.50,"a":[]}'), '{\n  "a": [],\n  "b": 1.5\n}\n');
  for (const t of ['0.001', '123.456', '-7', '1200', '1e21', '5e-7', '0.5e1']) assert.equal(Number(sorted(t)), Number(t), t);
  for (const [t, why] of [['{"a":1,}', 'line 1, character 8: a key in quotes is missing'], ['[1,\n 2', 'line 2, character 3: a , or a ] is missing'], ['{"a" 1}', 'line 1, character 6: a : is missing'], ['01', 'line 1, character 1: no value can begin here'], ['["a\nb"]', 'line 1, character 2: a text in quotes that is not right, or has no end'], ['1 2', 'line 1, character 3: there is more after the end'], ['[', 'line 1, character 2: it ends too early']]) assert.throws(() => sorted(t), { message: why });
  for (let i = 0; i < 3000; i++) { const t = Array.from({ length: 1 + n(7) }, () => one(['{', '}', '[', ']', ',', ':', '"a"', '1', '-', '.5', 'true', 'nul', ' ', '"\\x"', '1e5'])).join(''); let ok = true; try { JSON.parse(t); } catch { ok = false; } if (t.trim()) assert.equal((() => { try { sorted(t); return true; } catch { return false; } })(), ok, t); }
  assert.throws(() => sorted('['.repeat(200000)), /nested too deeply/);

  // 5,000 lines, a few changed; every one another; and all of them in another order, which is the worst there is
  const many = Array.from({ length: 5000 }, (_, i) => `line ${i} of the file`), text = (l) => linesOf(l.map((x) => `${x}\n`).join('')), took = (a, b) => { const t = performance.now(), r = compare(text(a), text(b), false); return [performance.now() - t, r.length]; };
  const mixed = [...many]; for (let i = mixed.length - 1; i > 0; i--) { const j = n(i + 1); [mixed[i], mixed[j]] = [mixed[j], mixed[i]]; }
  const times = [took(many, many.map((l, i) => (i % 100 ? l : `${l}!`))), took(many, many.map((l) => `${l}!`)), took(many, mixed)]; for (const [ms] of times) assert.ok(ms < 1500, `${times}`);
  console.log(`compare: 30,000 as short as can be, 60 patches applied; 5,000 lines in ${times.map(([ms]) => `${ms.toFixed(0)} ms`).join(', ')} (some changed, all changed, all mixed up)`);
}
export default async (browser) => {
  logic(); const ID = 'bakery.compare', s = await stage(browser, ID, { w: 900, h: 640 }), $ = (id) => `document.getElementById('${id}')`, sum = () => s.inside(`${$('sum')}.textContent`), says = (like) => s.until(async () => like.test(await sum()), sum);
  const put = async (id, words) => { await s.press($(id)); await s.inside(`(${$(id)}.select(), true)`); await s.type(words); }, rows = () => s.inside(`[...document.querySelectorAll('#out .r')].map((r) => r.innerText.replace(/\\s+/g, ' ').trim())`);
  const pick = async (name, body) => { const path = join(s.home, `${name}.txt`); writeFileSync(path, body); await s.book.press({ op: 'choose', id: ID, name, path }); return path; };
  try {
    assert.deepEqual(s.asks, ['files:before', 'files:after']); await s.place(); await s.shows(/Paste a text on each side/); await s.pic('compare-empty');
    await put('before', 'Tomato soup\n\n4 tomatoes\n1 onion\nsalt\n\nCook for 20 minutes.\nServe warm.\n'); await put('after', 'Tomato soup\n\n6 tomatoes\n1 onion\nsalt\nbasil\n\nCook for 25 minutes.\nServe warm.\n'); await says(/^2 lines removed, 3 lines added\.$/);
    assert.deepEqual(await s.inside(`[...document.querySelectorAll('#out b')].map((b) => b.textContent)`), ['4', '6', '20', '25'], 'the words that changed'); await s.pic('compare-side'); await s.press($('side')); assert.equal(await s.inside(`${$('out')}.className`), ''); await s.pic('compare-one'); await s.press($('side'));
    await s.button('Next change'); await says(/Change 1 of 3/); await s.ring(); await s.key('n', 78, { text: 'n' }); await says(/Change 2 of 3/);
    await s.button('Copy as patch'); await says(/The patch is copied/); const patch = await s.inside(`${$('patched')}.value`); assert.match(patch, /^--- before\n\+\+\+ after\n@@ -1,8 \+1,9 @@\n/); await s.press($('after')); await s.inside(`(${$('after')}.select(), true)`); await s.key('v', 86, { commands: ['Paste'] }); assert.equal(await s.inside(`${$('after')}.value`), patch, 'what was copied is what is pasted');
    await put('before', 'a  b\n<i>x</i>\n'); await put('after', 'a b\n<i>x</i>\n'); await says(/1 line removed/); assert.equal(await s.inside(`document.querySelectorAll('main i:not(.r > i)').length`), 0, 'a text is a text'); await s.press($('spaces')); await says(/^The same but for spaces\.$/); await s.press($('spaces'));
    await put('before', '{"b": 1, "a": [1, 2]}'); await put('after', '{"a": [1, 2],\n "b": 1.0}'); await s.press($('json')); await says(/^The same content\.$/); await put('after', '{"a": [2, 1], "b": 1}'); await says(/Keys are in the order/); await put('after', '{"a": }'); await says(/“After” is not JSON: line 1, character 7: no value can begin here/); await s.press($('json'));

    // Two files, to look at and no more
    await s.button('Read file before'); await s.shows(/It may not see a file/); await s.grant('files:before'); await s.grant('files:after'); await s.button('Read file before'); await s.shows(/Choose “File before” in Mods/);
    const many = Array.from({ length: 5000 }, (_, i) => `${i % 7 ? '  ' : ''}line ${i} of a long file`); await pick('before', `${many.join('\r\n')}\r\n`); await pick('after', `${many.map((l, i) => (i % 250 === 9 ? `${l}, changed` : l)).join('\r\n')}\n`);
    await s.button('Read file before'); await s.shows(/File before, changed/); const t0 = Date.now(); await s.button('Read file after'); await says(/^21 lines removed, 21 lines added\.$/); const took = Date.now() - t0; assert.ok(took < 3000, `${took} ms`); await s.shows(/␍/); await s.shows(/\d+ same lines/); const folded = (await rows()).length; assert.ok(folded < 400); await s.press(`document.querySelector('.gap')`); assert.ok((await rows()).length > folded, 'a fold opens'); await s.ring().catch(() => {});
    // All 5,000 changed: the most there is to draw
    await pick('after', many.map((l) => `${l} now`).join('\n')); const t1 = await s.inside('performance.now()'); await s.button('Read file after'); await says(/^5000 lines removed, 5000 lines added\.$/); const most = await s.inside(`(() => { const t = performance.now(); ${$('side')}.click(); document.body.offsetHeight; const u = performance.now(); ${$('side')}.click(); return u - t; })()`); assert.ok(most < 3000, `${most} ms`);
    await pick('after', Buffer.from([0xff, 0xfe, 1, 0])); await s.button('Read file after'); await s.shows(/not UTF-8 text/);

    await s.phone(true); await s.fits(); assert.equal(await s.inside(`${$('side')}.checked`), false, 'one column where it is narrow'); await s.phonePic('compare-phone-empty'); await put('before', 'Milk\nBread\nApples, red\n'); await put('after', 'Milk\nApples, green\nTea\n'); await says(/2 lines removed, 2 lines added/); assert.ok(await s.fits() <= 390); await s.inside(`(document.activeElement.blur(), scrollTo(0, 0), true)`); await s.phonePic('compare-phone');
    console.log(`ok: 5,000 lines from a press to the result ${took} ms; all 5,000 changed drawn in ${most.toFixed(0)} ms`);
  } finally { s.end(); }
};
if (import.meta.main) logic();
