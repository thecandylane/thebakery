// node --test desk/docs-files.check.ts: files into documents and back, with made-up words. The PDF and textutil run for real, on a Mac.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { clean, cleanLook, LOOK, text } from '../client/docs-core.ts';
import type { Op } from '../client/docs-core.ts';
import { fromHtml, pdf, pixels, readFileAs, sheet, word } from './docs-files.ts';
import { fromMarkdown, toMarkdown } from './docs-md.ts';
import { readWord, unzip, xml, zip } from './docs-word.ts';

const mac = process.platform === 'darwin' ? {} : { skip: 'only on a Mac' }, PIC = 'a'.repeat(64), none = async () => null, no = async (): Promise<string> => { throw new Error('none'); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
export const resume = (jobs = 4): Op[] => {
  const o: Op[] = [{ insert: 'Robin Sample', attributes: { bold: true, size: '16pt' } }, { insert: '\n', attributes: { align: 'center' } }, { insert: 'Springfield \u00b7 555-0100 \u00b7 ' }, { insert: 'robin@example.com', attributes: { link: 'mailto:robin@example.com' } }, { insert: '\n', attributes: { align: 'center', after: '6pt' } }];
  const head = (s: string) => o.push({ insert: s, attributes: { bold: true } }, { insert: '\n', attributes: { rule: 'under', after: '3pt' } });
  head('EDUCATION'); o.push({ insert: 'Example State University', attributes: { bold: true } }, { insert: { tab: 'right' } }, { insert: 'May 2025\n' }, { insert: 'Bachelor of Science in Baking Technology', attributes: { italic: true } }, { insert: '\n', attributes: { after: '6pt' } }); head('EXPERIENCE');
  for (let i = 0; i < jobs; i++) {
    o.push({ insert: `Oven Company ${i + 1}`, attributes: { bold: true } }, { insert: { tab: 'right' } }, { insert: `Jan 20${18 + i} \u2013 Dec 20${18 + i}\n` }, { insert: 'Junior Baker', attributes: { italic: true } }, { insert: '\n' });
    for (const s of ['Baked four hundred loaves each morning and kept the ovens at an even heat through the winter, with a crew of three.', 'Wrote the plan for flour and butter that cut what was thrown away by 18 percent in the first half of the year.', 'Taught six new helpers how to shape, score and proof.']) o.push({ insert: s }, { insert: '\n', attributes: { list: 'bullet' } });
    o.push({ insert: '\n' });
  }
  head('SKILLS'); o.push({ insert: 'Tools: ', attributes: { bold: true } }, { insert: 'mixers, deck ovens, scales, spreadsheets' });
  return clean(o);
};
export const TIMES = cleanLook({ font: 'times', size: 11, line: 1.15, gap: 0, head: 'plain', margin: [54, 54, 54, 54] });

test('a resume in Times New Roman 11 pt stays on one page, and one line more than fits begins the second', mac, async () => {
  const d = { title: 'Resume', look: TIMES, delta: resume(4) }, r = await pdf(d, none); assert.equal(r.data.toString('latin1', 0, 5), '%PDF-'); assert.equal(r.pages, 1); assert.match(r.data.toString('latin1'), /TimesNewRoman/); assert.match(r.data.toString('latin1'), /mailto:robin/);
  // 54 lines of 12.65 points are 683.1 of the 684 that a page holds
  assert.match((await pdf({ title: 'x', look: { ...LOOK, paper: 'a4' }, delta: clean([]) }, none)).data.toString('latin1'), /\/MediaBox ?\[0 0 595 842\]/, 'the paper of the document, not that of the system'); const all = (n: number) => ({ title: 'x', look: TIMES, delta: clean([{ insert: 'line\n'.repeat(n) }]) }); assert.equal((await pdf(all(54), none)).pages, 1); assert.equal((await pdf(all(55), none)).pages, 2);
});
test('a PDF with everything in it', mac, async () => {
  const delta = clean([{ insert: 'Title' }, { insert: '\n', attributes: { header: 1 } }, { insert: 'a' }, { insert: '\n', attributes: { table: 'r1' } }, { insert: 'b' }, { insert: '\n', attributes: { table: 'r1' } }, { insert: 'c' }, { insert: '\n\n', attributes: { table: 'r2' } }, { insert: 'let x' }, { insert: '\n', attributes: { 'code-block': true } }, { insert: 'said' }, { insert: '\n', attributes: { blockquote: true } }, { insert: { image: PIC }, attributes: { width: '40' } }, { insert: '\n' }, { insert: { page: true } }, { insert: 'second \ud83c\udf5e' }]);
  assert.equal((await pdf({ title: 'T "x" \\ (y)', look: LOOK, delta }, async () => ({ type: 'image/png', data: PNG }))).pages, 2); assert.equal((await pdf({ title: '', look: LOOK, delta: clean([]) }, none)).pages, 1);
  assert.equal((await pdf({ title: 'x', look: LOOK, delta: clean([{ insert: { image: PIC } }]) }, async () => ({ type: 'image/png', data: Buffer.from('broken') }))).pages, 1, 'a broken picture stops nothing');
  assert.equal((sheet({ title: '', look: LOOK, delta: clean([{ insert: 'a' }, { insert: '\n', attributes: { list: 'ordered' } }, { insert: 'b' }, { insert: '\n', attributes: { list: 'ordered', indent: 1 } }, { insert: 'c' }, { insert: '\n', attributes: { list: 'ordered' } }]) }, String) as any).paras.map((p: any) => p.runs[0].s).join(''), '\t1.\t\ta.\t\t2.\t');
});

const full = clean([{ insert: 'Big' }, { insert: '\n', attributes: { header: 2 } }, { insert: 'plain ' }, { insert: 'bold', attributes: { bold: true } }, { insert: ' it', attributes: { italic: true } }, { insert: ' un', attributes: { underline: true } }, { insert: ' st', attributes: { strike: true } }, { insert: ' red', attributes: { color: '#c80000' } }, { insert: ' mark', attributes: { background: '#fff475' } }, { insert: ' large', attributes: { size: '20pt' } }, { insert: ' face', attributes: { font: 'georgia' } }, { insert: ' code', attributes: { code: true } }, { insert: ' link', attributes: { link: 'https://a.example/?a=1&b=2' } },
  { insert: '\n', attributes: { align: 'justify' } }, { insert: 'left' }, { insert: { tab: 'right' } }, { insert: 'right' }, { insert: '\n', attributes: { rule: 'under' } }, { insert: 'one' }, { insert: '\n', attributes: { list: 'bullet' } }, { insert: 'deep' }, { insert: '\n', attributes: { list: 'ordered', indent: 1 } }, { insert: 'two' }, { insert: '\n', attributes: { list: 'bullet' } }, { insert: 'todo' }, { insert: '\n', attributes: { list: 'unchecked' } }, { insert: 'done' }, { insert: '\n', attributes: { list: 'checked' } },
  { insert: 'a <b> & "c"' }, { insert: '\n', attributes: { table: 'r1' } }, { insert: 'B' }, { insert: '\n', attributes: { table: 'r1' } }, { insert: 'C' }, { insert: '\n', attributes: { table: 'r2' } }, { insert: '\n', attributes: { table: 'r2' } }, { insert: 'x = 1' }, { insert: '\n', attributes: { 'code-block': true } }, { insert: '  y' }, { insert: '\n', attributes: { 'code-block': true } }, { insert: 'wise' }, { insert: '\n', attributes: { blockquote: true } }, { insert: { image: PIC }, attributes: { width: '40', alt: 'A dot' } }, { insert: '\nbefore\n' }, { insert: { page: true } }, { insert: 'after' }, { insert: '\n', attributes: { indent: 2 } }]);
const rows = (o: Op[]) => JSON.parse(JSON.stringify(o).replace(/"table":"\w+"/g, '"table":"r"')) as Op[];
test('.docx: out and in again is the same document', async () => {
  for (const [delta, look] of [[full, LOOK], [resume(4), TIMES], [full, cleanLook({ font: 'verdana', size: 10, line: 2, gap: 12, paper: 'a4', margin: [36, 40, 50, 60] })]] as const) {
    const b = await word({ title: 'A & B', look, delta }, async () => ({ type: 'image/png', data: PNG })), r = await readWord(b, async (p) => { assert.ok(p.equals(PNG)); return PIC; });
    assert.deepEqual(rows(r.delta), rows(delta)); assert.deepEqual({ ...r.look, head: look.head }, look); assert.equal(r.title, 'A & B'); assert.deepEqual(r.left, []);
  }
});
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"';
const docx = (body: string, more: [string, string][] = []) => zip([['word/document.xml', `<?xml version="1.0"?><w:document ${W}><w:body>${body}</w:body></w:document>`], ...more]);
test('.docx as Word writes it: styles on styles, fields, tracked changes, headers', async () => {
  const styles = `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="a"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="H"><w:name w:val="Heading 1"/><w:basedOn w:val="a"/><w:pPr><w:spacing w:before="240"/></w:pPr><w:rPr><w:b/><w:caps/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="L"><w:name w:val="List Bullet"/><w:basedOn w:val="a"/><w:pPr><w:numPr><w:numId w:val="4"/></w:numPr><w:contextualSpacing/></w:pPr></w:style></w:styles>`;
  const numbering = `<w:numbering ${W}><w:abstractNum w:abstractNumId="9"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="\uf0b7"/></w:lvl></w:abstractNum><w:num w:numId="4"><w:abstractNumId w:val="9"/></w:num></w:numbering>`, rels = '<Relationships><Relationship Id="rId1" Target="https://a.example/"/><Relationship Id="rId2" Target="header1.xml"/><Relationship Id="rId3" Target="file:///etc/passwd" TargetMode="External"/></Relationships>';
  const r = await readWord(docx(`<w:p><w:pPr><w:pStyle w:val="H"/></w:pPr><w:r><w:t>Work</w:t></w:r></w:p><w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="9000"/></w:tabs></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Oven Company </w:t></w:r><w:r><w:rPr><w:b w:val="0"/></w:rPr><w:tab/><w:t>2024</w:t></w:r></w:p><w:p><w:pPr><w:pStyle w:val="L"/></w:pPr><w:r><w:t>first</w:t></w:r></w:p><w:p><w:pPr><w:pStyle w:val="L"/></w:pPr><w:ins><w:r><w:t>new </w:t></w:r></w:ins><w:del><w:r><w:delText>old</w:delText></w:r></w:del><w:hyperlink r:id="rId1"><w:r><w:t>site</w:t></w:r></w:hyperlink><w:hyperlink r:id="rId3"><w:r><w:t xml:space="preserve"> bad</w:t></w:r></w:hyperlink></w:p><w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> HYPERLINK "https://b.example/" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>field</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r><w:r><w:br/><w:t>next line</w:t></w:r><w:r><w:rPr><w:vanish/></w:rPr><w:t>hidden</w:t></w:r></w:p><w:sectPr><w:headerReference r:id="rId2"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr>`,
    [['word/styles.xml', styles], ['word/numbering.xml', numbering], ['word/_rels/document.xml.rels', rels], ['word/header1.xml', `<w:hdr ${W}><w:p><w:r><w:t>Page</w:t></w:r></w:p></w:hdr>`]]), no);
  assert.deepEqual(r.look, { font: 'times', size: 11, line: 1.15, gap: 0, head: 'plain', paper: 'letter', margin: [36, 36, 36, 36] }); assert.deepEqual(r.left, ['header']);
  assert.deepEqual(r.delta, [{ insert: 'WORK' }, { insert: '\n', attributes: { before: '12pt', header: 1 } }, { insert: 'Oven Company ', attributes: { bold: true } }, { insert: { tab: 'right' } }, { insert: '2024\nfirst' }, { insert: '\n', attributes: { list: 'bullet' } }, { insert: 'new ' }, { insert: 'site', attributes: { link: 'https://a.example/' } }, { insert: ' bad' }, { insert: '\n', attributes: { list: 'bullet' } }, { insert: 'field', attributes: { link: 'https://b.example/' } }, { insert: '\nnext line\n' }]);
});
test('a bad file is refused, and none can grow or reach out', async () => {
  for (const b of [Buffer.from('hello'), Buffer.alloc(40), zip([['x', 'y']]), docx('').subarray(0, 60), docx('<!DOCTYPE a [<!ENTITY b "c">]>')]) await assert.rejects(readWord(b, no));
  const bomb = zip([['word/document.xml', Buffer.alloc(6e7)]]); assert.ok(bomb.length < 1e5); await assert.rejects(readWord(bomb, no), /too big/); assert.throws(() => xml('<a>'.repeat(1000)), /too big/);
  await assert.rejects(readWord(docx('<w:p/>').fill(0xff, 20, 60), no)); assert.equal(unzip(docx('<w:p/>'))('../../etc/passwd'), null); await assert.rejects(readFileAs('a.exe', Buffer.from('x'), no), /Only/); await assert.rejects(readFileAs('a.txt', Buffer.from([65, 0, 66]), no), /no words/);
});
test('Markdown: in, out, and the same again', () => {
  const md = '# Plan\n\nWe **bake** at *dawn*, see [the list](https://a.example/x) and `rm *`. 2 \\* 3 is 6 &amp; more.\n\n- [x] flour\n- [ ] eggs\n- salt\n    1. fine\n    2. rough\n\n> wise\n>\n> words\n\n```\na  b\n\n*c*\n```\n\n| Who | When |\n| --- | :-: |\n| Sam | 09:00 |\n\n<!-- page -->\n\n1\\. not a list\n';
  const d = fromMarkdown(md); assert.deepEqual(d.filter((o) => o.attributes?.list).map((o) => [o.attributes!.list, o.attributes!.indent]), [['checked', undefined], ['unchecked', undefined], ['bullet', undefined], ['ordered', 1], ['ordered', 1]]); assert.ok(d.some((o) => typeof o.insert === 'object' && 'page' in o.insert)); assert.ok(text(d).includes('2 * 3 is 6 & more.')); assert.ok(text(d).endsWith('\n1. not a list'));
  const again = toMarkdown(d); assert.deepEqual(rows(fromMarkdown(again)), rows(d)); assert.equal(toMarkdown(fromMarkdown(again)), again);
  const bad = fromMarkdown('[x](javascript:alert(1)) ![p](https://t.example/p.gif) <script>alert(1)</script>\n\n<img src=x onerror=y>\n'); assert.ok(!/javascript|t\.example|onerror|script/.test(JSON.stringify(bad)));
  assert.equal(toMarkdown(clean([{ insert: 'bold ', attributes: { bold: true } }, { insert: 'red', attributes: { bold: true, color: '#c80000' } }, { insert: ' # x_y\n# no head\n- no list' }])), '**bold red** # x\\_y\n\n\\# no head\n\n\\- no list\n');
});
test('.html, .rtf and .txt', mac, async () => {
  const h = fromHtml('<html><head><title>no</title><style>p{}</style></head><body><h1>Top</h1><p>One <b>two</b><br>three<p>four <a href="javascript:x">bad</a> <a href="https://a.example">good</a><script>alert(1)</script><ul><li>a<ul><li>b</ul><li>c</ul><table><tr><th>H<td><p>x</p><p>y</p></tr></table><pre>a\n b</pre><img src="https://t.example/x.gif" onerror="x"></body></html>');
  assert.deepEqual(rows(h.delta), [{ insert: 'Top' }, { insert: '\n', attributes: { header: 1 } }, { insert: 'One ' }, { insert: 'two', attributes: { bold: true } }, { insert: '\nthree\nfour bad ' }, { insert: 'good', attributes: { link: 'https://a.example' } }, { insert: '\na' }, { insert: '\n', attributes: { list: 'bullet' } }, { insert: 'b' }, { insert: '\n', attributes: { indent: 1, list: 'bullet' } }, { insert: 'c' }, { insert: '\n', attributes: { list: 'bullet' } }, { insert: 'H', attributes: { bold: true } }, { insert: '\n', attributes: { table: 'r' } }, { insert: 'x y' }, { insert: '\n', attributes: { table: 'r' } }, { insert: 'a' }, { insert: '\n', attributes: { 'code-block': true } }, { insert: ' b' }, { insert: '\n', attributes: { 'code-block': true } }]); assert.deepEqual(h.left, ['picture']);
  const rtf = String.raw`{\rtf1\ansi\deff0{\fonttbl{\f0 Times New Roman;}}{\colortbl;\red200\green0\blue0;}\f0\fs22 \pard\qc\b Robin Sample\b0\par\pard Baker \i since\i0  2024\par\par{\field{\*\fldinst HYPERLINK "https://a.example/"}{\fldrslt a link}}\par {\cf1 red} end\par}`, r = await readFileAs('My notes.rtf', Buffer.from(rtf), no);
  assert.equal(r.title, 'My notes'); assert.equal(r.look!.font, 'times'); assert.equal(r.look!.size, 11); assert.deepEqual(r.delta, [{ insert: 'Robin Sample', attributes: { bold: true } }, { insert: '\n', attributes: { align: 'center' } }, { insert: 'Baker ' }, { insert: 'since', attributes: { italic: true } }, { insert: ' 2024\n\n' }, { insert: 'a link', attributes: { link: 'https://a.example/' } }, { insert: '\n' }, { insert: 'red', attributes: { color: '#c80000' } }, { insert: ' end\n' }]);
  assert.equal(text((await readFileAs('a.txt', Buffer.from('\ufeffcaf\u00e9\r\ntwo'), no)).delta), 'caf\u00e9\ntwo'); assert.equal(text((await readFileAs('a.txt', Buffer.from([0x63, 0xe9]), no)).delta), 'c\u00e9');
});
test('textutil reads our Word file, and the size of a picture is known', mac, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-word-')); try { const f = join(dir, 'a.docx'); writeFileSync(f, await word({ title: 'x', look: TIMES, delta: resume(2) }, none)); const s = execFileSync('/usr/bin/textutil', ['-convert', 'txt', '-stdout', f]).toString(); assert.match(s, /Robin Sample/); assert.match(s, /Taught six new helpers/); } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(pixels(PNG), [1, 1]);
});
