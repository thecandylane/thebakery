// node --test client/docs-core.check.ts: a document only ever holds what is allowed, in one form.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clean, cleanLook, html, lines, link, LOOK, parts, text, words } from './docs-core.ts';

const PIC = 'a'.repeat(64);
test('what is not allowed is left out, and what is no document is refused', () => {
  assert.deepEqual(clean([{ insert: 'a', attributes: { bold: true, onclick: 'x', link: 'javascript:alert(1)', color: 'url(x)', font: '__proto__', size: '900pt', header: 1 } }, { insert: '\n', attributes: { header: 1, bold: true, list: 'x' } }]),
    [{ insert: 'a', attributes: { bold: true } }, { insert: '\n', attributes: { header: 1 } }]);
  assert.deepEqual(clean([{ insert: { video: 'https://x.example' } }, { insert: { image: 'https://x.example/a.png' } }, { insert: { formula: '<img onerror=1>' } }, { insert: { image: PIC }, attributes: { width: '120', height: '9', onerror: 'x', alt: 'A "cat"' } }]),
    [{ insert: { image: PIC }, attributes: { alt: 'A "cat"', width: '120' } }, { insert: '\n' }]);
  for (const bad of [null, 'x', {}, [{ retain: 1 }], [{ delete: 2 }], [null], { ops: 'x' }]) assert.throws(() => clean(bad), /no document/);
  assert.throws(() => clean([{ insert: 'x'.repeat(2e6 + 1) }]), /too long/);
  for (const l of ['javascript:alert(1)', ' JAVASCRIPT:x', 'data:text/html,x', 'file:///etc/passwd', 'java\nscript:x', '/live/state', 'https://a.example/"><b>', 7]) assert.equal(link(l), null, String(l));
  for (const l of ['https://a.example/b?c=d#e', 'http://a.example', 'mailto:sam@example.com']) assert.equal(link(l), l);
});
test('one form: twice cleaned is the same, line ends and stray letters are put right', () => {
  const a = clean({ ops: [{ insert: 'a' }, { insert: 'b\r\nc\rd\u0000\ufeff\ud800' }, { insert: '\n\n', attributes: { list: 'bullet', header: 2, indent: 3 } }, { insert: 'e' }, { insert: { page: true } }, { insert: 'f' }] });
  assert.deepEqual(a, [{ insert: 'ab\nc\nd\ufffd' }, { insert: '\n\n', attributes: { indent: 3, list: 'bullet' } }, { insert: 'e\n' }, { insert: { page: true } }, { insert: 'f\n' }]);
  assert.deepEqual(clean(a), a); assert.deepEqual(clean([]), [{ insert: '\n' }]); assert.equal(text(a), 'ab\nc\nd\ufffd\n\ne\n\nf');
  assert.deepEqual(cleanLook({ font: 'constructor', size: 900, margin: [1], paper: 'x' }), { ...LOOK, size: 40, margin: [18, 72, 72, 72] });
});
test('lines, tables and words', () => {
  const ops = clean([{ insert: 'one' }, { insert: '\n', attributes: { table: 'r1' } }, { insert: 'two' }, { insert: '\n', attributes: { table: 'r1' } }, { insert: '\n\n', attributes: { table: 'r2' } }, { insert: 'end' }]);
  const p = parts(lines(ops)); assert.equal(p.length, 2); assert.deepEqual('rows' in p[0]! && p[0].rows.map((r) => r.length), [2, 2]);
  assert.equal(words('It\u2019s 1.5 miles \u2014 well-known, \u00e9t\u00e9 \u0434\u0430'), 6); assert.equal(words(' \n'), 0);
});
test('HTML for the clipboard is escaped, and lists are closed', () => {
  const ops = clean([{ insert: '<img src=x onerror=alert(1)>', attributes: { bold: true, link: 'https://a.example/?a=1&b=2' } }, { insert: '\none' }, { insert: '\n', attributes: { list: 'bullet' } }, { insert: 'deep' }, { insert: '\n', attributes: { list: 'ordered', indent: 1 } }, { insert: 'two' }, { insert: '\n', attributes: { list: 'bullet' } }, { insert: 'a<b' }, { insert: '\n', attributes: { 'code-block': true } }, { insert: '$& c' }, { insert: '\n', attributes: { 'code-block': true } }]);
  assert.equal(html(ops), '<p><a href="https://a.example/?a=1&#38;b=2"><strong>&#60;img src=x onerror=alert(1)&#62;</strong></a></p><ul><li>one<ol><li>deep</li></ol></li><li>two</li></ul><pre>a&#60;b\n$&#38; c</pre>');
});
