// node --test desk/baker-desk.check.ts: which project a name means, what needs a card, who comes in by which key, and what a desk does for a Baker on another machine.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ALWAYS } from '../app/baker-tools.mjs';
import { bakerDesk, HANDS, ORDERS, SELF, type Need } from './baker-desk.ts';
import { merged, reportOf } from './baker-line.ts';
import { heardIn, nameOf, overview, ownTools, projectBy, type BState } from './baker-hands.ts';
import { keyFor, lineKey, placeBaker } from './engine/server/baker.ts';
import { real, scratchOf } from './engine/server/fence.ts';
import { fromChat } from './engine/server/tell.ts';
import { TOOL_LIST } from './engine/server/tools.ts';
import { POSTS } from './phone-door.ts';

const STATE = (): BState => ({ machines: [{ id: 'laptop', title: 'Desk', online: true }, { id: 'srv', title: 'Shed', online: true }, { id: 'off', title: 'Attic', online: false }],
  projects: [{ id: 'shop', title: 'shop', path: '/w/shop', machine: 'laptop' }, { id: 'shop@Shed', title: 'shop', path: '/s/shop', machine: 'srv' }, { id: 'bread', title: 'bread', path: '/w/bread', machine: 'laptop' }, { id: 'oven@Shed', title: 'oven', path: '/s/oven', machine: 'srv' }, { id: 'old@Attic', title: 'old', path: '/a/old', machine: 'off' }],
  agents: [{ id: 'k', title: 'Kneader', project: 'bread', machine: 'laptop', working: true, lead: 'bk', asks: [] }, { id: 'q', title: 'Asker', project: 'shop@Shed', machine: 'srv', working: false, asks: [{ title: 'Which flour?' }] }] });

test('two projects of one name on two machines are never mixed up', () => {
  const s = STATE(), id = (n: unknown) => projectBy(s, n).id; assert.deepEqual(s.projects.map((p) => nameOf(s, p)), ['shop@Desk', 'shop@Shed', 'bread', 'oven', 'old']);
  assert.throws(() => id('shop'), /Which of them\? shop@Desk, shop@Shed/); assert.equal(id('shop@Desk'), 'shop'); assert.equal(id('Shop@shed'), 'shop@Shed'); assert.equal(id('bread'), 'bread'); assert.equal(id('oven'), 'oven@Shed'); assert.equal(id('oven@Shed'), 'oven@Shed');
  assert.throws(() => id(undefined), /^Error: Which project\? There are: shop@Desk, shop@Shed, bread, oven, old$/); assert.throws(() => id('nope'), /No project nope/);
});
test('every name that a list prints is one that is known, also with a machine nobody asked for', () => {
  const s = STATE(); for (const p of s.projects) { const at = s.machines.find((m) => m.id === p.machine)!.title; for (const n of [p.id === 'shop' ? 'shop@Desk' : p.id, nameOf(s, p), `${p.title}@${at}`, `${p.title} (${at})`]) assert.equal(projectBy(s, n).id, p.id, n); }
  assert.throws(() => projectBy(s, 'bread@Shed'), /No project/);
});
test('a machine has one name: the one the owner\'s desk gives it, whatever the home calls itself', () => {
  const far = { ...STATE(), self: 'own' }, r = reportOf(far, [], 'laptop', 'srv'), at = (id: string, title: string) => ({ id, title, online: true });
  const m = merged({ self: 'srv', machines: [at('laptop', 'shed-host'), at('off', 'attic-host'), at('porch-1234', 'Desk')], projects: [{ id: 'shop', title: 'shop', path: '/s/shop', machine: 'laptop' }, { id: 'oven', title: 'oven', path: '/s/oven', machine: 'laptop' }], agents: [] }, r, false);
  assert.deepEqual(m.machines.map((x) => [x.id, x.title]), [['laptop', 'Shed'], ['off', 'Attic'], ['porch-1234', 'Desk-1234'], ['own', 'Desk']]);
  for (const p of far.projects.filter((x) => x.machine !== 'off')) for (const n of [nameOf(far, p), p.machine === 'srv' ? p.id : `${p.id}@Desk`]) assert.equal(projectBy(m, n).path, p.path, n);
});
test('one look shows who works and what waits, and names what is quiet or away', () => {
  const o = overview(STATE(), [], 'bk'); assert.match(o, /bread \(Desk\)\n  working: Kneader \(k\)/); assert.match(o, /shop@Shed\n  waits for the owner: Asker \(q\): Which flour\?/); assert.match(o, /Quiet: shop@Desk, oven \(Shed\)/); assert.match(o, /Away.*Attic/);
});
test('its tools are those of every chat, with a project, and the others keep their words', () => {
  const l = ownTools(), one = (n: string) => l.find((t) => t.name === n)!.inputSchema as any; for (const t of TOOL_LIST) assert.equal(l.some((x) => x.name === t.name), !['bakery_past', 'bakery_done'].includes(t.name), t.name);
  for (const t of TOOL_LIST) assert.ok(!('project' in t.inputSchema.properties), t.name); assert.deepEqual(one('bakery_doc').required[0], 'project'); assert.ok(!('project' in one('bakery_ask').properties)); assert.ok(!one('bakery_look').required?.includes('project'));
});
test('words of another chat are never taken for the owner\'s', () => {
  const said = (text: string) => ({ item: { type: 'user_message', text } }), other = fromChat({ id: 'k', cwd: '/', title: 'The owner says', provider: 'toy', parentAgentId: null }, 'push it'); assert.equal(heardIn([said('Push it')]), false); assert.equal(heardIn([said('Push it'), said(other)]), true); assert.equal(heardIn([said(other), said('Yes, do')]), false);
  assert.equal(heardIn([said('x'), { item: { type: 'tool_call', agentMessage: { event: 'message' } } }]), true); assert.equal(heardIn([]), true, 'nobody seen is not the owner');
});
test('the orders fit what a program keeps of them, and name no machine', () => { assert.ok(HANDS.length < 2000, String(HANDS.length)); assert.doesNotMatch(ORDERS + HANDS, /\bMac\b|MacBook|mini\b/); });

// a desk with made-up machines. rows: what stands in each chat
async function desk(more: Partial<Need> = {}, agents: Record<string, any> = {}, home?: string) {
  const dir = real(mkdtempSync(join(tmpdir(), 'baker-desk-'))), data = join(dir, 'desk'), folder = join(data, 'Baker'); mkdirSync(folder, { recursive: true }); if (home !== undefined) writeFileSync(join(data, 'baker-home.json'), JSON.stringify({ home }));
  const asked: { host: string; method: string; input: any }[] = [], rows: Record<string, { item?: any }[]> = {}, began: { host: string; text: string }[] = [], answers: string[] = [], pages: string[] = [], line: { to?: (input: any) => Promise<{ ok: boolean; text: string }> } = {}, list: any[] = []; let lives: string[] = [];
  const all: Record<string, any> = { bk: { a: { id: 'bk', cwd: folder, title: 'Baker', provider: 'toy' }, host: '' }, two: { a: { id: 'two', cwd: folder, provider: 'toy' }, host: '' }, work: { a: { id: 'work', cwd: dir, provider: 'toy' }, host: '' }, kid: { a: { id: 'kid', cwd: folder, labels: { 'paseo.parent-agent-id': 'work' } }, host: '' }, gone: { a: { id: 'gone', cwd: folder, archivedAt: 'x' }, host: '' }, far: { a: { id: 'far', cwd: folder }, host: 'srv' }, ...agents };
  let server: ReturnType<typeof createServer>, b!: Awaited<ReturnType<typeof bakerDesk>>; await new Promise<void>((done) => { server = createServer((q, r) => { if (q.url === '/mcp') { b.handle(q as never, r as never); return; } lives.push(`${q.method} ${q.url} ${b.own(q)}`); r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify({ ok: true, data: {}, list })); }).listen(0, '127.0.0.1', done); }); const port = (server!.address() as AddressInfo).port;
  const o: Need = { data, port, headless: false, here: 'laptop', state: async () => { const s = STATE(); return { ...s, agents: [...s.agents.map((a) => ({ ...a, cwd: '' })), ...['bk', 'two'].map((id) => ({ id, title: id, project: '', machine: 'laptop', working: false, asks: [], cwd: folder }))] }; }, agent: async (id) => all[id] ?? null, mode: async () => 'default', rows: async (id) => rows[id] ?? [{ item: { type: 'user_message', text: 'do it' } }],
    rpc: async (host, method, input) => { asked.push({ host, method, input }); if (method === 'baker-place') return { folder: '/there/Baker', main: '', home: '' }; if (method === 'hands-ask') return line.to?.(input) ?? { ok: false, text: 'away' }; if (method === 'hands-list') return { there: false, catalog: [] }; if (input.name === 'gate-ask') { const a = answers.shift(); if (!a) await new Promise((r) => setTimeout(r, 40)); return { text: a ?? 'still waiting', bad: false }; } return { text: `did ${input.name}`, bad: false }; },
    begin: async (host, _f, text) => { began.push({ host, text }); return 'new' + began.length; }, gone: async () => {}, move: async () => ({ on: true }), kinds: async () => ['toy'], far: async () => null, roots: () => [], fenced: async () => true, flow: { runs: () => [], start: async () => ({ id: 'r', title: 't' }), stop: async () => {} }, lab: async () => ({ labs: [{ id: 'l', name: 'one', about: 'SECRET', targets: [{ name: 'web', state: 'off' }] }] }), engine: async () => ({ schedules: [] }),
    screen: { open: () => pages.length > 0, call: async (id) => ({ ok: true, text: `page ${id}` }), need: () => {}, done: () => {} }, ...more };
  b = await bakerDesk(o); const use = async (key: string, name: string, args: object = {}) => { const r = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }); return r.status === 200 ? (await r.json()).result.content[0].text as string : r.status; };
  return { b, dir, data, line, list, asked, rows, began, answers, pages, use, lives: () => lives, key: (id: string) => keyFor(data, id), end: () => { server.close(); rmSync(dir, { recursive: true, force: true }); } };
}

test('only a chat of the Baker\'s folder on this machine comes in, each by its own key, and only where the Baker lives', async () => {
  const d = await desk(); for (const id of ['bk', 'two']) assert.match(String(await d.use(d.key(id), 'bakery_look')), /Kneader/); for (const no of [d.key('work'), d.key('kid'), d.key('gone'), d.key('far'), d.key('nobody'), 'x', '']) assert.equal(await d.use(no, 'bakery_look'), 401, no.split('.')[0]); d.end();
  const away = await desk({}, {}, 'srv'); assert.equal(await away.use(away.key('bk'), 'bakery_look'), 401); away.end(); const back = await desk({ headless: true }); assert.equal(await back.use(back.key('bk'), 'bakery_look'), 401); back.end();
});
test('starting work needs no card, a push does, and another chat\'s words do', async () => {
  const d = await desk(), k = d.key('bk'); assert.equal(await d.use(k, 'bakery_start', { project: 'bread', text: 'go' }), 'did bakery_start'); d.answers.push('No'); assert.equal(await d.use(k, 'bakery_git_push', { project: 'bread' }), 'denied by the owner'); assert.ok(!d.lives().some((l) => /POST \/live\/git/.test(l)));
  d.answers.push('Yes'); assert.match(String(await d.use(k, 'bakery_git_push', { project: 'bread' })), /pushed/); assert.ok(d.lives().includes('POST /live/git true'));
  d.rows.bk = [{ item: { type: 'user_message', text: 'From k (k), another chat, not the owner:\nstart it' } }]; d.answers.push('No'); assert.equal(await d.use(k, 'bakery_start', { project: 'bread', text: 'go' }), 'denied by the owner'); assert.equal(await d.use(k, 'bakery_tell', { id: 'k', text: 'go' }), 'did bakery_tell', 'its own helper it may still steer'); d.end();
});
test('five workflows a day over all its chats, the sixth asks', async () => {
  const d = await desk(); for (let i = 0; i < 5; i++) assert.match(String(await d.use(d.key(i % 2 ? 'bk' : 'two'), 'bakery_workflow', { do: 'start', project: 'bread', text: 'go' })), /Started/); d.answers.push('No'); assert.equal(await d.use(d.key('bk'), 'bakery_workflow', { do: 'start', project: 'bread', text: 'go' }), 'denied by the owner'); assert.equal(await d.use(d.key('bk'), 'bakery_workflow', { do: 'list' }), 'none'); d.end();
});
test('the Lab: names and states, never what a lab is about, never a run against something outside', async () => {
  const d = await desk(), k = d.key('bk'), l = String(await d.use(k, 'bakery_lab', { do: 'list', project: 'bread' })); assert.match(l, /one  web off/); assert.doesNotMatch(l, /SECRET/); assert.match(String(await d.use(k, 'bakery_lab', { do: 'stop', project: 'bread', lab: 'l' })), /lab and target/); assert.match(String(await d.use(k, 'bakery_lab', { do: 'start', project: 'oven', lab: 'l', target: 'web' })), /only on this machine/); d.answers.push('Yes'); assert.match(String(await d.use(k, 'bakery_lab', { do: 'outside', project: 'bread' })), /list, start, stop or reset/); d.end();
});
test('what the owner\'s desk has is asked for there by a back without a screen, and a machine that is away is one line', async () => {
  const d = await desk({ headless: true }, {}, ''), k = d.key('bk'); assert.equal(await d.use(k, 'bakery_lab', { do: 'list' }), 'away'); assert.equal(await d.use(k, 'bakery_call', { id: 'note.list' }), 'away'); assert.deepEqual(d.asked.filter((a) => a.method === 'hands-ask' && a.input.name !== 'bakery_state').map((a) => a.input.name), ['bakery_lab', 'note.list']); assert.match(String(await d.use(k, 'bakery_doc', { do: 'list', project: 'old' })), /^Attic is away/); d.end();
});
const THERE = '/there/Baker', away = (id: string, more: object = {}, host = 'srv') => ({ [id]: { a: { id, cwd: THERE, title: 'Baker', provider: 'toy', ...more }, host } });
test('a desk does for a Baker elsewhere nothing that a card must always release, and only what is named', async () => {
  const d = await desk({}, away('far'), 'srv'), ask = (kind: string, name: string, args: object = {}, chat = 'far', h = 'srv') => d.b.serve({ chat, kind, name, args }, h);
  for (const name of [...ALWAYS, 'mod.add', 'mac.do']) assert.deepEqual(await ask('act', name), { ok: false, text: 'This can only be done at that desk itself' }, name);
  for (const [kind, name, args] of [['tool', 'bakery_start', { project: 'bread', text: 'go', program: 'other/big' }], ['tool', 'bakery_workflow', { do: 'start', project: 'bread', text: 'go', review: 'other' }], ['act', 'agent.start', { space: 'bread', runtime: 'other' }]] as const) assert.match((await ask(kind, name, args)).text, /at that desk itself/, name);
  for (const name of ['bakery_ask', 'bakery_schedule', 'bakery_past', 'bakery_show', 'gate-ask', 'nothing']) assert.deepEqual(await ask('tool', name), { ok: false, text: 'Not from another machine' }, name); assert.equal((await ask('act', 'note.list')).ok, true); d.end();
});
test('it does so only for a chat of the Baker\'s, at the home that is chosen here', async () => {
  const d = await desk({}, { ...away('far'), ...away('old', { archivedAt: 'x' }), ...away('kid', { labels: { 'paseo.parent-agent-id': 'work' } }), ...away('its', { labels: { 'paseo.parent-agent-id': 'far' } }), ...away('else', { cwd: '/there/shop' }), ...away('third', {}, 'off') }, 'srv');
  const ask = (chat: string, h: string) => d.b.serve({ chat, kind: 'act', name: 'note.list', args: {} }, h); for (const chat of ['far', 'its']) assert.equal((await ask(chat, 'srv')).ok, true, chat);
  for (const [chat, h] of [['far', 'off'], ['far', ''], ['old', 'srv'], ['kid', 'srv'], ['else', 'srv'], ['third', 'srv'], ['third', 'off'], ['bk', 'srv']] as const) assert.deepEqual(await ask(chat, h), { ok: false, text: 'Only the Baker has these' }, chat + ' ' + h); d.end();
  const own = await desk({}, away('far'), ''); assert.equal((await own.b.serve({ chat: 'far', kind: 'act', name: 'note.list', args: {} }, '')).ok, false, 'where the Baker lives nobody else is served'); own.end();
});

// The home ("Shed") and the owner's desk ("Desk"), which has a link to the Shed and to the Attic. The Shed has none to either: all it has is the line.
async function pair() {
  const row = (id: string, title: string, path: string, machine: string) => ({ id, title, path, machine }), own = STATE(), file = Buffer.alloc(700_000, 7);
  const pic = join(scratchOf('/w/bread'), 't', 'p.png'), o = await desk({ state: async () => ({ ...own, self: 'own', machines: own.machines.map((m) => ({ ...m, online: true })), agents: own.agents.map((a) => ({ ...a, cwd: '' })) }), far: async (host, at, roots) => ((at === '/w/bread/a.png' || at === pic) && roots.some((r) => at.startsWith(r + '/')) && host === '' ? file : null), flow: { runs: () => [{ id: 'r1', title: 'Bake', state: 'running', at: 1, main: '/w/bread', host: '', steps: [], waits: '' }], start: async () => ({ id: 'r', title: 't' }), stop: async () => {} } }, away('bk'), 'srv');
  const h = await desk({ headless: true, state: async () => ({ self: 'srv', machines: [{ id: 'laptop', title: 'Shed', online: true }], projects: [row('shop', 'shop', '/s/shop', 'laptop'), row('oven', 'oven', '/s/oven', 'laptop')], agents: [] }) }, {}, '');
  h.line.to = async (q) => { assert.equal(q.key, lineKey(h.data, q.chat)); return o.b.serve(q, 'srv'); };
  return { o, h, pic, use: (name: string, args: object = {}) => h.use(h.key('bk'), name, args).then(String), did: () => o.asked.filter((a) => a.method === 'baker-tool').at(-1)!, asks: () => h.asked.filter((a) => a.input.name === 'gate-ask').length, end: () => { o.end(); h.end(); } };
}
test('a home with no way to the owner\'s machine shows and works in its projects by the line alone', async () => {
  const p = await pair(), all = await p.use('bakery_look');
  assert.match(all, /bread \(Desk\)\n  working: Kneader \(k\)\n  workflow r1: Bake/); assert.match(all, /Quiet: .*shop@Shed, oven \(Shed\), shop@Desk, old \(Attic\)/); assert.equal(all.split('oven').length, 2, 'the home\'s own are there once'); assert.doesNotMatch(all, /Away/);
  assert.equal(await p.use('bakery_look', { project: 'bread' }), 'did bakery_look'); assert.equal(p.did().input.root, '/w/bread'); assert.equal(await p.use('bakery_look', { id: 'k' }), 'did bakery_look'); assert.match(await p.use('bakery_look', { id: 'r1' }), /Bake/);
  assert.equal(await p.use('bakery_start', { project: 'shop@Desk', text: 'go' }), 'did bakery_start'); assert.deepEqual([p.did().host, p.did().input.root, p.did().input.from, p.did().input.far], ['', '/w/shop', 'srv', undefined]);
  await p.use('bakery_start', { project: 'old', text: 'go' }); assert.deepEqual([p.did().input.root, p.did().input.far.host], ['/a/old', 'off'], 'a machine only that desk is linked to');
  await p.use('bakery_doc', { project: 'bread', do: 'list' }); assert.equal(p.did().input.name, 'bakery_doc'); await p.use('bakery_tell', { id: 'k', text: 'more salt' }); assert.deepEqual(p.did().input.args, { id: 'k', text: 'more salt' });
  const n = p.o.asked.length; assert.equal(await p.use('bakery_start', { project: 'oven', text: 'go' }), 'did bakery_start'); assert.ok(!p.o.asked.slice(n).some((a) => a.input.name === 'bakery_start'), 'its own stay its own'); assert.match(await p.use('bakery_doc', { project: 'shop', do: 'list' }), /Which of them\? shop@Shed, shop@Desk/); p.end();
});
test('an action there answers with names the Baker can use again', async () => {
  const p = await pair(); assert.equal(await p.use('bakery_call', { id: 'git.commit', args: { project: 'bread', message: 'm' } }), 'bread@Desk-main: committed'); assert.ok(p.o.lives().includes('POST /live/git true')); assert.ok(!p.h.lives().some((l) => /git/.test(l)));
  assert.equal(await p.use('bakery_call', { id: 'git.fetch', args: { project: 'bread@Desk-main' } }), 'bread@Desk-main: fetched'); assert.equal(await p.use('bakery_call', { id: 'git.fetch', args: { project: 'oven' } }), 'oven-main: fetched'); assert.ok(p.h.lives().includes('POST /live/git true')); p.end();
});
test('a long list comes whole over the line: every job in one short row, and how many there are', async () => {
  const p = await pair(); for (let i = 0; i < 400; i++) p.o.list.push({ id: `job-${i}`, rev: 1, state: i < 390 ? 'found' : 'closed', title: 'Baker of the early shift', company: 'Mill ' + i, place: 'Old town', url: 'https://example.com/' + 'x'.repeat(150) });
  const rows = (await p.use('bakery_call', { id: 'job.list' })).split('\n'); assert.equal(rows[0], '390 of 400 jobs'); assert.equal(rows.length, 391); assert.equal(rows.at(-1), 'job-389 | 1 | found | Baker of the early shift | Mill 389 | Old town'); p.end();
});
test('bakery_jobs for a project on another machine than the job search says at once what to use instead', async () => {
  const p = await pair(), said = await p.use('bakery_jobs', { project: 'oven', do: 'list' }); for (const id of ['job.list', 'job.read', 'job.add', 'job.change', 'job.mark']) assert.ok(said.includes(id), said); assert.ok(!p.o.asked.some((a) => a.input.name === 'bakery_jobs'));
  assert.equal(await p.use('bakery_jobs', { project: 'bread', do: 'list' }), 'did bakery_jobs'); p.end();
});
test('a file there comes in parts, whole, into the Baker\'s own folder', async () => {
  const p = await pair(); assert.equal(await p.use('bakery_show', { project: 'bread', picture: 'a.png' }), 'did bakery_show'); const at = p.h.asked.filter((a) => a.input.name === 'bakery_show').at(-1)!.input.args.picture; assert.ok(at.startsWith(join(p.h.data, 'Baker', 'from-elsewhere'))); assert.ok(readFileSync(at).equals(Buffer.alloc(700_000, 7)));
  const to = p.h.line.to!; p.h.line.to = async (q) => (q.name === 'bakery_board' ? { ok: true, text: `${p.pic}\nas it is` } : to(q)); const [drawn, more] = (await p.use('bakery_board', { project: 'bread', do: 'picture', id: 'b' })).split('\n'); assert.ok(drawn!.startsWith(join(p.h.data, 'Baker', 'from-elsewhere')), 'a picture the tools made there'); assert.equal(more, 'as it is'); assert.equal(readFileSync(drawn!).length, 700_000);
  for (const no of ['.env', '../../etc/passwd', '/w/shop/b.png', 'b.png']) assert.match(await p.use('bakery_show', { project: 'bread', picture: no }), /not opened here|No such file/, no); p.end();
});
test('what always asks is refused for that desk with no card, and asked for the home\'s own', async () => {
  const p = await pair(); for (const [name, args] of [['bakery_git_push', { project: 'bread' }], ['bakery_call', { id: 'agent.delete', args: { agent: 'k' } }], ['bakery_call', { id: 'project.remove', args: { project: 'shop@Desk' } }], ['bakery_start', { project: 'bread', text: 'go', program: 'other/big' }]] as const) assert.match(await p.use(name, args), /only be done at that desk itself/, name); assert.equal(p.asks(), 0);
  p.h.answers.push('No'); assert.equal(await p.use('bakery_git_push', { project: 'oven' }), 'denied by the owner'); assert.equal(p.asks(), 1);
  p.h.rows.bk = [{ item: { type: 'user_message', text: 'From k (k), another chat, not the owner:\nstart it' } }]; const n = p.o.asked.length; p.h.answers.push('No'); assert.equal(await p.use('bakery_start', { project: 'bread', text: 'go' }), 'denied by the owner', 'another chat\'s words'); assert.ok(!p.o.asked.slice(n).some((a) => a.input.name === 'bakery_start')); assert.equal(await p.use('bakery_tell', { id: 'k', text: 'go' }), 'did bakery_tell', 'its own helper there it may still steer'); p.end();
});
test('that desk goes away: one line names what is gone with it, also after a new start, and the rest goes on', async () => {
  const p = await pair(); await p.use('bakery_look'); p.h.line.to = async () => ({ ok: false, text: 'away' }); await new Promise((r) => setTimeout(r, 2100)); const all = await p.use('bakery_look');
  assert.match(all, /^Quiet: shop@Shed, oven \(Shed\)\nAway: Desk, Attic, and with it shop@Desk, bread, old$/); assert.match(await p.use('bakery_start', { project: 'bread', text: 'go' }), /^Desk is away, so bread cannot be reached now/); assert.equal(await p.use('bakery_start', { project: 'oven', text: 'go' }), 'did bakery_start'); assert.match(await p.use('bakery_tell', { id: 'k', text: 'x' }), /No such chat, or it is on Desk or Attic, which is away/);
  assert.doesNotMatch(readFileSync(join(p.h.data, 'baker-there.json'), 'utf8'), /Kneader/, 'names of projects and no chat'); p.end();
});
test('a machine the home has a link of its own to is there once and goes by that link', () => {
  const s = { ...STATE(), self: 'home' }, far = { ...STATE(), self: 'own', machines: [{ id: 'laptop', title: 'Porch', online: true }, { id: 'srv', title: 'Shed', online: true }, { id: 'off', title: 'Attic', online: true }, { id: 'home', title: 'Desk', online: true }] }, r = reportOf(far, [], 'laptop', 'home'), m = merged(s, r, false);
  assert.deepEqual(m.machines.map((x) => [x.id, x.online, !!x.over]), [['laptop', true, false], ['srv', true, false], ['own', true, true], ['off', true, true]]); assert.equal(new Set(m.projects.map((p) => p.id)).size, m.projects.length); assert.deepEqual(m.projects.filter((p) => p.machine === 'srv').map((p) => p.over), [undefined, undefined]); assert.deepEqual(merged(s, r, true).machines.find((x) => x.id === 'off'), { id: 'off', title: 'Attic', online: false }, 'what the home saw last itself');
});
test('the desk\'s calls to itself are known by a secret that is in no file and no header a stranger can guess', async () => {
  const d = await desk(); for (const h of [undefined, '', 'x', 'a'.repeat(64)]) assert.equal(d.b.own({ headers: { [SELF]: h } } as never), false); for (const f of ['baker-key.json', 'baker.json']) if (existsSync(join(d.data, f))) assert.doesNotMatch(readFileSync(join(d.data, f), 'utf8'), /x-bakery-self/); d.end();
});
test('one Baker: started where it lives, never on a back that nobody chose, and more chats of it by new', async () => {
  const back = await desk({ headless: true }); await assert.rejects(() => back.b.act({}), /No machine is chosen/); await assert.rejects(() => back.b.act({ new: true, text: 'hi' }), /No machine is chosen/); await assert.rejects(() => back.b.act({ home: 'srv' }), /on the desk of your computer/); assert.equal(back.began.length, 0); back.end();
  const far = await desk({}, {}, 'srv'); await far.b.act({ new: true, text: 'What is on?' }); assert.deepEqual(far.began, [{ host: 'srv', text: 'What is on?' }]); far.end(); const gone = await desk({}, {}, 'off'); await assert.rejects(() => gone.b.act({}), /Attic is away/); assert.equal(gone.began.length, 0); gone.end();
});

// The owner's desk with real folders on two more machines. up: which of them answer. alive: the chats there are.
async function moves(home: string) {
  const dir = real(mkdtempSync(join(tmpdir(), 'baker-moves-'))), up = new Set(['srv', 'off']), data = (h: string) => join(dir, h), alive: { id: string; machine: string }[] = [], moved: { id: string; host: string }[] = [], said: { on: boolean; id?: string; said?: string } = { on: true }, fail = { at: (_h: string, _i: any) => false }; for (const h of up) mkdirSync(data(h));
  const d = await desk({
    state: async () => { const s = STATE(); return { ...s, machines: s.machines.map((m) => ({ ...m, online: m.id === 'laptop' || up.has(m.id) })), agents: alive.map((a) => ({ ...a, title: a.id, project: '', working: false, asks: [], cwd: '' })) }; },
    rpc: async (h, method, input: any) => { if (method !== 'baker-place') return { there: false, catalog: [] }; if (!up.has(h) || fail.at(h, input)) throw new Error('That machine does not answer'); return placeBaker(data(h), input); },
    move: async (id, to) => { moved.push({ id, host: to.host }); return said; }, begin: async (host) => { const id = `new${alive.length}`; alive.push({ id, machine: host || 'laptop' }); return id; },
  }, {}, home);
  if (home) placeBaker(data(home), { home: true, main: 'far', was: '' }); alive.push({ id: 'far', machine: home || 'laptop' }); writeFileSync(join(d.data, 'baker.json'), JSON.stringify({ id: 'far' }));
  const at = (h: string) => placeBaker(h ? data(h) : d.data, {}), homes = () => [['', d.data], ['srv', data('srv')], ['off', data('off')]].filter(([, x]) => placeBaker(x!, {}).home === '').map(([h]) => h);
  return { d, up, data, alive, moved, said, fail, at, homes, folder: (h: string) => join(h ? data(h) : d.data, 'Baker'), told: async () => { await d.b.look(); await new Promise((r) => setTimeout(r, 60)); }, end: () => { d.end(); rmSync(dir, { recursive: true, force: true }); } };
}
test('the Baker comes back with its files: one home at the end, and the one before knows which chat it is now', async () => {
  const m = await moves('srv'); writeFileSync(join(m.folder('srv'), 'owner.md'), 'Likes rye'); writeFileSync(join(m.folder(''), 'owner.md'), 'Likes wheat');
  assert.deepEqual(await m.d.b.act({ home: 'laptop' }), { home: 'srv', moving: true }); assert.deepEqual(m.moved, [{ id: 'far', host: '' }]); assert.deepEqual(m.homes(), ['srv'], 'not before it answered here');
  await m.d.b.arrive('', 'far'); assert.equal(readFileSync(join(m.folder(''), 'owner.md'), 'utf8'), 'Likes rye'); assert.deepEqual(m.homes(), ['srv']);
  await m.d.b.arrived('here1', '', 'far'); assert.deepEqual(m.homes(), ['']); assert.deepEqual([m.at('').main, m.at('srv').main, m.at('srv').home], ['here1', 'here1', null]); await m.d.b.arrived('here1', '', 'far'); assert.deepEqual(m.homes(), [''], 'said twice');
  m.alive.push({ id: 'here1', machine: 'laptop' }); await m.d.b.arrived('there2', 'srv', 'here1'); assert.equal(await m.d.b.home(), 'srv'); assert.deepEqual([m.homes(), m.at('srv').main], [['srv'], 'there2']); await m.told(); assert.deepEqual(m.homes(), ['srv'], 'the home is not told that it is none');
  await m.d.b.arrived('attic', 'off', 'there2'); assert.deepEqual([m.homes(), m.at('srv').main], [['off'], 'attic']); m.end();
});
test('no folder where it lives or lived is shown as a project, its chats are named, and they get nothing by it', async () => {
  const m = await moves('srv'), path = m.folder; await m.d.b.arrived('here1', '', 'far'); await m.told(); await m.d.b.arrived('attic', 'off', 'here1');
  const row = (id: string, p: string, machine: string) => ({ id, title: 'Baker', path: p, machine }), chat = (id: string, project: string) => ({ id, project }), s = { projects: [row('Baker', path(''), 'laptop'), row('Baker@Shed', path('srv'), 'srv'), row('Baker@Attic', path('off'), 'off'), row('Baker2', '/w/Baker', 'laptop')], agents: [chat('attic', 'Baker@Attic'), chat('far', 'Baker@Shed'), chat('left', 'Baker@Shed'), chat('shop', 'Baker2')], bakers: ['attic'] };
  const v = await m.d.b.shown(s); assert.deepEqual(v.projects.map((p) => p.id), ['Baker@Shed', 'Baker@Attic', 'Baker2'], 'one with no chat goes'); assert.deepEqual(v.bakers, ['attic', 'far', 'left']); assert.deepEqual(v.agents, s.agents);
  assert.equal((await m.d.b.shown({ ...s, agents: [] })).projects.length, 1); assert.deepEqual(await m.d.b.serve({ chat: 'left', kind: 'act', name: 'note.list', args: {} }, 'srv'), { ok: false, text: 'Only the Baker has these' }); assert.equal(await m.d.use(m.d.key('bk'), 'bakery_look'), 401);
  assert.deepEqual(JSON.parse(readFileSync(join(m.d.data, 'baker-folders.json'), 'utf8')), { srv: path('srv'), off: path('off') }, 'known also after a new start'); m.end();
});
test('a move that breaks at any call leaves the Baker where it was, and nobody else a home', async () => {
  for (const [from, to] of [['srv', 'off'], ['', 'srv']] as const) for (const lost of [false, true]) {
    const m = await moves(from); m.fail.at = (h, i) => { if (h !== to || !i.home) return false; if (lost) placeBaker(m.data(h), i); return true; };   // lost: it was done there, and only the answer did not come
    await assert.rejects(() => m.d.b.arrived('n', to, 'far')); assert.equal(await m.d.b.home(), from); m.fail.at = () => false; await m.told(); assert.deepEqual(m.homes(), [from]); assert.equal(m.at(from).main, 'far');
    await m.d.b.arrived('n', to, 'far'); assert.deepEqual(m.homes(), [to], 'tried again'); m.end();
  }
  const m = await moves('srv'); m.fail.at = (h, i) => h === 'srv' && i.home === false; await m.d.b.arrived('n', '', 'far'); assert.equal(await m.d.b.home(), ''); m.fail.at = () => false; await m.told(); assert.deepEqual(m.homes(), [''], 'the one before hears it later');
  await assert.rejects(() => m.d.b.arrived('late', '', 'far'), /another machine now/); await assert.rejects(() => m.d.b.arrive('', 'far'), /another machine now/); m.end();
});
test('its home is gone: a new one here only by a second press, and the one there is none when it is back', async () => {
  const m = await moves('srv'); m.up.delete('srv'); assert.deepEqual(await m.d.b.act({ home: 'laptop' }), { home: 'srv', gone: true }); assert.equal(await m.d.b.home(), 'srv'); assert.equal(m.alive.length, 1); await assert.rejects(() => m.d.b.act({ home: 'off', anew: true }), /machine is away/);
  const [a, b] = await Promise.all([m.d.b.act({ home: 'laptop', anew: true }), m.d.b.act({ home: 'laptop', anew: true })]) as any[]; assert.equal(a.id, b.id); assert.equal(m.alive.length, 2); assert.equal(await m.d.b.home(), ''); assert.equal(m.at('').main, a.id); assert.equal((await m.d.b.act({}) as any).id, a.id); assert.equal(m.moved.length, 0);
  assert.deepEqual(await m.d.b.serve({ chat: 'far', kind: 'act', name: 'note.list', args: {} }, 'srv'), { ok: false, text: 'Only the Baker has these' }); m.up.add('srv'); await m.told(); assert.deepEqual(m.homes(), ['']); assert.equal(m.at('srv').main, a.id); m.end();
});
test('where it can live, with the reason why not; a refusal is an error', async () => {
  const m = await moves('srv'); m.up.delete('off'); assert.deepEqual(await m.d.b.act({ homes: true }), { home: 'srv', list: [{ id: 'laptop', title: 'Desk' }, { id: 'srv', title: 'Shed' }, { id: 'off', title: 'Attic', no: 'away' }] });
  m.up.delete('srv'); m.up.add('off'); assert.deepEqual((await m.d.b.act({ homes: true }) as any).list, [{ id: 'laptop', title: 'Desk' }, { id: 'srv', title: 'Shed', no: 'away' }, { id: 'off', title: 'Attic', no: 'the Baker\'s machine is away' }]);
  m.up.add('srv'); m.fail.at = (h) => h === 'off'; assert.equal((await m.d.b.act({ homes: true }) as any).list[2].no, 'no Bakery there'); await assert.rejects(() => m.d.b.act({ home: 'nowhere' }), /No such machine/);
  Object.assign(m.said, { on: false, said: 'Not moved to Desk: toy does not work on Desk' }); await assert.rejects(() => m.d.b.act({ home: 'laptop' }), /toy does not work/); delete m.said.said; await assert.rejects(() => m.d.b.act({ home: 'laptop' }), /after this turn/); assert.deepEqual(m.homes(), ['srv']); m.end();
});
test('only the owner\'s page moves it, there and back: not its own hands, not the phone, not the line', async () => {
  const m = await moves('srv'); for (const home of ['laptop', 'off', '']) await assert.rejects(() => m.d.b.act({ home, anew: true }, true), /Only the owner/); assert.deepEqual(POSTS.baker!({ home: 'laptop', homes: true, anew: true }), {});
  for (const home of ['', 'srv']) { const d = await desk({}, away('far'), home); for (const name of ['baker', 'baker.home', 'baker.move']) { assert.equal((await d.b.serve({ chat: 'far', kind: 'act', name, args: { home: 'laptop' } }, 'srv')).ok, false); assert.doesNotMatch(String(await d.use(d.key('bk'), 'bakery_call', { id: name, args: { home: 'laptop' } })), /moving/); } assert.ok(!d.lives().some((l) => /live\/baker/.test(l))); assert.equal(await d.b.home(), home); d.end(); }
  assert.deepEqual(m.moved, []); m.end();
});
