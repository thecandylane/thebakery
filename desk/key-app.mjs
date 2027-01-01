// Own keys in the app's main process: the store (key-store.mjs), the line to the engine (key-line.mjs), the key window (key-window/), and what the desk's page may learn.
// The page asks by opening bakery-app:// addresses, which the app takes and never loads; it hears back by a 'desk-keys' event with slot, state, kept and works. Never the key.
// One slot per maker (key-makers.mjs): the same store, window and page for each, with the maker's name in the words.
import { join } from 'node:path';
import { deskCall, keyCall, ownerSocket } from './key-line.mjs';
import { MAKERS, SLOTS } from './key-makers.mjs';
import { isApp, keyStore } from './key-store.mjs';

// What a person reads in the window: the owner's words of 2026-12-27, the maker's name put in (for a maker marked proposed, not approved yet).
export const windowSays = (slot) => {
  const m = MAKERS[slot]?.maker ?? '';
  return {
    title: `Your ${m} key`, lead: `Kept on this computer, sent only to ${m}. No chat sees it.`, label: `${m} API key`, placeholder: MAKERS[slot]?.placeholder ?? '',
    works: 'Saved. It works.',
    session: 'Saved until you quit. This Linux has no key store.',
    refused: `Saved, but ${m} refused it.`,
    unreachable: `Saved. ${m} didn’t answer.`,
    engine: 'Saved. The engine gets it when it’s back.',
    bad: 'That’s not a key.',
    store: 'Not saved: the key store refused it.',
    failed: 'Not saved.',
    remove: `Remove your ${m} key?`, removeDetail: 'Chats that use it stop at their next step.',
  };
};
export const WINDOW_SAYS = windowSays('anthropic');

// The same window for a sign-in an app asks for (app-keys.ts). Its label is the app's own word, so the line under it says which app and which host, by the desk's word. Proposed, not approved yet.
export const signInSays = (a) => ({ ...windowSays('anthropic'), title: `Your ${a.label}`, lead: `For ${a.app}. Kept on this computer, sent only to ${a.host}. The app never sees it.`, label: a.label, placeholder: a.send === 'basic' ? 'Password' : '',
  works: 'Saved.', engine: 'Saved. The desk gets it when it’s back.', bad: 'That can’t be a sign-in.', remove: `Remove your ${a.label}?`, removeDetail: `${a.app} can’t use it any more.` });

// A bakery-app:// call counts only when the desk's own page itself sends its main frame there: never from a frame inside it (an app, a preview, a written page), which may also try to move the top.
export const fromDesk = (e, wc) => e?.isMainFrame !== false && !!e?.initiator && !!wc?.mainFrame && e.initiator.processId === wc.mainFrame.processId && e.initiator.routingId === wc.mainFrame.routingId;

export function keysInApp({ BrowserWindow, ipcMain, dialog, safeStorage, paseoHome, path = () => process.env.PATH, desks = () => [], deskSocket = '' }) {
  // the owner socket is looked up once, and again only after a call failed
  let at = '';
  const call = async (method, input) => { if (!at) at = await ownerSocket(undefined, path()); try { return await keyCall(method, input, { socket: at, path: path() }); } catch (e) { at = ''; throw e; } };
  const desk = (input) => (deskSocket ? deskCall(deskSocket, input) : Promise.reject(new Error('No desk')));
  const store = keyStore({ ss: safeStorage, dir: join(paseoHome, 'bakery-fence', 'keys'), put: (slot, key) => (isApp(slot) ? desk({ op: 'put', slot, key }) : call('key-put', { slot, key })), drop: (slot) => (isApp(slot) ? desk({ op: 'drop', slot }) : call('key-drop', { slot })) });
  // per slot. owed: removed here while the engine did not answer. session: a key kept only until the app quits
  const works = {}, owed = {}, session = {};
  let win = null, winSlot = '', winApp = null, since = 0, deskSince = 0, timer = null;
  const tell = async (slot) => {
    const s = { ...(await store.state(slot)), works: works[slot] ?? '' };
    for (const wc of desks()) wc.executeJavaScript(`document.dispatchEvent(new CustomEvent('desk-keys', { detail: ${JSON.stringify(s)} }))`).catch(() => {});
  };
  const test = async (slot) => { works[slot] = (await call('key-test', { slot }).catch(() => ({ said: 'unreachable' })))?.said ?? 'unreachable'; };
  ipcMain.handle('bakery-key-save', async (e, key) => {
    const slot = winSlot, about = winApp, say = about ? signInSays(about) : windowSays(slot);
    if (!win || e.sender !== win.webContents || !(about ? isApp(slot) : SLOTS.includes(slot))) return { ok: false, said: say.failed };
    try {
      const { kept, given } = await store.save(slot, key, about?.send === 'basic'); owed[slot] = false; session[slot] = kept === 'session'; watch();
      if (about) { void tell(slot); return { ok: true, close: given && kept !== 'session', said: !given ? say.engine : kept === 'session' ? say.session : say.works }; }
      if (!given) { works[slot] = ''; void tell(slot); return { ok: true, said: say.engine }; }
      await test(slot); void tell(slot);
      return { ok: true, close: works[slot] === 'works', said: kept === 'session' && works[slot] === 'works' ? say.session : say[works[slot]] ?? say.unreachable };
    } catch (err) {
      const m = err instanceof Error ? err.message : '';
      return { ok: false, said: m === 'That cannot be a key' ? say.bad : m === 'The key store did not take it' ? say.store : say.failed };   // its own words only
    }
  });
  const window = (slot = 'anthropic', about = null) => {
    if (!about && !SLOTS.includes(slot)) return;
    if (win && !win.isDestroyed()) { if (winSlot === slot) { win.focus(); return; } win.close(); }
    const say = about ? signInSays(about) : windowSays(slot); winSlot = slot; winApp = about;
    win = new BrowserWindow({ width: 480, height: about?.send === 'basic' ? 310 : 250, resizable: false, title: say.title, backgroundColor: '#000066',
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: join(import.meta.dirname, 'key-window', 'preload.cjs') } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (ev) => ev.preventDefault());
    // the page shows these words and nothing else of the app (key.js)
    void win.loadFile(join(import.meta.dirname, 'key-window', 'index.html'), { query: { title: say.title, lead: say.lead, label: say.label, placeholder: say.placeholder, ...(about?.send === 'basic' ? { name: 'Name' } : {}) } });
  };
  const remove = async (slot, owner, about = null) => {
    const say = about ? signInSays(about) : windowSays(slot);
    const { response } = await dialog.showMessageBox(owner, { type: 'warning', buttons: ['Remove', 'Cancel'], defaultId: 1, cancelId: 1, message: say.remove, detail: say.removeDetail });
    if (response !== 0) return;
    const { dropped } = await store.remove(slot); owed[slot] = !dropped; session[slot] = false; works[slot] = ''; void tell(slot); watch();
  };
  // Every 15 seconds while there is something to watch: a key here (an engine or plugin that started anew holds none: it is put in again), or one to take out of the engine
  // (removed while it did not answer, or the engine holds one this app has not: it is dropped). No key and nothing owed: no look at all.
  const mineOf = async () => Object.fromEntries(await Promise.all(SLOTS.map(async (slot) => [slot, (await store.state(slot).catch(() => ({ state: 'none' }))).state === 'here'])));
  const keepDesk = async () => {
    const mine = store.apps(), off = Object.keys(owed).filter((slot) => isApp(slot) && owed[slot]); if (!mine.length && !off.length) return;
    const s = await desk({ op: 'state' }).catch(() => null); if (!s) return;
    for (const slot of off) if (await desk({ op: 'drop', slot }).then(() => true, () => false)) owed[slot] = false;
    for (const slot of mine) if (s.since !== deskSince || !s.held.includes(slot)) await store.push([slot]).then(() => tell(slot), () => {});   // the desk refuses one no app asks for now: it stays here, for an app that is put back
    deskSince = s.since;
  };
  const keep = async () => {
    await keepDesk();
    const mine = await mineOf(), s = await call('keys-state', {}).catch(() => null);
    if (s) {
      const held = (slot) => !!s.slots?.find((x) => x.slot === slot)?.held;
      if (SLOTS.some((slot) => mine[slot] && (s.since !== since || !held(slot)))) await store.push().catch(() => {});
      for (const slot of SLOTS) { if (!mine[slot] && held(slot)) owed[slot] = !(await call('key-drop', { slot }).then(() => true, () => false)); else if (!mine[slot]) owed[slot] = false; }
      since = s.since;
    }
    if (SLOTS.every((slot) => !mine[slot]) && !store.apps().length && !Object.values(owed).some(Boolean)) { clearInterval(timer); timer = null; }
  };
  const watch = () => { if (!timer) { timer = setInterval(() => void keep(), 15000); timer.unref?.(); } };
  void keep().then(async () => { if (Object.values(await mineOf()).some(Boolean) || store.apps().length) watch(); });   // once at start: put in, or take out what the engine holds of a key that is gone
  // a key kept until you quit leaves the engine when the app quits
  const kept = () => Object.keys(session).filter((slot) => session[slot]), quitting = () => kept().length > 0;
  const quit = () => Promise.race([Promise.all(kept().map((slot) => (isApp(slot) ? desk({ op: 'drop', slot }) : call('key-drop', { slot })).catch(() => {}))), new Promise((r) => setTimeout(r, 3000))]);
  // the desk's page asks by sending its main frame to (fromDesk): bakery-app://key/<slot> (the window), bakery-app://key-remove/<slot>, bakery-app://keys (say how things are), bakery-app://sign-ins (give the desk what it has not)
  const asked = (url, owner) => {
    const m = /^bakery-app:\/\/(key|key-remove)\/([a-z0-9-]{1,40})$/.exec(url);
    if (m && SLOTS.includes(m[2])) { if (m[1] === 'key') window(m[2]); else void remove(m[2], owner); }
    else if (m && isApp(m[2])) void desk({ op: 'about', slot: m[2] }).then(({ about }) => { if (m[1] === 'key') window(m[2], about); else void remove(m[2], owner, about); }, () => {});   // no app asks for it, or no desk: no window
    else if (url === 'bakery-app://sign-ins') void keepDesk();
    else if (url === 'bakery-app://keys') void (async () => { const mine = await mineOf(); for (const slot of SLOTS) { if (mine[slot] && !works[slot]) await test(slot); await tell(slot); } })();
    else return false;
    return true;
  };
  return { asked, window, quitting, quit };
}
