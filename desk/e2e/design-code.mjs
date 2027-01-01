// Steps for browser.mjs: the code of a frame against the frame. Each made-up design, and many made by chance, is opened as a page; every element has to stand where design-lay.ts put its thing, and the two pictures are laid over each other.   node desk/e2e/browser.mjs desk/e2e/design-code.mjs <folder> [port]
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { full } from '../../client/design-core.ts';
import { frameSvg } from '../../client/design-draw.ts';
import { htmlOf } from '../../client/design-html.ts';
import { faults, treeOf, under } from '../../client/design-lay.ts';
import { pngOf } from '../board-picture.ts';
import { draftOf } from '../design-list.ts';
import { card, desktop, phone, poster } from './design-samples.ts';

const OUT = process.argv[3] ?? '.';
export default async ({ go, js, shot, nap, send }) => {
  const DIR = mkdtempSync(join(tmpdir(), 'design-code-')), open = async (name, text) => { const f = join(DIR, name); writeFileSync(f, text); await send('Page.navigate', { url: `file://${f}` }); for (let i = 0; i < 100; i++) { await nap(20); if (await js(`location.pathname.endsWith(${JSON.stringify(name)}) && document.readyState === 'complete'`)) return; } throw new Error('no page'); };
  try {
    // ---- the places, of the made-up ones and of 160 made by chance, but for those in which a word is cut in two
    const PHOTO = `data:image/png;base64,${(await pngOf('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#9fc7dd"/><circle cx="300" cy="200" r="150" fill="#8c4a2f"/><rect x="40" y="300" width="520" height="60" fill="#f3e3c3"/></svg>', 600)).toString('base64')}`, pics = new Map([['bread.png', { id: 'a'.repeat(64), w: 600, h: 400 }]]), href = () => PHOTO;
    const made = [phone, desktop, poster, card].flatMap((f) => ['plain', 'paper', 'night'].map((look) => ({ ...f('bread.png'), look }))), items = draftOf([]).make({ frames: made }, pics).items, places = (tree, q) => under(q).filter((n) => n.it.k !== 'copy').map((n) => [n.x - q.x, n.y - q.y, n.w, n.h].map((v) => Math.round(v * 100) / 100));
    const real = () => js('[...document.body.querySelectorAll("*:not(path, p > a, h1 > a, h2 > a)")].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })'); let worst = 0, all = 0;
    const same = async (tree, q, name) => { await open('page.html', htmlOf(q, href)); const a = places(tree, q), b = await real(); assert.equal(b.length, a.length, `${name}: as many elements as things`); a.forEach((p, i) => { const d = Math.max(...p.map((v, k) => Math.abs(v - b[i][k]))); all++; worst = Math.max(worst, d); if (d > 0.75) { writeFileSync(join(OUT, 'design-code-bad.html'), htmlOf(q, href)); console.log([...tree.at.values()].map((m) => `${m.id}<${m.it.in} ${m.it.k} ${m.it.lay} ${m.it.wide || m.it.w}x${m.it.high || m.it.h} ${m.it.main}/${m.it.cross} pad ${m.it.pad} edge ${m.it.edge && m.it.line} gap ${m.it.gap}; is ${[m.x, m.y, m.w, m.h].map(Math.round)}`).slice(0, 30).join("\n")); assert.fail(`${name}, ${under(q)[i].it.k} ${under(q)[i].id}: ${p} and in the browser ${b[i]}`); } }); };
    const tree = treeOf(items); for (const q of tree.tops) await same(tree, q, q.it.name); console.log(`${tree.tops.length} designs, ${all} things, furthest off ${worst.toFixed(3)} px`);
    let seed = 5; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, pick = (l) => l[Math.floor(rnd() * l.length)]; all = worst = 0; let cut = 0;
    for (let r = 0; r < 160; r++) {
      const l = []; let n = 0; const make = (up, deep) => { const id = `n${n++}`, frame = deep < 4 && (!deep || rnd() < 0.5), s = frame ? { id, k: 'frame', in: up, z: n, lay: pick(['row', 'col']), gap: pick([0, 8, 12.5]), pad: pick([[0, 0, 0, 0], [16, 16, 16, 16], [4, 20, 0, 7]]), main: pick(['', 'center', 'end', 'between']), cross: pick(['', 'center', 'end']), edge: pick(['', '#000000']), line: pick([1, 6]), fill: pick(['', '@soft', '@accent']), w: pick([120, 300, 390]), h: pick([60, 200, 500]), wide: pick(['', 'fill', 'fit']), high: pick(['', 'fill', 'fit']) } : { id, k: pick(['oval', 'icon', 'text', 'picture']), icon: 'bell', fill: '#cccccc', in: up, z: n, w: pick([20, 44, 90]), h: pick([16, 40]), wide: pick(['', 'fill', 'fit']), high: pick(['', 'fill', 'fit']), text: pick(['Hello there, how are you doing today', 'Save', 'A much longer line of words that has to break somewhere in the middle of it']), as: pick(['title', 'body', 'small']) }; if (!deep) Object.assign(s, { in: '', wide: '', high: '', w: 1800, h: 1000 }); if (deep && rnd() < 0.05) Object.assign(s, { free: true, x: 30, y: 12 }); l.push(s); if (frame) for (let i = 0, m = Math.floor(rnd() * 5); i < m; i++) make(id, deep + 1); }; make('', 0);
      const t = treeOf(l.map(full)); if (faults(t.tops).some((f) => f.what === 'words')) { cut++; continue; } await same(t, t.tops[0], `by chance ${r}`);
    } console.log(`${160 - cut} by chance, ${all} things, furthest off ${worst.toFixed(3)} px`);
    // ---- the pictures over each other: how many points are clearly other, letters' edges aside
    for (const q of tree.tops.filter((_, i) => i % 3 === 0 || i === 1)) {
      const w = Math.round(q.w), h = Math.round(q.h), name = q.it.name.toLowerCase().replace(/ /g, '-'); await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); const grab = async () => (await send('Page.captureScreenshot', { format: 'png' })).data; await open('page.html', htmlOf(q, href)); const a = await grab(); await open('frame.html', `<!doctype html><style>body{margin:0}svg{display:block}</style>${frameSvg(q, href)}`); const b = await grab();
      const off = await js(`(async () => { const get = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h}; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, ${w}, ${h}).data; }; const p = await get('${a}'), q = await get('${b}'); let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 48) n++; return n; })()`);
      console.log(`${name}: ${off} of ${w * h} points are other, ${(off / w / h * 100).toFixed(3)} %`); writeFileSync(join(OUT, `code-${name}.png`), Buffer.from(a, 'base64')); writeFileSync(join(OUT, `frame-${name}.png`), Buffer.from(b, 'base64')); assert.ok(off / w / h < 0.002, `${name} looks other as code`);
    }
    // ---- nothing in it runs or asks for anything
    for (const q of tree.tops.slice(0, 4)) { const t = htmlOf(q, () => 'picture-1.png'); assert.ok(!/<script|javascript:|\son\w+=|url\(|@import|<link/i.test(t)); }
    console.log('CODE OK');
  } finally { rmSync(DIR, { recursive: true, force: true }); }
};
