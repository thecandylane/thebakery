// node --test desk/app-keys.check.ts: the sign-ins of apps, from the book of apps to the wire. The app's own store and its line to the desk are the real ones (key-app.mjs, key-store.mjs, key-line.mjs) with a stand-in for Electron; the hosts are servers on this machine.
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { RequestListener } from 'node:http';
import { tmpdir } from 'node:os';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { appKeys, KEYS_SOCK } from './app-keys.ts';
import { netDoor, veiler } from './app-net.ts';
import { appsIn } from './apps.ts';
// @ts-expect-error: a plain module of the app, no types
import { keysInApp, signInSays, WINDOW_SAYS } from './key-app.mjs';
// @ts-expect-error: a plain module of the app, no types
import { deskCall } from './key-line.mjs';
import { THE_OWNER } from './may.ts';

const APP = join(import.meta.dirname, 'e2e/try-apps/secrets'), TOKEN = 'made-up-MARKED-token-' + 'q'.repeat(20), PAIR = 'jo:pass wörd', E = 'https://example.com';
const later = async (ok: () => boolean, what: string) => { for (let i = 0; i < 200; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(what); };
interface X { apps: Awaited<ReturnType<typeof appsIn>>; dir: string; data: string; port: number; seen: any[]; dialled: string[]; logged: any[][]; ask: { go?: (what: string, args: unknown) => Promise<any> }; get(b: object): Promise<any>; press(b: object): Promise<any>; slot(name: string): string; put(name: string, key: string): any }
const setup = async (serve: RequestListener, go: (x: X) => Promise<void>) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ak-'))), data = join(dir, 'data'), seen: any[] = [], dialled: string[] = [], logged: any[][] = [], ask: X['ask'] = {};
  const out = createServer((q, a) => { seen.push({ url: q.url, headers: q.headers }); serve(q, a); }); await new Promise<void>((r) => out.listen(0, '127.0.0.1', r)); const port = (out.address() as AddressInfo).port;
  const net = netDoor({ shut: () => [], find: async () => [{ address: '93.184.216.34' }], dial: (a, p) => { dialled.push(`${a}:${p}`); return { host: '127.0.0.1', port, tls: false }; } });
  const apps = await appsIn({ data, own: join(dir, 'own'), log: (...a) => { logged.push(a); }, read: {}, net, run: { call: async (app) => { ask.go = app.ask; return null; }, stop() {} } }), press = (b: object) => apps.press({ id: 'try.secrets', ...b }) as Promise<any>;
  const l = await press({ op: 'look', path: APP }); await press({ op: 'install', token: l.token, grants: l.rights.map((r: any) => r.right) });
  const slot = (name: string) => apps.list().apps[0]!.rights.find((r) => r.right === `secret:${name}`)!.slot!;
  try { await go({ apps, dir, data, port, seen, dialled, logged, ask, press, slot, put: (name, key) => apps.keys.call({ op: 'put', slot: slot(name), key }), get: (args) => apps.call('try.secrets', 'bakery.fetch', { args }, THE_OWNER) }); } finally { apps.keys.close(); out.closeAllConnections(); out.close(); rmSync(dir, { recursive: true, force: true }); }
};

test('the desk puts it on a call to its one host, and nobody but that host sees it', () => setup((q, a) => { a.setHeader('x-back', String(q.headers.authorization)); a.end(`you sent ${q.headers.authorization}`); }, async (x) => {
  await assert.rejects(x.get({ url: E, as: 'token' }), /No sign-in yet/); assert.equal(x.seen.length, 0); assert.deepEqual(x.put('token', TOKEN), { ok: true });
  const r = await x.get({ url: E, as: 'token', headers: { Authorization: 'Bearer of the app' } }); assert.equal(x.seen[0].headers.authorization, `Bearer ${TOKEN}`, 'the control: the host has it, and not what the app said'); assert.equal(r.body, 'you sent Bearer ***'); assert.equal(r.headers['x-back'], 'Bearer ***');
  await x.get({ url: E }); assert.equal(x.seen[1].headers.authorization, undefined, 'only when asked for'); assert.equal(atob((await x.get({ url: E, as: 'token', bytes: true })).body), 'you sent Bearer ***');
  await assert.rejects(x.get({ url: 'https://www.iana.org/', as: 'token' }), /for example\.com alone/); await assert.rejects(x.get({ url: E, as: 'own' }), /for own alone/); for (const as of ['gone', '__proto__', '', 7, {}]) await assert.rejects(x.get({ url: E, as }), /Not granted/, String(as));
  await x.apps.call('try.secrets', 'get', {}, THE_OWNER); assert.equal((await x.ask.go!('fetch', { url: E, as: 'token' })).body, 'you sent Bearer ***', 'its server part no more than its page'); await assert.rejects(x.ask.go!('fetch', { url: 'https://www.iana.org/', as: 'token' }), /alone/); await assert.rejects(x.ask.go!('keys', {}), /Not known/);
  const all = JSON.stringify([x.logged, x.apps.list()]) + readFileSync(join(x.data, 'apps.json'), 'utf8'); assert.ok(!all.includes(TOKEN)); assert.ok(x.logged.some(([, what, on, ok]) => what === 'secret' && on === 'token' && ok) && x.logged.some(([, what, on, ok]) => what === 'secret' && on === 'gone' && !ok), 'its use and each refusal are written down');
}));
test('sent on to another host the call goes without it; back at its own it has it', () => setup((q, a) => { const to = new URL(q.url!, 'http://x').searchParams.get('to'); if (to) { a.writeHead(302, { location: to }); a.end(); } else a.end('end'); }, async (x) => {
  x.put('token', TOKEN); assert.equal((await x.get({ url: `${E}/?to=https://www.iana.org/`, as: 'token' })).body, 'end'); assert.deepEqual(x.seen.map((s) => [s.headers.host, !!s.headers.authorization]), [['example.com', true], ['www.iana.org', false]]);
  const n = x.dialled.length; for (const to of ['https://evil.example/', 'http://example.com/', 'https://example.com:8443/', 'http://127.0.0.1/']) await assert.rejects(x.get({ url: `${E}/?to=${encodeURIComponent(to)}`, as: 'token' }), () => true, to); assert.equal(x.dialled.length - n, 4, 'only the first hop');
}));
test('for an address the owner typed: a name and password, for that very address, never in clear over the internet', () => setup((q, a) => a.end(String(q.headers.authorization)), async (x) => {
  assert.equal(x.slot('own'), '', 'no address, no place to keep it for'); await x.press({ op: 'address', right: 'typed:own', address: 'https://cloud.example.net/dav' }); const first = x.slot('own'); assert.deepEqual(x.put('own', PAIR), { ok: true });
  assert.equal((await x.get({ at: 'own', as: 'own' })).body, 'Basic ***'); assert.equal(Buffer.from(x.seen[0].headers.authorization.slice(6), 'base64').toString(), PAIR); await x.press({ op: 'address', right: 'typed:own', address: 'https://cloud.example.net/other' }); assert.equal(x.slot('own'), first, 'the same server: the same one');
  await x.press({ op: 'address', right: 'typed:own', address: 'https://evil.example/' }); assert.notEqual(x.slot('own'), first); await assert.rejects(x.get({ at: 'own', as: 'own' }), /No sign-in yet/, 'another server is another sign-in');
  for (const to of ['http://cloud.example.net/', 'http://10.evil.example/', 'http://93.184.216.34/']) { await x.press({ op: 'address', right: 'typed:own', address: to }); x.put('own', PAIR); await assert.rejects(x.get({ at: 'own', as: 'own' }), /only over https/, to); } assert.equal(x.seen.length, 1);
  await x.press({ op: 'address', right: 'typed:own', address: 'http://192.168.1.20:8123/' }); x.put('own', PAIR); assert.equal((await x.get({ at: 'own', as: 'own' })).body, 'Basic ***', 'the owner’s own network');
}));
test('taken back, removed or changed in the middle of a call: the line is cut and no answer comes', async () => {
  const held = new Set<object>();
  await setup((q, a) => { a.writeHead(200); a.write('first'); held.add(a); a.on('close', () => held.delete(a)); }, async (x) => {
    for (const [end, why] of [[() => x.press({ op: 'grant', right: 'secret:token', on: false }), /any more/], [() => x.apps.keys.call({ op: 'drop', slot: x.slot('token') }), /changed/], [() => x.put('token', TOKEN + '2'), /changed/], [() => x.press({ op: 'grant', right: 'net:example.com', on: false }), /any more/], [() => x.press({ op: 'remove' }), /changed|any more/]] as const) {
      for (const right of ['secret:token', 'net:example.com']) await x.press({ op: 'grant', right, on: true }); x.put('token', TOKEN);
      const call = x.get({ url: E, as: 'token' }), no = assert.rejects(call, why); await later(() => held.size === 1, 'under way'); await end(); await no; await later(() => held.size === 0, 'cut');
    }
  });
});
test('another app under the same name, another host after an update, or another way to send it does not get the old one', () => setup((_q, a) => a.end('in'), async (x) => {
  const was = x.slot('token'); x.put('token', TOKEN); await x.press({ op: 'remove' }); assert.equal(x.apps.keys.has(was), false, 'gone from memory with the app'); assert.deepEqual(x.apps.keys.call({ op: 'put', slot: was, key: TOKEN }), { ok: false, error: 'No app asks for this' });
  const l = await x.press({ op: 'look', path: APP }); await x.press({ op: 'install', token: l.token, grants: l.rights.map((r: any) => r.right) }); assert.notEqual(x.slot('token'), was, 'a new install, though of the same files');
}));
test('what comes back is made stars in the ways a page writes it, and the rest is left whole', () => {
  const v = veiler([PAIR, 'pass wörd']), b = Buffer.from(PAIR); for (const s of [PAIR, 'pass wörd', encodeURIComponent('pass wörd'), b.toString('base64'), b.toString('hex'), b.toString('base64url')]) assert.equal(v(Buffer.from(`a ${s} b ${s}`)).toString(), 'a *** b ***', s);
  const raw = Buffer.from([0, 255, 128, 1]); assert.deepEqual(v(raw), raw); assert.equal(veiler([])(b), b);
});

// Electron's parts the app needs, and a store that "encrypts" by turning it round
const inApp = (x: X) => {
  const handlers: Record<string, any> = {}, wins: any[] = [], told: string[] = [], asked: any[] = []; class Win { webContents = { setWindowOpenHandler() {}, on() {} }; query: any; closed = false; constructor() { wins.push(this); } isDestroyed() { return this.closed; } focus() {} close() { this.closed = true; } loadFile(_f: string, o: any) { this.query = o.query; return Promise.resolve(); } }
  const ss = { getSelectedStorageBackend: () => 'x', isAsyncEncryptionAvailable: async () => true, encryptStringAsync: async (t: string) => Buffer.from([...t].reverse().join('')), decryptStringAsync: async (b: Buffer) => ({ result: [...b.toString()].reverse().join('') }) };
  const k = keysInApp({ BrowserWindow: Win, ipcMain: { handle: (n: string, f: any) => { handlers[n] = f; } }, dialog: { showMessageBox: async (_o: any, m: any) => { asked.push(m); return { response: 0 }; } }, safeStorage: ss, paseoHome: x.dir, desks: () => [{ executeJavaScript: async (s: string) => { told.push(s); } }], deskSocket: join(x.data, KEYS_SOCK) } as any);
  return { k, wins, told, asked, save: (key: string) => handlers['bakery-key-save']({ sender: wins.at(-1).webContents }, key) };
};
test('from the app’s own window into its one store and the desk’s memory; the page hears only that there is one', () => setup((_q, a) => a.end('in'), async (x) => {
  const was = process.env.PASEO_BIN; process.env.PASEO_BIN = '/usr/bin/false';
  try {
    const sock = join(x.data, KEYS_SOCK); x.apps.keys.listen(sock); await later(() => { try { return (statSync(sock).mode & 0o777) === 0o600; } catch { return false; } }, 'the socket, for this user alone'); chmodSync(x.data, 0o700);
    const a = inApp(x), slot = x.slot('token'), go = async (url: string, n: number) => { a.k.asked(url, null); await later(() => a.wins.length === n, url); };
    assert.equal(a.k.asked(`bakery-app://key/app-${'0'.repeat(32)}`, null), true); assert.equal(a.k.asked('bakery-app://key/app-../anthropic', null), false); await new Promise((r) => setTimeout(r, 100)); assert.equal(a.wins.length, 0, 'one no app asks for opens nothing');
    await go(`bakery-app://key/${slot}`, 1); assert.equal(a.wins[0].query.title, 'Your Example token'); assert.match(a.wins[0].query.lead, /^For Try secrets\..*sent only to example\.com\./);
    assert.deepEqual(await a.save('short'), { ok: false, said: signInSays({}).bad }); assert.deepEqual(await a.save(TOKEN), { ok: true, close: true, said: 'Saved.' }); await x.get({ url: E, as: 'token' }); assert.equal(x.seen[0].headers.authorization, `Bearer ${TOKEN}`);
    const dir = join(x.dir, 'bakery-fence/keys'); assert.deepEqual(readdirSync(dir), [`${slot}.key`]); assert.equal(statSync(join(dir, `${slot}.key`)).mode & 0o777, 0o600); assert.ok(!readFileSync(join(dir, `${slot}.key`), 'utf8').includes(TOKEN)); assert.ok(a.told.length && !a.told.join().includes(TOKEN));
    await x.press({ op: 'address', right: 'typed:own', address: 'https://cloud.example.net/' }); await go(`bakery-app://key/${x.slot('own')}`, 2); assert.equal(a.wins[1].query.name, 'Name'); assert.match(a.wins[1].query.lead, /cloud\.example\.net/); assert.equal((await a.save(PAIR)).ok, true); await x.get({ at: 'own', as: 'own' }); assert.match(x.seen[1].headers.authorization, /^Basic /);
    x.apps.keys.call({ op: 'drop', slot }); a.k.asked('bakery-app://sign-ins', null); await later(() => x.apps.keys.has(slot), 'a desk that started anew is given it again');
    a.k.asked(`bakery-app://key-remove/${slot}`, null); await later(() => !x.apps.keys.has(slot), 'removed'); assert.equal(statSync(join(dir, `${slot}.key`)).size, 0); assert.match(a.asked[0].message, /Example token/); await assert.rejects(x.get({ url: E, as: 'token' }), /No sign-in yet/);
    x.apps.keys.close(); await go(`bakery-app://key/${slot}`, 2).catch(() => {}); assert.ok(WINDOW_SAYS);
  } finally { if (was === undefined) delete process.env.PASEO_BIN; else process.env.PASEO_BIN = was; }
}));
test('the socket gives nothing back, takes nothing unknown or endless, and the app sends none to one that is not safe', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ak-'))), at = join(dir, KEYS_SOCK), slot = `app-${'a'.repeat(32)}`, k = appKeys((s) => (s === slot ? { app: 'A', label: 'L', host: 'h', send: 'bearer' } : undefined));
  try {
    k.listen(at); await later(() => { try { return statSync(at).isSocket(); } catch { return false; } }, 'there'); await deskCall(at, { op: 'put', slot, key: TOKEN }); const s = await deskCall(at, { op: 'state' }) as any; assert.deepEqual(s.held, [slot]); assert.ok(!JSON.stringify([s, await deskCall(at, { op: 'about', slot })]).includes(TOKEN));
    for (const b of [{ op: 'get', slot }, { op: 'put', slot: 'x', key: TOKEN }, { op: 'put', slot, key: `${TOKEN}\r\nx: y` }, { op: 'put', slot, key: 7 }, {}, null, 'x']) await assert.rejects(deskCall(at, b), (e: Error) => !String(e.stack).includes(TOKEN)); await assert.rejects(deskCall(at, { op: 'put', slot, key: 'x'.repeat(50_000) })); assert.equal(k.get(slot), TOKEN);
    chmodSync(dir, 0o777); await assert.rejects(deskCall(at, { op: 'put', slot, key: TOKEN }), /not safe/, 'a folder others may write in');
  } finally { k.close(); rmSync(dir, { recursive: true, force: true }); }
});
