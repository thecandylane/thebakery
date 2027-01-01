// Where the installed app keeps its things and which ports it takes, decided at its first start and kept in place.json. Never those of another Bakery: beside one it gets ports and an engine folder of its own, since an
// engine's fence serves one desk only. Paseo itself stays one program on this Mac; only the folder it keeps its chats in is another.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';

const PORT = 47911, ENGINE = 6767;   // the usual ones (engine/server/fence.ts, paseo-link.ts)
const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
export const free = (port) => new Promise((done) => { const s = createServer(); s.once('error', () => done(false)); s.listen(port, '127.0.0.1', () => s.close(() => done(true))); });
// Which build of the app has its server there: null when it is no server of an installed app, or nobody.
export const serverAt = (port) => fetch(`http://127.0.0.1:${port}/live/mac`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()).then((d) => (typeof d?.app === 'string' && Number.isInteger(d.pid) ? { app: d.app, pid: d.pid } : null)).catch(() => null);
// Another Bakery: its data, its app, or a fence in Paseo that serves another desk than ours.
export function other(home, files, apps = ['/Applications', join(home, 'Applications')]) {
  const book = json(join(home, '.paseo/bakery-fence/spaces.json'));
  return existsSync(join(home, 'Library/Application Support/Bakery Desk/server')) || apps.some((d) => existsSync(join(d, 'Bakery OS.app'))) || (!!book && book.desk?.data !== files);
}
// The port after the desk's is the phone's door.
async function ports(from, open, both = true) { for (let p = from; p < from + 200; p += 2) if (await open(p) && (!both || await open(p + 1))) return p; throw new Error('No free port'); }
export async function place(home, { apps, open = free, at = serverAt } = {}) {
  const data = join(home, 'Library/Application Support/The Bakery'), files = join(data, 'server'), file = join(data, 'place.json');
  const keep = (p) => { mkdirSync(files, { recursive: true, mode: 0o700 }); writeFileSync(`${file}.new`, JSON.stringify(p), { mode: 0o600 }); renameSync(`${file}.new`, file); return p; };
  let p = json(file);
  if (!Number.isInteger(p?.port)) {
    const beside = other(home, files, apps), usual = !beside && await open(PORT) && await open(PORT + 1);
    p = keep({ port: usual ? PORT : await ports(PORT + 10, open), engine: beside ? await ports(ENGINE + 10, open, false) : 0 });
  } else if (!await open(p.port) && !await at(p.port)) p = keep({ ...p, port: await ports(PORT + 10, open) });   // somebody else took it since
  const paseo = p.engine ? join(data, 'paseo') : join(home, '.paseo');
  if (p.engine && !existsSync(join(paseo, 'config.json'))) { mkdirSync(paseo, { recursive: true, mode: 0o700 }); writeFileSync(join(paseo, 'config.json'), JSON.stringify({ version: 1, daemon: { listen: `127.0.0.1:${p.engine}`, relay: { enabled: false } }, features: { dictation: { enabled: false }, voiceMode: { enabled: false } } }), { mode: 0o600 }); }
  return { data, files, port: p.port, engine: p.engine, paseo };
}
// What app.mjs and the server read. resources: Contents/Resources of the app.
export const envOf = (p, resources, build, home, apps = process.env.BAKERY_APPS?.split(':') ?? ['/Applications', join(home, 'Applications')]) => ({
  BAKERY_NAME: 'The Bakery', BAKERY_APP: build, BAKERY_NODE: join(resources, 'node/bin/node'), BAKERY_BUN: join(resources, 'bun/bun'),
  // after the owner's own programs: ours are there for who has none. Paseo's app brings its command inside itself, and only the owner puts it on the PATH
  BAKERY_PATH: [join(resources, 'node/bin'), join(resources, 'bun'), ...apps.map((d) => join(d, 'Paseo.app/Contents/Resources/bin')), join(p.data, 'engine/current/bin')].join(':'),
  BAKERY_ENGINE: join(p.data, 'engine'), BAKERY_APPS: apps.join(':'),   // where the engine goes that the app fetches for who has no Paseo (engine-own.ts), and where an app of Paseo would be
  DESK_DATA: p.data, DESK_FILES: p.files, PORT: String(p.port), DESK_PHONE_PORT: String(p.port + 1), PASEO_HOME: p.paseo, ...(p.engine ? { PASEO_WS: String(p.engine), BAKERY_OWN_ENGINE: '1' } : {}),
});
