// The check of a fence: from inside it, before anything else runs there, knock on every door. Only a refusal by the fence itself (EPERM, EACCES) counts as shut: "nobody is listening" would be open the moment
// somebody is. A file or socket that is not on this machine at all is no door.
import { execFile } from 'node:child_process';
import { createServer, type AddressInfo } from 'node:net';
import { script } from './script.ts';
import type { Door } from './fence.ts';

export { script } from './script.ts';

export interface Knock { id: string; what: string; shut: boolean; why: string }
// What knocks, as text: the engine makes the plugin into one file, so there is no second one to run. Plain JavaScript, given to node with the doors as its argument.
const KNOCK = `const { connect } = require('node:net'), { closeSync, opendirSync, openSync } = require('node:fs');
const dial = (o) => new Promise((done) => { const s = connect(o); s.once('connect', () => { s.destroy(); done('answered'); }); s.once('error', (e) => done(e.code || 'error')); s.setTimeout(3000, () => { s.destroy(); done('silent'); }); });
const look = (p) => { try { opendirSync(p).closeSync(); return 'readable'; } catch (e) { if (e.code !== 'ENOTDIR') return e.code; try { closeSync(openSync(p, 'r')); return 'readable'; } catch (f) { return f.code; } } };   // a file: read
(async () => {
  const out = await Promise.all(JSON.parse(process.argv[1]).map(async (d) => {
    const got = [...(d.port ? await Promise.all((d.hosts || ['127.0.0.1']).map((host) => dial({ host, port: d.port }))) : []), ...(d.socket ? [await dial({ path: d.socket })] : []), ...(d.file ? [look(d.file)] : [])];
    // a wall with a network of its own (bwrap.ts, BAKERY_FENCE_NET) reaches no port of this machine at all: refused or unreachable is shut there, and the canary port proves the network is its own
    const bad = got.find((x) => !['EPERM', 'EACCES', 'ENOENT', ...(process.env.BAKERY_FENCE_NET === 'own' ? ['ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'EADDRNOTAVAIL'] : [])].includes(x));
    return { id: d.id, what: d.what, shut: !bad, why: bad || (got.every((x) => x === 'ENOENT') ? 'not here' : 'refused') };
  }));
  process.stdout.write(JSON.stringify(out));
})();`;
// Throws when the fence itself does not start: that is no fence. A wall with a network of its own is also knocked at a port this machine listens on just now, which must be shut from inside.
export async function knock(wrap: readonly string[], env: Record<string, string>, cwd: string, doors: Door[]): Promise<Knock[]> {
  if (env.BAKERY_FENCE_NET !== 'own') return knockOn(wrap, env, cwd, doors);
  const canary = createServer((c) => c.destroy()); await new Promise<void>((r) => canary.listen(0, '127.0.0.1', r));
  try { return await knockOn(wrap, env, cwd, [...doors, { id: 'Own network', what: 'a port of this machine', port: (canary.address() as AddressInfo).port }]); } finally { canary.close(); }
}
// From a program that is itself inside: its own word on each door (the trial's toy agent, desk/linux/toy.ts).
export const knockHere = (cwd: string, doors: Door[]): Promise<Knock[]> => knockOn(['/usr/bin/env'], process.env.BAKERY_FENCE_NET ? { BAKERY_FENCE_NET: process.env.BAKERY_FENCE_NET } : {}, cwd, doors);
const knockOn = (wrap: readonly string[], env: Record<string, string>, cwd: string, doors: Door[]): Promise<Knock[]> => new Promise((done, fail) => {
  execFile(wrap[0]!, [...wrap.slice(1), ...script(KNOCK, JSON.stringify(doors))], { cwd, env: { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: process.env.HOME ?? '', ...env }, timeout: 15000 }, (e, out, err) => {
    try { const l = JSON.parse(out); if (!Array.isArray(l) || l.length !== doors.length) throw new Error('short'); done(l); }
    catch { fail(new Error(`The fence did not start: ${String(err || e?.message || 'no answer').trim().split('\n').at(-1)!.slice(0, 160)}`)); }
  });
});
