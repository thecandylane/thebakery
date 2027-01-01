// What the checks of four apps share (app-calendar.mjs, app-focus.mjs, app-pixels.mjs, app-invoices.mjs): the real page of the desk and the real book of apps behind it, with no engine, and hands inside the sealed page of an app.
// Such a check runs with BROWSER_ARGS=--disable-features=IsolateSandboxedIframes, which keeps the sealed frames in the page's own process, so that it can look into them (creature.mjs).
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { filesDoor } from '../app-files.ts';
import { appsIn } from '../apps.ts';
import { THE_OWNER } from '../may.ts';

const OWN = join(import.meta.dirname, '../../apps');
// The first part of an app's script, up to its line "==== end of part 1": it touches no page, so it runs here.
export const partOne = (id, names) => { const page = readFileSync(join(OWN, id, 'index.html'), 'utf8'), from = page.indexOf('<script>') + 8, to = page.indexOf('// ==== end of part 1'); assert.ok(to > from); return new Function(`${page.slice(from, to)}\nreturn { ${names.join(', ')} };`)(); };

// size: [w, h] of its window. net: what a call of the app to the internet brings.
export async function appDesk({ go, js, shot, nap, send }, id, { size, net }) {
  const dir = mkdtempSync(join(tmpdir(), 'apps-one-')), home = join(realpathSync(dir), 'home'); mkdirSync(join(home, 'Folder'), { recursive: true });
  const book = await appsIn({ data: join(dir, 'data'), own: OWN, log: () => {}, read: {}, run: { call: async () => null, stop() {} }, files: filesDoor({ home, shut: () => [] }), ...(net ? { net: { fetch: net } } : {}) });
  const about = JSON.parse(readFileSync(join(OWN, id, 'bakery-app.json'), 'utf8')), title = about.title, tile = about.widgets?.[0], U = `a:${id}:main`, T = tile && `a:${id}:${tile.id}`; let phone = false, dead = false;
  const files = createDevServer(new URL('../../client', import.meta.url).pathname), serve = files.listeners('request')[0]; files.removeAllListeners('request');
  files.on('request', async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname; if (!path.startsWith('/live/')) return serve(req, res);
    const say = (v) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); }, parts = []; for await (const c of req) parts.push(c); const b = parts.length ? JSON.parse(Buffer.concat(parts).toString() || 'null') : null, app = /^\/live\/app\/([\w.-]+)\/([\w.-]+)$/.exec(path);
    if (path === '/live/state') return say({ pid: 1, baker: '', load: 0, machines: [{ id: 'laptop', title: 'This Mac', kind: 'laptop', online: true }], projects: [], agents: [] });
    if (path === '/live/apps' && req.method === 'GET') return say(book.list());
    if (app || path === '/live/apps') { try { if (app && dead && app[2] !== 'bakery.page') throw new Error('The desk did not answer'); return say({ ok: true, data: await (app ? book.call(app[1], app[2], b, THE_OWNER) : book.press(b)) }); } catch (e) { return say({ ok: false, error: e.message }); } }
    if (path === '/live/mac') { res.statusCode = 404; return res.end(); } if (path === '/live/jobs' || path === '/live/kinds') return say([]); return say({ ok: true, data: [] });
  });
  await new Promise((r) => files.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${files.address().port}/`;
  const until = async (f, what, ms = 12000) => { let v; for (const end = Date.now() + ms; Date.now() < end; await nap(120)) if (v = await f()) return v; assert.fail(what); };
  const all = (t) => [t.frame, ...(t.childFrames ?? []).flatMap(all)];
  // Runs an expression in the page of the window, or of the tile. It sees the page's elements and none of the script's own names.
  const inside = async (expression, which = title) => { for (const f of all((await send('Page.getFrameTree')).frameTree).slice(1)) { const { executionContextId: contextId } = await send('Page.createIsolatedWorld', { frameId: f.id }); if (!contextId) continue; const r = await send('Runtime.evaluate', { contextId, returnByValue: true, expression: `document.title === ${JSON.stringify(which)} && document.getElementById('bakery-style') ? (${expression}) : undefined` }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); if (r.result?.value !== undefined) return r.result.value; } };
  const words = (which) => inside('document.body.innerText', which), has = (re, which) => until(async () => { const w = await words(which); return w !== undefined && re.test(w) && w; }, `${re} is not in the page`).catch(async (e) => { throw new Error(`${e.message}: ${await words(which)}`); });
  const mouse = async (x, y, how = {}) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, ...how }); await nap(250); };
  const corner = (w = U) => js(`(()=>{const r=document.querySelector('.win[data-id="${w}"] iframe').getBoundingClientRect();return [r.x,r.y]})()`);
  // find: a css selector, or the words or the label of a button. Pressed as a hand would, by the mouse.
  // A field or a button may come a moment after the press before it: it is waited for.
  const soon = async (get) => { for (let i = 0; ; i++) { const v = await get(); if (v || i > 39) return v; await nap(100); } };
  const where = async (find, which) => { const p = await soon(() => inside(`(()=>{const f=${JSON.stringify(find)},seen=(x)=>x.getClientRects().length>0,b=[...document.querySelectorAll('button')].find((x)=>seen(x)&&(x.getAttribute('aria-label')===f||x.textContent===f))??(/^([#.\\[]|summary$|main )/.test(f)?[...document.querySelectorAll(f)].find(seen):null);if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,b.disabled===true]})()`, which)); assert.ok(p, `${find} is not there: ${await words(which)}`); assert.ok(!p[2], `${find} cannot be pressed`); const o = await corner(which && which !== title ? T : U); return [o[0] + p[0], o[1] + p[1]]; };
  const tap = async (find, which) => mouse(...await where(find, which));
  const key = async (k, more = {}) => { const code = { Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ' ': 32 }[k] ?? k.toUpperCase().charCodeAt(0), text = k === 'Enter' ? '\r' : k.length === 1 && !more.modifiers ? k : undefined; await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k === ' ' ? 'Space' : k.length === 1 ? `Key${k.toUpperCase()}` : k, windowsVirtualKeyCode: code, ...(text ? { text } : {}), ...more }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: code, ...more }); await nap(120); };
  // Puts words into a field as if they were typed; a date and a choice are set.
  const fill = async (sel, value) => {
    const kind = await soon(() => inside(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e||!e.getClientRects().length)return '';if(e.tagName==='SELECT'||['date','color','range'].includes(e.type)){e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 'set'}return 'type'})()`)); assert.ok(kind, `the field ${sel}`); if (kind === 'set') return void await nap(100);
    await tap(sel); await inside(`document.querySelector(${JSON.stringify(sel)}).select()??1`); if (value) await send('Input.insertText', { text: value }); else await key('Backspace', { windowsVirtualKeyCode: 8 }); await inside(`document.activeElement.blur()??1`); await nap(100);
  };
  const grant = (right, on = true) => book.press({ op: 'grant', id, right, on }), rights = () => book.list().apps.find((a) => a.id === id).rights;
  const kept = (k) => book.call(id, 'bakery.store', { op: 'get', key: k }, THE_OWNER), keep = (k, value) => book.call(id, 'bakery.store', { op: 'set', key: k, value }, THE_OWNER);
  let wins = size, letters = 'plain';
  // The desk loaded anew, with the app open: also what "closed, and opened later" is.
  const open = async () => {
    const shut = Object.fromEntries(['mods', 'jobs', 'machines', 'needs', 'a:bakery.notepad:main'].map((w) => [w, { x: 300, y: 30, w: 300, h: 300, state: 'closed' }])), layout = { wins: { [U]: { x: 420, y: 40, w: wins[0], h: wins[1], state: 'open' }, ...(T ? { [T]: { x: 1500, y: 60, w: tile.w, h: tile.h, state: 'open' } } : {}), ...shut }, order: T ? [T, U] : [U] };
    await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ text: letters, win: 'paper', power: 'on', sound: false, pins: ['terminal'] }))}); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify(layout))}); window.old = true;`);
    await send('Page.navigate', { url }); await until(() => js(`!window.old && !!document.querySelector('.win[data-id="${U}"] iframe')`), 'the window is there'); await until(async () => (await words())?.trim(), 'the app says nothing'); await nap(700);
  };
  // As a hand goes into the page: the mouse moves over it. The first touch on it is the desk's, which hands it on as a press, so a swipe comes after one.
  const into = async (sel = '#news') => { const [x, y] = await where(sel); if (!phone) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' }); return void await nap(150); } await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(400); };
  const close = async () => { await js('window.old = true'); await send('Page.navigate', { url: `${url}kit.css` }); await nap(300); };
  const pic = async (name, which) => { await js(`(()=>{const s=document.getElementById('sea2');if(s)s.style.visibility='hidden'})()`); await nap(200); await shot(`${id.split('.')[1]}-${phone ? 'phone-' : ''}${name}`, phone && !which ? undefined : await js(`(()=>{const r=document.querySelector('.win[data-id="${which ?? U}"]').getBoundingClientRect();return {x:r.x-8,y:r.y-8,width:r.width+20,height:r.height+20}})()`)); };
  // Nothing is wider than the window, every control has a name, and what is pressed is big enough for a finger on the phone.
  // Contrast, measured: words 4.5 to 1 on what is really behind them, the edge of a field 3 to 1. What cannot be pressed now is left out.
  const faint = `(()=>{const out=new Set(),rgb=(c)=>{const m=c.match(/[\\d.]+/g).map(Number);return [m[0],m[1],m[2],m[3]??1]},on=(t,u)=>[0,1,2].map((i)=>t[i]*t[3]+u[i]*(1-t[3])).concat(1),lum=(c)=>{const [r,g,b]=c.map((v)=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b},ratio=(a,b)=>{const [x,y]=[lum(a.slice(0,3)),lum(b.slice(0,3))].sort((p,q)=>q-p);return (x+.05)/(y+.05)},under=(e)=>{const all=[];for(let n=e;n;n=n.parentElement){const c=rgb(getComputedStyle(n).backgroundColor);if(c[3]){all.push(c);if(c[3]===1)break}}return all.reduceRight((u,c)=>on(c,u),[255,255,255,1])};
    for(const e of document.body.querySelectorAll('*')){if(!e.getClientRects().length||e.closest(':disabled,script,style,option,.unseen'))continue;const s=getComputedStyle(e),field=/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)&&!/checkbox|color/.test(e.type);if(field||[...e.childNodes].some((n)=>n.nodeType===3&&n.data.trim())){const u=under(e),r=ratio(on(rgb(s.color),u),u);if(r<4.5)out.add('words '+r.toFixed(2)+': '+(e.id||e.className||e.tagName)+' '+(e.value??e.textContent).slice(0,30))}if(field){const u=under(e.parentElement),r=ratio(on(rgb(s.borderTopColor),u),u);if(r<3)out.add('edge '+r.toFixed(2)+': '+(e.id||e.className||e.tagName))}}return [...out]})()`;
  const sound = async (what, which) => {
    const bad = await inside(`(()=>{const out=[],seen=(x)=>x.getClientRects().length>0;if(document.documentElement.scrollWidth>innerWidth)out.push('wider than the window: '+document.documentElement.scrollWidth);for(const e of document.querySelectorAll('button,input,select,textarea,canvas,[tabindex]')){if(!seen(e)||e.closest('[aria-hidden="true"]'))continue;const n=e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')||e.closest('label')?.textContent.trim()||(e.tagName==='BUTTON'?e.textContent.trim():'');if(!n)out.push('no name: '+e.outerHTML.slice(0,120));const r=e.getBoundingClientRect();if(r.right>innerWidth+1&&!e.closest('[data-wide]'))out.push('runs out: '+e.outerHTML.slice(0,120))}return out})()`, which); assert.deepEqual(bad, [], what);
    assert.deepEqual(await inside(faint, which), [], `${what}: too faint`);
    const text = await words(which); assert.ok(!/undefined|NaN|\[object|\bnull\b/.test(text), `${what}: ${text}`);
  };
  await go(url); await js(`localStorage.setItem('bakery.apps.v1', '[]')`);
  const card = await book.press({ op: 'look', own: id }); assert.ok(card.rights.every((r) => !r.on), 'nothing is granted before the yes'); console.log(`${title} asks to:\n${card.rights.map((r) => `- ${r.right}: ${r.words}`).join('\n')}`); await book.press({ op: 'install', token: card.token, grants: [] });
  return { into,
    book, dir, home, folder: join(home, 'Folder'), url, U, T, tile, until, inside, words, has, mouse, corner, where, tap, key, fill, grant, rights, kept, keep, open, close, pic, sound,
    pickFolder: (name) => book.press({ op: 'choose', id, name, path: join(home, 'Folder') }), forget() { rmSync(join(dir, 'data/app-data', id, 'store.json'), { force: true }); }, silent(v) { dead = v; }, size(v) { wins = v; }, letters(v) { letters = v; },
    async phone() { phone = true; await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); },
    end() { files.close(); files.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); },
  };
}
