// The Regex app: its own matcher against the RegExp of this machine, then the page as the owner sees it. See apps-three.mjs for how to run it; `node desk/e2e/app-regex.mjs` alone does the first part, with no browser.
import assert from 'node:assert/strict';
import { part, stage } from './apps-three.mjs';

const { search, swapped, explain } = await part('bakery.regex', ['search', 'swapped', 'explain']);
const mine = (p, f, t) => { const j = search(p, f, t); while (j.next(1000)); return j; };
const theirs = (p, f, t) => {
  const re = new RegExp(p, `${f}d`), out = [];
  for (let i = 0; i < 5000; i++) { const m = re.exec(t); if (!m) break; out.push([...m.indices].flatMap((x) => x ?? [-1, -1])); if (!f.includes('g')) break; if (m[0] === '') re.lastIndex += f.includes('u') && t.codePointAt(re.lastIndex) > 0xFFFF ? 2 : 1; }
  return out;
};
const same = (p, f, t) => {
  const j = mine(p, f, t), hits = j.hits.map((h) => h.flatMap((_, i) => (i % 2 ? [] : h[i] < 0 || h[i + 1] < 0 ? [-1, -1] : [h[i], h[i + 1]])));
  assert.deepEqual(hits, theirs(p, f, t), `/${p}/${f} on ${JSON.stringify(t)}`);
  if (!f.includes('y')) for (const s of ['[$1|$&|$2]', "$`-$'-$$", '$10$01$00$3', '$<a>$<zz>']) assert.equal(swapped(t, j, s), t.replace(new RegExp(p, f), s), `/${p}/${f} ${s}`);
  assert.ok(JSON.stringify(explain(p, f)).length > 2);
};

export function logic() {
  // Each kind once, by hand
  for (const [p, f, ...texts] of [
    ['(\\d{4})-(\\d\\d)-(\\d\\d)', 'g', 'from 2026-01-02 to 2026-03-04'], ['(?<a>\\w+)@(?<b>[\\w.]+)', 'g', 'a@b.c, dd@ee'], ['a|ab|abc', 'g', 'abcabab'], ['(a|ab)(c|bcd)(d*)', 'g', 'abcd'], ['(z)((a+)?(b+)?(c))*', '', 'zaacbbbcac'], ['(?=(a+))a*b\\1', '', 'baaabac'], ['(?!foo)...', 'g', 'foobar'], ['(.*?)a(?!(a+)b\\2c)\\2(.*)', '', 'baaabaac'],
    ['(?<=(\\d+)(\\d+))$', '', '1053'], ['(?<=\\1(a))b', '', 'aab'], ['(?<!\\$)\\b\\d+', 'g', '$1 22 $33 4'], ['(?<=^|,)[^,]*', 'g', 'a,,b'], ['(a*)*', 'g', 'baac'], ['(?:a?)*?b', 'g', 'aab'], ['(?:a|())*?c', 'g', 'aac'], ['(a*?){2,3}', 'g', 'aaaa'], ['(?:){3}x', '', 'x'], ['^.*$', 'gm', 'one\r\ntwo\u2028three'], ['.', 'gs', 'a\nb'], ['\\b', 'gi', 'a ſ K b'], ['\\b', 'giu', 'a ſ K b'],
    ['\\u{1F600}|\\p{L}', 'gu', '😀é1'], ['.', 'gu', '😀a\uD83D'], ['.', 'g', '😀a'], ['[^a]', 'gu', '😀a😀'], ['.*(.)', 'gu', '😀😀'], ['(?<=😀)a', 'gu', '😀a'], ['(😀)\\1', 'gu', '😀😀😀'], ['', 'gu', '😀a'], ['', 'g', '😀a'], ['ß|ſ|ẞ', 'gi', 'sSßẞſ'], ['s', 'giu', 'sSſ'], ['(s)\\1', 'giu', 'sſ Ss'], ['(s)\\1', 'gi', 'sſ Ss'],
    ['\\1(a)', 'g', 'aa'], ['\\8\\101\\7', 'g', '8A\x07'], ['a{,3}', 'g', 'a{,3}'], ['{', 'g', '{'], ['a{2', 'g', 'a{2'], [']', 'g', ']'], ['\\c', 'g', '\\c'], ['\\cA\\x41\\u0042', 'g', '\x01AB'], ['\\k<a>', 'g', 'k<a>'], ['(?=a)*b', 'g', 'aab'], ['[\\b]', 'g', '\b'], ['[]', 'g', 'a'], ['[^]', 'g', 'a\n'], ['[a\\]b]', 'g', 'a]b'], ['a', 'gy', 'aaba'], ['a', 'y', 'ba'], ['(?i:a)b', 'g', 'AbABab'], ['(?-i:a)b', 'gi', 'AbaB'], ['(?s-m:^.$)', 'gm', '\n'], ['(?:(?<a>x)|(?<a>y))\\k<a>', 'g', 'xxyyxy'], ['a{0}b', 'g', 'ab'], ['(a{2,}?)(a*)', 'g', 'aaaaa'], ['(?:(a)|b)*', 'g', 'ab'], ['(?:(?=(a))a|b)*', 'g', 'abab'], ['(?<!(a)b)c', 'g', 'abc c'],
  ]) for (const t of texts) same(p, f, t);

  // and thousands by chance, from a number that is always the same
  let seed = 12345; const n = (k) => (seed = (seed * 1103515245 + 12345) % 2147483648) % k, one = (l) => l[n(l.length)];
  const atom = (d, back) => { const k = n(d > 0 ? 17 : 10); return k < 4 ? one(['a', 'b', 'c', 'A']) : k < 5 ? '.' : k < 6 ? one(['[ab]', '[^a]', '\\w', '\\W', '[a-c]', '\\s']) : k < 7 ? one(['\\b', '\\B', '^', '$']) : k < 9 ? one(['\\1', '\\2', '\\3', 'é', '\\u0061']) : k < 10 ? '' : k < 14 ? `(${either(d - 1)})` : k < 15 ? `(?:${either(d - 1)})` : `(${one(['?=', '?!', '?<=', '?<!'])}${either(d - 1)})`; };
  const many = (a) => (!a || /^(\\[bB]|\^|\$|\(\?[=!<])/.test(a) ? a : a + one(['', '', '', '*', '+', '?', '*?', '+?', '??', '{2}', '{1,2}', '{0,2}?', '{2,}']));
  const row = (d) => Array.from({ length: 1 + n(3) }, () => many(atom(d))).join(''), either = (d) => (n(3) ? row(d) : `${row(d)}|${row(d)}`);
  let tried = 0; for (let i = 0; i < 12000; i++) {
    const p = either(3), f = `${one(['g', 'g', ''])}${one(['', 'i'])}${one(['', 'm'])}${one(['', 's'])}${one(['', 'u'])}${one(['', '', '', 'y'])}`, t = Array.from({ length: n(9) }, () => one(['a', 'b', 'c', 'A', 'B', ' ', '\n', 'é', '😀'])).join('');
    try { new RegExp(p, f); } catch { continue; } same(p, f, t); tried++;
  }
  assert.ok(tried > 8000, `${tried}`);

  // One that runs away gives the turn back every time, in time; and one that is long but right comes to its end.
  const j = search('(a+)+$', 'g', `${'a'.repeat(50000)}!`); let worst = 0; const cpu = () => process.cpuUsage().user / 1000;   // its own time: a busy machine may let it wait
   for (let i = 0; i < 40; i++) { const t = cpu(); assert.equal(j.next(12), true, 'it is not done'); worst = Math.max(worst, cpu() - t); } assert.ok(worst < 120, `${worst} ms at a time`);
  for (const p of ['(a|a)*$', '(a*)*b', '(.*)(.*)(.*)(.*)x$', '(?=(a+)+$)b', '(a+)\\1+$']) { const k = search(p, 'g', `${'a'.repeat(3000)}!`), t = cpu(); k.next(12); assert.ok(cpu() - t < 120, p); }
  const long = 'word 2026-01-02, '.repeat(6000), t0 = performance.now(); assert.equal(mine('(\\d+)-(\\d+)', 'g', long).hits.length, 6000); const took = performance.now() - t0; assert.ok(took < 1500, `${took} ms`);
  assert.deepEqual(explain('^(?<y>\\d{4})-[a-c_]+?$', ''), [['the start of the text', []], ['group 1, “y”:', [['a digit, 0 to 9: exactly 4 times', []]]], ['“-”', []], ['one of “a” to “c”, “_”: once or more, as few as it can', []], ['the end of the text', []]]);
  console.log(`matcher: ${tried} patterns by chance as RegExp has them, a runaway gives back after ${worst.toFixed(0)} ms, 100,000 characters in ${took.toFixed(0)} ms`);
}
export default async (browser) => {
  logic(); const ID = 'bakery.regex', s = await stage(browser, ID, { w: 720, h: 640 }), $ = (id) => `document.getElementById('${id}')`, store = (b) => s.book.call(ID, 'bakery.store', b, { kind: 'owner' });
  const put = async (id, words) => { await s.press($(id)); await s.inside(`(${$(id)}.select(), true)`); if (words) await s.type(words); else await s.key('Backspace', 8); }, count = () => s.inside(`${$('count')}.textContent`), marks = () => s.inside(`[...document.querySelectorAll('#marks mark')].map((m) => m.textContent)`);
  try {
    assert.deepEqual(s.asks, ['storage']); await s.place(); await s.shows(/Type a pattern/); await s.shows(/JavaScript's patterns/); await s.pic('regex-empty');
    // What the sealed page lets a script do: no worker, of either kind. So the matcher has to stop by itself.
    await s.inside(`(() => { const x = document.createElement('script'); x.textContent = "for (const [k, u] of [['blob', URL.createObjectURL(new Blob(['postMessage(1)']))], ['data', 'data:text/javascript,postMessage(1)']]) { const say = (v) => document.body.setAttribute('data-w' + k, v); try { const w = new Worker(u); w.onmessage = () => say('runs'); w.onerror = () => say('refused'); } catch { say('refused'); } }"; document.body.append(x); return true; })()`);
    await s.until(() => s.inside(`document.body.dataset.wblob && document.body.dataset.wdata`), 'the workers answered'); assert.deepEqual(await s.inside(`[document.body.dataset.wblob, document.body.dataset.wdata]`), ['refused', 'refused']);

    await put('pattern', '(?<year>\\d{4})-(\\d\\d)'); await s.shows(/Now type or paste a text/); await put('text', 'Ship on 2026-03, review on 2026-04.\n<b>not</b> a page'); await s.until(async () => await count() === '2 matches.', count); assert.deepEqual(await marks(), ['2026-03', '2026-04']); await s.shows(/Group “year” 2026/); await s.shows(/a digit, 0 to 9: exactly 4 times/); assert.equal(await s.inside(`document.querySelectorAll('main b:not(.hit b)').length`), 0, 'the text is text');
    // The marks lie under the letters: the copy and the field break their lines at the same places.
    const same = await s.inside(`(() => { const a = ${$('marks')}, b = ${$('text')}; return [a.clientWidth === b.clientWidth, b.scrollHeight <= b.clientHeight + 1, getComputedStyle(a).font === getComputedStyle(b).font]; })()`); assert.deepEqual(same, [true, true, true]);
    await put('swap', '$2/$<year>'); await s.until(() => s.inside(`${$('result')}.textContent.startsWith('Ship on 03/2026, review on 04/2026.')`), 'it is replaced'); await s.button('Copy'); await s.shows(/Copied\./); await s.pic('regex-used');
    await s.press($('f-g')); await s.until(async () => /^1 match\. For all/.test(await count()), count); await s.press($('f-g')); await put('pattern', '(\\d'); await s.shows(/Not a pattern yet: Unterminated group/); assert.equal(await s.inside(`${$('keep')}.disabled`), true); await put('pattern', 'zzz'); await s.until(async () => await count() === 'No match.', count);

    // It may not store: it says so and works. Then it may, and what is kept has no test text in it.
    await put('pattern', '\\bon\\b'); await s.button('Keep this pattern'); await s.shows(/may not keep anything/); await s.grant('storage'); await put('pattern', 'later'); await s.button('Keep this pattern'); await s.until(async () => (await store({ op: 'get', key: 'kept' }))?.length === 2, 'both are kept'); assert.deepEqual(await store({ op: 'get', key: 'kept' }), [{ source: 'later', flags: 'g' }, { source: '\\bon\\b', flags: 'g' }]); await s.button('Remove /later/g'); await s.until(async () => (await store({ op: 'get', key: 'kept' })).length === 1, 'one is removed'); assert.doesNotMatch(await s.text(), /may not keep/);
    await put('pattern', 'x'); await s.button('/\\bon\\b/g'); await s.until(async () => (await marks()).length === 2, 'it is back'); await s.key('Tab', 9); await s.ring();

    // One that runs away: the window lives, typing goes on, and it ends.
    await s.inside(`(() => { document.body.dataset.gap = 0; let last = performance.now(); const tick = (t) => { const n = performance.now(); document.body.dataset.gap = Math.max(document.body.dataset.gap, n - last); last = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick); return true; })()`);
    await put('text', `${'a'.repeat(20000)}!`); await s.nap(500); await s.inside('(document.body.dataset.gap = 0, true)'); const t0 = Date.now(); await put('pattern', '(a+)+$'); await s.press($('swap')); await s.type('typed meanwhile'); assert.match(await s.inside(`${$('swap')}.value`), /typed meanwhile/); await s.until(async () => /^Not finished: stopped after 2 seconds/.test(await count()), count, 20000); const gap = Number(await s.inside('document.body.dataset.gap')), took = Date.now() - t0; assert.ok(gap < 400, `it stood still for ${gap} ms`); await s.pic('regex-runaway');
    await put('pattern', 'a!'); await s.until(async () => await count() === '1 match.', count);

    await s.place(); await s.shows(/bon/); await s.phone(true); await s.fits(); await s.phonePic('regex-phone-empty'); await put('pattern', '(\\w+)@(\\w+)'); await put('text', 'Write to ada@example or to lin@example today.'); await s.until(async () => await count() === '2 matches.', count); assert.ok(await s.fits() <= 390); await s.inside(`(document.activeElement.blur(), scrollTo(0, 0), true)`); await s.phonePic('regex-phone');
    await s.button('Remove /\\bon\\b/g'); await s.until(async () => (await store({ op: 'get', key: 'kept' })).length === 0, 'it is gone'); console.log(`ok: a runaway pattern ended after ${took} ms, the longest standstill ${gap.toFixed(0)} ms`);
  } finally { s.end(); }
};
if (import.meta.main) logic();
