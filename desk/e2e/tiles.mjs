// Steps for browser.mjs: every control-center tile is one line, nothing spills, switch tiles share one height.
// Holds at 420 px and on a 360 px screen, with plain and with pixel text, and in the edit state.
// node desk/e2e/browser.mjs desk/e2e/tiles.mjs <folder> [port]. Any server of the page will do.
// Called from desk/e2e/all.sh beside center.mjs. center.mjs checks open size, not tile overflow; center.smoke.ts has no layout.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const measure = () => `(() => {
  const tiles = [...document.querySelectorAll('#center .cc-mod')];
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const over = [];
  for (const tile of tiles) {
    const t = box(tile);
    for (const c of tile.querySelectorAll('*')) {
      const b = box(c);
      if (b.w < 0.5 && b.h < 0.5) continue;
      if (b.l < t.l - 0.5 || b.r > t.r + 0.5 || b.t < t.t - 0.5 || b.b > t.b + 0.5)
        over.push({ tile: tile.dataset.mod, child: c.className || c.tagName, tl: Math.round(t.l), tr: Math.round(t.r), cl: Math.round(b.l), cr: Math.round(b.r), ct: Math.round(b.t), cb: Math.round(b.b), tt: Math.round(t.t), tb: Math.round(t.b) });
    }
  }
  const rows = tiles.filter((e) => e.classList.contains('cc-row')).map((e) => ({ id: e.dataset.mod, h: Math.round(e.getBoundingClientRect().height), wrap: getComputedStyle(e).flexWrap }));
  const cells = [...document.querySelectorAll('#center .cc-cell')].map((e) => {
    const t = box(e), spill = [...e.children].flatMap((c) => { const b = box(c); return b.l < t.l - 0.5 || b.r > t.r + 0.5 || b.b > t.b + 0.5 ? [c.className] : []; });
    return { id: e.querySelector('.cc-mod')?.dataset.mod, h: Math.round(t.h), spill };
  });
  const grid = document.querySelector('#center .cc-grid'), g = grid?.getBoundingClientRect();
  const placed = [...(grid?.querySelectorAll('.cc-cell') ?? [])].map((e) => e.getBoundingClientRect());
  const bands = [];
  for (const c of placed) {
    const row = bands.find((r) => Math.abs(r.top - c.top) < 2);
    if (row) { row.w += c.width; row.n++; } else bands.push({ top: c.top, w: c.width, n: 1 });
  }
  const holes = g ? bands.filter((r) => r.w + 8 * (r.n - 1) < g.width - 2).map((r) => ({ w: Math.round(r.w), n: r.n, grid: Math.round(g.width) })) : [{ w: 0 }];
  return { over, rows, cells, holes, center: Math.round(document.getElementById('center').getBoundingClientRect().width), text: document.documentElement.dataset.text, win: document.documentElement.dataset.win };
})()`;

export default async ({ go, js, shot, click, nap, send }) => {
  const look = async (what) => {
    const m = await js(measure());
    assert.equal(m.over.length, 0, `${what}: a child reaches past its tile (${JSON.stringify(m.over[0])})`);
    const hs = [...new Set(m.rows.map((r) => r.h))];
    assert.equal(hs.length, 1, `${what}: switch tiles have one height (${m.rows.map((r) => r.id + ':' + r.h).join(' ')})`);
    assert.ok(m.rows.every((r) => r.wrap === 'nowrap'), `${what}: a switch tile wraps (${m.rows.filter((r) => r.wrap !== 'nowrap').map((r) => r.id).join(' ')})`);
    const spill = m.cells.filter((c) => c.spill.length);
    assert.equal(spill.length, 0, `${what}: a cell's child spills (${JSON.stringify(spill[0])})`);
    assert.equal(m.holes.length, 0, `${what}: a hole in the grid (${JSON.stringify(m.holes[0])})`);
    return m;
  };
  const setLook = (text, win) => js(`document.documentElement.dataset.text = ${JSON.stringify(text)}; document.documentElement.dataset.win = ${JSON.stringify(win)};`);
  const size = async (w, h) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 }); await nap(400); };
  const open = async () => { if (await js(`document.getElementById('center').hidden`)) await click('#tray'); await nap(300); };
  const edit = async (on) => {
    const now = await js(`document.querySelector('#center [data-k="edit"]')?.getAttribute('aria-checked')`);
    if ((now === 'true') !== on) await click('#center [data-k="edit"]');
    await nap(200);
  };

  await go(URL_); await nap(800);
  await size(1440, 900);
  await open();
  await js(`document.getElementById('center').style.width = '420px'`);
  await nap(200);

  for (const text of ['plain', 'pixel']) {
    await setLook(text, 'glass'); await nap(150);
    await edit(false);
    const wide = await look(`420 px, ${text}, glass`);
    assert.equal(wide.center, 420, `the center is 420 px (${wide.center})`);
    await shot(`tiles-420-${text}`);
    await edit(true);
    await look(`420 px, ${text}, glass, edit`);
    await edit(false);
  }

  await js(`document.getElementById('center').style.width = ''`);
  await size(360, 740);
  await open();
  for (const text of ['plain', 'pixel']) {
    await setLook(text, 'glass'); await nap(150);
    await edit(false);
    await look(`360 px, ${text}, glass`);
    await shot(`tiles-360-${text}`);
    await edit(true);
    await look(`360 px, ${text}, glass, edit`);
    await edit(false);
  }

  await setLook('pixel', 'paper'); await nap(150);
  await look('360 px, pixel, paper');
  console.log('TILES OK');
};
