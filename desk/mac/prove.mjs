// node desk/mac/prove.mjs <The Bakery.app, or "install" beside its version's folder (../line.sh)> [folder for pictures]: starts the built app hidden, as on a new Mac without Node, Bun or Paseo (one that this Mac has is not seen), and looks through its own page
// that the guide is there, that Start fetches the engine from npm and not before, how it goes without a network, that a chat's engine with its fence works, on what it runs, that a newer
// With "install" the app comes as for everybody: the one line, from a small server here.
// build takes over the server, and that it goes away again. Home, data, ports (48640 to 48660, or from PROVE_PORTS) and Trash are its own, in a temp folder; the Bakery, Paseo and keychain of this Mac are never asked.
// In a fence no window app of Chromium can start (macOS may even show the owner that it quit), so there Electron alone is a stand-in: the app's own start (main.mjs, app.mjs) runs on the Node inside it, and the page in the headless browser.
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { envOf, free, serverAt } from './place.mjs';
import { remove } from './remove.mjs';

const from = resolve(process.argv[2] ?? ''), pics = process.argv[3], PORT = Number(process.env.PROVE_PORTS) || 48640, ENGINE = PORT + 2, DEBUG = PORT + 10;
const TOP = realpathSync(mkdtempSync(join(tmpdir(), 'mac-prove-'))), home = join(TOP, 'home'), bin = join(TOP, 'bin'), trash = join(TOP, 'trash'), asked = join(TOP, 'git-asked'), bundle = join(TOP, 'Applications/The Bakery.app');
const data = join(home, 'Library/Application Support/The Bakery'), R = join(bundle, 'Contents/Resources'), nap = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const say = (ok, what, more = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'BAD '} ${what}${more ? `  (${more})` : ''}`); };
for (const d of [data, bin, trash, join(TOP, 'Applications')]) mkdirSync(d, { recursive: true });
writeFileSync(join(data, 'place.json'), JSON.stringify({ port: PORT, engine: ENGINE }));
// As Apple's own git answers where its tools are missing: there it opens a window, so the first start must not ask it. And a shell whose PATH is a new Mac's.
writeFileSync(join(bin, 'git'), `#!/bin/sh\necho "$*" >> '${asked}'\necho 'xcode-select: note: No developer tools were found, requesting install.' >&2; exit 1\n`);
writeFileSync(join(bin, 'sh'), `#!/bin/sh\nPATH='${bin}:/usr/bin:/bin:/usr/sbin:/sbin'; export PATH\n[ "$1" = -ilc ] && { shift; exec /bin/sh -c "$1"; }\nexec /bin/sh "$@"\n`);
for (const f of ['git', 'sh']) chmodSync(join(bin, f), 0o755);
const npm = { up: false, asked: 0 }, relay = createServer((q, r) => { npm.asked++; if (!npm.up) { r.destroy(); return; } fetch(`https://registry.npmjs.org${q.url}`).then(async (a) => { r.writeHead(a.status); r.end(Buffer.from(await a.arrayBuffer())); }, () => r.destroy()); }); await new Promise((r) => relay.listen(DEBUG + 1, '127.0.0.1', r));   // npm, with a network that can be away
const env = { HOME: home, BAKERY_APPS: join(TOP, 'Applications'), BAKERY_NPM: `http://127.0.0.1:${DEBUG + 1}/`, CFFIXED_USER_HOME: home, TMPDIR: `${TOP}/`, USER: 'baker', LANG: 'en_US.UTF-8', SHELL: join(bin, 'sh'), PATH: `${bin}:/usr/bin:/bin:/usr/sbin:/sbin`, DESK_TEST: '1', DESK_DOOR: 'shut' };   // DESK_TEST hides the window; the door is shut as for everybody
const lost = ['node', 'bun', 'paseo'].filter((n) => { try { execFileSync(env.SHELL, ['-ilc', `command -v ${n}`], { env }); return true; } catch { return false; } }); say(!lost.length, 'No Node, Bun or Paseo on the PATH', lost.join());

process.env.BAKERY_APPS = env.BAKERY_APPS;   // envOf reads it here too
const FENCED = !!process.env.BAKERY_FENCE;
if (from.endsWith('/install')) {   // the one line itself; only "open" is a stand-in, since the app is started below in a home of its own
  const site = createServer((q, r) => { const f = join(from, '..', q.url); if (!existsSync(f)) { r.writeHead(404).end(); return; } r.end(readFileSync(f)); }); await new Promise((r) => site.listen(DEBUG + 2, '127.0.0.1', r)); const at = `http://127.0.0.1:${DEBUG + 2}`, t0 = Date.now();
  writeFileSync(join(bin, 'open'), `#!/bin/sh\necho "$1" > '${join(TOP, 'opened')}'\n`); chmodSync(join(bin, 'open'), 0o755);
  const said = await new Promise((ok) => { const p = spawn('/bin/sh', ['-c', `curl -fsSL ${at}/install | sh`], { env: { ...env, BAKERY_FROM: at }, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (b) => { out += b; }); p.once('close', (code) => ok(`${code} ${out}`)); }); site.close(); rmSync(join(bin, 'open'), { force: true });
  say(existsSync(bundle) && readFileSync(join(TOP, 'opened'), 'utf8').trim() === bundle, 'The one line puts the app into Applications and opens it', `${((Date.now() - t0) / 1000).toFixed(1)} s ${existsSync(bundle) ? '' : said.slice(-300)}`);
  if (!existsSync(bundle)) { rmSync(TOP, { recursive: true, force: true }); process.exit(1); }
  let mark = ''; try { mark = execFileSync('/usr/bin/xattr', ['-p', 'com.apple.quarantine', bundle], { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { /* none, as it should be */ } say(!mark, 'It carries no mark of a download, so macOS starts it unsigned', mark);
} else execFileSync('/usr/bin/ditto', [from, bundle]);
if (FENCED) {
  const names = ['clipboard', 'ipcMain', 'powerMonitor', 'safeStorage', 'session', 'shell'];
  writeFileSync(join(TOP, 'electron.mjs'), `const any = () => new Proxy(function () {}, { get: (_t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : any()), apply: () => any(), construct: () => any() }); const say = (t) => process.stderr.write(t + '\\n');
${names.map((n) => `export const ${n} = any();`).join(' ')}
export const app = { name: '', setName(n) { this.name = n; }, setPath() {}, getPath: () => { throw new Error('a usual folder was asked for'); }, requestSingleInstanceLock: () => true, on() {}, isReady: () => true, whenReady: async () => {}, quit: () => { say('QUIT'); process.exit(0); }, exit: (c) => process.exit(c) };
export const dialog = { showErrorBox: (...a) => say('ERROR ' + a.join(': ')), showMessageBoxSync: (o) => say('SAYS ' + o.message) };
export const Menu = { buildFromTemplate: (t) => t, setApplicationMenu: (t) => say('MENU ' + t[0].submenu.map((i) => i.label ?? i.role ?? '-').join(', ')) };
export class BrowserWindow { static getAllWindows() { return []; } loadURL(u) { say('SHOWS ' + u); return Promise.resolve(); } }
setInterval(() => {}, 1e6);\n`);
  writeFileSync(join(TOP, 'hook.mjs'), `import { registerHooks } from 'node:module'; registerHooks({ resolve: (s, c, next) => (s === 'electron' ? { url: ${JSON.stringify(pathToFileURL(join(TOP, 'electron.mjs')).href)}, shortCircuit: true } : next(s, c)) });\n`);
}
async function start() {
  const p = FENCED ? spawn(join(R, 'node/bin/node'), ['--no-warnings', '--import', join(TOP, 'hook.mjs'), join(R, 'app/desk/mac/main.mjs')], { env, stdio: ['ignore', 'ignore', 'pipe'] })
    : spawn(join(bundle, 'Contents/MacOS/The Bakery'), [`--remote-debugging-port=${DEBUG}`, '--use-mock-keychain'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  let words = ''; p.stderr.on('data', (b) => { words += b; }); let t = null, web = null;
  if (FENCED) {
    for (let i = 0; i < 80 && !words.includes('SHOWS ') && p.exitCode === null; i++) await nap(250);
    say(/MENU .*Remove The Bakery…/.test(words), 'The menu has the way out'); const cache = join(homedir(), 'Library/Caches/ms-playwright'), b = readdirSync(cache).filter((d) => /^chromium_headless_shell-/.test(d)).sort().at(-1);
    if (words.includes('SHOWS ')) web = spawn(join(cache, b, 'chrome-headless-shell-mac-arm64/chrome-headless-shell'), [`--remote-debugging-port=${DEBUG}`, `--user-data-dir=${mkdtempSync(join(TOP, 'web-'))}`, '--no-sandbox', '--use-mock-keychain', '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--user-agent=Mozilla/5.0 Chrome/150 TheBakery/0.1.0 Electron/45', 'about:blank'], { stdio: 'ignore' });
  }
  const mine = (x) => x.type === 'page' && (FENCED || x.url.startsWith(`http://127.0.0.1:${PORT}/`));
  for (let i = 0; i < 280 && !t && p.exitCode === null; i++) { await nap(250); t = await fetch(`http://127.0.0.1:${DEBUG}/json`).then((r) => r.json()).then((l) => l.find(mine), () => null); }
  if (!t) { words += ` exit ${p.exitCode} ${p.signalCode}`; p.kill(); const log = join(data, 'server/server.log'); throw new Error(`The app showed no page: ${words.slice(-1500)}\n${existsSync(log) ? readFileSync(log, 'utf8').slice(-1500) : 'no server.log'}`); }
  const ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(); let n = 0; await new Promise((r) => { ws.onopen = r; }); ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m.result ?? m); };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  if (FENCED) {   // as app.mjs does it: the key goes with each call of the page
    await send('Network.enable'); await send('Network.setExtraHTTPHeaders', { headers: { 'x-bakery-door': JSON.parse(readFileSync(join(data, 'server/door.json'), 'utf8')).key } }); await send('Page.navigate', { url: /SHOWS (\S+)/.exec(words)[1] });
  }
  const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); return r.exceptionDetails ? `threw: ${r.exceptionDetails.exception?.description}` : r.result?.value; };
  const until = async (expression, ms = 20000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await nap(250)) { const v = await js(expression); if (v) return v; } return js(expression); };
  const shot = async (name) => { if (!pics) return; const r = await send('Page.captureScreenshot', { format: 'png' }); if (r.data) writeFileSync(join(pics, `${name}.png`), Buffer.from(r.data, 'base64')); else console.log(`no picture ${name}`); };
  return { p, js, until, shot, gone: new Promise((r) => p.once('exit', r)), end: async () => { ws.close(); web?.kill(); p.kill(); await new Promise((r) => (p.exitCode !== null || p.signalCode ? r() : p.once('exit', r))); } };
}
const TEXT = `document.querySelector('.f-back')?.innerText ?? ''`, press = (w) => `(() => { const b = [...document.querySelectorAll('.f-back button')].find((x) => x.innerText.trim() === ${JSON.stringify(w)}); b?.click(); return !!b; })()`;
let app;
try {
  app = await start(); await app.until(`(${TEXT}).includes('Welcome')`); await nap(1500);
  const hello = String(await app.js(TEXT)); say(hello.includes('Welcome to The Bakery.'), 'The guide shows at the first start', hello.replace(/\s+/g, ' ').slice(0, 120)); await app.shot('1-hello');
  say(!existsSync(asked), 'git was not asked at the first start', existsSync(asked) ? readFileSync(asked, 'utf8').trim().slice(0, 200) : '');
  say(await app.js(`fetch('/live/first').then((r) => r.status)`) === 200, 'The app has the key of its server'); say((await fetch(`http://127.0.0.1:${PORT}/live/first`)).status === 403, 'Nobody else gets in without it');
  const at = await serverAt(PORT), build = JSON.parse(readFileSync(join(R, 'app/build.json'), 'utf8')).app; say(at?.app === build, 'The server is of this build', at?.app);
  const runs = at && execFileSync('/usr/sbin/lsof', ['-a', '-p', String(at.pid), '-d', 'txt', '-Fn'], { encoding: 'utf8' }).split('\n').find((l) => l.startsWith('n'))?.slice(1); say(runs === join(R, 'node/bin/node'), 'It runs on the Node inside the app', runs);
  const has = (w, ms) => app.until(`(() => { const t = ${TEXT}; return t.includes(${JSON.stringify(w)}) ? t : ''; })()`, ms), engine = join(data, 'engine');
  say(!npm.asked && !existsSync(engine), 'Nothing is fetched before Start'); say(await app.js(press('Start')) === true, 'Start can be pressed');
  const no = String(await has('No internet')); say(no.includes('No internet') && npm.asked > 0 && !existsSync(join(engine, 'current')), 'Without a network it says so', no.replace(/\s+/g, ' ').slice(0, 160)); await app.shot('2-no-network');
  npm.up = true; const t0 = Date.now(); say(await app.js(press('Try again')) === true, 'And can be pressed again'); const bar = await app.until(`(() => { const b = document.querySelector('.f-back .k-bar'); return b && Number(b.getAttribute('aria-valuenow')) > 3 ? b.getAttribute('aria-label') + ' ' + b.getAttribute('aria-valuenow') : ''; })()`); say(!!bar, 'A bar shows how far it is', bar); await app.shot('3-fetching');
  const next = String(await app.until(`!!document.querySelector('[data-k^="first-ai-"]') ? ${TEXT} : ''`, 90000)); say(next.includes('What do you use?'), 'The engine is fetched and answers, and the guide goes on', `${((Date.now() - t0) / 1000).toFixed(1)} s ${next.replace(/\s+/g, ' ').slice(0, 200)}`); await app.shot('4-next');
  const up = () => { try { return JSON.parse(execFileSync(join(engine, 'current/bin/paseo'), ['daemon', 'status', '--json'], { env: { ...env, ...envOf({ data, files: join(data, 'server'), port: PORT, engine: ENGINE, paseo: join(data, 'paseo') }, R, 'x', home) }, encoding: 'utf8' })); } catch (e) { return { error: e.message }; } }, its = up();
  say(its.localDaemon === 'running' && its.daemonNode === join(R, 'node/bin/node'), 'It runs on the Node inside the app', `${its.daemonVersion} ${its.daemonNode ?? its.error}`); say(readdirSync(engine).length === 2, 'Nothing half fetched is left', `${readdirSync(engine).join(' ')}, ${execFileSync('/usr/bin/du', ['-sm', engine], { encoding: 'utf8' }).split('\t')[0]} MB`);
  if (FENCED) console.log('--   The fence was not set up: a fence does not start inside another'); else { const f = await app.js(`fetch('/live/first', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"op":"keys"}' }).then((r) => r.text())`); say(/"ok":true/.test(f), 'The fence goes on this engine', String(f).slice(0, 200)); }
  if (join(data, 'server/shells.sock').length > 103) console.log('--   A terminal was not tried: this temp folder is too long a path for a socket'); else {
    const shell = String(await app.js(`(async () => { const { terminals } = await import('/live-bridge.ts'); const t = terminals(); let out = ''; t.onData((_k, d) => { out += atob(d); }); const o = await t.open('prove', { cwd: '~', cols: 200, rows: 20 }); await new Promise((r) => setTimeout(r, 800)); t.write('prove', 'command -v node bun; echo END$((1+1))\\r'); for (let i = 0; i < 40 && !/END2/.test(out); i++) await new Promise((r) => setTimeout(r, 200)); t.close?.('prove'); return JSON.stringify(o) + out; })()`));
    say(/END2/.test(shell), 'A terminal opens, on the Bun inside the app', shell.replace(/\s+/g, ' ').slice(-300));
  }
  await app.end(); app = null; say((await serverAt(PORT))?.pid === at?.pid, 'The server goes on when the app quits');
  // A newer build in the same place: its start ends the old server
  const b = join(R, 'app/build.json'); writeFileSync(b, readFileSync(b, 'utf8').replace(build, '9.9.9+trial')); app = await start(); const now = await serverAt(PORT); say(now?.app === '9.9.9+trial' && now.pid !== at?.pid, 'After an update the new server takes over', now?.app); await app.end(); app = null;
  say(!existsSync(join(home, '.paseo')) && !existsSync(join(home, '.bakery')), 'It made no folder of Paseo or of another Bakery', readdirSync(home).join()); mkdirSync(join(home, 'Bakery'), { recursive: true });
  const here = { data, files: join(data, 'server'), port: PORT, engine: ENGINE, paseo: join(data, 'paseo') }, ran = !await free(ENGINE);
  await remove({ at: here, home, bundle, env: { ...env, ...envOf(here, R, build, home) }, beside: false, trash: async (p) => renameSync(p, join(trash, `${basename(p)}-${readdirSync(trash).length}`)) });
  say(!existsSync(bundle) && !existsSync(data) && !await serverAt(PORT), 'Removal takes the app, its data and its server', readdirSync(trash).join(', ')); say(existsSync(join(home, 'Bakery')), 'The projects stay');
  say(await free(ENGINE), 'The engine it started has ended', ran ? '' : 'none ran');
} catch (e) { say(false, e.message); } finally {
  relay.close(); relay.closeAllConnections();
  await app?.end(); const s = await serverAt(PORT); if (s) process.kill(s.pid);
  for (const d of [data, ...readdirSync(trash).map((n) => join(trash, n))]) try { process.kill(JSON.parse(readFileSync(join(d, 'paseo/paseo.pid'), 'utf8')).pid); } catch { /* no engine of this trial is up */ }
  await nap(500);
  const left = ['Caches', 'Preferences', 'HTTPStorages', 'WebKit', 'Saved Application State'].flatMap((d) => { try { return readdirSync(join(homedir(), 'Library', d)).filter((f) => f.startsWith('space.lookit.bakery')).map((f) => `${d}/${f}`); } catch { return []; } }); if (left.length) console.log(`left in this home's Library: ${left.join(', ')}`);
  rmSync(TOP, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
console.log(bad ? `${bad} did not hold` : 'All of it held'); process.exitCode = bad ? 1 : 0;
