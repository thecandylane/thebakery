// The Database app on the website, between its page and the worker with SQLite (sqlite.ts). standin.ts loads this with the app's first call and not before: the desk opens without it.
// The file a visitor picked is copied into this browser and is never written to. What they change is in the copy, until they save it as a file again.
const AT = '/vendor/sqlite/', LONG = 30_000, IDLE = 60_000;
interface Kept { name: string; slot: 'a' | 'b'; waiting: boolean; dirty: boolean; example?: boolean }
interface Here { file: File | undefined; sees(): void; box: { get(): Record<string, any>; put(b: Record<string, any>): void } }   // sees: throws where the app may not see the file
type Args = { table?: string; sql?: string; from?: number; anyway?: boolean };
let w: Worker | null = null, up: Promise<boolean> | null = null, n = 0, taken: File | undefined, mem: Kept | null = null, wasm: Promise<ArrayBuffer> | null = null, idle = 0;
const wait = new Map<number, [(v: any) => void, (e: Error) => void]>();
const fail = (why: string): never => { throw new Error(why); };

// Ends the worker, and with it whatever it does. A change that was half done is taken back by SQLite when the file is opened again.
function end(why: string, keeps = true): void { w?.terminate(); w = null; up = null; if (!keeps) { mem = null; taken = undefined; } for (const [, no] of wait.values()) no(new Error(why)); wait.clear(); }
const ask = (call: string, args: unknown, over: Transferable[] = []) => new Promise<any>((yes, no) => { wait.set(++n, [yes, no]); w!.postMessage({ n, call, args }, over); });
function begin(wrote: () => void): Promise<boolean> {
  return up ??= (async () => {
    const bytes = await (wasm ??= fetch(`${AT}sqlite3.wasm`).then((r) => (r.ok ? r.arrayBuffer() : fail('It did not load'))).catch((e) => { wasm = null; throw e; }));
    const mine = w = new Worker(`${AT}run.js`, { type: 'module' });
    mine.onerror = () => { if (w === mine) end('It did not load'); };
    mine.onmessage = ({ data: d }) => { if (d.wrote) return wrote(); const x = wait.get(d.n); wait.delete(d.n); if (d.error === undefined) x?.[0](d.data); else x?.[1](new Error(d.error)); };
    return ask('start', bytes.slice(0));
  })().catch((e) => { end(e.message); throw e; });
}

export async function call(name: string, a: Args, here: Here): Promise<unknown> {
  if (name === 'stop') { const keeps = await Promise.race([up, true]); end('Stopped', keeps !== false); return null; }
  const { box } = here; let keeps = true;
  const kept = (): Kept | null => (keeps ? box.get().kept ?? null : mem), keep = (k: Kept | null) => { if (keeps) box.put({ kept: k }); else mem = k; };
  clearTimeout(idle);
  try {
    keeps = await begin(() => { const k = kept(); if (k && !k.dirty) keep({ ...k, dirty: true }); });
    const load = async (file?: File) => { taken = file ?? taken; const slot = kept()?.slot === 'a' ? 'b' : 'a', r = await ask('load', { slot, file }); keep({ name: file?.name ?? 'example.db', slot, waiting: r.waiting, dirty: false, ...(file ? {} : { example: true }) }); return r; };
    const look = async (next = '') => {
      const k = kept() ?? fail('Nothing picked yet'); if (!k.example) here.sees();
      const { size, tables } = await ask('open', { slot: k.slot }).catch((e) => { if (e.message !== 'Gone') throw e; keep(null); return fail('Nothing picked yet'); });
      return { name: k.name, size, tables, waiting: k.waiting, keeps, next };
    };
    if (name === 'example') { if (!kept()) await load(); return await look(); }
    if (name === 'open') {
      const fresh = here.file !== taken ? here.file : undefined;
      if (!fresh) { if (!kept()) here.sees(); return await look(); }
      here.sees(); if (kept()?.dirty && !a.anyway) { try { return await look(fresh.name); } catch (e) { if (kept()) throw e; } }
      await load(fresh); return await look();
    }
    const k = kept() ?? fail('Nothing picked yet'); if (!k.example) here.sees();
    if (name === 'save') {
      const url = URL.createObjectURL(new Blob([await ask('save', { slot: k.slot })], { type: 'application/vnd.sqlite3' })), l = document.createElement('a');
      l.href = url; l.download = k.name; l.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000); keep({ ...k, dirty: false }); return null;
    }
    if (name !== 'rows' && name !== 'select') return fail('No such call');
    const mine = w, late = setTimeout(() => { if (w === mine) end('It did not answer', keeps); }, LONG);
    try { return await ask(name, { slot: k.slot, table: String(a.table), sql: String(a.sql), from: Number(a.from) || 0 }); } finally { clearTimeout(late); }
  } finally {   // nobody asks for a while: another tab may have it
    clearTimeout(idle); if (keeps) idle = window.setTimeout(() => { if (!wait.size) end(''); }, IDLE);
  }
}
