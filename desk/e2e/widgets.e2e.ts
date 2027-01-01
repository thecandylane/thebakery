// The owner's widgets over a real desk: two throwaway engines, one connected to the other, their real git and three real agents (Haiku, one short message for two of them). What the widgets say is held
// against git's own words and the desk's, then a question is answered and a file is changed, and they follow by themselves.
// Engines on 47981 and 47982, desk on 47983, browser on 47984. node desk/e2e/widgets.e2e.ts [folder for a picture]   ALSO=/a/repo:/another: more projects of this Mac, only looked at
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = '47983', B = `http://127.0.0.1:${PORT}`, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 90): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(400); } };
const post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
const state = async (): Promise<any> => (await fetch(`${B}/live/state`)).json();

// ---- in the browser (browser.mjs runs this part)
export default async ({ go, js, shot, click }: any) => {
  const HERE = process.env.HERE!, SHOP = join(HERE, 'shop');
  const w = (n: number, o: object) => ({ id: `own-${n}`, ...o }), five = [w(1, { kind: 'list' }), w(2, { kind: 'number', only: 'needs' }), w(3, { kind: 'chart', source: 'changes' }), w(4, { kind: 'board', source: 'changes' }), w(5, { kind: 'list', source: 'machines' })];
  const at = [[1000, 40, 480, 260], [1500, 40, 320, 200], [1000, 320, 480, 240], [1000, 580, 820, 260], [1500, 260, 320, 200]], shut = Object.fromEntries(['needs', 'today', 'jobs', 'machines', 'mods', 'map', 'terminal', 'baker', 'sonar', 'bomb'].map((id) => [id, { x: 9, y: 9, w: 300, h: 200, state: 'closed' }]));
  const inn = (n: number, e: string) => js(`(() => { const d = document.querySelector('.win[data-id="w:own-${n}"] iframe').contentDocument; return ${e}; })()`), text = (n: number, sel: string) => inn(n, `[...d.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.textContent)`);
  await go(B); await js(`localStorage.setItem('bakery.widgets.v1', ${JSON.stringify(JSON.stringify(five))}); localStorage.setItem('bakery.settings.v1', '{"text":"plain","win":"glass"}'); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify({ wins: { ...shut, space: { x: 280, y: 40, w: 700, h: 640, state: 'open' }, ...Object.fromEntries(at.map(([x, y, w, h], i) => [`w:own-${i + 1}`, { x, y, w, h, state: 'open' }])) }, order: ['space'] }))})`);
  await go(B);
  const s = await state(), asks = s.agents.find((a: any) => a.asks.length); await until(() => js(`!!document.querySelector('[data-thread="${asks.id}"]')`), 'the agents'); await click(`[data-thread="${asks.id}"]`);
  assert.deepEqual(await until(async () => { const l = await text(2, '.wg-n b'); return l[0] === '1' && l; }, 'the one that waits', 30), ['1']);
  const rows = await text(1, '.wg .tk-row'); assert.equal(rows.length, 3, 'the three, and not the Baker'); assert.match(rows[0], /^Make a file.*Needs you$/);
  const chart = await until(async () => { const l = await text(3, '.wg-b'); return l.some((x: string) => x === 'shop2') && l.some((x: string) => x === 'stage1') && l; }, 'what git says here and there', 40);
  console.log(chart.join(' | ')); console.log((await text(4, '.wg-c h2')).join(' | ')); console.log((await text(5, '.tk-row')).join(' | '));
  for (const x of chart as string[]) { const m = /^([a-z]+)(\d+)$/.exec(x), p = s.projects.find((y: any) => y.title === m?.[1]); if (m && p) assert.equal(Number(m[2]), execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: p.path, encoding: 'utf8' }).split('\n').filter(Boolean).length, `${p.title}: as git counts`); }
  assert.match((await text(4, '.wg-c section')).join('|'), /No git 2(papers|plans).*(papers|plans)/, 'a folder without git, here and there, is called that'); await nap(1500); await shot('widgets-real', { x: 264, y: 26, width: 1572, height: 840 });
  // they follow by themselves: the question is answered, and a file is changed
  assert.ok((await post('answer', { id: asks.id, ask: asks.asks[0].id, decision: 'deny' })).ok, 'answered');
  await until(async () => (await text(2, '.wg-n b'))[0] === '0', 'nothing waits', 30);
  writeFileSync(join(SHOP, 'third.txt'), 'x\n'); await until(async () => (await text(3, '.wg-b')).includes('shop3'), 'the new file, within a minute and a half', 90);
  console.log('FOLLOWS OK');
};

if (import.meta.main) {
  const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-widgets-'))), at = (...p: string[]) => join(DIR, ...p), env = (h: string) => ({ ...process.env, PASEO_HOME: at(h, 'paseo') });
  const paseo = (h: string, cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }) || 'null');
  const halt = (h: string) => { try { execFileSync('paseo', ['daemon', 'stop', '--home', at(h, 'paseo')], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it is down */ } };
  let desk: ReturnType<typeof spawn> | null = null, bad = 0;
  try {
    for (const [h, port, name, n] of [['here', '47981', 'shop', 2], ['there', '47982', 'stage', 1]] as const) {
      mkdirSync(at(h, 'paseo'), { recursive: true }); mkdirSync(at(h, name));
      writeFileSync(at(h, 'paseo', 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } })); writeFileSync(at(h, name, 'a.txt'), 'a\n');
      execFileSync('sh', ['-c', 'git init -q && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: at(h, name) });
      for (let i = 0; i < n; i++) writeFileSync(at(h, name, `new${i}.txt`), 'x\n');
    }
    await Promise.all(['here', 'there'].map((h) => new Promise<void>((ok, no) => spawn('paseo', ['daemon', 'start', '--home', at(h, 'paseo'), '--timeout', '90'], { env: env(h), stdio: 'ignore' }).on('close', (c) => (c ? no(new Error(`${h} did not start`)) : ok())))));
    paseo('here', at('here', 'shop'), 'project', 'create', '.'); paseo('there', at('there', 'stage'), 'project', 'create', '.'); for (const [h, d] of [['here', 'papers'], ['there', 'plans']] as const) { mkdirSync(at(h, d)); paseo(h, at(h, d), 'project', 'create', '.'); } for (const p of (process.env.ALSO ?? '').split(':').filter(Boolean)) paseo('here', p, 'project', 'create', '.');
    paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:47982', '--label', 'Shed');
    desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', PORT, PASEO_WS: '47981', DESK_FILES: at('desk') } });
    await until(async () => (await state()).projects.filter((p: any) => /^(shop|stage@Shed)$/.test(p.id)).length === 2, 'both projects');
    const start = async (project: string, title: string, text = '') => { const id = (await post('start', { project, space: `${project}-main`, runtime: 'claude', model: 'claude-haiku-5-5', mode: 'default', title })).data?.id; assert.ok(id, `${title} started`); if (text) assert.ok((await post('send', { id, text })).ok, title); return id; };
    await Promise.all([start('shop', 'Make a file', 'Run exactly this shell command with your Bash tool and nothing else: touch made.txt'), start('shop', 'Not begun'), start('stage@Shed', 'Say ok', 'Reply only: ok')]);
    await until(async () => (await state()).agents.filter((a: any) => a.asks.length).length === 1 && (await state()).agents.length === 3, 'one asks');
    bad = await new Promise<number>((done) => spawn('node', [join(import.meta.dirname, 'browser.mjs'), import.meta.filename, process.argv[2] ?? DIR, '47984'], { stdio: 'inherit', env: { ...process.env, HERE: at('here') } }).on('close', (c) => done(c ?? 1)));
  } finally { desk?.kill(); halt('here'); halt('there'); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
  if (!bad) console.log('WIDGETS LIVE OK');
  process.exit(bad);
}
