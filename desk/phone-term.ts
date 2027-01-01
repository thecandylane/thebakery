// Terminals on a phone: what this Mac's own phone door (phone-door.ts) may do with this Mac's shells (host-link.ts). A phone names a space and a shell, and nothing else: no folder, no program, no way round a fence.
//   list(space)          the living shells that were started in that space's folder. Where the space has a fence, one without a fence (a Host terminal) is not among them
//   make(space, still, who)  a new one, as the Mac's own page would start it there. still: whether the phone may still, asked again after each wait. who: the phone that makes it
//   end(who)             the shells that phone made: no page of the Mac shows them, so they end when it may have none any more
//   watch(space, id, to) one shell's output: what was kept, then what comes, then its end. to gets {replay}, {d} or {code}
// The fence is asked for again at every key: a space that got one shuts the shells that were started before it.
import { randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { fencedShell, real } from './engine/server/fence.ts';
import { fencedHere, shellFor } from './fence.ts';
import { hold, letGo, running, tap, term, titleOf } from './host-link.ts';
import type { Running } from './host-link.ts';

const MOST = 20, KEPT = 196608;   // living shells that phones made; bytes of old output that go to a phone
export interface Told { replay?: string; d?: string; code?: number }
export interface Watch { may(): boolean; write(d: string): void; size(cols: number, rows: number): void; close(): void; stop(): void }
export interface Row { id: string; name: string }
export interface Terms { list(space: string): Promise<Row[]>; make(space: string, still: () => boolean, who: string): Promise<Row>; end(who: string): Promise<void>; watch(space: string, id: string, to: (m: Told) => void): Promise<Watch> }

// The end of what was kept, from the start of a line, so no colour code is cut in two.
const last = (d: string): string => { const b = Buffer.from(d, 'base64'); if (b.length <= KEPT) return d; const cut = b.subarray(-KEPT); return cut.subarray(cut.indexOf(10) + 1).toString('base64'); };

// root: the folder of a space of this Mac; it throws for any other name.
export function phoneTerms(o: { root(space: string): Promise<string> }): Terms {
  // Whether a shell in this folder that was started as this program is one a phone may have.
  const fits = (root: string, shell: string): boolean => { try { return !fencedHere(root) || fencedShell(shell); } catch { return false; } };
  const here = async (root: string): Promise<Running[]> => (await running()).filter((r) => real(r.cwd) === real(root) && fits(root, r.shell));
  return {
    async list(space) {
      const used = new Map<string, number>();
      return (await here(await o.root(space))).map((r) => {
        const name = titleOf(r.id) || (r.id.startsWith('phone/') ? 'Phone' : 'Terminal'), n = (used.get(name) ?? 0) + 1; used.set(name, n);
        return { id: r.id, name: n > 1 ? `${name} ${n}` : name };
      });
    },
    async make(space, still, who) {
      const root = await o.root(space);
      if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) throw new Error('The folder is not there');   // the host would take the home folder in its place
      if ((await running()).filter((r) => r.id.startsWith('phone/')).length >= MOST) throw new Error('Too many are open');
      const f = await shellFor(root); if (!still()) throw new Error('Turn on at the Mac');
      const id = `phone/${who}/${randomUUID()}`; if (!term({ op: 'open', id, cwd: root, cols: 80, rows: 24, shell: f.shell, name: 'Phone' }).ok) throw new Error('It did not start');
      // The host falls back to a plain shell when the fence's file is gone, so what runs is looked at before anybody types in it.
      let good = false; try { good = (await here(root)).some((x) => x.id === id) && still(); } finally { if (!good) term({ op: 'kill', id }); }
      if (!good) throw new Error('It did not start');
      return { id, name: 'Phone' };
    },
    async end(who) { for (const r of await running()) if (r.id.startsWith(`phone/${who}/`)) term({ op: 'kill', id: r.id }); },
    async watch(space, id, to) {
      const root = await o.root(space), it = (await here(root)).find((r) => r.id === id); if (!it) throw new Error('Ended');
      const rid = `phone-${randomUUID()}`, by = {}; let ready = false, over = false;
      const off = tap((m) => {
        if (m.rid === rid) { ready = true; to({ replay: last(String(m.d ?? '')) }); }
        else if (m.rid || m.id !== id) return;
        else if (m.code !== undefined) { stop(); to({ code: Number(m.code) }); }
        else if (ready && typeof m.d === 'string') to({ d: m.d });   // what comes before the replay is in the replay
      });
      const stop = () => { if (over) return; over = true; off(); letGo(id, by); };
      term({ op: 'replay', id, rid });
      return {
        stop, may: () => !over && fits(root, it.shell),
        write: (d) => { if (!over) term({ op: 'in', id, d }); }, size: (cols, rows) => { if (!over) hold(id, by, { cols, rows }); }, close: () => { if (!over) term({ op: 'kill', id }); },
      };
    },
  };
}
