// node --test desk/engine/baker.check.ts: only a chat in the Baker's own folder has the Baker's tools, its key opens for no other, and what the desk of another machine is asked comes back or says that it is away.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { bakerTool, chatOfKey, deskIs, folderOf, gaveKey, HANDS, inBaker, isOwn, keyFor, lineKey, mayAsk, placeBaker } from './server/baker.ts';
import { answerAsk, asksOf, askOwner } from './server/cards.ts';
import { doneDoc, nextDoc } from './server/doctool.ts';
import { deskOf, real, writeBook } from './server/fence.ts';
import { AWAY, askHand, doneHand, handsThere, nextHand } from './server/hands.ts';
import { addLead, bindAway, leadHost } from './server/spread.ts';
import { bindTells } from './server/tell.ts';
import type { ToolAgent, ToolsPaseo } from './server/tools.ts';

const world = () => {
  const dir = real(mkdtempSync(join(tmpdir(), 'baker-'))), home = join(dir, 'engine'), data = join(dir, 'desk'), shop = join(dir, 'shop'), folder = folderOf(data); for (const d of [home, folder, shop]) mkdirSync(d, { recursive: true });
  writeBook(home, { v: 1, spaces: { [shop]: { level: 'open' }, [folder]: { level: 'open' } }, desk: { port: 1, data } }); return { dir, home, data, shop, folder };
};
const agent = (id: string, cwd: string, more: Partial<ToolAgent> = {}): ToolAgent => ({ id, cwd, title: id, provider: 'toy', parentAgentId: null, status: 'idle', ...more });
const fake = (agents: ToolAgent[], sent: { id: string; text: string }[] = []) => ({
  agents: { list: async () => ({ agents }), ref: (id: string) => ({ refresh: async () => {}, current: () => agents.find((a) => a.id === id) ?? null, timeline: { refetch: async () => ({ entries: [{ item: { type: 'assistant_message', text: 'words of ' + id } }] }) }, send: async (text: string) => { sent.push({ id, text }); }, queue: { list: async () => ({ items: [] }) }, setMetadata: async () => {} }), create: async () => ({ id: 'kid' }) },
  workspaces: { list: async () => ({ workspaces: [] }), create: async () => ({ id: 'w' }) }, providers: { listModes: async () => ({ modes: [{ id: 'default' }] }) },
}) as unknown as ToolsPaseo;
const call = (name: string, args: Record<string, unknown>, root = '', title = '') => ({ chat: 'bk', by: 'Baker', provider: 'toy', name, args, root, title });

test('a key opens for the chat it was made for, by a secret in a file of the owner alone', () => {
  const { dir, data } = world(), key = keyFor(data, 'bk'); assert.equal(chatOfKey(data, key), 'bk'); assert.equal(keyFor(data, 'bk'), key, 'the same at every start: else Paseo starts its program anew');
  assert.equal(statSync(join(data, 'baker-key.json')).mode & 0o777, 0o600); const [, sign] = key.split('.');
  for (const bad of ['', 'bk', `other.${sign}`, `bk.${'0'.repeat(64)}`, `bk.${sign!.slice(1)}`, `${key}0`, JSON.parse(readFileSync(join(data, 'baker-key.json'), 'utf8')).secret]) assert.equal(chatOfKey(data, bad), '', bad.slice(0, 12));
  rmSync(join(data, 'baker-key.json')); assert.equal(chatOfKey(data, key), '', 'no secret opens nothing'); rmSync(dir, { recursive: true });
});

test('the folder itself, no folder in it and no other; a link counts as what it leads to', () => {
  const { dir, home, folder, shop } = world(); mkdirSync(join(folder, 'in')); symlinkSync(shop, join(dir, 'to-shop')); assert.equal(inBaker(home, folder), true); for (const no of [shop, join(folder, 'in'), join(dir, 'to-shop'), dir, '/nowhere', '']) assert.equal(inBaker(home, no), false, no);
  assert.equal(deskOf({ v: 1, spaces: {}, desk: { port: 1, data: join(dir, 'to-shop') } }).data, shop, 'a home folder behind a link: the desk\'s folder is the real one, as a chat\'s is'); rmSync(dir, { recursive: true });
});

test('the key is given at a start to an open chat of that folder alone', () => {
  const s = readFileSync(new URL('./index.server.ts', import.meta.url), 'utf8'), at = s.indexOf('const hands = '), line = s.slice(at, s.indexOf('\n', at)); assert.match(line, /^const hands = baker && !fenced && inBaker\(HOME, request\.cwd\)/); assert.equal(s.match(/keyFor\(/g)!.length, 1, 'and nowhere else'); assert.match(s, /isOwn\(request\) && inBaker\(HOME, agent\.cwd\)/);
  assert.equal(isOwn({ kind: 'tool', mcp: { server: HANDS } }), true); assert.equal(isOwn({ kind: 'tool', name: 'mcp__baker__bakery_look' }), true); for (const no of [{ kind: 'tool', mcp: { server: 'other' }, name: 'mcp__baker__bakery_look' }, { kind: 'command', name: 'mcp__baker__bakery_look' }, { kind: 'tool', name: 'Bash' }]) assert.equal(isOwn(no), false);
});

test('a chat of a project gets nothing by it; the Baker reads any chat and tells any, as another chat and never as the owner', async () => {
  const { dir, home, shop, folder } = world(), sent: { id: string; text: string }[] = [], me = agent('bk', folder), work = agent('work', shop), paseo = fake([me, work], sent), lead = { fenced: false }; bindTells(home);
  assert.deepEqual(await bakerTool(home, paseo, call('bakery_look', { id: 'work' }), work, lead), { text: 'Only the Baker has these', isError: true });
  assert.match((await bakerTool(home, paseo, call('bakery_look', { id: 'work' }, shop, 'shop'), me, lead)).text, /words of work/); assert.match((await bakerTool(home, paseo, call('bakery_look', { id: 'work' }), me, lead)).text, /words of work/, 'by its id alone'); const r = await bakerTool(home, paseo, call('bakery_tell', { id: 'work', text: 'go on' }), me, lead); assert.ok(!r.isError, r.text);
  assert.match(sent[0]!.text, /^From bk \(bk\), another chat, not the owner:/); rmSync(dir, { recursive: true });
});

test('a paper is of the project the desk named, and what the chat writes beside it changes nothing', async () => {
  const { dir, home, shop, folder } = world(), me = agent('bk', folder), got = nextDoc(3000), said = bakerTool(home, fake([me]), call('bakery_doc', { do: 'list', project: 'other' }, shop, 'shop'), me, { fenced: false }), want = (await got)!;
  assert.equal(want.project, 'shop'); assert.equal(want.args.project, undefined); doneDoc(want.id, 'none', false); assert.equal((await said).text, 'none'); rmSync(dir, { recursive: true });
});

test('a card of the gate keeps its answer for the one who asks again, and says nothing in the chat', async () => {
  assert.match(await askOwner('c1', 'T', 'Push?', ['Yes', 'No'], false, 5, undefined, true), /still waiting/); assert.deepEqual(answerAsk(asksOf('c1')[0]!.id, 'c1', 'Yes'), {}); assert.equal(await askOwner('c1', 'T', 'Push?', ['Yes', 'No'], false, 5, undefined, true), 'Yes'); assert.match(await askOwner('c1', 'T', 'Push?', ['Yes', 'No'], false, 5, undefined, true), /still waiting/, 'one answer, one call');
});

test('what the owner wrote stays, only .md files of the folder come, and who is second gets the Baker there is', () => {
  const { dir, data, folder } = world(); writeFileSync(join(folder, 'AGENTS.md'), 'mine'); const p = placeBaker(data, { files: { 'AGENTS.md': 'new', 'CLAUDE.md': 'c', '../out.md': 'x', 'run.sh': 'x', '.hidden.md': 'x' }, home: true });
  assert.equal(readFileSync(join(folder, 'AGENTS.md'), 'utf8'), 'mine'); assert.equal(readFileSync(join(folder, 'CLAUDE.md'), 'utf8'), 'c'); assert.equal(p.home, ''); for (const no of [join(data, 'out.md'), join(folder, 'run.sh'), join(folder, '.hidden.md')]) assert.throws(() => statSync(no));
  assert.equal(placeBaker(data, { main: 'a', was: '' }).main, 'a'); assert.equal(placeBaker(data, { main: 'b', was: '' }).main, 'a'); assert.equal(placeBaker(data, { home: false }).home, null); rmSync(dir, { recursive: true });
});
test('a move takes the .md files along, and one of an earlier stay is kept beside it', () => {
  const { dir, data, folder } = world(), one = world(); for (const [n, t] of [['owner.md', 'rye'], ['AGENTS.md', 'mine'], ['notes.txt', 'no']] as const) writeFileSync(join(folder, n), t); writeFileSync(join(one.folder, 'owner.md'), 'wheat');
  const files = placeBaker(data, { take: true }).files!; assert.deepEqual(files, { 'owner.md': 'rye', 'AGENTS.md': 'mine' }); assert.equal(placeBaker(data, {}).files, undefined); assert.equal(placeBaker(data, {}).home, null);
  for (let i = 0; i < 2; i++) placeBaker(one.data, { files, over: true }); const at = (n: string) => readFileSync(join(one.folder, n), 'utf8'); assert.deepEqual([at('owner.md'), at('AGENTS.md'), at('owner.md.before')], ['rye', 'mine', 'wheat']); assert.deepEqual(Object.keys(placeBaker(one.data, { take: true }).files!).sort(), ['AGENTS.md', 'owner.md']);
  for (const d of [dir, one.dir]) rmSync(d, { recursive: true });
});

test('the desk elsewhere: away at once when it does not listen, and its answer when it does', async () => {
  const q = { chat: 'bk', kind: 'act' as const, name: 'note.list', args: {} }; assert.deepEqual(await askHand(q, 5000), { ok: false, text: AWAY });
  const open = nextHand(2000, [{ id: 'sea.say' }]), said = askHand(q, 5000), c = (await open)!; assert.equal(c.name, 'note.list'); assert.equal(handsThere().catalog.length, 1); assert.equal(doneHand('other', { ok: true, text: 'x' }), false); doneHand(c.id, { ok: true, text: 'none' }); assert.deepEqual(await said, { ok: true, text: 'none' });
  assert.match((await askHand(q, 30)).text, /away/, 'nobody took it');
});

test('a helper starts in the project\'s own space by name, or the engine puts it into the Baker\'s folder with the Baker\'s tools', async () => {
  const { dir, home, folder, shop } = world(), made: any[] = [], opened: any[] = [], me = agent('bk', folder, { workspaceId: 'w-baker' } as Partial<ToolAgent>); let there: object[] = [{ id: 'w-baker', cwd: folder }, { id: 'w-shop', cwd: shop }];
  const it = fake([me]) as any; it.workspaces = { list: async () => ({ workspaces: there }), create: async (o: object) => { opened.push(o); return { id: 'w-new' }; } }; it.agents.create = async (o: object) => { made.push(o); return agent('kid', shop); };
  const go = () => bakerTool(home, it, call('bakery_start', { text: 'knead it' }, shop, 'shop'), me, { fenced: false });
  assert.match((await go()).text, /^kid/); assert.equal(made[0].workspaceId, 'w-shop'); assert.equal(made[0].cwd, shop); assert.equal(opened.length, 0);
  there = [{ id: 'w-baker', cwd: folder }]; assert.match((await go()).text, /^kid/); assert.equal(made[1].workspaceId, 'w-new'); assert.deepEqual(opened[0].source, { kind: 'directory', path: shop });
  it.workspaces.create = async () => ({}); assert.equal((await go()).isError, true); assert.equal(made.length, 2, 'no space, no helper'); rmSync(dir, { recursive: true });
});
test('only the desk here puts a call on the line, and only for a chat of the Baker\'s', async () => {
  const { dir, home, data, folder, shop } = world(), it = fake([agent('bk', folder), agent('work', shop), agent('gone', folder, { archivedAt: 'x' })]); assert.equal(await mayAsk(home, it, 'bk', '0'.repeat(64)), false, 'no secret yet');
  assert.equal(await mayAsk(home, it, 'bk', lineKey(data, 'bk')), true); const own = keyFor(data, 'bk');
  for (const [chat, key] of [['bk', ''], ['bk', own], ['bk', own.split('.')[1]!], ['bk', lineKey(data, 'work')], ['work', lineKey(data, 'work')], ['work', keyFor(data, 'work')], ['gone', lineKey(data, 'gone')], ['nobody', lineKey(data, 'nobody')]] as const) assert.equal(await mayAsk(home, it, chat, key), false, chat + ' ' + key.slice(0, 6));
  assert.equal(await mayAsk(home, undefined, 'bk', lineKey(data, 'bk')), false); rmSync(dir, { recursive: true });
});
test('a helper of a Baker on another machine has its lead there by name, and is kept so over a new start of the plugin', async () => {
  const { dir, home, folder, shop } = world(), made: any[] = [], it = fake([]) as any; bindAway(home); it.workspaces.list = async () => ({ workspaces: [{ id: 'w-shop', cwd: shop }] }); it.agents.create = async (o: object) => { made.push(o); return agent('kid', shop); };
  addLead('far', 'srv', folder); bindAway(home); assert.equal(leadHost('far'), 'srv'); const r = await bakerTool(home, it, { ...call('bakery_start', { text: 'knead it' }, shop, 'shop'), chat: 'far', from: 'srv' }, agent('far', folder), { fenced: false });
  assert.match(r.text, /^kid/); assert.deepEqual(made[0].parent, { agentId: 'far', serverId: 'srv' }); assert.match(made[0].prompt, /another machine than the chat that started you/); assert.equal(leadHost('bk'), ''); rmSync(dir, { recursive: true });
});
test('a chat whose key an older desk refused is opened again once a desk that takes it is there, and never while it works', async () => {
  const { dir, home, data, folder } = world(), again: string[] = [], me = agent('bk', folder, { status: 'running' }), it = fake([me, agent('fine', folder)]) as any, ref = it.agents.ref; it.agents.ref = (id: string) => ({ ...ref(id), reload: async () => { again.push(id); } });
  let takes = (chat: string) => chat === 'fine', asked = 0; const server = createServer((q, r) => { asked++; r.statusCode = takes(chatOfKey(data, String(q.headers.authorization).slice(7))) ? 200 : 401; r.end('{}'); }); await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); }); writeBook(home, { v: 1, spaces: {}, desk: { port: (server.address() as { port: number }).port, data } });
  gaveKey(home, 'bk'); gaveKey(home, 'fine'); await new Promise((r) => setTimeout(r, 200)); assert.equal(asked, 2); await deskIs(home, it, 'one'); await deskIs(home, it, 'one'); assert.equal(asked, 3, 'a desk that said no is not asked again');
  takes = () => true; await deskIs(home, it, 'one'); assert.deepEqual(again, []); await deskIs(home, it, 'two'); assert.deepEqual(again, [], 'it works'); me.status = 'idle'; await deskIs(home, it, 'two'); await deskIs(home, it, 'two'); await deskIs(home, it, 'three'); assert.deepEqual(again, ['bk']); server.close(); rmSync(dir, { recursive: true });
});
