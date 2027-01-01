// The labs through a real desk and a real Docker: DOCKER_HOST=<its socket> DESK=http://127.0.0.1:47913 node desk/e2e/lab.e2e.ts <folder with the test project toy/>
// Builds the practice target lab-shop, starts it, tests the fence, resets it, and shows that the same test fails on an ordinary network. A small Docker of its own is enough (2 CPUs, 2 GB).
import assert from 'node:assert/strict';
import { chmodSync, cpSync, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { boxOf, docker, fenceTest, netOf } from '../../node/lab-net.ts';
import { projectKey } from '../../node/lab-store.ts';
import type { Finding, LabNow, LabState, Run } from '../../client/lab-types.ts';

const DESK = process.env.DESK ?? 'http://127.0.0.1:47913', R = process.argv[2]!, toy = join(R, 'toy'), PORT = Number(new URL(DESK).port), t0 = Date.now();
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), ok = (s: string) => console.log(`ok ${s} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
const state = await fetch(`${DESK}/live/state`).then((r) => r.json()) as any, space = `${state.projects.find((p: any) => p.path.endsWith('/toy')).id}-main`;
const ask = async (op: string, more: object = {}, id = space): Promise<any> => fetch(`${DESK}/live/lab`, { method: 'POST', headers: { origin: DESK, 'content-type': 'application/json' }, body: JSON.stringify({ id, op, ...more }) }).then((r) => r.json());
const must = async (op: string, more: object = {}) => { const r = await ask(op, more); assert.ok(r.ok, `${op}: ${r.error}`); return r.data; };
const list = (): Promise<LabState> => must('list');
const idle = async (lab: string): Promise<LabNow> => { for (let i = 0; i < 1200; i++) { const s = await list(), l = s.labs.find((x) => x.id === lab)!; if (!l.doing && s.engine.why === '') return l; await nap(500); } throw new Error('It never ended'); };
const calm = async (lab: string): Promise<LabNow> => { const l = await idle(lab); assert.equal(l.error, ''); return l; };
const inBox = (box: string, js: string) => docker(['exec', box, 'node', '-e', js]).then((s) => s.trim());

if (!existsSync(join(toy, 'shop'))) cpSync(join(import.meta.dirname, 'lab-shop'), join(toy, 'shop'), { recursive: true });
let s = await list(); assert.equal(s.engine.ok, true, s.engine.why); ok(s.engine.name);
if (!s.engine.tools) { await must('tools'); for (let i = 0; i < 1200 && !(s = await list()).engine.tools; i++) await nap(500); } assert.ok(s.engine.tools); ok('the tools are here');
const lab: string = (await must('make', { name: `Practice ${Date.now() % 10000}` })).lab, box = boxOf(lab, 'shop'), target = 'shop';
assert.match((await ask('add', { lab, target: { name: 'x', folder: '../..', port: 80 } })).error, /outside/); ok('a folder outside the space is refused');
await must('add', { lab, target: { name: 'shop', folder: 'shop', port: 8080 } });
assert.match((await ask('start', { lab, target })).error, /Build it first/);
await must('get', { lab, target }); assert.match((await ask('get', { lab, target })).error, /Wait/); let l = await calm(lab); assert.match(l.targets[0]!.copy, /^sha256:/); ok('built');
await must('start', { lab, target }); l = await calm(lab); assert.equal(l.targets[0]!.state, 'running'); ok('started, and it answers');

await must('test', { lab }); l = await calm(lab); let run: Run = await must('run', { lab, n: 1 });
console.log((await must('file', { lab, n: 1, name: 'fence.txt' })).text);
assert.ok(run.ok && !run.kept && run.tries.every((t) => t.ok)); assert.equal(run.tries.find((t) => t.what === 'shop')!.got, 'answered'); assert.ok(run.tries.some((t) => t.what === 'Into shop')); ok('the fence held');

// what the engine says of the target, asked directly
const c = JSON.parse(await docker(['inspect', box]))[0]; assert.deepEqual([Object.keys(c.NetworkSettings.Networks), c.HostConfig.PortBindings, c.Mounts, c.HostConfig.Privileged], [[netOf(lab)], {}, [], false]); ok('one network, no port, no folder of this machine');
// a write is gone after a reset
const orders = () => inBox(box, `fetch('http://shop:8080/orders',{headers:{'x-account':'ann'}}).then(r=>r.json()).then(l=>console.log(l.length))`);
await inBox(box, `fetch('http://shop:8080/orders',{method:'POST',headers:{'x-account':'ann'},body:'{"item":"pie"}'}).then(r=>console.log(r.status))`); assert.equal(await orders(), '2');
await must('reset', { lab, target }); await calm(lab); assert.equal(await orders(), '1'); ok('reset is a new one from the same copy');

// the control: the same test on an ordinary network must find holes, or it proves nothing
const plain = `bakery-lab-${lab}-plain`; await docker(['network', 'create', plain]); await docker(['network', 'connect', '--alias', 'shop', plain, box]);
try { const f = await fenceTest(lab, l.targets, PORT, plain), holes = f.tries.filter((t) => !t.ok).map((t) => t.what); console.log('on an ordinary network:', holes.join(', ')); assert.ok(holes.includes('Way out') && holes.includes('Internet') && holes.includes('Names') && holes.includes('Docker host')); } finally { await docker(['network', 'disconnect', plain, box]); await docker(['network', 'rm', plain]); }
ok('the same test fails on an ordinary network');
// a guest on the lab's own network: the test says so, keeps it, and stops the targets
await docker(['run', '-d', '--rm', '--name', `guest-${lab}`, '--network', netOf(lab), 'node:24-alpine', 'sleep', '300']);
try { await must('test', { lab }); l = await idle(lab); assert.match(l.error, /fence is open: Guests/); assert.equal(l.runs[0]!.ok, false); assert.equal(l.targets[0]!.state, 'stopped'); } finally { await docker(['rm', '-f', `guest-${lab}`]).catch(() => ''); }
ok('a hole stops the targets and is kept as failed');
await must('start', { lab, target }); await calm(lab); await must('test', { lab }); l = await calm(lab); assert.equal(l.runs[0]!.ok, true); assert.equal(l.runs.length, 3); ok('held again');
// removed and back
await must('drop', { lab }); assert.equal((await docker(['ps', '-aq', '--filter', `label=bakery.lab=${lab}`])).trim(), ''); assert.ok(!(await list()).labs.some((x) => x.id === lab)); await must('back', { lab }); l = (await list()).labs.find((x) => x.id === lab)!; assert.equal(l.runs.length, 3); assert.ok(l.runs.every((r) => !r.kept)); ok('removed, nothing left running, and back with its tests');
await must('start', { lab, target }); await calm(lab);

// ---- the tester: run a scan (the any-command adapter), replay what it found, write the report
// Each PoC talks to the target by name and prints what it sent and got back, then PROVEN and exit 0. These are the steps a replay re-runs against a fresh target.
const POCS = {
  idor: `const acc='ann';\nconst r=await fetch('http://shop:8080/orders/2',{headers:{'x-account':acc}});\nconst body=await r.text();\nconsole.log('> GET /orders/2');\nconsole.log('> x-account: '+acc);\nconsole.log('< '+r.status+' '+(r.headers.get('content-type')||''));\nconsole.log(body);\nlet o; try{o=JSON.parse(body);}catch{}\nconsole.log('--- caller account: '+acc+'   this order belongs to: '+(o&&o.of));\nif(r.status===200&&o&&o.of&&o.of!==acc){console.log('PROVEN: '+acc+' read order 2, owned by '+o.of);process.exit(0);}\nconsole.error('not reproduced');process.exit(1);`,
  xss: `const p='<script>alert(document.domain)</script>';\nconst r=await fetch('http://shop:8080/search?q='+encodeURIComponent(p));\nconst body=await r.text();\nconsole.log('> GET /search?q='+p);\nconsole.log('< '+r.status+' '+(r.headers.get('content-type')||''));\nconsole.log(body);\nif(body.includes(p)){console.log('PROVEN: the payload came back unescaped inside the HTML');process.exit(0);}\nconsole.error('not reproduced');process.exit(1);`,
  trav: `const r=await fetch('http://shop:8080/help?page=../../etc/passwd');\nconst body=await r.text();\nconsole.log('> GET /help?page=../../etc/passwd');\nconsole.log('< '+r.status+' '+(r.headers.get('content-type')||''));\nconsole.log(body.split('\\n').slice(0,4).join('\\n'));\nif(r.status===200&&/root:[^:]*:0:0:/.test(body)){console.log('PROVEN: read /etc/passwd, outside the help folder');process.exit(0);}\nconsole.error('not reproduced');process.exit(1);`,
};
const scanJs = `
const POCS = ${JSON.stringify(POCS)};
const out = [];
try { const r = await fetch('http://shop:8080/orders/2',{headers:{'x-account':'ann'}}); if (r.status===200){ const o=await r.json(); if(o&&o.of&&o.of!=='ann') out.push({id:'idor-orders',title:'Any account can read any order (BOLA)',target:'shop',sev:'high',lang:'node',account:'ann',proof:'PROVEN: ann read order 2, owned by ben',poc:POCS.idor}); } } catch(e){}
try { const p='<script>alert(document.domain)</script>'; const r=await fetch('http://shop:8080/search?q='+encodeURIComponent(p)); const b=await r.text(); if(b.includes(p)) out.push({id:'xss-search',title:'Search reflects HTML unescaped (reflected XSS)',target:'shop',sev:'med',lang:'node',proof:'PROVEN: the payload came back unescaped inside the HTML',poc:POCS.xss}); } catch(e){}
try { const r=await fetch('http://shop:8080/help?page=../../etc/passwd'); const b=await r.text(); if(r.status===200&&/root:[^:]*:0:0:/.test(b)) out.push({id:'path-help',title:'help?page reads any file (path traversal)',target:'shop',sev:'high',lang:'node',proof:'PROVEN: read /etc/passwd, outside the help folder',poc:POCS.trav}); } catch(e){}
console.log('scanned shop:8080 — '+out.length+' issue(s) found');
for (const f of out) console.log(JSON.stringify(f));
`;
await must('exec', { lab, cmd: `node --input-type=module - <<'SCAN'\n${scanJs}\nSCAN` }); l = await calm(lab);
const scan = l.runs.find((r) => r.kind === 'run')!; assert.ok(scan, 'the run was kept');
assert.match((await must('run', { lab, n: scan.n }) as Run).texts['out.txt']!, /scanned shop:8080 — 3 issue/);
assert.equal(l.findings.length, 3, 'three faults found'); ok('the scan found three faults');
await must('stop', { lab, target }); await calm(lab); ok('stopped, so the replay must test the fresh one');
for (const f of l.findings) {
  await must('replay', { lab, finding: f.id }); const g = (await calm(lab)).findings.find((x) => x.id === f.id)!;
  assert.ok(g.last && g.last.ok && g.last.proved && !g.last.differs, `${f.id} reproduced`);
  const got = await must('run', { lab, n: g.last!.n }) as Run;
  assert.match(got.texts['out.txt']!, /PROVEN/);
  assert.match(got.texts['fence.txt'] ?? '', /ok\s+shop\s/, `${f.id}: the fresh target was not in the fence test`);
}
ok('each fault replayed against a fresh target, with PROVEN captured verbatim');
const f0: Finding = (await calm(lab)).findings[0]!; await must('replay', { lab, finding: f0.id });
assert.equal((await calm(lab)).findings.find((x) => x.id === f0.id)!.last!.differs, false); ok('a second replay matches the first, so it does not differ');

await must('finding', { lab, finding: { id: 'healthy', title: 'Steps that only print ok', target: 'shop', sev: 'info', lang: 'node', poc: "console.log('ok');\n", proof: 'PROVEN' } });
await must('replay', { lab, finding: 'healthy' });
assert.ok((await calm(lab)).findings.find((x) => x.id === 'healthy')!.last?.ok && !(await calm(lab)).findings.find((x) => x.id === 'healthy')!.last?.proved, 'printed ok against a healthy target, not reproduced');
const rep = await must('report', { lab }); assert.equal(rep.count, 3); assert.equal(rep.total, 4);
const main = rep.text.split('## Not yet reproduced')[0];
assert.doesNotMatch(main, /only print ok/); assert.match(rep.text, /ran; the proof was not in what came back/);
for (const t of ['Any account can read any order', 'path traversal', 'PROVEN', 'caller account', 'What this proves, and what it does not', 'rewrite the whole chain', 'SHA-256', 'one unbroken chain']) assert.ok(rep.text.includes(t), `the report is missing: ${t}`);
assert.equal(readFileSync(rep.path, 'utf8'), rep.text); ok(`the report holds the three findings, the evidence and the caveat (${rep.path.split('/').pop()})`);

// a change to kept evidence shows against the seal
const n = (await calm(lab)).findings[0]!.last!.n, projectPath = state.projects.find((p: { path: string }) => p.path.endsWith('/toy')).path, runDir = join(realpathSync(R), 'files', 'labs', projectKey(projectPath), lab, 'runs', String(n)), out = join(runDir, 'out.txt'), was = readFileSync(out);
chmodSync(runDir, 0o700); chmodSync(out, 0o600); writeFileSync(out, 'quietly rewritten\n');
assert.ok((await calm(lab)).runs.find((r) => r.n === n)!.kept, 'the change shows');
writeFileSync(out, was); chmodSync(out, 0o400); chmodSync(runDir, 0o500);
assert.equal((await calm(lab)).runs.find((r) => r.n === n)!.kept, '', 'put back, it is whole again'); ok('a change to the evidence shows, and only that run');

console.log(`lab ${lab} stays for the pictures`);
