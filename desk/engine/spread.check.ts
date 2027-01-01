// node --test desk/engine/spread.check.ts: a helper goes to the machine with the most room, never without the lead's files and never out of a fence, and there the lead tells, hears and closes it as here.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { real, writeBook } from './server/fence.ts';
import { watchAway } from './server/helpers.ts';
import { bindTells, close, flushTells, forgetGone, heldOf, tell } from './server/tell.ts';
import { awayIds, awayOf, bindAway, BRING, busyness, FULL, loadHere, loadOf, newest, placeFor, withAway } from './server/spread.ts';
import { look, start, type ToolAgent, type ToolsPaseo } from './server/tools.ts';

const idle = { load: 1, cores: 10, free: 60, fence: 'fenced' }, busy = { load: 36, cores: 10, free: 60, fence: 'fenced' };
const has = (repo: string, id: string) => { try { execFileSync('git', ['-C', repo, 'cat-file', '-e', id + '^{commit}'], { stdio: 'ignore' }); return true; } catch { return false; } };
function shop(level: 'open' | 'fenced' = 'fenced') {
  const dir = real(mkdtempSync(join(tmpdir(), 'spread-'))), home = join(dir, 'engine'), cwd = join(dir, 'shop'); mkdirSync(home); mkdirSync(cwd);
  const git = (...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main'); writeFileSync(join(cwd, 'a'), '1'); git('add', '.'); git('commit', '-qm', 'x'); const commit = git('rev-parse', 'HEAD');
  writeBook(home, { v: 1, spaces: { [cwd]: { level } } }); bindTells(home); bindAway(home);
  const lead: ToolAgent = { id: 'lead', cwd, title: 'lead', provider: 'toy', model: 'm', parentAgentId: null, status: 'idle', workspaceId: 'w-here' };
  const mini = { load: '2.5 10 70', fence: 'works', tree: 'fenced', root: '/Users/x/shop', commits: [commit], refuses: '', off: false }, made: any[] = [], dropped: string[] = [], sent: string[] = [], here: any[] = [], there: any[] = [];
  const agents = (list: any[], where: string) => ({
    list: async () => list,
    ref: (id: string) => { const a = () => list.find((x) => x.id === id); return {
      refresh: async () => { if (where && mini.off) throw new Error('That machine does not answer'); if (!a()) throw new Error('Agent not found: ' + id); }, current: () => a() ?? null,
      timeline: { refetch: async () => ({ entries: a()?.log ?? [], hasOlder: false }) }, queue: { list: async () => ({ held: false, items: [] }) },
      send: async (t: string) => { sent.push(where + id + ': ' + t); }, setMetadata: async (p: object) => { a().metadata = { ...a().metadata, ...p }; }, archive: async () => { a().archivedAt = 'now'; } }; },
    create: async (o: any) => { if (where && mini.refuses) throw new Error(mini.refuses); const a = { id: o.agentId, cwd: o.cwd, title: o.title ?? null, provider: 'toy', status: 'running', updatedAt: '1', labels: { 'paseo.parent-agent-id': o.parent.agentId ?? o.parent }, metadata: o.metadata, workspaceId: o.workspaceId, log: [] as any[], asked: o }; list.push(a); return a; },
  });
  const providers = { listModes: async () => [{ id: 'default' }] };
  const far = { agents: agents(there, 'mini '), providers,
    projects: { list: async () => ({ projects: [{ projectId: 'p', projectKind: 'git', projectRootPath: mini.root }] }) },
    terminals: { create: async (o: any) => ({ capture: async () => ({ lines: ['', `bk-room ${mini.load} ${o.workspaceId === 'w2' ? mini.tree : mini.fence}.`] }), kill: async () => {} }) },
    workspaces: { list: async () => ({ entries: [{ id: 'w1', projectId: 'p' }] }), archive: async (id: string) => { dropped.push(id); },
      create: async (o: any) => { if (!mini.commits.includes(o.source.refName) && !has(mini.root, o.source.refName)) throw new Error('Base branch not found'); made.push(o.source); return { id: 'w2', directory: '/there/tree' }; } } };
  const raw = { agents: agents(here, ''), providers, workspaces: { list: async () => [], create: async () => ({ id: 'w-tree', directory: cwd }) },
    hosts: { list: async () => ({ self: { serverId: 'mac', label: 'MacBook' }, hosts: [{ serverId: 'm', label: 'Mac mini', enabled: true, status: 'online' }, { serverId: 'o', label: 'Old', enabled: true, status: 'offline' }] }), client: async () => far } } as unknown as ToolsPaseo;
  here.push(lead);
  return { git, home, cwd, lead, mini, made, dropped, sent, here, there, raw, paseo: withAway(raw), place: (o: object, load = busy, open = false) => placeFor(home, raw, lead, o, () => open, async () => load) };
}

test('the load of a machine is read, and room is load for each core and memory', async () => {
  assert.deepEqual(loadOf('x\nbk-room 2.50 10 81 fenced.\n'), { load: 2.5, cores: 10, free: 81, fence: 'fenced' }); assert.equal(loadOf('bk-room  10 81'), null);
  const l = await loadHere(); assert.ok(l && l.cores > 0 && l.free > 0 && l.free <= 100, JSON.stringify(l));
  assert.ok(busyness(busy) > busyness(idle)); assert.equal(busyness({ ...idle, free: 5 }), FULL); assert.ok(busyness(idle, 4) > busyness(idle), 'one that just started counts before the average shows it');
});
test('it goes where there is clearly more room, at the lead\'s own commit', async () => {
  const s = shop(), { place } = await s.place({ tree: true }); assert.equal(place?.host.label, 'Mac mini'); assert.equal(s.made[0].refName, s.mini.commits[0]); assert.equal(place!.cwd, '/there/tree');
  assert.equal((await s.place({ tree: true }, idle)).place, undefined, 'this machine has as much'); s.mini.load = '2.5 10 5'; assert.equal((await s.place({ small: true })).place, undefined, 'no memory there');
  s.mini.load = '30 10 70'; assert.equal((await s.place({ tree: true, machine: 'mac mini' })).place?.host.id, 'm', 'the lead names it'); assert.equal((await s.place({ tree: true, machine: 'here' })).place, undefined);
  await assert.rejects(() => s.place({ machine: 'nas' }), /No such machine connected. There are: here, Mac mini/);
});
test('it stays, and says why: files not committed, a commit that is not there, the lead\'s folder, no fence there', async () => {
  const s = shop(), stays = async (o: object, why: RegExp) => { const r = await s.place(o); assert.equal(r.place, undefined); assert.match(r.note, why); };
  await stays({}, /works in your folder/);
  // the fence there is asked before anything is made, whatever the lead is and also when it names the machine
  s.mini.fence = 'none'; for (const open of [false, true]) for (const machine of [undefined, 'Mac mini']) { const r = await s.place({ tree: true, machine }, busy, open); assert.equal(r.place, undefined); assert.match(r.note, /fence on Mac mini does not answer/); } assert.equal(s.made.length, 0); s.mini.fence = 'works';
  s.mini.tree = 'works'; await stays({ tree: true }, /no fence/); assert.deepEqual(s.dropped, ['w2'], 'the work tree made for it goes again'); s.mini.tree = 'fenced'; assert.match(s.made[0].worktreeSlug, /^helper-[0-9a-f]{10}$/);
  const had = s.mini.commits.splice(0); await stays({ tree: true }, /could not open commit [0-9a-f]{9} \(Base branch not found\), and a fenced chat does not send it/); await stays({ tree: true, machine: 'Mac mini' }, /could not open/); s.mini.commits.push(...had);
  s.git('update-index', '--assume-unchanged', 'a'); await stays({ tree: true }, /told not to compare/); s.git('update-index', '--no-assume-unchanged', 'a');
  s.git('update-index', '--add', '--cacheinfo', '160000,' + s.mini.commits[0] + ',sub'); await stays({ tree: true }, /submodules/); s.git('update-index', '--force-remove', 'sub');
  writeFileSync(join(s.cwd, 'new'), ''); s.git('add', 'new'); await stays({ tree: true }, /1 file is changed and not committed/); s.git('rm', '-q', '--cached', 'new');
  writeFileSync(join(s.cwd, 'a'), '2'); await stays({ tree: true }, /1 file is changed/); await stays({ tree: true, machine: 'Mac mini' }, /1 file is changed/);
});
test('a new work tree starts at the newest of the lead\'s commit and main, here or at origin, and the lead is told which', async () => {
  const s = shop('open'), origin = join(s.home, '..', 'origin.git'), id = (r: string) => s.git('rev-parse', r), asked: any[] = [], make = async (o: any) => { asked.push(o.source); return { id: 'w-tree', directory: s.cwd }; };
  (s.raw.workspaces as any).create = make; const go = () => start(s.home, s.paseo, s.lead, { text: 'Do it', tree: true, machine: 'here' }, { fenced: false, modes: [{ id: 'default' }] });
  const commit = (m: string) => s.git('commit', '-q', '--allow-empty', '-m', m);
  s.git('checkout', '-q', '-b', 'old'); s.git('checkout', '-q', 'main'); commit('newer'); s.git('checkout', '-q', 'old');
  let said = await go(); assert.equal(asked.at(-1).refName, id('main'), 'not the old commit the lead stands at'); assert.match(said, new RegExp(`starts at ${id('main').slice(0, 9)} of \\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d, main\\.$`));
  // origin has more, and nobody fetched it; no hook of the repository runs for that
  execFileSync('git', ['clone', '-q', '--bare', s.cwd, origin]); execFileSync('sh', ['-c', 'c=$(git -c user.name=t -c user.email=t@example.invalid commit-tree -p main -m theirs main^{tree}) && git update-ref refs/heads/main $c'], { cwd: origin });
  s.git('remote', 'add', 'origin', 'file://' + origin); const hook = join(s.cwd, '.git', 'hooks', 'reference-transaction'); mkdirSync(join(hook, '..'), { recursive: true }); writeFileSync(hook, '#!/bin/sh\ntouch ' + join(s.home, 'ran') + '\n'); chmodSync(hook, 0o755);
  const f = await newest(s.cwd); assert.match(f!.said, /origin's main\.$/); assert.equal(f!.commit, id('origin/main')); assert.notEqual(f!.commit, id('main')); assert.ok(!existsSync(join(s.home, 'ran'))); rmSync(hook);
  // parted: the lead's own stays, and it is said
  commit('mine'); said = await go(); assert.equal(asked.at(-1).refName, id('old')); assert.match(said, /your last commit\. It has parted from main and lacks 2 of its commits\.$/);
  s.git('merge', '-q', 'origin/main'); said = await go(); assert.equal(asked.at(-1).refName, id('old')); assert.match(said, /your last commit\.$/, 'ahead of main is no parting');
  // an origin that does not answer stops nothing, and its address is not told; one with no main is no news
  s.git('remote', 'set-url', 'origin', 'https://u:secret@127.0.0.1:1/x'); said = await go(); assert.match(said, /origin could not be asked/); assert.ok(!said.includes('secret'));
  execFileSync('git', ['-C', origin, 'branch', '-m', 'main', 'trunk']); s.git('remote', 'set-url', 'origin', 'file://' + origin); assert.match((await newest(s.cwd))!.said, /your last commit\.$/);
  // the same commit on another machine; and a folder with no commit starts as before
  assert.equal((await s.place({ tree: true, machine: 'Mac mini', commit: s.mini.commits[0] })).place?.commit, s.mini.commits[0]); assert.equal(await newest(s.home), null);
});
test('a commit that is not there is brought over for a lead with no fence, to a ref of its own; else nothing is sent', async () => {
  const s = shop(), there = join(s.home, '..', 'there', 'shop'), at = (...a: string[]) => execFileSync('git', ['-C', there, ...a], { encoding: 'utf8' }).trim(), first = s.mini.commits.splice(0)[0]!, refs = () => at('for-each-ref', '--format=%(refname) %(objectname)');
  mkdirSync(there, { recursive: true }); execFileSync('git', ['clone', '-q', s.cwd, there]); at('remote', 'remove', 'origin'); s.mini.root = there; const was = refs();
  s.git('commit', '-q', '--allow-empty', '-m', 'y'); const id = s.git('rev-parse', 'HEAD'), go = (open: boolean) => s.place({ tree: true }, busy, open), stays = async (open: boolean, why: RegExp) => { const r = await go(open); assert.equal(r.place, undefined); assert.match(r.note, why); assert.equal(refs(), was, 'nothing is there'); assert.ok(!has(there, id)); };
  const to = (v: unknown) => writeFileSync(join(s.home, 'bakery-fence', 'bring.json'), JSON.stringify({ 'Mac mini': v }));
  await stays(true, /no address/); for (const v of ['ext::sh -c true ', '-x', 'https://a.example', 7]) { to(v); await stays(true, /no address/); }
  to('file://'); await stays(false, /a fenced chat does not send it/);
  const hook = join(s.cwd, '.git', 'hooks', 'pre-push'); mkdirSync(join(hook, '..'), { recursive: true }); writeFileSync(hook, '#!/bin/sh\necho "not today" >&2; exit 1\n'); chmodSync(hook, 0o755); await stays(true, /did not go through: not today/);
  writeFileSync(hook, '#!/bin/sh\nsleep 30; exit 0\n'); const ms = BRING.push; BRING.push = 700; const t = Date.now(); await stays(true, /longer than 0.7 seconds/); assert.ok(Date.now() - t < 10_000); BRING.push = ms;
  writeFileSync(hook, '#!/bin/sh\ncat > ' + join(s.home, 'ran') + '\n'); assert.ok((await go(true)).place); assert.ok(existsSync(join(s.home, 'ran')), 'the owner\'s own hook ran');
  assert.deepEqual(refs().split('\n').filter((l) => !was.includes(l)), ['refs/bakery/' + id + ' ' + id]); assert.equal(at('rev-parse', 'HEAD'), first);
  // another project of the same name
  const other = join(s.home, '..', 'else', 'shop'); mkdirSync(other, { recursive: true }); execFileSync('sh', ['-c', 'git init -q -b main && git -c user.name=t -c user.email=t@example.invalid commit -q --allow-empty -m other'], { cwd: other });
  s.mini.root = other; const r = await go(true); assert.equal(r.place, undefined); assert.match(r.note, /shares no branch/); assert.ok(!has(other, id));
});
test('files git does not know yet do not keep it here, and both the lead and the helper are told their names', async () => {
  const s = shop(); mkdirSync(join(s.cwd, 'book')); writeFileSync(join(s.cwd, 'book', 'x'), ''); writeFileSync(join(s.cwd, 'li\nne'), ''); for (const n of ['b', 'c', 'd', 'e']) writeFileSync(join(s.cwd, n), '');
  const said = await start(s.home, s.paseo, s.lead, { text: 'Do it', tree: true, machine: 'Mac mini' }, { fenced: true, modes: [{ id: 'default' }] });
  for (const t of [said, s.there[0].asked.prompt]) { assert.match(t, /does not know them yet \(6\): .*book\/.* and more\./); assert.ok(!t.includes('li\nne')); }
});
test('a helper there is told, heard once and closed from here; a machine that is away loses nothing', async () => {
  const s = shop(), said = await start(s.home, s.paseo, s.lead, { text: 'Do it', title: 'kid', tree: true, machine: 'Mac mini' }, { fenced: true, modes: [{ id: 'default' }] }), id = said.split('\n')[0]!;
  assert.match(said, /runs on Mac mini.*\/there\/tree/); assert.equal(s.here.length, 1); const kid = s.there[0]; assert.equal(kid.id, id); assert.deepEqual(kid.asked.parent, { agentId: 'lead', serverId: 'mac' }); assert.match(kid.asked.prompt, /^Do it\n\n.*bakery_done[^]*\n\nYou run on another machine/); assert.deepEqual(kid.metadata['bakery.tree'], { id: 'w2', path: '/there/tree' });
  assert.match(await look(s.home, s.paseo, s.lead), /kid {2}toy {2}working/);
  await watchAway(s.home, s.paseo); assert.equal(heldOf('lead').length, 0, 'it is at work');
  const words = { type: 'assistant_message', text: 'All done' }; Object.assign(kid, { status: 'idle', updatedAt: '2', log: [{ turnId: 't', item: { type: 'user_message', text: 'Do it' } }, { turnId: 't', item: words }] });
  s.mini.off = true; await watchAway(s.home, s.paseo); await forgetGone(s.paseo); assert.ok(awayOf(id)); assert.match(await tell(s.home, s.paseo, s.lead, { id, text: 'More' }), /waits/); await flushTells(s.paseo); assert.equal(heldOf(id).length, 1, 'kept while it is away');
  s.mini.off = false; await flushTells(s.paseo); assert.match(s.sent.join(), /mini .*More/s); assert.equal(heldOf(id).length, 0);
  await watchAway(s.home, s.paseo); kid.updatedAt = '3'; await watchAway(s.home, s.paseo); await forgetGone(s.paseo); await watchAway(s.home, s.paseo);
  assert.equal(heldOf('lead').length, 1); assert.match(heldOf('lead')[0]!.text, /It has not said it is done\.\nAll done/);
  // It says it is done: the plugin there cleans up and writes that in the chat's own data, and only then it is told; also when the chat is in the archive by then.
  const now = new Date().toISOString(); Object.assign(kid, { updatedAt: now, log: [{ turnId: 'u', item: { type: 'tool_call', name: 'mcp__bakery__bakery_done', status: 'completed' } }] });
  await watchAway(s.home, s.paseo); assert.equal(heldOf('lead').length, 1, 'not before it is cleaned up');
  bindAway(s.home); assert.deepEqual(awayIds(), [id], 'kept over a new start of the plugin');
  assert.match(await close(s.home, s.paseo, s.lead, id), /archive.*work tree on Mac mini with it.*stays, in \/there\/tree/); assert.equal(kid.metadata['bakery.closed'], 'lead');
  kid.metadata['bakery.done'] = { turn: 'u', text: 'Built it', line: 'Stopped 1 program.' }; kid.archivedAt = 'now'; await watchAway(s.home, s.paseo); assert.deepEqual(awayIds(), []);
  assert.equal(heldOf('lead').length, 2); assert.match(heldOf('lead')[1]!.text, /:\nDone\.\nBuilt it\nStopped 1 program\.$/);
});
test('a program that does not start there starts here, and the lead is told', async () => {
  const s = shop(); s.mini.refuses = 'not installed';
  const said = await start(s.home, s.paseo, s.lead, { text: 'Do it', tree: true, machine: 'Mac mini' }, { fenced: true, modes: [{ id: 'default' }] });
  assert.match(said, /runs on this machine: Mac mini did not start it \(not installed\)/); assert.equal(s.here.length, 2); assert.deepEqual(s.dropped, ['w2']); assert.deepEqual(awayIds(), []);
});
