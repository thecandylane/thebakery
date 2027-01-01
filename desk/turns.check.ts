// What a turn changed beside its edit tools, from a real git folder: node --test desk/turns.check.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, truncateSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.PASEO_WS = '47981'; process.env.PASEO_BIN = 'false';   // no engine: a chat read fails at once, and never reaches the owner's
const { changedHere, diffHere, sawAgents, shotHere, startTurn, turnDiff, turnsIn, turnsOf } = await import('./turns.ts');
const { chatView } = await import('./paseo-link.ts');
const { wroteBeside } = await import('./put-away.ts');

const run = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
function repo(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'desk-turn-')));
  run(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'a.txt'), 'one\ntwo\nthree\n'); writeFileSync(join(dir, 'b.txt'), 'bee\n'); writeFileSync(join(dir, 'c.txt'), 'see\n'); writeFileSync(join(dir, 'keep.txt'), 'k\n');
  writeFileSync(join(dir, '.gitignore'), 'node_modules/\n');
  run(dir, 'add', '-A'); run(dir, 'commit', '-qm', 'first');
  writeFileSync(join(dir, 'keep.txt'), 'k\nchanged before the turn\n');   // not this turn's
  return dir;
}
const shell = (dir: string) => {   // what commands of a turn do
  writeFileSync(join(dir, 'a.txt'), 'one\n2\nthree\nfour\n');
  unlinkSync(join(dir, 'b.txt'));
  writeFileSync(join(dir, 'new.txt'), 'n\nn\n');
  mkdirSync(join(dir, 'node_modules')); writeFileSync(join(dir, 'node_modules', 'x.js'), 'ignored\n');
  writeFileSync(join(dir, '.env'), 'TOKEN=not-a-real-one\n');
  writeFileSync(join(dir, 'c.txt'), 'see\nsaw\n');   // as the edit tool did it
  writeFileSync(join(dir, 'd.txt'), 'dee\n'); run(dir, 'add', 'd.txt'); run(dir, 'commit', '-qm', 'add d');
};

test('this Mac: the files commands changed, with + and -, and the commit they made; not ignored ones, not those the edit tools showed, not what was there before', async () => {
  const dir = repo(), idx = mkdtempSync(join(tmpdir(), 'desk-turn-idx-'));
  try {
    const index = readFileSync(join(dir, '.git', 'index')), a = await shotHere(join(dir), idx);
    assert.ok(a);
    assert.deepEqual(readFileSync(join(dir, '.git', 'index')), index, "git's own index is not touched");
    shell(dir);
    const b = (await shotHere(dir, idx))!, c = await changedHere(a, b, new Set(['c.txt']));
    assert.deepEqual(c.files, [{ path: '.env', plus: 0, minus: 0, secret: true }, { path: 'a.txt', plus: 2, minus: 1 }, { path: 'b.txt', plus: 0, minus: 1 }, { path: 'new.txt', plus: 2, minus: 0 }]);
    assert.equal(c.commits.length, 1);
    assert.equal(c.commits[0]!.subject, 'add d');
    assert.deepEqual(c.commits[0]!.files, [{ path: 'd.txt', plus: 1, minus: 0 }]);
    assert.match(await diffHere(dir, idx, a.tree, b.tree, 'a.txt'), /^-two\n\+2\n three\n\+four$/m);
    assert.equal(run(dir, 'status', '--porcelain', '--', 'keep.txt'), ' M keep.txt\n');
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(idx, { recursive: true, force: true }); }
});

test('a commit made since the last look does not lose the turn: the desk index is behind HEAD and the file has moved on', async () => {
  const dir = repo(), idx = mkdtempSync(join(tmpdir(), 'desk-turn-idx-'));
  try {
    const a = (await shotHere(dir, idx))!;
    writeFileSync(join(dir, 'a.txt'), 'one\nby a run\n'); run(dir, 'commit', '-qam', 'the run'); writeFileSync(join(dir, 'a.txt'), 'one\nby a run\nand more\n');
    const b = (await shotHere(dir, idx))!, c = await changedHere(a, b, new Set());
    assert.deepEqual(c.commits.map((x) => x.subject), ['the run']);
    assert.deepEqual(c.files.map((f) => f.path), ['a.txt']);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(idx, { recursive: true, force: true }); }
});

test('a turn from start to end: a card after its last entry, each file opens its diff, a secret never; another agent at work there makes it "this folder"', async () => {
  const dir = repo(), data = mkdtempSync(join(tmpdir(), 'desk-turn-data-')), id = 'agent-1';
  turnsIn(data);
  try {
    await startTurn(id, dir, '');
    sawAgents('', [{ id, status: 'running', cwd: dir }, { id: 'agent-2', status: 'running', cwd: join(dir, 'sub') }]);
    shell(dir);
    sawAgents('', [{ id, status: 'idle', cwd: dir }]);
    let l: Awaited<ReturnType<typeof turnsOf>> = [];
    for (let i = 0; i < 100 && !l.length; i++) { await new Promise((r) => setTimeout(r, 50)); l = await turnsOf(id); }
    assert.equal(l.length, 1);
    const t = l[0]!;
    assert.equal(t.shared, true);
    assert.deepEqual(t.files.map((f) => f.path), ['.env', 'a.txt', 'b.txt', 'c.txt', 'new.txt']);   // no chat read: the edit tool's file is not known, so it shows
    assert.match(await turnDiff(id, t.k, 'new.txt'), /^\+n\n\+n$/m);
    assert.match(await turnDiff(id, t.k, 'd.txt', t.commits[0]!.sha), /^\+dee$/m);
    await assert.rejects(turnDiff(id, t.k, '.env'), /Not shown/);
    await assert.rejects(turnDiff(id, t.k, 'keep.txt'), /Not in that turn/);
    const v = chatView({ epoch: '', agent: { id, status: 'idle' }, entries: [{ seqStart: 1, seqEnd: 1, item: { type: 'user_message', text: 'go' } }, { seqStart: 9, seqEnd: 9, item: { type: 'assistant_message', text: 'later' } }] }, undefined, [{ ...t, after: 5 }]);
    assert.deepEqual(v.entries.map((e: any) => e.item.type), ['user_message', 'turn_changes', 'assistant_message']);
    const card: any = v.entries[1]!.item;
    assert.equal(card.files.find((f: any) => f.path === '.env').src, undefined);
    assert.equal(card.files.find((f: any) => f.path === 'a.txt').src, `/live/turn?id=${id}&k=${t.k}&path=a.txt`);
    assert.equal(card.commits[0].files[0].src, `/live/turn?id=${id}&k=${t.k}&path=d.txt&sha=${t.commits[0]!.sha}`);
    assert.deepEqual(chatView({ epoch: 'other', agent: { id }, entries: [] }, undefined, [t]).entries, [], 'a rewound chat shows none');
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(data, { recursive: true, force: true }); }
});

const blobOf = (b: Buffer): string => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b])).digest('hex');
const filesIn = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesIn(join(d, e.name)) : [join(d, e.name)]));
const settle = async (f: () => boolean) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); assert.ok(f()); };

test("nothing lands in the repo's .git: the desk's own store takes it; a secret and a file over 50 MB stay out, by name only; what no kept turn needs leaves", async () => {
  const dir = repo(), data = mkdtempSync(join(tmpdir(), 'desk-turn-data-')), id = 'agent-3';
  turnsIn(data);
  try {
    writeFileSync(join(dir, '.npmrc'), 'registry=made-up-one\n'); run(dir, 'add', '.npmrc'); run(dir, 'commit', '-qm', 'npmrc');
    const count = () => run(dir, 'count-objects', '-v'), before = count(), there = (store: string, sha: string) => { try { run(store, 'cat-file', '-e', sha); return true; } catch { return false; } };
    await startTurn(id, dir, '');
    const store = join(data, 'store', readdirSync(join(data, 'store'))[0]!), refs = () => run(store, 'for-each-ref', '--format=%(refname)', 'refs/turn/').split('\n').filter(Boolean);
    sawAgents('', [{ id, status: 'running', cwd: dir }]);
    const secret = Buffer.from('API_TOKEN=made-up-for-this-check-7f3a\n'), npmrc = Buffer.from('registry=made-up-two\n');
    writeFileSync(join(dir, 'service-credentials.json'), secret);   // untracked, no ignore names it
    writeFileSync(join(dir, '.npmrc'), npmrc);   // tracked, changed
    writeFileSync(join(dir, 'fresh.txt'), 'f\n');
    writeFileSync(join(dir, 'big.bin'), ''); truncateSync(join(dir, 'big.bin'), 50 * 1024 * 1024 + 1);
    sawAgents('', [{ id, status: 'idle', cwd: dir }]);
    let l: Awaited<ReturnType<typeof turnsOf>> = [];
    await settle(() => { void turnsOf(id).then((x) => { l = x; }); return l.length === 1; });
    const t = l[0]!;
    assert.deepEqual(t.files, [{ path: '.npmrc', plus: 0, minus: 0, secret: true }, { path: 'big.bin', plus: 0, minus: 0, bin: true }, { path: 'fresh.txt', plus: 1, minus: 0 }, { path: 'service-credentials.json', plus: 0, minus: 0, secret: true }]);
    assert.equal(count(), before, "the repo's objects are as they were");
    for (const b of [secret, npmrc, Buffer.alloc(statSync(join(dir, 'big.bin')).size)]) { assert.equal(there(dir, blobOf(b)), false); assert.equal(there(store, blobOf(b)), false, 'nor in the store, nor in the repo it reads'); }
    for (const f of [...filesIn(data), ...filesIn(join(dir, '.git'))]) assert.equal(readFileSync(f).includes(secret), false, `no plain text of it in ${f}`);
    assert.equal(there(store, blobOf(Buffer.from('f\n'))), true);
    assert.match(await turnDiff(id, t.k, 'fresh.txt'), /^\+f$/m, 'its diff is read from the store');
    await assert.rejects(turnDiff(id, t.k, 'big.bin'), /Not shown/);
    await assert.rejects(turnDiff(id, t.k, 'service-credentials.json'), /Not shown/);
    assert.deepEqual(refs(), [`refs/turn/${id}/${t.k}/a`, `refs/turn/${id}/${t.k}/b`]);

    // a turn that changed nothing: what its start took (a file changed before it) leaves the store
    writeFileSync(join(dir, 'before.txt'), 'made before the second turn\n');
    await startTurn(id, dir, '');
    assert.equal(refs().length, 3);
    assert.equal(there(store, blobOf(Buffer.from('made before the second turn\n'))), true);
    sawAgents('', [{ id, status: 'running', cwd: dir }]);
    sawAgents('', [{ id, status: 'idle', cwd: dir }]);
    await settle(() => refs().length === 2);
    await new Promise((r) => setTimeout(r, 300));   // its prune
    assert.equal(there(store, blobOf(Buffer.from('made before the second turn\n'))), false);
    assert.equal(there(store, blobOf(Buffer.from('f\n'))), true, 'the kept turn keeps its own');
    assert.equal((await turnsOf(id)).length, 1);

    // a desk that starts again lets go of refs no list keeps
    run(store, 'update-ref', `refs/turn/${id}/deadbeef/a`, t.a);
    execFileSync(process.execPath, ['--input-type=module', '-e', `const t = await import(${JSON.stringify(new URL('./turns.ts', import.meta.url).href)}); t.turnsIn(${JSON.stringify(data)}); await t.shotHere(${JSON.stringify(dir)}, ${JSON.stringify(data)}); process.exit(0);`], { stdio: 'ignore' });
    assert.deepEqual(refs(), [`refs/turn/${id}/${t.k}/a`, `refs/turn/${id}/${t.k}/b`]);
    assert.equal(count(), before);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(data, { recursive: true, force: true }); }
});

test('a run that wrote in the folder while a turn was open makes it "this folder", also when no list showed it at work; not for the run\'s own chat, not by a review', async () => {
  const dir = repo(), data = mkdtempSync(join(tmpdir(), 'desk-turn-run-'));
  const runs: any[] = [];
  turnsIn(data, (id, host, there, since) => wroteBeside(runs, id, host, there, since));
  const part = (step: string, at: number) => ({ step, round: 1, state: 'done', at, end: at + 1, agent: step === 'build' ? 'builder' : undefined });
  const turn = async (id: string, steps: string[]) => {
    runs.length = 0;
    await startTurn(id, dir, '');
    runs.push({ host: '', root: dir, state: 'done', agents: { build: { id: 'builder', n: 1 } }, parts: steps.map((s) => part(s, Date.now())), recipe: ['build', 'test:check', 'review', 'you', 'commit'].map((s) => ({ id: s.split(':')[0], kind: s.split(':')[1] ?? s })) });
    sawAgents('', [{ id, status: 'running', cwd: dir }]);
    writeFileSync(join(dir, `${id}.txt`), 'x\n');
    sawAgents('', [{ id, status: 'idle', cwd: dir }]);
    let l: Awaited<ReturnType<typeof turnsOf>> = [];
    for (let i = 0; i < 100 && !l.length; i++) { await new Promise((r) => setTimeout(r, 50)); l = await turnsOf(id); }
    return l[0]!.shared;
  };
  try {
    assert.equal(await turn('beside', ['build']), true);
    assert.equal(await turn('checked', ['test']), true, 'a check\'s command writes too');
    assert.equal(await turn('builder', ['build']), false, 'its own work');
    assert.equal(await turn('reviewed', ['review', 'you']), false, 'nothing there writes');
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(data, { recursive: true, force: true }); }
});
