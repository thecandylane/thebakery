// Pixel art: BROWSER_ARGS=--disable-features=IsolateSandboxedIframes node desk/e2e/browser.mjs desk/e2e/app-pixels.mjs <folder for pictures>. First the drawing as plain data (part 1 of its script), then the app under a mouse, a pen, a finger and the keys. No engine. PART=drawing, desk or phone: only that one.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { appDesk, partOne } from './apps-one.mjs';

function drawing() {
  const { blank, line, filled, packed, unpacked, numberOf, hexOf, withFrame } = partOne('bakery.pixels', ['blank', 'line', 'filled', 'packed', 'unpacked', 'numberOf', 'hexOf', 'withFrame']);
  assert.deepEqual(line(0, 0, 3, 1), [[0, 0], [1, 0], [2, 1], [3, 1]]); assert.deepEqual(line(2, 5, 2, 5), [[2, 5]]); for (const [x, y] of [[31, 7], [-4, 20], [0, -9]]) { const l = line(3, 3, x, y); assert.deepEqual(l.at(-1), [x, y]); assert.ok(l.every(([a, b], i) => !i || Math.max(Math.abs(a - l[i - 1][0]), Math.abs(b - l[i - 1][1])) === 1), 'no gap'); }
  assert.equal(hexOf(numberOf('#0000AA')), '#0000aa'); assert.notEqual(numberOf('#000000'), 0, 'black is not empty');
  let d = blank(16); const wall = d.frames[0].slice(); for (let y = 0; y < 16; y++) wall[y * 16 + 5] = 7; const f = filled(wall, 16, 0, 0, 9); assert.deepEqual([f.filter((n) => n === 9).length, f.filter((n) => n === 7).length, wall.filter((n) => n === 9).length], [80, 16, 0]); assert.equal(filled(f, 16, 0, 0, 9), f); const gap = wall.slice(); gap[5] = 0; assert.equal(filled(gap, 16, 0, 15, 9).filter((n) => n === 9).length, 241);
  d = withFrame(d, f); assert.deepEqual(unpacked(JSON.parse(JSON.stringify(packed(d)))), d); for (const bad of [null, 'x', { size: 15, frames: [[]] }, { size: 16, frames: [] }]) assert.equal(unpacked(bad), null);
  const worst = { size: 64, at: 0, frames: Array.from({ length: 12 }, () => Int32Array.from({ length: 4096 }, (_, i) => 0x1ffff00 + i % 200)) }; assert.ok(JSON.stringify(packed(worst)).length < 1_500_000, 'the biggest drawing there can be is not too big to keep'); assert.deepEqual(unpacked(packed(worst)).frames[3], worst.frames[3]);
}
// A PNG as [width, height, (x, y) => [r, g, b, a]]
function png(b) {
  assert.equal(b.subarray(1, 4).toString(), 'PNG'); const w = b.readUInt32BE(16), h = b.readUInt32BE(20), parts = []; assert.deepEqual([b[24], b[25]], [8, 6]); for (let i = 8; i < b.length;) { const n = b.readUInt32BE(i); if (b.subarray(i + 4, i + 8).toString() === 'IDAT') parts.push(b.subarray(i + 8, i + 8 + n)); i += n + 12; }
  const raw = inflateSync(Buffer.concat(parts)), row = w * 4, out = Buffer.alloc(row * h); for (let y = 0; y < h; y++) for (let x = 0; x < row; x++) { const how = raw[y * (row + 1)], v = raw[y * (row + 1) + 1 + x], a = x > 3 ? out[y * row + x - 4] : 0, up = y ? out[(y - 1) * row + x] : 0, c = x > 3 && y ? out[(y - 1) * row + x - 4] : 0, p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); out[y * row + x] = v + [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][how]; }
  return [w, h, (x, y) => [...out.subarray(y * row + x * 4, y * row + x * 4 + 4)]];
}

export default async (hand) => {
  const part = (p) => !process.env.PART || process.env.PART === p; if (part('drawing')) { drawing(); console.log('the drawing is right'); }
  const { nap, send } = hand, app = await appDesk(hand, 'bakery.pixels', { size: [620, 660] }), { has, tap, key, inside, kept, keep, grant, open, pic, sound, words, until, folder } = app;
  const N = (hex) => 0x1000000 + parseInt(hex, 16), BLACK = N('000000'), RED = N('aa0000'), BLUE = N('0000aa');
  const frames = async () => { await nap(200); const v = await kept('drawing'); return (v?.frames ?? []).map((l) => { const out = []; for (let i = 0; i < l.length; i += 2) out.push(...Array(l[i]).fill(l[i + 1])); return out; }); }, one = async (x, y, f = 0) => (await frames())[f][y * (await kept('drawing')).size + x], count = async (n, f = 0) => (await frames())[f]?.filter((v) => v === n).length ?? 0;
  const place = async (x, y) => { const p = await inside(`(()=>{const c=document.getElementById('sheet'),r=c.getBoundingClientRect(),n=Number(document.documentElement.dataset.size||32);return [r.x+(${x}+.5)*r.width/n,r.y+(${y}+.5)*r.height/n]})()`), o = await app.corner(); return [o[0] + p[0], o[1] + p[1]]; }, size = (n) => inside(`(document.documentElement.dataset.size = ${n}, 1)`);
  const drag = async (points, how = {}) => { const at = []; for (const p of points) at.push(await place(...p)); const go = (type, [x, y], more) => send('Input.dispatchMouseEvent', { type, x, y, ...how, ...more }); await go('mouseMoved', at[0], { button: 'none' }); await go('mousePressed', at[0], { button: 'left', buttons: 1, clickCount: 1 }); for (const p of at.slice(1)) await go('mouseMoved', p, { button: 'left', buttons: 1 }); await go('mouseReleased', at.at(-1), { button: 'left', clickCount: 1 }); await nap(200); };
  const pressed = (sel) => inside(`document.querySelector(${JSON.stringify(sel)}).getAttribute('aria-pressed')`);
  try {
    if (part('desk')) {
      // With no right: it draws, says that nothing is kept, and that there is no folder yet.
      await open(); await has(/It is gone when this window closes/); await tap('Draw'); await drag([[2, 2], [6, 2]]); await tap('Save as PNG'); await has(/To save, pick a folder in Mods/); await grant('storage'); await tap('Fill'); await tap('Draw'); await drag([[2, 4], [6, 4]]); assert.equal(await count(BLACK), 10, 'the right is given: all of it is kept');
      app.forget(); await open(); await has(/Press or drag on the squares to draw/); await sound('empty'); await pic('empty');
      // The mouse: a fast line has no gaps; out of the sheet and back; rubber, fill, pick.
      await tap('Red'); await drag([[4, 4], [27, 4], [27, 27], [4, 27], [4, 4]]); assert.equal(await count(RED), 92); await drag([[20, 10], [40, 10], [20, 12]]); assert.ok(await one(31, 10) === RED && await count(RED) > 92); await tap('Undo'); assert.equal(await count(RED), 92);
      await tap('Blue'); await tap('Fill'); await drag([[10, 10]]); assert.deepEqual([await count(BLUE), await one(0, 0)], [22 * 22, 0]); await tap('Erase'); await drag([[10, 10], [12, 10]]); assert.deepEqual([await count(BLUE), await one(11, 10)], [22 * 22 - 3, 0]);
      await tap('Pick'); await drag([[4, 4]]); assert.equal(await pressed('[data-colour="#AA0000"]'), 'true'); assert.equal(await pressed('[data-tool="draw"]'), 'true');
      await app.fill('#own', '#12ab34'); await drag([[0, 0]]); assert.equal(await one(0, 0), N('12ab34')); await pic('drawn');
      // Undo and redo, by button and by keys, and a new stroke ends the redo.
      await tap('Undo'); assert.equal(await one(0, 0), 0); await tap('Redo'); assert.equal(await one(0, 0), N('12ab34')); await key('z', { modifiers: 4 }); await key('z', { modifiers: 4 }); assert.equal(await count(BLUE), 22 * 22); await key('z', { modifiers: 12 }); assert.equal(await count(BLUE), 22 * 22 - 3); await drag([[31, 31]]); assert.equal(await inside(`document.getElementById('redo').disabled`), true);
      // The keys alone.
      await inside(`(document.getElementById('sheet').focus(), 1)`); await key('ArrowUp'); await key('ArrowLeft'); await key('e'); await key(' '); assert.equal(await one(15, 15), 0); await key('b'); await key('ArrowUp'); await key('Enter'); assert.equal(await one(15, 14), N('12ab34')); await key('ArrowDown'); assert.equal(await inside(`document.getElementById('where').textContent`), '16 across, 16 down: empty'); await pic('keys');
      // A pen, and its other end; a finger, and a second one that does nothing.
      await tap('Yellow'); await drag([[1, 1], [1, 3]], { pointerType: 'pen' }); assert.equal(await count(N('ffff55')), 3);
      await inside(`(()=>{const c=document.getElementById('sheet'),r=c.getBoundingClientRect(),n=32,go=(t,x,y,o={})=>c.dispatchEvent(new PointerEvent(t,{pointerId:1,isPrimary:true,pointerType:'pen',button:5,buttons:32,clientX:r.x+(x+.5)*r.width/n,clientY:r.y+(y+.5)*r.height/n,bubbles:true,...o}));c.setPointerCapture=()=>{};go('pointerdown',1,1);go('pointermove',1,2);go('pointerup',1,2);return 1})()`); assert.equal(await count(N('ffff55')), 1, 'the other end of the pen rubs out');
      const touch = async (type, ...points) => send('Input.dispatchTouchEvent', { type, touchPoints: await Promise.all(points.map(async ([id, x, y]) => { const p = await place(x, y); return { x: p[0], y: p[1], id }; })) }), PINK = N('ff55ff'); await tap('Pink'); await touch('touchStart', [1, 0, 29]); await touch('touchMove', [1, 3, 29]); await touch('touchStart', [1, 3, 29], [2, 20, 1]); await touch('touchMove', [1, 3, 31], [2, 25, 1]); await touch('touchEnd'); await nap(300); assert.equal(await count(PINK), 6); assert.equal(await one(20, 1), 0);
      // Frames: a copy, changed, played; under Reduce motion once and no more.
      const many = async () => (await frames()).length; await tap('Add frame'); await tap('Red'); await tap('Fill'); await drag([[15, 20]]); await tap('Add frame'); await drag([[0, 31]]); assert.equal(await many(), 3); assert.ok(await count(RED, 1) > await count(RED, 0)); await sound('frames'); await pic('frames');
      const look = () => inside(`(()=>{const c=document.getElementById('sheet'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=0;for(let i=0;i<d.length;i+=40)h=(h*31+d[i]+d[i+1]*3+d[i+2]*7)|0;return h})()`); await tap('Play'); const seen = new Set(); for (let i = 0; i < 14; i++) { seen.add(await look()); await nap(90); } assert.equal(seen.size, 3, 'all three are shown'); await tap('Stop'); const still = await look(); await nap(700); assert.equal(await look(), still);
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await tap('Play'); await until(async () => /Play/.test(await words()), 'it stops by itself'); await send('Emulation.setEmulatedMedia', { features: [] });
      // A PNG in the folder that was picked: right in size and colour, empty where nothing is, and never over another one.
      await tap('Save as PNG'); await has(/To save, pick a folder in Mods/); await app.pickFolder('drawings'); await grant('write:drawings'); await tap('Frame 1'); await tap('Save as PNG'); await has(/Saved: Drawing \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.png/); await nap(1100); await tap('Save all frames'); await has(/Saved: .*, 3 frames\.png/); await pic('saved');
      const names = readdirSync(folder).sort((a, b) => a.length - b.length); assert.equal(names.length, 2); const [w, h, at] = png(readFileSync(join(folder, names[0]))); assert.deepEqual([w, h, at(4 * 16 + 3, 4 * 16 + 3), at(31 * 16, 0)], [512, 512, [170, 0, 0, 255], [0, 0, 0, 0]]); assert.deepEqual(png(readFileSync(join(folder, names[1]))).slice(0, 2), [1536, 512]);
      // Closed and opened again it is the same; another window's drawing is shown, and Undo brings this one back; New can be undone too.
      const mine = await kept('drawing'); await open(); assert.deepEqual(await kept('drawing'), mine); await keep('drawing', { size: 16, frames: [[256, RED]] }); await tap('Black'); await tap('Draw'); await drag([[9, 9]]); await has(/changed in another window\. Undo brings yours back/); assert.deepEqual((await kept('drawing')).frames, [[256, RED]]); await tap('Undo'); await nap(400); assert.equal((await kept('drawing')).size, 32); assert.equal((await kept('drawing')).frames.length, 3);
      await app.fill('#size', '64'); await tap('New drawing'); await size(64); await drag([[0, 0], [63, 63]]); assert.equal(await count(BLACK), 64); await sound('64 squares'); await tap('Undo'); await tap('Undo'); await size(32); await nap(300); assert.equal((await kept('drawing')).size, 32); await tap('Frame 3'); await tap('Remove frame'); assert.equal(await many(), 2);
      app.letters('pixel'); await open(); await sound('pixel letters'); await pic('pixel');
    }
    if (part('phone')) {
      await app.phone(); await grant('storage'); app.forget(); await open(); await sound('phone, empty'); await pic('empty');
      // A small fish, drawn by touch.
      const row = ['....oooooo......', '..ooyyyyyyoo..o.', '.oyyyyyyyyyyooyo', 'oyykyyyyyyyyyyyo', 'oyyyyyyyyyyyyyyo', '.oyyyyyyyyyyooyo', '..ooyyyyyyoo..o.', '....oooooo......'], px = Array(256).fill(0); row.forEach((r, y) => [...r].forEach((c, x) => { px[(y + 4) * 16 + x] = { o: N('aa5500'), y: N('ffff55'), k: BLACK }[c] ?? 0; })); const flat = (l) => l.flatMap((n) => [1, n]); const up = [...px.slice(16), ...Array(16).fill(0)]; await keep('drawing', { size: 16, frames: [flat(px), flat(up)] }); await open(); await size(16);
      await tap('Light blue'); await tap('Fill'); await tap('#sheet').catch(() => {}); const p = await place(0, 0); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p[0], y: p[1] }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(400); assert.ok(await count(N('5555ff')) > 60, 'a finger fills'); await sound('phone, a drawing'); await pic('drawn');
    }
    console.log('ok');
  } catch (e) { console.log('the page:', await words().catch(() => '')); await hand.shot('pixels-failed'); throw e; } finally { app.end(); }
};
