// The new routes against the throwaway engine: files, archive, commands, uploads, profiles, dictation.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import assert from 'node:assert/strict';
const B = 'http://127.0.0.1:47913', post = async (w: string, b: object) => (await fetch(`${B}/live/${w}`, { method: 'POST', headers: { Origin: B, 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json(), get = async (w: string) => (await fetch(`${B}/live/${w}`)).json();
const ok = async (name: string, f: () => Promise<unknown>) => { try { const r = await f(); console.log('OK  ', name, r === undefined ? '' : JSON.stringify(r).slice(0, 220)); } catch (e) { console.log('FAIL', name, (e as Error).message.slice(0, 400)); process.exitCode = 1; } };
// Ahead of the others and by itself: Paseo 0.23 cannot bring a chat back at the very moment the settings of its program change, and a model is added below ("Provider \"claude\" was removed"). The picture needs an open chat of the project too.
let one: any;
await ok('archive list and back', async () => {
  const l = await get('archived?project=toy'); assert.ok(l.length, 'some are archived'); one = l.find((a: any) => a.runtime === 'claude') ?? l[0]; const r = await post('unarchive', { id: one.id }); assert.ok(r.ok, JSON.stringify(r));
  assert.ok((await get('state')).agents.some((a: any) => a.id === one.id), 'it is back'); return { archived: l.length, first: one.title };
});
await Promise.all([
  ok('a line goes into the notes, and comes out', async () => { const r = await post('notes', { op: 'add', fresh: true, text: 'a line' }); assert.ok(r.ok); assert.equal((await get('notes')).list.find((n: any) => n.id === r.data.id).title, 'a line'); await post('notes', { op: 'drop', id: r.data.id }); }),
  ok('a job changes its state, one that is not there does not', async () => {
    const { jobs: all } = await get('jobs'); assert.equal((await post('job', { op: 'set', id: 'no such job', set: { state: 'applied' } })).ok, false);
    if (!all.length) return 'no queue here';
    const one = async () => get(`jobs?id=${encodeURIComponent(all[0].id)}`), move = (state: string, reason = '') => post('job', { op: 'set', id: all[0].id, set: { state, reason } });
    assert.equal((await move('gone')).ok, false); assert.ok((await move('closed', 'Skipped')).ok); assert.equal((await one()).state, 'closed'); await move(all[0].state, all[0].reason);
  }),
  ok('a model of the owner\'s own is added, comes first, and goes', async () => {
    const claude = async () => (await get('kinds')).find((k: any) => k.runtime === 'claude'), was = await claude(), id = 'claude-opus-9-9'; if (was.models.includes(id)) throw new Error('left over from an earlier run');
    assert.ok((await post('models', { runtime: 'claude', list: [{ id, label: 'Nine' }] })).ok); assert.equal((await claude()).names[id], 'Nine'); assert.ok((await claude()).efforts[id].list.some(([e]: string[]) => e === 'xhigh'), 'it offers Extra High'); assert.deepEqual(await get('models?runtime=claude'), [{ id, label: 'Nine' }]);
    assert.ok((await post('models', { runtime: 'claude', first: id })).ok); assert.equal((await claude()).model, id);
    assert.equal((await post('models', { runtime: 'claude', list: [{ id: 'no spaces here' }] })).ok, false); assert.equal((await post('models', { runtime: 'claude', first: 'not there' })).ok, false);
    assert.ok((await post('models', { runtime: 'claude', list: [] })).ok); const now = await claude(); assert.equal(now.model, was.model); assert.ok(!now.models.includes(id));
  }),
  ok('a picture comes only from the agent\'s folder, and only when it is one', async () => {
    writeFileSync('toy/dot.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'); const id = (await get('state')).agents.find((a: any) => a.project === 'toy').id, see = (p: string) => fetch(`${B}/live/pic?id=${id}&path=${encodeURIComponent(p)}`);
    const r = await see('dot.svg'); assert.equal(r.headers.get('content-type'), 'image/svg+xml'); assert.match(r.headers.get('content-security-policy')!, /sandbox/);
    for (const p of ['edit.txt', '/etc/hosts', '../../../../../../../../etc/hosts', 'none.png']) assert.equal((await see(p)).status, 404, p);
  }),
  ok('there is one Baker', async () => { const [a, b] = await Promise.all([post('baker', {}), post('baker', {})]); assert.ok(a.ok, JSON.stringify(a)); assert.equal(a.data.id, b.data.id); assert.equal((await get('state')).baker, a.data.id); }),
  ok('can', () => get('can')),
  ok('file read, write, conflict', async () => {
    writeFileSync('toy/edit.txt', 'one\n'); const f = await post('file', { op: 'read', id: 'toy-main', path: 'edit.txt' }); assert.equal(f.data?.text, 'one\n', JSON.stringify(f));
    assert.deepEqual((await post('file', { op: 'read', id: 'toy-main', path: 'edit.txt', rev: f.data.rev })).data, { same: true });
    const w = await post('file', { op: 'write', id: 'toy-main', path: 'edit.txt', text: 'two\n', at: f.data.at, rev: f.data.rev }); assert.ok(w.ok && w.data.at, JSON.stringify(w)); assert.equal(readFileSync('toy/edit.txt', 'utf8'), 'two\n');
    writeFileSync('toy/edit.txt', 'agent wrote\n'); const c = await post('file', { op: 'write', id: 'toy-main', path: 'edit.txt', text: 'three\n', at: w.data.at, rev: w.data.rev }); assert.deepEqual(c.data, { conflict: true }); assert.equal(readFileSync('toy/edit.txt', 'utf8'), 'agent wrote\n', 'the other change is safe');
  }),
  ok('a file outside the folder is refused', async () => { for (const path of ['../desk.ts', '/etc/hosts']) { const r = await post('file', { op: 'read', id: 'toy-main', path }); assert.equal(r.ok, false, path); } }),
  ok('profiles', async () => { const p = await get('profiles'); assert.ok(p.length); const bad = await post('profiles', { list: [{ name: 'x', run: 'a\nb' }] }); assert.equal(bad.ok, false); return p; }),
  ok('commands', async () => { const s = await get('state'), c = await get('commands?id=' + s.agents[0].id); assert.ok(c.length > 10); return c.slice(0, 2); }),
  ok('issues of a folder with no remote', async () => { const r = await post('issues', { id: 'toy-main', q: '' }); return { ok: r.ok, n: r.data?.length, error: r.error }; }),
  ok('dictation', async () => {
    execFileSync('say', ['-o', 'speech.wav', '--data-format=LEI16@16000', 'The bakery opens at seven in the morning.']);
    const w = readFileSync('speech.wav'), at = w.indexOf('data') + 8, r = await post('dictate', { data: w.subarray(at).toString('base64') }); return r;
  }),
]);
await ok('and into the archive again', async () => { const again = await post('archive', { id: one.id }); assert.ok(again.ok, JSON.stringify(again)); assert.equal((await post('unarchive', { id: 'nope' })).ok, false); });
process.exit();
