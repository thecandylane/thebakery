// Steps for browser.mjs: the control center opens at its final size, This Mac in it from the first frame it is seen, and nothing in it moves after.
// Then once more: This Mac's last values are drawn at once, before the desk answers. node desk/e2e/browser.mjs desk/e2e/center.mjs <folder> [port]. Any server of the page will do.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

// made up in every frame (This Mac is a frame of its own): a live desk whose This Mac answers late
const inPage = () => {
  const real = globalThis.fetch, say = (v, ms = 0) => new Promise((r) => setTimeout(() => r({ ok: true, status: 200, json: async () => v }), ms));
  const mac = (cpu) => ({ pid: 1, up: 3600, cpu, load: 1, cores: 8, mem: { used: 8e9, total: 16e9, level: 1 }, disk: { free: 2e11, total: 5e11 }, battery: null, heat: 0, working: 0,
    top: [{ pid: 2, name: 'node', cpu: 12, mem: 3 }, { pid: 3, name: 'paseo', cpu: 4, mem: 2 }], awake: { on: false, left: 0, by: '', sets: null }, fans: null,
    desk: { deployed: true, at: 'abc1234', subject: 'a commit', behind: 0, dirty: 0, back: '' }, control: null });
  let asked = 0;
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [], agents: [] });
    if (u === '/live/mac' && !o?.method) return say(mac(10 + ++asked), 900);   // late, every time
    if (u.startsWith('/live/kinds') || u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, key, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  await go(URL_); await nap(1500);   // the desk asked This Mac once at the start
  // every 40 ms for 2.5 s: whether the center is seen, its box, and whether This Mac in it shows values
  const watch = () => js(`new Promise((done) => { const c = document.getElementById('center'), out = [], t0 = performance.now();
    const look = () => { const b = c.getBoundingClientRect(), f = c.querySelector('.cc-mac'), d = f?.contentDocument?.body;
      out.push({ t: Math.round(performance.now() - t0), seen: !c.hidden && getComputedStyle(c).visibility === 'visible', w: Math.round(b.width), h: Math.round(b.height), mac: !!f, vals: !!d && d.innerText.trim().length > 0 });
      if (performance.now() - t0 < 2500) setTimeout(look, 40); else done(out); };
    look(); })`);
  const steady = (frames, what) => {
    const seen = frames.filter((f) => f.seen);
    assert.ok(seen.length > 20, `${what}: it is seen`);
    assert.ok(seen.every((f) => f.mac && f.vals), `${what}: This Mac is in it, with values, from the first frame it is seen (${JSON.stringify(seen.find((f) => !f.mac || !f.vals))})`);
    const sizes = [...new Set(seen.map((f) => `${f.w}x${f.h}`))];
    assert.deepEqual(sizes, [sizes[0]], `${what}: one size from the first frame it is seen, never another (${sizes.join(' ')})`);
    return seen[0];
  };
  const opened = js(`document.getElementById('tray').click()`).then(watch);
  const first = steady(await opened, 'the first open');
  assert.ok(first.t < 1600, `the first open is seen soon (${first.t} ms)`);
  await shot('center-first', { x: 1300, y: 200, width: 620, height: 880 });
  await key('Escape', 27); await nap(400);
  const again = steady(await js(`document.getElementById('tray').click()`).then(watch), 'again');
  assert.ok(again.t < 100, `again, it is seen at once (${again.t} ms), values before the desk answers`);
  console.log('CENTER OK', `${again.w}x${again.h}`);
};
