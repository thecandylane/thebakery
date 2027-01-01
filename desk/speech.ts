// Dictation with the engine the Bakery brings. Left alone, Paseo fetches its speech model (482 MB) at its first start, and asks nobody. So a home that our engine starts for the first time has dictation off;
// the first press on the microphone asks, and "Get it" turns it on while the engine runs: nothing is restarted. A Paseo of the person's own is only read, as before: its microphone is there when its dictation is on.
import { existsSync, mkdirSync, statfsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Stop, TROUBLE, whatOf } from './first-run.ts';

export const QUIET = { dictation: { enabled: false }, voiceMode: { enabled: false } };   // the same stands in mac/place.mjs and linux/bakery.sh, for a home those two write
// Before our engine starts: a home without settings gets these. One that has some is the person's, and stays as it is.
export function quietHome(home: string, port = 6767): boolean {
  const file = join(home, 'config.json'); if (existsSync(file)) return false;
  mkdirSync(home, { recursive: true, mode: 0o700 });
  try { writeFileSync(file, JSON.stringify({ version: 1, daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } }, features: QUIET }, null, 2) + '\n', { mode: 0o600, flag: 'wx' }); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false; throw e; }
  return true;
}

// need: what stands between a press and the microphone. ask: the model is not here and nobody was asked; off: it is here, dictation is off; coming, with how far (of); failed, with why (text)
export interface Hear { mic: boolean; need?: 'ask' | 'off' | 'coming' | 'failed'; of?: number; mb?: number; text?: string }
const ROOM = 1.2e9;   // the archive and what comes out of it stand side by side for a moment: 482 and 631 MB
export const why = (said: string, free: number): string => (/mismatch/.test(said) ? 'The speech model is not the file it should be. I threw it away.' : free < ROOM || whatOf(new Error(said)) === 'room' ? 'This disk is almost full. Free 1.2 GB first.'
  : /fetch failed|terminated|ECONN|ETIMEDOUT|socket/i.test(said) || whatOf(new Error(said)) === 'net' ? TROUBLE.net!.text : 'The speech model did not come. Try again.');
const freeAt = (dir: string): number => { try { const s = statfsSync(dir); return s.bavail * s.bsize; } catch { return Infinity; } };

export function speech(o: { ours(): boolean; home: string; mic(): Promise<boolean>; ask(m: Record<string, unknown>, ms?: number): Promise<any>; free?(): number }) {
  const free = o.free ?? (() => freeAt(o.home));
  const look = async (): Promise<Hear & { id?: string; on?: boolean }> => {
    if (!o.ours()) return { mic: await o.mic() };
    const [c, l] = await Promise.all([o.ask({ type: 'get_daemon_config_request' }), o.ask({ type: 'speech.local_models.list.request' })]), d = c.config?.features?.dictation;
    if (!d || (d.stt?.provider ?? 'local') !== 'local') return { mic: await o.mic() };   // a service of their own writes it down
    const on = d.enabled !== false, m = (l.models as any[]).find((x) => (d.stt?.model ? x.id === d.stt.model : x.kind === 'stt' && x.isDefault)); if (!m) return { mic: false };
    const all = { mic: true, id: m.id as string, on, mb: Math.round(m.downloadSizeBytes / 1e6) };
    if (m.status === 'installed') return on ? all : { ...all, need: 'off' };
    if (m.status === 'failed') return { ...all, need: 'failed', text: why(String(m.error ?? ''), free()) };
    if (m.status === 'not_installed' && !on) return { ...all, need: 'ask' };
    return { ...all, need: 'coming', of: m.status === 'extracting' ? 1 : m.totalBytes > 0 ? Math.min(1, m.receivedBytes / m.totalBytes) : 0 };
  };
  const told = ({ id: _id, on: _on, ...h }: Awaited<ReturnType<typeof look>>): Hear => h;
  return {
    state: async (): Promise<Hear> => told(await look()),
    // Pressed: on, and the model fetched, or fetched again
    async get(): Promise<Hear> {
      const s = await look(); if (!s.need || !s.id || (s.need === 'coming' && s.of)) return told(s);
      if (s.need !== 'off' && free() < ROOM) throw new Stop('room', why('', 0));
      if (!s.on) await o.ask({ type: 'set_daemon_config_request', config: { features: { dictation: { enabled: true } } } }, 20000);
      if (s.need !== 'off') await o.ask({ type: 'speech.local_models.download.request', modelId: s.id });   // the engine, which begins by itself too, shares one download
      return told(await look());
    },
  };
}
