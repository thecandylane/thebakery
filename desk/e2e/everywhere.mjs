// Real gate and real client, with an isolated test desk transport. Run with browser.mjs.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { Gate, NETWORK_ACTIONS } from '../engine/server/gate.ts';
import { ALL } from './phone-ways.mjs';

export default async ({ go, js, shot, click, nap, send }) => {
  const dir = mkdtempSync(join(tmpdir(), 'everywhere-browser-'));
  const gate = new Gate(dir), project = (id) => ({ id, title: id, path: join(dir, id), color: 'yellow', machine: 'laptop' });
  const projects = ['First project', 'Second project'].map((name, i) => ({ ...project(`project${i}`), title: name }));
  const asks = (id) => gate.questions(id).map((q) => ({ id: q.id, kind: 'network', title: `Reach ${q.host}?`, actions: NETWORK_ACTIONS }));
  const agents = () => projects.map((p, i) => ({ id: `chat${i}`, title: `Network check ${i + 1}`, project: p.id, cwd: p.path, runtime: 'claude', model: 'opus', working: true, made: Date.now(), fence: 'in', asks: asks(`chat${i}`) }));
  const server = createDevServer(new URL('../../client', import.meta.url).pathname), files = server.listeners('request')[0];
  server.removeAllListeners('request');
  server.on('request', async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/live/')) return files(req, res);
    const say = (v) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); };
    if (url.pathname === '/live/state') return say({ pid: 1, baker: '', load: 0, machines: [{ id: 'laptop', title: 'This Mac', kind: 'laptop', online: true }], projects, agents: agents() });
    if (url.pathname === '/live/chat') return say({ v: '1', epoch: 'e', cwd: dir, working: true, mode: 'ask', model: 'opus', effort: '', features: [], usage: null, asks: asks(url.searchParams.get('id')), entries: [] });
    if (url.pathname === '/live/kinds') return say([]);
    if (url.pathname === '/live/jobs') return say([]);
    if (url.pathname === '/live/notes') return say({ text: '' });
    if (url.pathname === '/live/mac') { res.statusCode = 404; return res.end(); }
    if (url.pathname === '/live/answer') {
      try {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const b = JSON.parse(Buffer.concat(chunks).toString());
        gate.answer(b.ask, b.id, b.decision.replace(/^action:/, '').replace(/^deny$/, 'refuse'));
        return say({ ok: true });
      } catch (e) { return say({ ok: false, error: e.message }); }
    }
    return say({ ok: true, data: [] });
  });
  const wait = async (expr) => { for (let i = 0; i < 60; i++) { if (await js(expr)) return; await nap(250); } assert.fail(expr); };
  const labels = ['Allow', 'Everywhere', 'Once', 'Refuse'];
  // Text bounds, not just the button boxes, must fit on the page.
  const bounds = (buttons) => [...buttons].map((b) => {
    const r = b.getBoundingClientRect(), range = b.ownerDocument.createRange(); range.selectNodeContents(b); const t = range.getBoundingClientRect();
    return { label: b.textContent, fits: t.left >= r.left - 1 && t.right <= r.right + 1 && r.right <= b.ownerDocument.documentElement.clientWidth + 1, tip: b.title };
  });
  const verify = (rows) => { assert.deepEqual(rows.map((r) => r.label), labels); assert.ok(rows.every((r) => r.fits)); assert.equal(rows[1].tip, 'Allow in every project on this machine'); };
  try {
    for (const [i, p] of projects.entries()) {
      mkdirSync(p.path); const pass = await gate.launch(`chat${i}`, p.id, p.path);
      execFile('/usr/bin/curl', ['-sS', '--max-time', '2', '--proxy', pass.proxy, 'http://network-check.invalid/'], () => {});
    }
    for (let i = 0; i < 40 && gate.questions().length < 2; i++) await nap(50);
    assert.equal(gate.questions().length, 2);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const needs = 'document.querySelector(\'.win[data-id="needs"] iframe\')';
    await go(url);
    for (const [text, win, width] of [['plain', 'glass', 390], ['pixel', 'paper', 360]]) {
      const closed = Object.fromEntries(['space', 'today', 'jobs', 'toolkit', 'machines', 'mods', 'map', 'terminal', 'notepad', 'baker', 'sonar', 'bomb', 'scenes', 'urchins', 'status', 'crawler'].map((id) => [id, { x: 300, y: 30, w: 300, h: 300, state: 'closed' }]));
      const layout = { wins: { ...closed, space: { x: 300, y: 60, w: 920, h: 600, state: 'closed' }, needs: { x: 1240, y: 60, w: width, h: 300, state: 'open' } }, order: ['needs'] };
      await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ text, win, power: 'on', sound: false }))}); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify(layout))});`);
      await go(url);
      await wait('!!document.querySelector(\'[data-thread="chat0"]\')');
      await click('[data-thread="chat0"]');
      await wait('!!document.querySelector(\'.apane .acard [data-decide="action:everywhere"]\')');
      await wait(`!!${needs}?.contentDocument?.querySelector('.gate-acts')`);
      await js(`document.querySelector('.win[data-id="needs"] .bar').click()`);
      await nap(300);
      verify(await js(`(${bounds})(${needs}.contentDocument.querySelector('.gate-acts').querySelectorAll('button'))`));
      assert.equal(await js(`${needs}.closest('.win').getBoundingClientRect().width`), width);
      assert.ok(await js(`(()=>{const f=${needs}, r=f.getBoundingClientRect();return [...f.contentDocument.querySelectorAll('.gate-acts button')].every(b=>{const p=b.getBoundingClientRect();return document.elementFromPoint(r.x+p.x+p.width/2,r.y+p.y+p.height/2)===f;});})()`), 'every button is visible in the window');
      await shot(`needs-${width}-${text}`);
    }
    await js(`localStorage.setItem('bakery.settings.v1',JSON.stringify({text:'plain',win:'glass',power:'on',sound:false}))`);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    for (const width of [390, 360]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
      await go(url); await js(ALL); await wait('!!document.querySelector(".ph-need .acard")');
      verify(await js(`(${bounds})(document.querySelector('.ph-need .acard').querySelectorAll('button'))`));
      await shot(`phone-${width}-plain`);
    }
    await click('.ph-need .acard [data-decide="action:everywhere"]');
    await wait('!document.querySelector(".ph-need .acard")');
    assert.equal(gate.questions().length, 0);
    for (const p of projects) assert.equal(gate.list(p.id, p.path).hosts.find((h) => h.host === 'network-check.invalid')?.answer, 'everywhere');
    console.log('Everywhere browser OK');
  } finally { gate.close(); server.close(); rmSync(dir, { recursive: true, force: true }); }
};
