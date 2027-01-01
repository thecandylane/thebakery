// PowerPoint files: what is written holds together and comes back as it was; what others write is read as far as it goes and the rest is named; a hostile file gets nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { full, INK } from '../client/board-core.ts';
import type { Shape } from '../client/board-core.ts';
import { bySlide, DECK, dressed, places, runsOver, sizedFor, SLIDES, slideShape, slidesOf } from '../client/deck-core.ts';
import { unzip, xml, zip } from './docs-word.ts';
import type { El } from './docs-word.ts';
import { readSlides } from './slides-read.ts';
import { dashes, pdfOf } from './slides-files.ts';
import { writeSlides } from './slides-write.ts';

const PIC = 'a'.repeat(64), PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
function deck(look = 'paper'): Shape[] {
  const out = [full({ id: DECK, k: 'deck', lay: look })]; let z = 0, on = ''; const slide = (lay: string, t: Record<string, string>, more: Partial<Shape> = {}) => { const s = slideShape(lay, ++z, more); on = s.id; const l = places(lay, s.id).map((p) => sizedFor({ ...p, text: t[p.role] ?? '' }, s, look)); out.push(s, ...l); return l; }, put = (s: Partial<Shape> & Pick<Shape, 'id' | 'k'>) => out.push(full({ on, z: ++z, ...s }));
  slide('title', { title: 'A year of bread', sub: 'Harbour Bakery' }, { text: 'Welcome.\nWait for the coffee.' }); slide('points', { title: 'What went <well> & what "not"', points: 'Rye\n\tFridays\n\t\tBy 9:30\nThree shops' }); slide('two', { title: 'Two ovens', points: 'Old', two: 'New\n\tBuns' }, { hide: true });
  Object.assign(slide('picture', { title: 'The shop', cap: 'Opened in March' }).find((s) => s.role === 'pic')!, { pic: PIC, x: 430, w: 420 }); slide('big', { big: '48%', cap: 'is sourdough' }); slide('empty', {});
  put({ id: 'a', k: 'box', x: 80, y: 80, w: 240, h: 120, text: 'Dough', fill: '@soft', color: '@accent' }); put({ id: 'b', k: 'round', x: 520, y: 80, w: 240, h: 120, text: 'Rest', bold: true, dash: 'dash' }); put({ id: 'c', k: 'ellipse', x: 640, y: 400, w: 240, h: 120, turn: 15, dim: 50, fill: '#fff475' }); put({ id: 'n', k: 'note', x: 80, y: 420, w: 200, h: 200, text: 'Salt last', fill: '#fff475' });
  put({ id: 'x', k: 'arrow', from: { id: 'a' }, to: { id: 'b' }, ends: 'end', text: 'yes', pts: [[0, 0], [1, 1]] }); put({ id: 'y', k: 'arrow', from: { id: 'b' }, to: { id: 'c' }, ends: 'both', bend: 'corner', pts: [[0, 0], [1, 1]] }); put({ id: 'l', k: 'line', x: 80, y: 680, line: 4, pts: [[0, 0], [600, 0]] }); put({ id: 't', k: 'text', x: 900, y: 300, w: 300, h: 60, wide: true, text: 'Two\nlines', link: 'https://example.com/?a=1&b=2', group: 'g' }); put({ id: 'u', k: 'diamond', x: 900, y: 420, w: 100, h: 50, group: 'g' }); return out;
}
const made = (look?: string) => writeSlides({ title: 'Bread & butter', shapes: deck(look) }, new Map([[PIC, { data: PNG, ext: 'png' as const }]])), back = async (b: Buffer, kept: Buffer[] = []) => { const r = await readSlides(b, async (p) => { kept.push(p); return PIC; }); return { ...r, l: r.board.map(full) }; };
const every = (e: El, f: (e: El) => void): void => { f(e); for (const k of e.c) every(k, f); };

test('the parts of the file hold together', () => {
  const file = unzip(made()), names = new Set(file.names), types = file('[Content_Types].xml')!.toString();
  for (const n of names) {
    if (n !== '[Content_Types].xml') assert.ok(types.includes(`PartName="/${n}"`) || types.includes(`Extension="${n.split('.').at(-1)}"`), n); if (!n.endsWith('.xml')) continue; const root = xml(file(n)!.toString()), i = n.lastIndexOf('/'), rels = file(`${n.slice(0, i)}/_rels/${n.slice(i + 1)}.rels`)?.toString() ?? '', ids = new Set<string>();
    every(root, (e) => { for (const [k, v] of Object.entries(e.a)) if (k.startsWith('r:') && v) assert.ok(rels.includes(`Id="${v}"`), `${n} ${v}`); if (e.n === 'cNvPr') { assert.ok(!ids.has(e.a.id!), `${n}: ${e.a.id} twice`); ids.add(e.a.id!); } });
  }
  for (const n of names) if (n.endsWith('.rels')) every(xml(file(n)!.toString()), (e) => { if (e.n === 'Relationship' && e.a.TargetMode !== 'External') { const to = new URL(e.a.Target!, `http://x/${n.replace('_rels/', '')}`).pathname.slice(1); assert.ok(names.has(to), `${n} → ${to}`); } });
  for (const n of [1, 5]) assert.match(file(`ppt/slideLayouts/slideLayout${n}.xml`)!.toString(), /<p:bg><p:bgPr><a:solidFill><a:schemeClr val="dk2"\/>/, 'the dark ground goes by its own name: not every reader takes the layout\u2019s own map for it');
});
test('a deck comes back as it was', async () => {
  for (const look of ['paper', 'night']) {
    const l = deck(look), r = await back(made(look)); assert.deepEqual(r.left, []); assert.equal(r.l.find((s) => s.k === 'deck')!.lay, look); const slim = (all: Shape[]) => { const by = bySlide(all); return slidesOf(all).map((s) => [s.lay, s.text, s.hide, (by.get(s.id) ?? []).map((q) => [q.k, q.role, q.text, q.k === 'text' || q.text ? q.size : 0, q.k === 'arrow' ? 0 : q.x, q.k === 'arrow' ? 0 : q.y, q.w, q.h, q.color, q.fill, q.align, q.bold, q.list, q.dash, q.dim, q.turn, q.ends, q.bend, !!q.from, !!q.to, q.link, !!q.group, q.pic])]); };
    const a = slim(l), b = slim(r.l); for (const x of [a, b]) for (const s of x) for (const q of s[3] as unknown[][]) if (q[0] === 'picture') { q[3] = 0; q[8] = ''; } assert.deepEqual(b, a);
  }
});

// ---- a file as others write it: 4:3, places that only the layout knows, a table, a chart, a group, a picture from elsewhere
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"', T = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const rels = (l: [string, string, string, boolean?][]) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([id, t, to, out]) => `<Relationship Id="${id}" Type="${T}${t}" Target="${to}"${out ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`, xfrm = (x: number, y: number, w: number, h: number, n = 'a', more = '') => `<${n}:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/>${more}</${n}:xfrm>`;
const sp = (ph: string, pr: string, body: string, id = 5) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="S"/><p:cNvSpPr/><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr>${pr}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${body}</p:txBody></p:sp>`, para = (t: string, more = '') => `<a:p>${more}<a:r><a:rPr/><a:t>${t}</a:t></a:r></a:p>`;
const strange = (slide: string, more: [string, string | Buffer][] = [], links: [string, string, string, boolean?][] = [], slides = 1) => zip([
  ['ppt/presentation.xml', `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId r:id="m"/></p:sldMasterIdLst><p:sldIdLst>${Array.from({ length: slides }, (_, i) => `<p:sldId id="${256 + i}" r:id="s"/>`).join('')}</p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>`], ['ppt/_rels/presentation.xml.rels', rels([['m', 'slideMaster', 'slideMasters/m.xml'], ['s', 'slide', 'slides/s.xml']])],
  ['ppt/slideMasters/m.xml', `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${sp('<p:ph type="title"/>', xfrm(457200, 274638, 8229600, 1143000), '')}${sp('<p:ph type="body" idx="1"/>', xfrm(457200, 1600200, 8229600, 4525963), '')}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1"/><p:txStyles><p:titleStyle><a:lvl1pPr algn="ctr"><a:buNone/><a:defRPr sz="4400"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:buChar char="•"/><a:defRPr sz="3200"/></a:lvl1pPr><a:lvl2pPr><a:buChar char="–"/><a:defRPr sz="2800"/></a:lvl2pPr></p:bodyStyle></p:txStyles></p:sldMaster>`], ['ppt/slideMasters/_rels/m.xml.rels', rels([['t', 'theme', '../theme/t.xml']])],
  ['ppt/theme/t.xml', `<a:theme ${NS}><a:themeElements><a:clrScheme name="x"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F497D"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2><a:accent1><a:srgbClr val="4F81BD"/></a:accent1></a:clrScheme></a:themeElements></a:theme>`],
  ['ppt/slideLayouts/l.xml', `<p:sldLayout ${NS} type="obj"><p:cSld name="Title and Content"><p:spTree>${sp('<p:ph type="title"/>', '', '')}${sp('<p:ph idx="1"/>', '', '')}</p:spTree></p:cSld></p:sldLayout>`], ['ppt/slideLayouts/_rels/l.xml.rels', rels([['m', 'slideMaster', '../slideMasters/m.xml']])],
  ['ppt/slides/s.xml', `<p:sld ${NS}><p:cSld><p:spTree>${slide}</p:spTree></p:cSld></p:sld>`], ['ppt/slides/_rels/s.xml.rels', rels([['l', 'slideLayout', '../slideLayouts/l.xml'], ...links])], ...more]);
const TITLE = sp('<p:ph type="title"/>', '', para('Our flour')), BODY = sp('<p:ph idx="1"/>', '', para('Wheat') + para('Mill', '<a:pPr lvl="1"/>'));

test('a file of another program: places from its layout, points from its master, the middle of 16:9', async () => {
  const cell = (t: string) => `<a:tc><a:txBody><a:bodyPr/>${para(t)}</a:txBody><a:tcPr/></a:tc>`, r = await back(strange(`${TITLE}${BODY}
    <p:grpSp><p:nvGrpSpPr><p:cNvPr id="9" name="G"/></p:nvGrpSpPr><p:grpSpPr>${xfrm(1000000, 1000000, 2000000, 2000000, 'a', '<a:chOff x="0" y="0"/><a:chExt cx="1000000" cy="1000000"/>')}</p:grpSpPr>${sp('', `${xfrm(500000, 0, 500000, 500000)}<a:prstGeom prst="star5"/><a:solidFill><a:schemeClr val="accent1"><a:lumMod val="50000"/></a:schemeClr></a:solidFill>`, para('Star'))}</p:grpSp>
    <p:graphicFrame><p:nvGraphicFramePr/>${xfrm(457200, 5000000, 4000000, 800000, 'p')}<a:graphic><a:graphicData uri="x/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid><a:gridCol w="2000000"/><a:gridCol w="2000000"/></a:tblGrid><a:tr h="400000">${cell('Bread')}${cell('Sold')}</a:tr><a:tr h="400000">${cell('Rye')}${cell('412')}</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>
    <p:graphicFrame><p:nvGraphicFramePr/>${xfrm(0, 0, 1, 1, 'p')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"/></a:graphic></p:graphicFrame>`)), t = r.l.find((s) => s.role === 'title')!, p = r.l.find((s) => s.role === 'points')!, star = r.l.find((s) => s.text === 'Star')!;
  assert.deepEqual([t.text, t.align, t.color], ['Our flour', 'c', INK]); assert.deepEqual([p.text, p.list], ['Wheat\n\tMill', true]); assert.ok(t.x > 160 && t.x + t.w < 1120, 'in the middle'); assert.ok(!runsOver(dressed(p, slidesOf(r.l)[0]!, 'plain'), () => undefined));
  assert.equal(star.k, 'box'); assert.equal(star.fill, '#28415f'); assert.ok(Math.abs(star.w - 1000000 * 720 / 6858000) < 0.1); const cells = r.l.filter((s) => s.k === 'box' && s !== star); assert.deepEqual(cells.map((s) => [s.text, s.bold]), [['Bread', true], ['Sold', true], ['Rye', false], ['412', false]]); assert.equal(new Set(cells.map((s) => s.group)).size, 1);
  for (const w of ['4:3', 'charts', 'tables', 'another form', 'its own look']) assert.ok(r.left.some((x) => x.includes(w)), `${w}: ${r.left}`);
});
test('nothing is fetched, and a picture is one by its bytes', async () => {
  const pic = (id: string) => `<p:pic><p:nvPicPr><p:cNvPr id="7" name="P"/></p:nvPicPr><p:blipFill><a:blip r:embed="${id}"/></p:blipFill><p:spPr>${xfrm(0, 0, 900000, 900000)}</p:spPr></p:pic>`, kept: Buffer[] = [], was = globalThis.fetch; let asked = 0; globalThis.fetch = (async () => { asked++; throw new Error(); }) as typeof fetch;
  try { const r = await back(strange(`${TITLE}${pic('out')}${pic('svg')}${pic('up')}${pic('ok')}`, [['ppt/media/a.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'], ['ppt/media/b.png', PNG]], [['out', 'image', 'http://127.0.0.1:9/a.png', true], ['svg', 'image', '../media/a.svg'], ['up', 'image', '../../../../../etc/passwd'], ['ok', 'image', '../media/b.png']]), kept); assert.equal(asked, 0); assert.equal(kept.length, 1); assert.equal(r.l.filter((s) => s.k === 'picture').length, 1); assert.ok(r.left.includes('2 pictures') && r.left.includes('pictures from elsewhere'), String(r.left)); } finally { globalThis.fetch = was; }
  const l = await back(strange(sp('', xfrm(0, 0, 900000, 900000), para('Press')).replace('name="S"/>', 'name="S"><a:hlinkClick r:id="j"/></p:cNvPr>'), [], [['j', 'hyperlink', 'javascript:alert(1)', true]])); assert.equal(l.l.find((s) => s.text === 'Press')!.link, '');
});
test('hostile files', async () => {
  await assert.rejects(back(Buffer.from('no')), /not a PowerPoint file/); await assert.rejects(back(zip([['word/document.xml', '<a/>']])), /not a PowerPoint file/);
  await assert.rejects(back(strange('').subarray(0, 900)), /not a PowerPoint file|broken/); await assert.rejects(back(zip([['ppt/presentation.xml', '<!DOCTYPE x [<!ENTITY a "b">]><p:presentation/>']])), /not a PowerPoint file/);
  await assert.rejects(back(strange('', [['ppt/slides/s.xml', Buffer.alloc(6e7, 32)]])), /broken or too big/); await assert.rejects(back(strange('<a:x>'.repeat(400))), /too big/);
  const many = await back(strange(TITLE, [], [], SLIDES + 50)); assert.equal(slidesOf(many.l).length, SLIDES); assert.ok(many.left.some((x) => x.includes('after the first 300')));
  const heap = await back(strange(Array.from({ length: 6000 }, (_, i) => sp('', `${xfrm(0, 0, 9e5, 9e5)}<a:solidFill><a:srgbClr val="FF0000"/></a:solidFill>`, '', i + 2)).join(''))); assert.ok(heap.l.length <= 5000); assert.ok(heap.left.some((x) => x.includes('5,000')));
});
test('a PDF: 16:9 pages, the hidden slide is not in it, dashes are cut', { skip: process.platform !== 'darwin' }, async () => {
  const b = (await pdfOf({ title: 'Bread', shapes: deck() }, async (id) => (id === PIC ? { type: 'image/png', data: PNG } : null))).toString('latin1'); assert.match(b, /\/MediaBox ?\[0 0 960 540\]/); assert.equal(/\/Count (\d+)/.exec(b)![1], '5'); assert.match(b, /https:\/\/example\.com\/\?a=1&b=2/);
  assert.equal(dashes([[0, 0], [10, 0]], 4, 2), 'M0.00 0.00L4.00 0.00M6.00 0.00L10.00 0.00');
});
