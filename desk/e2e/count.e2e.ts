// What Claude thinks, counted live (engine/server/count.ts), over a real engine with the Bakery's plugin and real Claude chats: one in an open space, one behind the fence, one with the switch off. Each gets one
// short riddle. Everything is its own and goes at the end: engine on 48951, desk on 48952, all files in a temporary folder. It needs a Claude sign-in and cannot run inside a fence.
// node desk/e2e/count.e2e.ts        ONLY=open: that chat alone. KEEP=1: the page stays up at http://127.0.0.1:48952 until Ctrl-C.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';
const ENGINE = 48951, PORT = 48952, B = `http://127.0.0.1:${PORT}`;
for (const p of [ENGINE, PORT]) if (await fetch(`http://127.0.0.1:${p}/`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) { console.error(`${p} is taken`); process.exit(1); }   // never somebody else's engine
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_AGENT_ID') delete process.env[k];
const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-count-'))), HOME = join(DIR, 'engine'), DATA = join(DIR, 'desk'), env = { ...process.env, PASEO_HOME: HOME };
const paseo = (cwd: string, ...a: string[]) => execFileSync('paseo', a, { cwd, env, encoding: 'utf8', timeout: 120000 });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 180, every = 400): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(every); } };
const get = async (p: string): Promise<any> => (await fetch(B + p)).json(), post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
const made = (name: string) => { const d = join(DIR, 'files', name); mkdirSync(d, { recursive: true }); execFileSync('sh', ['-c', 'git init -q -b main && echo hi > a.txt && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: d }); return d; };
// the readers under this engine alone (engine/server/count.ts starts them with -e): [process id, memory in KB, its parent's program]
const readers = () => {
  const all = execFileSync('ps', ['-axo', 'pid=,ppid=,rss=,command='], { encoding: 'utf8' }).split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(l)).flatMap((m) => (m ? [{ pid: Number(m[1]), up: Number(m[2]), kb: Number(m[3]), name: m[4]! }] : [])), by = new Map(all.map((p) => [p.pid, p]));
  const top = Number(JSON.parse(readFileSync(join(HOME, 'paseo.pid'), 'utf8')).pid), under = (p?: { pid: number; up: number }): boolean => !!p && (p.pid === top || under(by.get(p.up)));
  return all.filter((p) => /^\S*perl -e |bakery-count/.test(p.name) && under(p)).map((p) => [p.pid, p.kb, by.get(p.up)?.name.split(' ')[0]] as const);   // not the fence's own `security`, which is Perl too and stands for a moment
};
const files = () => { try { return readdirSync(join(HOME, 'bakery-fence', 'thinking')); } catch { return []; } };
const RIDDLE = 'Think it through carefully before you answer, use no tools: how many whole numbers from 1 to 400 have digits that add up to a prime, and are not prime themselves? Reply with the number only.';
let desk: ReturnType<typeof spawn> | null = null;
try {
  mkdirSync(HOME); writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE}`, relay: { enabled: false } } }));
  paseo(DIR, 'daemon', 'start', '--home', HOME, '--timeout', '90'); paseo(made('open'), 'project', 'create', '.');
  console.log(await setup({ home: HOME, desk: { port: PORT, data: DATA } }));   // what is there now stays open, what comes after is fenced
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env, NODE_NO_WARNINGS: '1', DESK_TEST: '1', PORT: String(PORT), PASEO_WS: String(ENGINE), DESK_FILES: DATA } });
  await until(async () => (await get('/live/state')).projects.some((p: any) => p.id === 'open'), 'the desk', 90);
  assert.ok((await post('addproject', { path: made('fenced') })).ok); await until(async () => (await get('/live/state')).projects.some((p: any) => p.id === 'fenced'), 'the fenced project', 60);
  const k = (await get('/live/kinds')).find((x: any) => x.runtime === 'claude'); assert.ok(k?.ok, 'Claude is there');

  for (const [name, project, off] of [['open', 'open', false], ['fenced', 'fenced', false], ['switched off', 'open', true]] as const) {
    if (process.env.ONLY && process.env.ONLY !== name) continue;
    const sw = join(HOME, 'bakery-fence', 'count-off'); if (off) writeFileSync(sw, ''); else rmSync(sw, { force: true });
    const before = readers().length, had = files(), seen = new Set<string>(), r = await post('start', { project, space: `${project}-main`, runtime: 'claude', model: k.model, effort: 'high', title: name, text: RIDDLE }); assert.ok(r.ok, JSON.stringify(r));
    const id = r.data.id as string, live: number[] = []; let mine = readers(), last: any;
    await until(async () => { await get('/live/state'); last = await get(`/live/chat?id=${id}`); if (last.tokens && last.tokens !== live.at(-1)) live.push(last.tokens); for (const f of files()) if (!had.includes(f)) seen.add(f); const now = readers(); if (now.length > mine.length) mine = now; return !last.working && last.entries.some((e: any) => e.item?.type === 'assistant_message'); }, 'the answer', 300);
    await nap(6000); for (const f of files()) if (!had.includes(f)) seen.add(f); last = await get(`/live/chat?id=${id}`);
    const file = join(HOME, 'bakery-fence', 'thinking', id), kept = existsSync(file) ? readFileSync(file, 'utf8') : '';
    console.log(`${name}: live ${live.join(', ') || 'none'} | finished ${last.entries.flatMap((e: any) => (e.item?.type === 'reasoning' ? [`${e.item.ms ?? '?'} ms ${e.item.tokens ?? 'no'} tokens`] : [])).join(', ') || 'no thinking row'} | readers ${mine.length - before}, ${JSON.stringify(mine)} | kept ${JSON.stringify(kept)}`);
    assert.match(kept, /^(\d{13} \d{9}\n)*$/, 'numbers alone');
    assert.deepEqual([...seen], off ? [] : [id], 'numbers of this chat alone, none of a helper of the engine');
    if (off) assert.deepEqual([live, kept, mine.length - before], [[], '', 0], 'as before'); else { assert.ok(live.length && kept, 'Claude told its count'); assert.equal(mine.length - before, name === 'open' ? 1 : 0, 'a process more in an open space alone'); }
    if (!process.env.KEEP) { assert.deepEqual(await post('archive', { id }), { ok: true }); await until(async () => readers().length <= before, 'its reader is gone', 30); await until(async () => !existsSync(file), 'its numbers go with it', 10); await nap(3000); assert.deepEqual(files(), [], 'no file is left in bakery-fence/thinking'); }
  }
  console.log('COUNT OK');
  if (process.env.KEEP) { console.log(`Look at ${B} and ${B}/phone.html, then Ctrl-C`); await new Promise<void>((done) => { process.once('SIGINT', () => done()); setInterval(() => {}, 1e6); }); }
} finally {
  desk?.kill();
  try { paseo(DIR, 'daemon', 'stop', '--home', HOME); } catch { /* it was not running */ }
  await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit();
