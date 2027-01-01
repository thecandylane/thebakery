// A real browser for looking at the test desk: node desk/e2e/browser.mjs <steps.mjs> <folder for pictures> [port]. steps.mjs exports async ({ go, js, shot, click, hover, drop, key, nap, send, seen }) => {}.
// seen: the last of each event the browser sent, by its name.
// ELECTRON=<Electron.app>: a hidden window of that instead (shell.mjs), for what has to hold in the Bakery app too.
// It is Playwright's headless shell of Chrome, 1920 by 1080, with a new empty profile each time and no Keychain (macOS would ask the owner at every start). Never the Chrome the owner uses, and not
// Chrome for Testing: that one is an app, and macOS shows a "quit unexpectedly" window on the owner's screen when it fails. Inside a fence Chrome cannot make a sandbox of its own: the fence is the one there.
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [steps, out = '.', PORT = '47990'] = process.argv.slice(2), cache = join(homedir(), 'Library/Caches/ms-playwright'), dir = mkdtempSync(join(tmpdir(), 'desk-browser-'));
const build = process.env.ELECTRON ? '' : readdirSync(cache).filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort((a, b) => Number(b.slice(24)) - Number(a.slice(24)))[0];
const theirs = process.env.ELECTRON, c = spawn(theirs ? join(theirs, 'Contents/MacOS/Electron') : join(cache, build, 'chrome-headless-shell-mac-arm64/chrome-headless-shell'), [...(theirs ? [join(import.meta.dirname, 'shell.mjs')] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--window-size=1920,1080', '--force-device-scale-factor=1',
  ...(process.env.BAKERY_FENCE ? ['--no-sandbox'] : []), '--no-first-run', '--no-default-browser-check', '--use-mock-keychain', '--password-store=basic', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--mute-audio', ...(process.env.BROWSER_ARGS?.split(' ') ?? []), ...(theirs ? [] : ['about:blank'])], { stdio: 'ignore' });
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
let t; for (let i = 0; i < 40 && !t; i++) { await nap(250); t = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page'), () => null); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
let n = 0, over = false; const wait = new Map(), moves = new Set(), errors = [], seen = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)[0](m.result ?? m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300)); else if (m.method) { seen.set(m.method, m.params); if (m.method === 'Page.frameNavigated' && !m.params.frame.parentId) for (const f of moves) f(); } };
ws.onclose = () => { if (!over) for (const [, no] of wait.values()) no(new Error('The browser is gone')); };   // else a step would wait for it for ever
const send = (method, params = {}) => new Promise((r, no) => { wait.set(++n, [r, no]); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
// Chrome never answers for a picture that was asked of a page on its way out (another page came meanwhile, by itself or because a file of it changed). Then it is asked of the page that came.
const shot = async (name, clip) => { for (;;) {
  let left; const moved = new Promise((r) => { left = r; moves.add(r); });
  const r = await Promise.race([send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { scale: 1, ...clip } } : {}) }), moved.then(() => nap(1000))]); moves.delete(left);
  if (r?.data) { writeFileSync(join(out, `${name}.png`), Buffer.from(r.data, 'base64')); return; }
  if (r) throw new Error(`No picture ${name}: ${r.error?.message ?? 'it is empty'}`);
} };
const go = async (url) => { await send('Page.navigate', { url }); await nap(3500); };
const mouse = (x, y, type = 'mouseMoved') => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
// Where it is, once nothing around it moves any more: a window that still grows out of its row would have the press land on the row, which folds it again.
const at = async (sel) => { const now = () => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2,document.getAnimations().some((a)=>a.playState==='running'&&Number.isFinite(a.effect?.getComputedTiming().endTime)&&a.effect.target?.contains(e))]})()`); let p = await now(); for (let i = 0; p?.[2] && i < 40; i++) { await nap(50); p = await now(); } if (!p) console.log('missing', sel); return p?.slice(0, 2); };
const click = async (sel) => { const p = await at(sel); if (!p) return; await mouse(...p); await mouse(...p, 'mousePressed'); await mouse(...p, 'mouseReleased'); await nap(700); };
const hover = async (sel) => { const p = await at(sel); if (!p) return; await mouse(p[0] - 1, p[1]); await mouse(...p); await nap(900); };
const drop = async (sel, files) => { const p = await at(sel); if (!p) return; for (const type of ['dragEnter', 'dragOver', 'drop']) await send('Input.dispatchDragEvent', { type, x: p[0], y: p[1], data: { items: [], files, dragOperationsMask: 1 } }); await nap(900); };
const key = async (k, code) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code }); await nap(200); };
try { await (await import(resolve(steps))).default({ go, js, shot, click, hover, drop, key, nap, send, seen }); } catch (e) { console.log(e); process.exitCode = 1; }
if (errors.length) console.log('PAGE ERRORS', errors);
over = true; ws.close(); c.on('exit', () => { rmSync(dir, { recursive: true, force: true }); process.exit(); }); c.kill();
