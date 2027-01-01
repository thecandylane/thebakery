// Steps for browser.mjs: sounds, a video and a pdf that a chat names, and what a second chat handed over (its cards and the Outputs drawer), on the desk and on a phone's width. node desk/e2e/browser.mjs desk/e2e/media.mjs <folder> [port]
// The chat is made up; the files are made here, in a folder of this step's own, and go through desk/media.ts as on the desk. They come from a server of this step's own on 47969, which hands the rest to the page's server (DESK).
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { png } from '../icon.ts';
import { giveMedia, givePage, openMedia } from '../media.ts';
import { newest, outOf } from '../outputs.ts';
import { ALL } from './phone-ways.mjs';
const DESK = new URL(process.env.DESK || 'http://127.0.0.1:47913/'), OWN = 47969, ROOT = mkdtempSync(join(tmpdir(), 'media-trial-'));

// ---- the files: a tone of three seconds, an mp3 of silence, a pdf of four pages
const wav = (s) => { const n = 8000 * s, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8000 * 2 * Math.PI * 440) * 6000), 44 + i * 2); return b; };
const mp3 = (s) => Buffer.concat(Array.from({ length: Math.ceil(s * 38.28) }, () => { const f = Buffer.alloc(417); f.writeUInt32BE(0xfffb9064, 0); return f; }));
const pdf = (pages) => { const l = Array.from({ length: pages }, (_, i) => i), c = (i) => `BT /F1 40 Tf 60 700 Td (Page ${i + 1} of the plan) Tj ET 0.1 0.4 0.8 rg 60 ${600 - i * 60} 300 40 re f`; return `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count ${pages}/Kids[${l.map((i) => `${10 + i} 0 R`).join(' ')}]>>endobj\n3 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n${l.map((i) => `${10 + i} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${50 + i} 0 R>>endobj\n${50 + i} 0 obj<</Length ${c(i).length}>>stream\n${c(i)}\nendstream endobj\n`).join('')}trailer<</Root 1 0 R>>\n%%EOF`; };
mkdirSync(join(ROOT, 'out')); writeFileSync(join(ROOT, 'out/tone.wav'), wav(3)); writeFileSync(join(ROOT, 'out/quiet one.mp3'), mp3(130)); writeFileSync(join(ROOT, 'out/plan.pdf'), pdf(4)); writeFileSync(join(ROOT, 'out/fake.mp3'), '<!doctype html><script>top.bad = 1</script>');

const TEXT = 'The tone is in `out/tone.wav`, and [the quiet one](out/quiet%20one.mp3) is longer. The plan: [plan.pdf](out/plan.pdf). A clip: ![clip](out/clip.webm)\n\nNot there: ![gone](out/gone.mp3), and `out/never.wav` is only a word. No sound at all: [fake](out/fake.mp3).';
const VIEW = { v: '1', epoch: 'e', cwd: ROOT, working: false, mode: 'default', model: 'm', effort: '', features: [], usage: null, asks: [], subs: [], hasOlder: false, entries: [
  { at: 1, item: { type: 'user_message', messageId: 'u1', text: 'Make a tone and a plan' } }, { at: 2, item: { type: 'assistant_message', messageId: 'm1', text: TEXT } }] };

// ---- what the second chat handed over
const PAGE = '<!doctype html><title>Plan</title><style>body{font:20px sans-serif;padding:24px;background:#eef}</style><h1>The plan</h1><p id="p">sealed</p><script>try { top.document.title; p.textContent = "open"; } catch { /* as it must be */ } try { localStorage.x = 1; p.textContent = "open"; } catch { /* as it must be */ } parent.postMessage({ said: p.textContent }, "*");</script>';
writeFileSync(join(ROOT, 'out/plan.html'), PAGE); writeFileSync(join(ROOT, 'out/list.csv'), 'fruit,count\napple,3\n<b>pear</b>,4\n'); writeFileSync(join(ROOT, 'out/pack.zip'), 'PK\x03\x04 not a real one'); writeFileSync(join(ROOT, 'out/shot0.png'), png(240));
const HAND = [['tone.wav', 'The tone, three seconds'], ['shot0.png', 'How it looks'], ['plan.pdf', 'The plan to print'], ['plan.html', 'The plan as a page'], ['list.csv', 'What was counted'], ['pack.zip', 'All of it in one']].map(([name, text], i) => ({ id: `out-${String(i).padStart(16, '0')}`, name, text, size: statSync(join(ROOT, 'out', name)).size, at: Date.now() - (6 - i) * 60000 }));
const VIEW2 = { ...VIEW, entries: [{ at: 1, item: { type: 'user_message', messageId: 'u1', text: 'Hand it over' } }, ...HAND.map((o, i) => ({ at: 2 + i, item: { type: 'tool_call', callId: `c${i}`, name: 'mcp__paseo__bakery_output', status: 'completed', error: null, detail: { type: 'unknown', input: { file: `out/${o.name}`, text: o.text }, output: `${o.id} ${o.size} ${o.name}\n${o.text}` }, out: outOf('d2', `${o.id} ${o.size} ${o.name}\n${o.text}`) } })), { at: 20, item: { type: 'assistant_message', messageId: 'm1', text: 'All handed over.' } }] };
const reveals = [];

const inPage = (view, root, view2) => {
  const real = globalThis.fetch, t0 = Date.now(), say = async (v, status = 200) => new Response(status === 204 ? null : JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
  globalThis.calls = [];
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u.startsWith('/live/media?') || u.startsWith('/live/outputs?') || u === '/live/reveal') { calls.push(u); return real(u, o); }
    if (u.startsWith('/live/state')) return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: root, color: 'yellow', machine: 'laptop' }],
      agents: [{ id: 'd1', title: 'Tones', project: 'shop', machine: 'laptop', cwd: root, runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }, { id: 'd2', title: 'Hands over', project: 'shop', machine: 'laptop', cwd: root, runtime: 'claude', model: 'm', working: false, made: t0 - 50000, lead: '', subs: [], asks: [] }] });
    if (u.startsWith('/live/chat?')) return /&v=[^&]/.test(u) ? say(null, 204) : say(u.includes('id=d2') ? view2 : view);
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};
const ranges = [];
const own = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), q = u.searchParams, json = (v) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };
  if (u.pathname === '/live/outputs') return json({ here: true, list: newest(HAND, [{ id: 'page-0123456789abcdef', at: HAND[0].at - 60000, name: 'Said.html', text: '', size: PAGE.length }]) });
  if (u.pathname === '/live/reveal') { let b = ''; for await (const c of req) b += c; reveals.push(JSON.parse(b)); return json({ ok: true }); }
  if (u.pathname === '/live/media' && q.has('out')) {
    const o = q.get('out') === 'page-0123456789abcdef' ? { name: 'plan.html' } : HAND.find((x) => x.id === q.get('out')), m = o && await openMedia(join(ROOT, 'out', o.name), [ROOT], true); if (!m) { res.writeHead(404); res.end('{}'); return; }
    if (q.has('page')) await givePage(res, m, Number(q.get('page'))); else await giveMedia(req, res, m, { name: o.name, save: q.has('save') }); return;
  }
  if (u.pathname === '/live/media') {
    if (q.has('space')) assert.equal(q.get('space'), 'shop-main'); const file = q.get('path') ?? '', m = await openMedia(file.startsWith('/') ? file : join(ROOT, file), [ROOT]); ranges.push(`${file} ${req.headers.range ?? 'all'}`);
    if (!m) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{}'); return; }
    if (q.has('page')) await givePage(res, m, Number(q.get('page'))); else await giveMedia(req, res, m, { name: file, save: q.has('save') });
    return;
  }
  const out = request({ host: DESK.hostname, port: DESK.port, path: req.url, method: req.method, headers: { ...req.headers, host: DESK.host } }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
  out.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(out);
});

export default async ({ go, js, shot, click, nap, send, key }) => {
  await new Promise((ok) => own.listen(OWN, '127.0.0.1', ok));
  const until = async (what, code, tries = 60) => { for (let i = 0; i < tries; i++) { if (await js(code)) return; await nap(200); } throw new Error(`not in time: ${what}: ${await js('document.body.innerText.slice(0, 600)')}`); };
  const has = (sel) => `!!document.querySelector(${JSON.stringify(sel)})`, box = (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
  try {
    // a video, recorded by the browser itself
    await go(`http://127.0.0.1:${OWN}/`);
    const clip = await js(`(async () => { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'); let i = 0; const draw = () => { x.fillStyle = '#123a7a'; x.fillRect(0, 0, 320, 180); x.fillStyle = '#ffff55'; x.fillRect((i++ * 4) % 280, 70, 40, 40); }; draw(); const t = setInterval(draw, 40);
      const r = new MediaRecorder(c.captureStream(25), { mimeType: 'video/webm' }), l = []; r.ondataavailable = (e) => l.push(e.data); r.start(); await new Promise((ok) => setTimeout(ok, 1500)); await new Promise((ok) => { r.onstop = ok; r.stop(); }); clearInterval(t); const b = new Uint8Array(await new Blob(l).arrayBuffer()); let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s); })()`);
    writeFileSync(join(ROOT, 'out/clip.webm'), Buffer.from(clip, 'base64'));
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})(${JSON.stringify(VIEW)}, ${JSON.stringify(ROOT)}, ${JSON.stringify(VIEW2)})` });

    // ---- the desk
    const P = '.apane[data-thread="d1"]', mp = (name) => `${P} .mp[aria-label="${name}"]`, press = (name) => `${mp(name)} .play`, tm = (name) => js(`document.querySelector(${JSON.stringify(`${mp(name)} .tm`)}).textContent`);
    await go(`http://127.0.0.1:${OWN}/`); await until('the chat', has('[data-thread="d1"]')); await click('[data-thread="d1"]'); await until('the players', `document.querySelectorAll('${P} .mp').length === 4`); await nap(800);
    assert.equal(await js(`[...document.querySelectorAll('${P} .mlost')].map((e) => e.textContent).join('|')`), 'gone.mp3: not found|fake.mp3: not found', 'what is not there or no sound is said, a word in code is left alone');
    assert.equal(ranges.filter((r) => r.includes('tone.wav')).join(), 'out/tone.wav bytes=0-0', 'nothing of a sound is loaded before a press'); assert.equal(await js('window.bad'), undefined);
    await shot('media-1-chat', await box(P));
    await click(press('out/quiet one.mp3')); await until('the mp3 plays', `/^0:0[1-9] \\/ 2:/.test(document.querySelector(${JSON.stringify(`${mp('out/quiet one.mp3')} .tm`)}).textContent)`);
    await js(`(() => { const b = document.querySelector(${JSON.stringify(`${mp('out/quiet one.mp3')} input`)}); b.value = 800; b.dispatchEvent(new Event('input')); b.dispatchEvent(new Event('change')); })()`); await until('a jump', `/^1:4/.test(document.querySelector(${JSON.stringify(`${mp('out/quiet one.mp3')} .tm`)}).textContent)`);
    await shot('media-2-playing', await box(P));
    await click(press('out/tone.wav')); await nap(500); const label = (n) => js(`document.querySelector(${JSON.stringify(press(n))}).getAttribute('aria-label')`);
    assert.deepEqual([await label('out/tone.wav'), await label('out/quiet one.mp3')], ['Pause', 'Play'], 'one at a time');
    // the speaker switch: the setting, and its word on the player
    await js(`(() => { const k = 'bakery.settings.v1', s = JSON.parse(localStorage.getItem(k) ?? '{}'); localStorage.setItem(k, JSON.stringify({ ...s, sound: false })); dispatchEvent(new Event('bakery-sound')); })()`);
    assert.equal(await js(`document.querySelector(${JSON.stringify(`${mp('out/tone.wav')} .mt`)}).hidden`), false, 'Muted'); await shot('media-3-muted', await box(P));
    await js(`(() => { const k = 'bakery.settings.v1', s = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...s, sound: true })); dispatchEvent(new Event('bakery-sound')); })()`);
    await click(press('out/clip.webm')); await nap(700); assert.ok(await js(`document.querySelector(${JSON.stringify(`${mp('out/clip.webm')} video`)}).currentTime > 0`), 'the video plays');
    assert.equal(await label('out/tone.wav'), 'Play');
    await click(`${mp('out/plan.pdf')} [data-k="media-open"]`); await until('the pdf in a pane', `document.querySelectorAll('.ed.media .mv-pg').length === 4 && !!document.querySelector('.mv-pg img')?.naturalWidth`); await nap(1200); await shot('media-4-pdf');
    // Files: a picture and a sound open large, and a picture made anew is shown anew
    const open = (file) => js(`document.dispatchEvent(new CustomEvent('desk-file', { cancelable: true, detail: { machine: 'laptop', path: ${JSON.stringify(join(ROOT, file))} } }))`);
    writeFileSync(join(ROOT, 'out/shot.png'), png(180)); assert.equal(await open('out/shot.png'), false, 'a pane took it'); await until('the picture', `document.querySelector('.ed.media .mv-b > img')?.naturalWidth === 180`);
    writeFileSync(join(ROOT, 'out/shot.png'), png(320)); await until('the new picture', `document.querySelector('.ed.media .mv-b > img')?.naturalWidth === 320`);
    await open('out/tone.wav'); await until('the sound', has('.ed.media .mp')); await click('.ed.media .play'); await nap(600); assert.equal(await js(`document.querySelector('.ed.media .play').getAttribute('aria-label')`), 'Pause'); await shot('media-4-pane');
    await open('out/fake.mp3'); await until('no sound', `/not what its name says/.test(document.querySelector('.ed.media')?.textContent)`);
    assert.equal(await open('../else.mp3'), true, 'nothing outside the space');

    // ---- outputs: a card each in the chat
    const Q = '.apane[data-thread="d2"]', click1 = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`), over = '.mv-o', shut = async () => { await click1('[data-k="media-close"]'); assert.equal(await js(has(over)), false); };
    await js('addEventListener("message", (e) => { if (e.data?.said) window.said = e.data.said; })'); await click('[data-thread="d2"]'); await until('the cards', `document.querySelectorAll('${Q} .mo').length === 6 && document.querySelector('${Q} .mo-p img')?.naturalWidth === 240`);
    assert.deepEqual(await js(`[...document.querySelectorAll('${Q} .mo')].map((e) => e.dataset.out + ' ' + e.querySelector('.mo-t').textContent + ' ' + [...e.querySelectorAll('.k-btn')].map((b) => b.textContent).join('+'))`), ['audio The tone, three seconds ▶+Save', 'image How it looks ', 'pdf The plan to print Open+Save', 'page The plan as a page Open+Save', 'text What was counted Open+Open in Sheets+Open in Data+Save', 'file All of it in one Save']);
    await nap(500); await js(`document.querySelector('${Q} .mo').scrollIntoView({ block: 'start' })`); await nap(300); await shot('outputs-1-cards', await box(Q));
    await click(`${Q} .mo .play`); await nap(600); assert.equal(await js(`document.querySelector('${Q} .mo .play').getAttribute('aria-label')`), 'Pause'); await click(`${Q} .mo .play`);
    await click1(`${Q} [data-out="page"] [data-k="out-open"]`); await until('the page', has(`${over} iframe`)); await until('its word', 'window.said'); assert.equal(await js('window.said'), 'sealed'); assert.equal(await js(`document.querySelector('${over} iframe').getAttribute('sandbox')`), 'allow-scripts'); await shot('outputs-2-page'); await shut();
    await click1(`${Q} [data-out="text"] [data-k="out-open"]`); await until('the text', `document.querySelector('${over} pre')?.textContent.includes('<b>pear</b>,4')`); await shut();
    // the side, with nothing in it yet
    await click('[data-drawer="outputs"]'); await until('the side', "document.querySelectorAll('.sp-side .ml-r').length === 7");
    assert.deepEqual(await js("[...document.querySelectorAll('.sp-side .ml-r > .nm')].map((e) => e.textContent)"), ['pack.zip', 'list.csv', 'plan.html', 'plan.pdf', 'shot0.png', 'tone.wav', 'Said.html'], 'newest first');
    assert.deepEqual(await js("[...document.querySelectorAll('.sp-side .ml-r')].filter((_, i) => [0, 5, 6].includes(i)).map((e) => [...e.querySelectorAll('.k-btn')].map((b) => b.textContent).join('+'))"), ['Save+Reveal', 'Open+Save+Reveal', 'Open+Save'], 'a page of a message is no file');
    await click1('.sp-side .ml-r [data-k="out-reveal"]'); await nap(300); assert.deepEqual(reveals, [{ id: 'd2', out: HAND[5].id }]); await shot('outputs-3-side');
    await click1('.sp-side [data-id="out-0000000000000002"] [data-k="out-open"]'); await until('the pdf over all', `!!document.querySelector('${over} .mv-pg img')?.naturalWidth`); await shut();
    await click('[data-thread="d1"]'); await until('the list of the other chat', "document.querySelector('.sp-side [data-outputs]')?.dataset.outputs === 'd1'");

    // ---- a phone
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await go(`http://127.0.0.1:${OWN}/phone.html`); await js(ALL); await until('the list', `[...document.querySelectorAll('button, a')].some((b) => b.textContent.includes('Tones'))`);
    await js(`[...document.querySelectorAll('button, a')].find((b) => b.textContent.includes('Tones')).click()`); await until('the players on the phone', `document.querySelectorAll('.mp').length === 4`); await nap(1200);
    assert.ok(await js('document.documentElement.scrollWidth <= innerWidth'), 'nothing sideways'); assert.ok(await js(`[...document.querySelectorAll('.mp .k-btn')].every((b) => { const r = b.getBoundingClientRect(); return r.width >= 43.5 && r.height >= 43.5; })`), 'fingers');
    await js(`document.querySelector('.mp').scrollIntoView({ block: 'start' })`); await nap(400); await shot('media-5-phone');
    await js(`document.querySelector('.mp[aria-label="out/plan.pdf"] [data-k="media-open"]').click()`); await until('the pdf on the phone', `!!document.querySelector('.mv-pg img')?.naturalWidth`); await nap(1200); await shot('media-6-phone-pdf');
    await js("document.querySelector('[data-k=media-close]').click()"); await js("document.querySelector('.ph-hd [aria-label=Back]').click()"); await until('the list again', `[...document.querySelectorAll('button, a')].some((b) => b.textContent.includes('Hands over'))`);
    await js(`[...document.querySelectorAll('button, a')].find((b) => b.textContent.includes('Hands over')).click()`); await until('the cards on the phone', "document.querySelectorAll('.mo').length === 6"); await nap(1000);
    assert.ok(await js('document.documentElement.scrollWidth <= innerWidth'), 'nothing sideways'); await shot('outputs-4-phone');
    await js("document.querySelector('.ph-hd [aria-label=Outputs]').click()"); await until('the list on the phone', "document.querySelectorAll('.mv-o .ml-r').length === 7"); await nap(300); await shot('outputs-5-phone-list');
    assert.equal(await js("!!document.querySelector('.mv-o [data-k=out-reveal]')"), false, 'no Finder on a phone'); assert.ok(await js("[...document.querySelectorAll('.mv-o .k-btn')].every((b) => { const r = b.getBoundingClientRect(); return r.width >= 43.5 && r.height >= 43.5; })"), 'fingers');
    await js("document.querySelector('.mv-o [data-id=\"out-0000000000000003\"] [data-k=out-open]').click()"); await until('the page on the phone', has('.mv-o iframe')); await nap(500); await shot('outputs-6-phone-page');
    console.log('MEDIA OK');
  } finally { own.close(); own.closeAllConnections(); rmSync(ROOT, { recursive: true, force: true }); }
};
