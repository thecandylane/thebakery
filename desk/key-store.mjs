// Own keys at rest, in the app's main process. Encrypted by the system's key store (Electron's safeStorage, its async calls), in one file per slot, mode 0600, in bakery-fence/keys of the
// engine's folder, which every fence shuts. Where Linux has no key store (basic_text) nothing is written: the key is kept for this session only, and the page says so.
// Never macOS's `security` command: an item it makes can be read by any program that runs it, and the fences leave the login keychain open.
// The sign-ins of apps lie here too, in slots of their own (app-<32 hex figures>, made by the desk: apps.ts slotOf). Those go to the desk's memory, not the engine's.
// The key goes to the engine (put) and nowhere else; nothing here answers with it. A file that cannot be opened (another build of the app, another user) is an empty slot, and is never deleted by itself.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export { SLOTS } from './key-makers.mjs';
import { SLOTS } from './key-makers.mjs';
export const isApp = (slot) => typeof slot === 'string' && /^app-[0-9a-f]{32}$/.test(slot);
const isKey = (key) => /^[\x21-\x7e]{8,4096}$/.test(key), isPair = (key) => key.length <= 1000 && /^[^:\p{Cc}]+:[^\p{Cc}]+$/u.test(key);   // a pair: name:password, of an app's sign-in alone

// ss: Electron's safeStorage (or a stand-in). put, drop: the engine's key-put and key-drop.
export function keyStore({ ss, dir, put, drop, platform = process.platform }) {
  const session = new Map(), file = (slot) => join(dir, slot + '.key');
  const known = (slot) => { if (!SLOTS.includes(slot) && !isApp(slot)) throw new Error('No such slot'); };
  // 'store': written, encrypted. 'session': only while the app runs, on a Linux with no key store. 'refused': macOS or Windows whose key store cannot encrypt now: nothing is kept
  const mode = async () => { const can = await ss.isAsyncEncryptionAvailable().catch(() => false); if (platform !== 'linux') return can ? 'store' : 'refused'; return !can || ss.getSelectedStorageBackend() === 'basic_text' ? 'session' : 'store'; };
  // the key of a slot, for the engine only: { state: 'none' | 'here' | 'again', key? }
  const open = async (slot) => {
    if (session.has(slot)) return { state: 'here', key: session.get(slot) };
    let buf; try { buf = readFileSync(file(slot)); } catch { return { state: 'none' }; }
    if (!buf.length) return { state: 'none' };
    try { const { result } = await ss.decryptStringAsync(buf); return result ? { state: 'here', key: result } : { state: 'again' }; } catch { return { state: 'again' }; }
  };
  return {
    async save(slot, key, pair = false) {
      known(slot);
      if (typeof key !== 'string' || !(pair && isApp(slot) ? isPair : isKey)(key)) throw new Error('That cannot be a key');
      const kept = await mode();
      if (kept === 'refused') throw new Error('The key store did not take it');
      if (kept === 'store') {
        let buf; try { buf = await ss.encryptStringAsync(key); } catch { throw new Error('The key store did not take it'); }
        mkdirSync(dir, { recursive: true, mode: 0o700 });
        writeFileSync(file(slot) + '.new', buf, { mode: 0o600 }); renameSync(file(slot) + '.new', file(slot));
        session.delete(slot);
      } else session.set(slot, key);
      // saved here even when the engine does not answer now: it gets the key when it does (push)
      const given = await put(slot, key).then(() => true, () => false);
      return { kept, given };
    },
    // empties the file and the engine's memory at once; the file stays, empty
    async remove(slot) {
      known(slot); session.delete(slot);
      if (existsSync(file(slot))) writeFileSync(file(slot), '', { mode: 0o600 });
      // an engine that does not answer now keeps it in its memory until it answers again (the app tries at once each time) or starts anew
      const dropped = await drop(slot).then(() => true, () => false);
      return { ok: true, dropped };
    },
    // what the page may learn: never the key
    async state(slot) { known(slot); const { state } = await open(slot); return { slot, state, kept: session.has(slot) ? 'session' : state === 'none' ? await mode() : 'store' }; },
    // puts every key there is into the engine again (after the engine or its plugin started anew)
    async push(slots = SLOTS) { for (const slot of slots) { const o = await open(slot); if (o.state === 'here') await put(slot, o.key); } },
    // the slots of apps that have a sign-in here
    apps() { let names = []; try { names = readdirSync(dir).filter((n) => n.endsWith('.key') && statSync(join(dir, n)).size > 0); } catch { /* none yet */ } return [...new Set([...session.keys(), ...names.map((n) => n.slice(0, -4))])].filter(isApp); },
  };
}
