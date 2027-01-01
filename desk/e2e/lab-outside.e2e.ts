// An outside run as the desk starts one, lab({ op: 'out' }), with a practice target standing for the outside. Nothing here is a host off this machine.
// The target is reached as a host outside is: by the door's own way out, through its gateway. Its address, 192.0.2.10, is one that no real host has.
// DOCKER_HOST must be this run's own engine. Run it through /tmp/bk-heavy.lock.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { after, test } from 'node:test';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { docker, dockerLines, reachFrom } from '../../node/lab-net.ts';
import { outBox, outDoor, outNet, outWay, probeAsks } from '../lab-outside.ts';
import type { LabNow, LabState, Run } from '../../client/lab-types.ts';

const DIR = mkdtempSync(join(tmpdir(), 'lab-outside-e2e-')), FILES = join(DIR, 'files'); process.env.DESK_FILES = FILES;
const { lab } = await import('../lab.ts');
const PUB = 'bakery-e2e-pub', SHOP = 'bakery-e2e-practice', PRACTICE = 'bakery-e2e-shop', PLAIN = 'bakery-e2e-plain', LAB = 'bakery-e2e-otherlab', ADDR = '192.0.2.10', PORT = 47913;
const at = { project: DIR, root: DIR }, gate = { fenced: true, ask: async () => 0, practice: ADDR }, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const say = async (op: string, more: object = {}, g: object = gate): Promise<any> => lab({ op, ...more }, at, PORT, g);
const scope = { name: 'Program', permission: 'https://program.example/scope', hosts: 'shop.test, priv.test', forbidden: 'no other host', rate: 20, from: '2026-01-01', to: '2099-12-31' };
const names = async (all = false) => (await docker(['ps', ...(all ? ['-a'] : []), '--format', '{{.Names}}'])).split('\n').filter(Boolean), nets = async () => (await docker(['network', 'ls', '--format', '{{.Name}}'])).split('\n').filter(Boolean);
const now = async (id: string): Promise<LabNow> => (await say('list') as LabState).labs.find((l) => l.id === id)!;
const until = async (f: () => Promise<unknown>, what: string, s = 30) => { for (const end = Date.now() + s * 1000; Date.now() < end; await nap(300)) if (await f()) return; throw new Error(`waited for: ${what}`); };
const absent = async (id: string) => { assert.deepEqual((await names(true)).filter((n) => n.includes(id)), []); assert.deepEqual((await nets()).filter((n) => n.includes(id)), []); };
const last = async (id: string): Promise<Run> => { await until(async () => !(await now(id)).doing, 'the run to end'); const l = await now(id); assert.equal(l.error, ''); return say('run', { lab: id, n: l.runs[0]!.n }); };
const vm = (sh: string) => docker(['run', '--rm', '--network', 'host', '--cap-add', 'NET_ADMIN', 'node:24-alpine', 'sh', '-c', sh]);   // the engine's own machine, not this Mac

async function tidy(): Promise<void> {
  await docker(['rm', '-f', PRACTICE, LAB]).catch(() => {});
  for (const n of [PUB, LAB, PLAIN]) await docker(['network', 'rm', n]).catch(() => {});
  await vm(`ip addr del ${ADDR}/32 dev lo`).catch(() => {});
  execFileSync('chmod', ['-R', 'u+w', DIR]); rmSync(DIR, { recursive: true, force: true });
}
after(tidy);

test('through the door to its hosts and nothing else, and then everything is gone', async () => {
  const ctx = join(DIR, 'shop'); mkdirSync(ctx);
  copyFileSync(join(import.meta.dirname, 'lab-door/practice.mjs'), join(ctx, 'practice.mjs'));
  writeFileSync(join(ctx, 'Dockerfile'), 'FROM node:24-alpine\nCOPY practice.mjs /practice.mjs\nENTRYPOINT ["node", "/practice.mjs"]\n');
  await dockerLines(['build', '-t', SHOP, ctx], () => {}, 300000);
  await vm(`ip addr add ${ADDR}/32 dev lo`); await docker(['network', 'create', PUB]);
  await docker(['run', '-d', '--name', PRACTICE, '--network', PUB, '-p', `${ADDR}:80:80`, '-p', `${ADDR}:81:80`, '-p', `${ADDR}:53:53/udp`, SHOP], { wait: 60000 });
  await docker(['network', 'create', '--internal', LAB]); await docker(['run', '-d', '--name', LAB, '--network', LAB, '--label', 'bakery.target=shop', SHOP], { wait: 60000 });

  // the control: the same list on an ordinary network finds the way to the Mac, or it proves nothing. Only this machine is asked here.
  await docker(['network', 'create', PLAIN]);
  const tried = await probeAsks({}, PORT), here = tried.filter((w) => ['Way out', 'Docker host', 'This machine'].includes(w.what)), open: string[] = [];
  for (let i = 0; i < 3 && !(open.includes('Way out') && open.includes('This machine')); i++) { const got = await reachFrom(PLAIN, PLAIN, here.map((w) => w.ask)); open.push(...here.filter((_, k) => got[k]!.open).map((w) => w.what)); }   // a busy engine can be too slow once
  assert.ok(tried.some((w) => w.what === 'Other lab' && /^\d/.test(w.at)), 'the practice lab that runs is tried'); assert.ok(open.includes('Way out') && open.includes('This machine'), open.join());

  const id: string = (await say('make', { name: 'Shop' })).lab; let sid: string = (await say('scope', { lab: id, scope })).id;
  const out = (cmd: string, g: object = gate) => say('out', { lab: id, scope: sid, cmd, min: 15 }, g), has = (n: string) => async () => (await names()).includes(n);
  for (const n of [outNet(id), outWay(id)]) await docker(['network', 'create', n]);   // of these names and not made for this run: they go first
  // each address as the program in the box asks for it, by the door, and then around the door
  const urls = ['http://shop.test/ok', 'http://evil.test/x', 'http://priv.test/x', 'http://shop.test:81/x', `http://${ADDR}/x`, 'http://192.168.1.1/x', 'http://169.254.169.254/x'];
  const js = `for (const u of ${JSON.stringify(urls)}) { const r = await fetch("http://door:8080/?url=" + encodeURIComponent(u)); console.log(JSON.stringify({ u, status: r.status, body: await r.text() })); } for (const u of ["http://${ADDR}/ok", "http://shop.test/ok"]) console.log(JSON.stringify({ u: "around " + u, body: await fetch(u, { signal: AbortSignal.timeout(4000) }).then((r) => r.text(), () => "shut") })); console.log("end"); await new Promise((r) => setTimeout(r, 600000));`;
  await out(`node --input-type=module -e '${js}'`);
  await until(async () => (await now(id)).doing?.line === 'end', 'the program to have asked');
  const side = async (n: string) => { const x = JSON.parse(await docker(['network', 'inspect', '--format', '{{json .}}', n])); return [x.Internal, Object.values(x.Containers).map((c: any) => c.Name).sort()]; };
  assert.deepEqual(await side(outNet(id)), [true, [outDoor(id), outBox(id)].sort()]); assert.deepEqual(await side(outWay(id)), [false, [outDoor(id)]], 'only the door has a way out');
  const two: string = (await say('make', { name: 'Two' })).lab, tsid = (await say('scope', { lab: two, scope })).id; await assert.rejects(() => say('out', { lab: two, scope: tsid, cmd: 'true', min: 15 }), /One at a time/);
  await say('stop', { lab: id }); await absent(id); let r = await last(id);
  assert.equal(r.title, 'Program: Stopped'); assert.equal(r.kept, '');
  const said = r.texts['out.txt']!.split('\n').filter((l) => l[0] === '{').map((l) => JSON.parse(l)), by = (u: string) => said.find((x) => x.u === u);
  assert.deepEqual([by(urls[0]!).status, by(urls[0]!).body], [200, 'hello'], 'its host, through the way out');
  for (const u of urls.slice(1)) assert.equal(by(u).status, 403, u);
  assert.equal(by(`around http://${ADDR}/ok`).body, 'shut'); assert.equal(by('around http://shop.test/ok').body, 'shut');
  const log = r.texts['door.jsonl']!.split('\n').filter((l) => l[0] === '{').map((l) => JSON.parse(l)), why = log.filter((l) => l.t === 'refuse').map((l) => `${l.host} ${l.why}`);
  assert.deepEqual(why, ['evil.test not in scope', 'priv.test private', 'shop.test port', `${ADDR} not in scope`, '192.168.1.1 private', '169.254.169.254 metadata'], 'every refusal is written down');
  assert.deepEqual((await docker(['logs', PRACTICE])).split('\n').filter((l) => l.startsWith('hit')).map((l) => l.split(' ').at(-1)), ['/ok'], 'the target saw the one request that was allowed');

  // the same lab again at once: the watcher of the run before must not take it. Then its door dies.
  await out('echo begun; sleep 300'); await nap(7000); assert.ok(await has(outBox(id))(), 'the second run goes on');
  await docker(['rm', '-f', outDoor(id)]); r = await last(id); assert.equal(r.title, 'Program: The door ended'); assert.equal(r.texts['out.txt'], 'begun\n'); assert.match(r.texts['door.jsonl']!, /"t":"limit"/); await absent(id);

  // as the owner's desk does it, with no practice: the door has a name server that works. The name is only looked up, from the door; nothing is asked of it.
  await out('sleep 300', { fenced: true, ask: async () => 0 });
  assert.match(await docker(['exec', outDoor(id), 'node', '-e', 'require("node:dns/promises").resolve4("example.com").then((l) => console.log(l[0]))']), /^\d+\.\d+\./);
  await say('unscope', { lab: id, id: sid }); r = await last(id); assert.equal(r.title, 'Program: The scope was taken away'); await absent(id);

  // the desk dies in the middle
  sid = (await say('scope', { lab: id, scope })).id; const script = join(DIR, 'die.ts');
  writeFileSync(script, `const { lab } = await import(${JSON.stringify(join(import.meta.dirname, '../lab.ts'))});\nawait lab(${JSON.stringify({ op: 'out', lab: id, scope: sid, cmd: 'sleep 300', min: 15 })}, ${JSON.stringify(at)}, ${PORT}, { fenced: true, ask: async () => 0, practice: '${ADDR}' });\n`);
  const child = spawn(process.execPath, [script], { env: process.env, stdio: 'ignore' });
  try {
    await until(has(outBox(id)), 'the run of the other desk'); assert.ok((await nets()).includes(outWay(id)));
    child.kill('SIGKILL'); await until(async () => ![...await names(true), ...await nets()].some((n) => n.includes(id)), 'everything gone after the desk died');
  } finally { child.kill('SIGKILL'); rmSync(join(homedir(), `Library/Caches/bakery-door-${outDoor(id)}`), { recursive: true, force: true }); }
});
