// The desk as an app of its own: electron desk/app.mjs, or "Bakery OS" in Applications (install.sh). It shows the desk's server (server.ts, 47911) and starts it when it does not run;
// the server stays when the app quits, so terminals go on. Its browser panes are real browsers (<webview>).
// The installed app (mac/main.mjs) runs this file too, and names its places, its Node and its build in the environment.
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, powerMonitor, safeStorage, session, shell } from 'electron';
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fromDesk, keysInApp } from './key-app.mjs';
import { serverAt } from './mac/place.mjs';
const URL_ = process.env.DESK_URL ?? `http://127.0.0.1:${process.env.PORT || 47911}/`, HOME = new URL(URL_).origin, WEB = 'persist:bakery-web', web = (u) => /^https?:\/\//i.test(u), home = (u) => { try { return new URL(u).origin === HOME; } catch { return false; } };
const APP = process.env.BAKERY_APP;   // which build of the installed app this is; none in a checkout
app.setName(process.env.BAKERY_NAME ?? 'Bakery OS');
app.setPath('userData', process.env.DESK_DATA ?? join(app.getPath('appData'), 'Bakery Desk'));
if (!app.requestSingleInstanceLock()) app.quit();
const prefs = { contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' }, quiet = !!process.env.DESK_TEST;   // a check runs it with no window on the owner's screen; sound may start without a press
if (quiet) app.dock?.hide();
const open = (url = URL_, more = {}) => { const w = new BrowserWindow({ width: 1440, height: 900, title: 'Bakery', backgroundColor: '#000066', show: !quiet, ...more, webPreferences: { ...prefs, webviewTag: true } }); void w.loadURL(url); return w; };
// A project's own window: one for each, smaller than the desk; asked for again, it comes forward.
const project = (url) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL() === url); if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } else open(url, { width: 1100, height: 760 }); };
// The right click where the page has no menu of its own: words, links and, in a browser pane, the page.
const options = (wc, host) => wc.on('context-menu', (_e, p) => {
  const at = wc.navigationHistory, link = web(p.linkURL) && !home(p.linkURL) ? p.linkURL : '', words = p.isEditable ? ['cut', 'copy', 'paste', 'selectAll'] : p.selectionText ? ['copy'] : [];
  const tab = (url) => host.executeJavaScript(`document.dispatchEvent(new CustomEvent('desk-web', { detail: ${JSON.stringify(url)} }))`);
  const parts = [
    link ? [{ label: 'Open link in a new tab', click: () => { host.focus(); void tab(link); } }, { label: 'Open link in your browser', click: () => void shell.openExternal(link) }, { label: 'Copy link', click: () => clipboard.writeText(link) }] : [],
    words.map((role) => ({ role })),
    host !== wc && !link && !words.length ? [{ label: 'Back', enabled: at.canGoBack(), click: () => at.goBack() }, { label: 'Forward', enabled: at.canGoForward(), click: () => at.goForward() }, { label: 'Reload', click: () => wc.reload() }, { label: 'Open page in your browser', click: () => { if (web(wc.getURL())) void shell.openExternal(wc.getURL()); } }] : [],
  ].filter((x) => x.length);
  if (parts.length) Menu.buildFromTemplate(parts.flatMap((x, i) => (i ? [{ type: 'separator' }, ...x] : x))).popup();
});
// The server needs the PATH of the owner's shell (node, bun, paseo and the agent programs are on it); an app opened from the Finder has only the system's.
let shellAt; const shellPath = () => (shellAt ??= new Promise((done) => execFile(process.env.SHELL || '/bin/zsh', ['-ilc', 'printf "\\n%s" "$PATH"'], { timeout: 15000 }, (_e, out) => done([String(out ?? '').split('\n').pop() || process.env.PATH, process.env.BAKERY_PATH].filter(Boolean).join(':')))));
let keys = null, keyPath = process.env.PATH;   // own keys (key-app.mjs), once the app is ready
const up = () => fetch(URL_, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
const serve = async () => {
  if (process.env.DESK_URL) return true;
  if (APP) {   // the server outlives the app: one of another build is from before an update, and ends
    const old = await serverAt(new URL(URL_).port); if (old?.app === APP) return true;
    if (old) { try { process.kill(old.pid); } catch { /* it is gone */ } for (let i = 0; i < 50 && await up(); i++) await new Promise((r) => setTimeout(r, 100)); }
  } else if (await up()) return true;
  const path = await shellPath();
  const files = APP ? FILES : join(app.getPath('appData'), 'Bakery Desk/server');
  mkdirSync(files, { recursive: true, mode: 0o700 });
  const built = join(files, 'build/current/desk/server.ts'), log = openSync(join(files, 'server.log'), 'w', 0o600), p = spawn(process.env.BAKERY_NODE ?? 'node', [!APP && existsSync(built) ? built : join(import.meta.dirname, 'server.ts')],   // what was deployed (control.ts), else this checkout
    { detached: true, stdio: ['ignore', log, log], env: { ...process.env, PATH: path, NODE_NO_WARNINGS: '1' } });
  let dead = false; p.on('error', () => { dead = true; }); p.on('exit', () => { dead = true; }); p.unref();
  for (let i = 0; i < 300 && !dead; i++) { if (await up()) return true; await new Promise((r) => setTimeout(r, 200)); }   // a minute: macOS looks through a new build's programs before they first run, and that once took over 15 seconds
  dialog.showErrorBox('The desk server did not start', `See ${join(files, 'server.log')}`);
  return false;
};
// The desk's key (door.ts): read again when its file changed, so a server that starts anew keeps this app. Only what the desk's own page asks for carries it: never a browser pane, never a page written into a frame.
const FILES = process.env.DESK_FILES ?? join(app.getPath('appData'), 'Bakery Desk/server'), DOOR = join(FILES, 'door.json');
let door = { at: 0, key: '' };
const doorKey = () => { try { const at = statSync(DOOR).mtimeMs; if (at !== door.at) door = { at, key: String(JSON.parse(readFileSync(DOOR, 'utf8')).key ?? '') }; } catch { /* a server from before the door */ } return door.key; };
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { w.restore(); w.focus(); } });
app.on('activate', () => { if (app.isReady() && !BrowserWindow.getAllWindows().length) open(); });
app.on('window-all-closed', () => app.quit());
app.on('will-quit', (e) => { if (!keys?.quitting()) return; e.preventDefault(); const k = keys; keys = null; void k.quit().finally(() => app.exit(0)); });   // a key kept until you quit leaves the engine first
app.on('web-contents-created', (_e, wc) => {
  if (wc.getType() === 'webview') {   // a page of the web: no code of ours, no way back into the desk
    const host = wc.hostWebContents;
    options(wc, host);
    wc.setWindowOpenHandler(({ url, disposition }) => {
      if (!web(url) || home(url)) return { action: 'deny' };
      if (disposition === 'new-window') return { action: 'allow', overrideBrowserWindowOptions: { webPreferences: { ...prefs, partition: WEB } } };   // a sign-in window
      void wc.loadURL(url).catch(() => {}); return { action: 'deny' };
    });
    for (const e of ['will-navigate', 'will-frame-navigate', 'will-redirect']) wc.on(e, (d) => { if (!web(d.url) && d.url !== 'about:blank' && !d.url.startsWith('blob:') && !d.url.startsWith('data:') || home(d.url)) d.preventDefault(); });
    // the desk's own keys work while a page has the keyboard
    wc.on('before-input-event', (e, k) => {
      const ours = k.type === 'keyDown' && ((k.meta && k.shift && /^[aegbt]$/i.test(k.key)) || (k.meta && !k.shift && /^[klw]$/i.test(k.key)) || (k.control && k.shift && k.code === 'Backquote'));
      if (!ours) return;
      e.preventDefault(); host.focus();
      void host.executeJavaScript(`document.dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify({ key: k.key, code: k.code, metaKey: k.meta, shiftKey: k.shift, ctrlKey: k.control, bubbles: true, cancelable: true })}))`);
    });
    return;
  }
  options(wc, wc);
  wc.on('will-attach-webview', (e, p, params) => { delete p.preload; Object.assign(p, prefs); if (!home(wc.getURL()) || params.partition !== WEB || !web(params.src) || home(params.src)) e.preventDefault(); });
  wc.setWindowOpenHandler(({ url }) => { if (url.startsWith('bakery-app://')) return { action: 'deny' }; if (home(url) && home(wc.getURL())) project(url); else if (web(url)) void shell.openExternal(url); return { action: 'deny' }; });
  // A frame of the desk's page is one of its own windows, which the page itself opens at the desk's address, or a document written into it: a mod, or a page an agent wrote (client/rich.ts).
  // A written one never goes anywhere, the desk's own server included: an address carries words out. Its origin is its own ("null"), so whatever it starts is told apart from what the desk starts.
  wc.on('will-frame-navigate', (e) => { if (!e.isMainFrame && !(home(e.url) && e.initiator?.origin === HOME)) e.preventDefault(); });
  wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');   // a call's own packets answer to no policy of a page
  wc.on('will-navigate', (e) => { if (e.url.startsWith('bakery-app://')) { e.preventDefault(); if (home(wc.getURL()) && fromDesk(e, wc)) keys?.asked(e.url, BrowserWindow.fromWebContents(wc)); return; } if (home(wc.getURL()) && !home(e.url)) { e.preventDefault(); if (web(e.url)) void shell.openExternal(e.url); } });
});
app.whenReady().then(async () => {
  const item = (role) => ({ role });
  Menu.setApplicationMenu(Menu.buildFromTemplate([APP ? { label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, ...globalThis.bakeryMenu ?? [], { type: 'separator' }, { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] } : { role: 'appMenu' }, { role: 'editMenu' }, { label: 'View', submenu: ['reload', 'toggleDevTools', 'resetZoom', 'zoomIn', 'zoomOut', 'togglefullscreen'].map(item) }, { label: 'Window', submenu: ['minimize', 'zoom', 'front'].map(item) }]));   // no Close Window: ⌘W closes a tab
  const pages = session.fromPartition(WEB);
  pages.setUserAgent(pages.getUserAgent().replace(/ (Electron|Bakery( |%20)?OS|bakery-os|The( |%20)?Bakery|the-bakery|Bakery|desk-live)\/\S+/g, ''));
  const may = (wc, what, origin) => (home(origin) ? ['media', 'fullscreen', 'clipboard-sanitized-write', 'clipboard-read'] : ['fullscreen', 'clipboard-sanitized-write']).includes(what);
  for (const s of [session.defaultSession, pages]) { s.setPermissionRequestHandler((wc, what, done, d) => done(may(wc, what, d.requestingUrl ?? ''))); s.setPermissionCheckHandler((wc, what, origin) => may(wc, what, origin)); }
  // The plug goes in or out: the desk's pages ask /live/power at once, for Low power on Auto (client/still.ts)
  const plug = () => { for (const w of BrowserWindow.getAllWindows()) w.webContents.executeJavaScript("document.dispatchEvent(new Event('desk-power'))").catch(() => {}); };
  powerMonitor.on('on-ac', plug); powerMonitor.on('on-battery', plug);
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${HOME}/live/*`] }, (d, go) => {
    const key = (d.initiatorOrigin ?? HOME) === HOME && (!d.frame || d.frame.origin === HOME) ? doorKey() : '';
    go({ requestHeaders: key ? { ...d.requestHeaders, 'x-bakery-door': key } : d.requestHeaders });
  });
  void shellPath().then((p) => { keyPath = p; });
  keys = keysInApp({ BrowserWindow, ipcMain, dialog, safeStorage, paseoHome: process.env.PASEO_HOME ?? join(homedir(), '.paseo'), path: () => keyPath, deskSocket: join(FILES, 'app-keys.sock'), desks: () => BrowserWindow.getAllWindows().map((w) => w.webContents).filter((c) => home(c.getURL())) });
  if (await serve()) open(); else app.quit();
});
