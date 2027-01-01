// Run on a dedicated Docker engine and throwaway desk, like lab.e2e.ts.
// DESK=http://127.0.0.1:47913 DOCKER_HOST=unix://... node desk/e2e/lab-bounty.e2e.ts
import assert from 'node:assert/strict';
import type { LabNow, LabState, PracticeAccount, Run } from '../../client/lab-types.ts';
import { boxOf, docker, runScript } from '../../node/lab-net.ts';

const DESK = process.env.DESK ?? 'http://127.0.0.1:47913', state = await fetch(`${DESK}/live/state`).then((r) => r.json()) as any;
const space = `${state.projects.find((p: any) => p.path.endsWith('/toy')).id}-main`;
const ask = async (op: string, more: object = {}) => {
  const r = await fetch(`${DESK}/live/lab`, { method: 'POST', headers: { origin: DESK, 'content-type': 'application/json' }, body: JSON.stringify({ id: space, op, ...more }) }).then((r) => r.json()) as any;
  if (!r.ok) throw new Error(`${op}: ${r.error}`);
  return r.data;
};
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const list = (): Promise<LabState> => ask('list');
const lab = (await ask('make', { name: `Bounty practice ${Date.now() % 100000}` })).lab as string;
const calm = async (): Promise<LabNow> => {
  for (let i = 0; i < 3600; i++) {
    const s = await list(), l = s.labs.find((x) => x.id === lab)!;
    if (!l.doing && !s.engine.why) { assert.equal(l.error, ''); return l; }
    await nap(500);
  }
  throw new Error('Lab did not settle');
};
const target = 'wordpress', act = (op: string, more: object = {}) => ask(op, { lab, target, ...more });
const accounts = async (): Promise<PracticeAccount[]> => (await act('accounts')).accounts;
const roleScript = `
const accounts = JSON.parse(process.env.LAB_ACCOUNTS);
const home = 'http://wordpress';
for (const a of accounts) {
  const cookies = new Map();
  const request = async (url, options={}) => {
    const r = await fetch(home+url,{...options,redirect:'manual',headers:{...options.headers,cookie:[...cookies].map(([k,v])=>k+'='+v).join('; ')}});
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); cookies.set(kv.slice(0,i),kv.slice(i+1)); }
    return r;
  };
  await request('/wp-login.php');
  const login = await request('/wp-login.php',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({log:a.user,pwd:a.password,testcookie:'1',redirect_to:home+'/wp-admin/'})});
  if (![301,302,303].includes(login.status) || ![...cookies.keys()].some(k=>k.startsWith('wordpress_logged_in_'))) throw new Error(a.role+' could not sign in');
  const page = await request('/wp-admin/plugins.php');
  if ((a.role==='administrator' && page.status!==200) || (a.role!=='administrator' && page.status!==403)) throw new Error(a.role+' plugin page returned '+page.status);
  console.log(a.role+' signed in, plugin page '+page.status);
}`;
// A target that answers may still have parts that ended: a new member signs up, signs in and reaches each of its three services.
const memberScript = `
const h = 'http://crapi', j = { 'content-type': 'application/json' }, u = { name: 'Ann', email: 'ann@example.com', number: '5550001111', password: 'Practice!1' };
const post = async (p) => { const r = await fetch(h + p, { method: 'POST', headers: j, body: JSON.stringify(u) }); if (r.status !== 200) throw new Error(p + ' ' + r.status); return r.json(); };
await post('/identity/api/auth/signup'); const { token } = await post('/identity/api/auth/login');
for (const p of ['/identity/api/v2/user/dashboard', '/workshop/api/shop/products', '/community/api/v2/community/posts/recent']) { const r = await fetch(h + p, { headers: { authorization: 'Bearer ' + token } }); if (r.status !== 200) throw new Error(p + ' ' + r.status); }
console.log('crapi: a new member signs up, signs in and reaches its services');`;
async function roles(): Promise<PracticeAccount[]> {
  const users = await accounts();
  assert.equal(users.length, 5);
  assert.equal(new Set(users.map((a) => a.password)).size, 5);
  const result = await runScript(lab, 'node', roleScript, () => {}, undefined, users);
  assert.equal(result.exit, 0, 'Role login verification failed');
  assert.equal(result.out.trim().split('\n').length, 5);
  console.log(result.out.trim());
  return users;
}
async function fence(name: string) {
  await act('test'); const l = await calm(), r = await act('run', { n: l.runs[0]!.n }) as Run;
  assert.ok(r.ok && r.tries.every((x) => x.ok), `${name} fence failed`);
  assert.ok(r.tries.some((x) => x.what === name && x.want === 'open'));
  return r;
}
try {
  if (!(await list()).engine.tools) { await ask('tools'); await calm(); }
  await act('practice', { kind: target }); await act('get'); let l = await calm();
  assert.equal(l.targets[0]!.practice, target);
  for (const p of Object.values(l.targets[0]!.images!)) assert.match(p.digest, /@sha256:[a-f0-9]{64}$/);
  await act('start'); await calm();
  const r = await fence(target); assert.ok(r.tries.some((x) => x.what === 'wordpress-db' && x.ok));
  const first = await roles();
  await act('stop'); await calm();
  await act('plugin', { slug: 'contact-form-7', version: '6.1.1' }); l = await calm();
  assert.match(l.targets[0]!.plugin!.sha256, /^[a-f0-9]{64}$/);
  const entries = JSON.parse((await act('plugin-entries')).text).entries;
  assert.ok(entries.some((x: any) => x.kind.startsWith('REST')), 'Contact Form 7 REST entries');
  await act('start'); await calm(); await fence(target);
  const box = boxOf(lab, target);
  assert.equal((await docker(['exec', box, 'php', '-r', "require '/var/www/html/wp-load.php'; require_once ABSPATH . 'wp-admin/includes/plugin.php'; echo is_plugin_active('contact-form-7/wp-contact-form-7.php') ? 'active' : 'inactive';"])).trim(), 'active');
  const second = await roles(); assert.ok(first.every((a, i) => a.password !== second[i]!.password));
  // The saved steps contain no password; replay must get freshly generated accounts after each reset.
  const finding = (await act('finding', { finding: { title: 'Role access check', target, account: 'subscriber', sev: 'med', lang: 'node', poc: roleScript, proof: 'subscriber signed in, plugin page 403' } })).id;
  let previous = second;
  for (let i = 0; i < 2; i++) {
    await act('replay', { finding }); l = await calm();
    const f = l.findings.find((x) => x.id === finding)!;
    assert.ok(f.last?.proved, 'Replay signed in with current accounts');
    const current = await accounts(); assert.ok(previous.every((a, j) => a.password !== current[j]!.password));
    const run = await act('run', { n: f.last!.n }) as Run;
    const evidence = JSON.stringify(run); assert.ok(current.every((a) => !evidence.includes(a.password)), 'No practice password in evidence');
    previous = current;
  }
  await act('stop'); await calm();
  for (const name of ['vampi', 'crapi']) {
    await act('practice', { kind: name }); await act('get', { target: name }); await calm(); await act('start', { target: name }); await calm(); await fence(name);
    if (name === 'crapi') { const r = await runScript(lab, 'node', memberScript, () => {}); assert.equal(r.exit, 0, r.err); console.log(r.out.trim()); }
    await act('stop', { target: name }); await calm();
  }
  console.log('Practice targets, role access, plugin inventory, reset and fences passed');
} finally { await ask('drop', { lab }); }
