// The front of the phone on the mini: the door (phone-door.ts), the page, the codes and the bell, as an account of its own, with none of the desk. node desk/phone-front.ts, started by engine/dev.bakery.phone-front.plist.
// The page it serves holds the phone's key to the MacBook's door, so nothing that runs as `agents` may be able to change it. Therefore:
//   - code, page and node are root's (a copy that phone-pack.ts makes), the data is this account's alone, and it does not start where that is not so (phone-guard.ts);
//   - what it knows of the chats it asks of the back, the headless server of `agents` (server.ts, BAKERY_HEADLESS), with a key that opens the back only. The back is not trusted: phone-door.ts, apart;
//   - launchd holds the port and hands it over as file 0, so while this program is down nobody else can stand there and be the page.
import { chmodSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { backKey, HEADER } from './door.ts';
import { DESK_PORT, PHONE_PORT } from './engine/server/fence.ts';
import { atEnd, recordAt, securityRecord } from './engine/server/record.ts';
import { phoneDoor } from './phone-door.ts';
import { faults } from './phone-guard.ts';
import { storedPage } from './phone-page.ts';
import { phonePush } from './phone-push.ts';

// An older node either does not run these files at all, or does not know which one was started and would end without a word.
export const tooOld = (v: string): boolean => { const [a = 0, b = 0] = v.split('.').map(Number); return a < 22 || (a === 22 && b < 18) || a === 23 || (a === 24 && b < 2); };
if (tooOld(process.versions.node)) { console.error(`The phone's front needs node 22.18, 24.2 or newer. This is ${process.versions.node}.`); process.exit(1); }

export const HOME = '/private/var/db/bakery-phone', SOCK = 'door.sock';
interface Opts { data: string; code: string; node: string; name: string; back: number; port: number; fd: number; owner?: number; never?: string[]; fetch?: typeof fetch; every?: number }

export async function phoneFront(o: Opts): Promise<{ stop(): void }> {
  const me = userInfo(), never = o.never ?? ['root', 'agents'];
  if (never.includes(me.username)) throw new Error(`It runs as ${me.username}. It needs an account of its own.`);
  const bad = faults({ code: [o.code, o.node], data: o.data, owner: o.owner }); if (bad.length) throw new Error(`Others could change what the phone loads:\n${bad.slice(0, 20).join('\n')}`);
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(o.name)) throw new Error('BAKERY_PHONE_NAME is not the full Tailscale name of this machine');
  process.umask(0o077);
  const key = backKey(join(o.data, 'back.key')), pass = () => ({ [HEADER]: key });
  const state = (): Promise<any> => new Promise((done, fail) => {
    const r = request({ host: '127.0.0.1', port: o.back, path: '/live/state', headers: { Host: `127.0.0.1:${o.back}`, ...pass() }, timeout: 60000 }, (m) => {
      const parts: Buffer[] = []; let size = 0; m.on('error', fail); m.on('data', (c) => { size += c.length; if (size > 64e6) r.destroy(new Error('too long')); else parts.push(c); });
      m.on('end', () => { try { if (m.statusCode !== 200) throw new Error(`the back said ${m.statusCode}`); done(JSON.parse(Buffer.concat(parts).toString())); } catch (e) { fail(e as Error); } });
    });
    r.on('timeout', () => r.destroy(new Error('no answer'))); r.on('error', fail); r.end();
  });
  const seen = securityRecord(() => recordAt(o.data), 'doors'); atEnd(seen.flush);   // this account's own: the desk's record is out of its reach
  const push = phonePush({ data: o.data, phones: () => door.phones(), state, fetch: o.fetch });
  const door = phoneDoor({ data: o.data, desk: o.back, pass, own: { push: push.own }, gone: push.gone, port: o.port, name: o.name, page: await storedPage(join(o.code, 'page')), apart: true, fd: o.fd, note: seen.note });
  await door.listen();
  // phone-code.ts comes in here: a socket in the data folder, so only this account and root get to it.
  const sock = join(o.data, SOCK), codes = createServer(async (q, r) => {
    let text = ''; for await (const c of q) { text += c; if (text.length > 1000) { q.destroy(); return; } }
    let said: object; try { const b = JSON.parse(text); if (!['add', 'list', 'remove', 'shut'].includes(b?.op)) throw new Error('unknown'); said = { ok: true, data: await door.act(b) }; } catch (e) { said = { ok: false, error: (e as Error).message.slice(0, 200) }; }
    r.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(said));
  });
  rmSync(sock, { force: true }); await new Promise<void>((done, fail) => { codes.once('error', fail); codes.listen(sock, done); }); chmodSync(sock, 0o600);
  const bell = setInterval(() => { void push.tick(); }, o.every ?? 5000);
  return { stop() { clearInterval(bell); codes.close(); door.stop(); seen.flush(); } };
}

if (import.meta.main) {
  try {
    await phoneFront({ data: HOME, code: join(import.meta.dirname, '..'), node: process.execPath, name: process.env.BAKERY_PHONE_NAME ?? '', back: DESK_PORT, port: PHONE_PORT, fd: 0 });
    console.log(`The phone's front is up on ${PHONE_PORT}`);
  } catch (e) { console.error(`The phone's front does not start. ${(e as Error).message}`); process.exit(1); }
}
