// The Baker's tool server (app/baker-tools.mjs): the gate by risk and mode, the cards (Allow releases one exact call, Deny returns denied, a call that waited takes the answer
// given since), and the door (a bad token, another host, a browser's Origin, and an address that is not loopback are refused). Real HTTP on a loopback port; no Electron.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
// @ts-expect-error: a plain module of the app, no types
import { createBakerTools, cut, door, gate, gradeOf, paid, TOOL_NAMES, toolName } from '../app/baker-tools.mjs';

const CAT = [
  { id: 'nav.project', title: 'Go to project', risk: 'read', args: [{ name: 'project', label: 'Project', kind: 'pick', required: true, options: [{ value: 'a', label: 'a' }] }] },
  { id: 'settings.set', title: 'Change setting', risk: 'write', args: [{ name: 'setting', label: 'Setting', kind: 'pick', required: true }, { name: 'value', label: 'To', kind: 'pick', required: true }] },
  { id: 'git.push', title: 'Push', risk: 'run', args: [{ name: 'project', label: 'Project', kind: 'pick', required: true }] },
  { id: 'space.delete', title: 'Delete space', risk: 'destructive', args: [{ name: 'space', label: 'Space', kind: 'pick', required: true }] },
  { id: 'approval.resolve', title: 'Answer a request', risk: 'read', ask: true, args: [] },
];

function setup(over: { mode?: string; wait?: number; keep?: number; now?: () => number } = {}) {
  const ran: [string, Record<string, string>][] = [], needs: any[] = [], dones: any[] = [];
  let mode = over.mode ?? 'ask';
  const t = createBakerTools({
    forward: async (id: string, args: Record<string, string>) => { ran.push([id, args]); return { ok: true, text: `did ${id}` }; },
    need: (c: any) => needs.push(c), done: (card: string, allow: boolean | null) => dones.push([card, allow]), mode: () => mode, wait: over.wait, keep: over.keep, now: over.now,
  });
  t.setCatalog(CAT);
  return { t, ran, needs, dones, mode: (m: string) => { mode = m; } };
}

async function post(url: string, token: string | null, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; json: any }> {
  const u = new URL(url);
  return new Promise((res, rej) => {
    const r = request({ host: u.hostname, port: u.port, path: u.pathname, method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } }, (m) => {
      let s = ''; m.on('data', (c) => { s += c; }); m.on('end', () => { let j: any = null; try { j = JSON.parse(s); } catch { /* no body */ } res({ status: m.statusCode!, json: j }); });
    });
    r.on('error', rej); r.end(JSON.stringify(body));
  });
}
const call = (url: string, token: string, name: string, args: unknown) => post(url, token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
const text = (r: { json: any }) => r.json.result.content[0].text as string;

test('the gate: what reads, writes here or starts work runs; a push, a delete and what takes the asking away ask in every mode; what is not known asks', () => {
  const g = (id: string, risk: string, mode = 'auto', how = {}, ask = false) => gate({ id, risk, ...(ask ? { ask } : {}) }, mode, how);
  for (const m of ['ask', 'edits', 'auto', 'dontask', 'full']) {
    assert.equal(g('x', 'read', m), 'run'); assert.equal(g('x', 'write', m), 'run'); assert.equal(g('agent.start', 'run', m), 'run'); assert.equal(g('workflow.start', 'run', m, {}, true), 'run', 'the page asks for its own chats, the Baker starts one');
    for (const [id, risk] of [['git.push', 'run'], ['git.push', 'read'], ['space.delete', 'destructive'], ['agent.delete', 'write'], ['project.remove', 'destructive'], ['mod.remove', 'destructive'], ['bakery.do', 'run'], ['approval.resolve', 'run'], ['agent.set', 'write']] as const) assert.equal(g(id, risk, m), 'ask', `${id} in ${m}`);
    assert.equal(g('new.thing', 'run', m), 'ask', 'a run nobody put on the list'); assert.equal(g('x', 'destructive', m), 'ask'); assert.equal(g('x', 'mystery', m), 'ask'); assert.equal(g('x', '', m), 'ask'); assert.equal(g('x', 'write', m, {}, true), 'ask');
  }
  assert.equal(g('x', 'read', 'plan'), 'run'); assert.equal(g('x', 'write', 'plan'), 'ask'); assert.equal(g('agent.start', 'run', 'plan'), 'ask');
  assert.equal(g('bakery_workflow', 'run', 'full', { over: true }), 'ask', 'the sixth of a day');
  assert.equal(g('mod.add', 'run', 'full'), 'ask', 'code from outside'); assert.equal(g('mac.do', 'run', 'full'), 'ask', 'it ends programs');
  assert.equal(g('bakery_start', 'run', 'full', { paid: true }), 'ask', 'it can cost money');
  for (const a of [{ runtime: 'omp' }, { program: 'omp/openrouter/x/y' }, { build: 'claude', review: 'omp' }, { program: 'claudette' }]) assert.equal(paid(a), true, JSON.stringify(a));
  for (const a of [undefined, {}, { program: '' }, { runtime: 'claude' }, { build: 'claude/opus', review: 'codex' }]) assert.equal(paid(a), false, JSON.stringify(a));
});

test('the gate: in a turn another chat opened only reading runs, and steering a chat the Baker started itself', () => {
  const g = (id: string, risk: string, mine = false) => gate({ id, risk }, 'full', { heard: true, mine });
  assert.equal(g('bakery_look', 'read'), 'run');
  for (const [id, risk] of [['settings.set', 'write'], ['agent.start', 'run'], ['bakery_start', 'run'], ['bakery_doc', 'write'], ['bakery_tell', 'run'], ['git.commit', 'run'], ['git.push', 'run']] as const) assert.equal(g(id, risk), 'ask', id);
  assert.equal(g('bakery_tell', 'run', true), 'run'); assert.equal(g('bakery_close', 'run', true), 'run'); assert.equal(g('bakery_start', 'run', true), 'ask', 'only those two');
});

test('no answer is cut in silence, whichever action gave it: it ends after a whole line and says how much is missing', async () => {
  const row = (i: number) => `${i} ${'x'.repeat(90)}`, long = Array.from({ length: 3000 }, (_, i) => row(i)).join('\n'), t = createBakerTools({ forward: async () => ({ ok: true, text: long }), need: () => {}, done: () => {}, mode: () => 'ask' }); t.setCatalog(CAT);
  const { url } = await t.start(), token = t.rotate(); try {
    const l = text(await call(url, token, 'bakery_call', { id: 'nav.project', args: { project: 'a' } })).split('\n'), n = l.length - 1; assert.equal(l[n - 1], row(n - 1)); assert.match(l[n]!, new RegExp(`^\\[Cut here, this is not all: ${n} of 3000 lines`));
  } finally { t.close(); }
  assert.equal(cut('short', 1000), 'short'); const flat = cut('y'.repeat(2000), 1000); assert.ok(flat.length <= 1000); assert.match(flat, /750 of 2000 characters/);
});
test('the risk of the own tools goes by what they do, and an unknown do or tool is not known', () => {
  const as = (name: string, d?: string) => gradeOf(name, d === undefined ? {} : { do: d });
  assert.deepEqual([as('bakery_look'), as('bakery_start'), as('bakery_doc', 'read'), as('bakery_doc', 'make'), as('bakery_lab', 'reset'), as('bakery_schedule', 'delete')], ['read', 'run', 'read', 'write', 'run', 'destructive']);
  for (const [n, d] of [['bakery_lab', 'out'], ['bakery_lab', 'exec'], ['bakery_lab', 'run'], ['bakery_doc', 'burn'], ['bakery_doc', undefined], ['bakery_nothing', 'read'], ['toString', 'read']] as const) assert.equal(as(n, d), '', `${n} ${d}`);
});

test('many chats: a key opens the door for its own chat, a card of one is not the other\'s, and own tools get their arguments as they came', async () => {
  const got: any[] = [], needs: any[] = [], hows: any[] = [];
  const t = createBakerTools({
    forward: async (id: string, _a: object, chat: string) => ({ ok: true, text: `${id} for ${chat}` }), need: (c: any) => needs.push(c), done: () => {}, wait: 40,
    mode: (chat: string) => (chat === 'c-plan' ? 'plan' : 'auto'), who: async (b: string) => { if (b === 'breaks') throw new Error('x'); return b.startsWith('key-') ? b.slice(4) : ''; },
    how: (chat: string, a: { id: string }) => { hows.push([chat, a.id]); if (chat === 'c-lost') throw new Error('not known'); return {}; },
    own: { list: () => [{ name: 'bakery_doc', description: 'd', inputSchema: { type: 'object' } }], call: async (name: string, args: object, chat: string) => { got.push([name, args, chat]); return { ok: true, text: 'x'.repeat(20000) }; } },
  });
  t.setCatalog(CAT);
  const { url } = await t.start();
  try {
    for (const k of ['nobody', 'breaks', '']) assert.equal((await post(url, k || null, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 401, `a key of nobody: ${k}`);
    assert.equal(text(await call(url, 'key-c-1', 'bakery_call', { id: 'settings.set', args: {} })), 'settings.set for c-1');
    const args = { do: 'make', edits: [{ find: 'a', put: 'b' }], n: 5, note: 'x'.repeat(100_000) };
    assert.equal(text(await call(url, 'key-c-1', 'bakery_doc', args)).length, 20000, 'a long answer is not cut'); assert.deepEqual(got, [['bakery_doc', args, 'c-1']]);
    assert.equal(text(await call(url, 'key-c-1', 'bakery_doc', { do: 'read', program: 'omp' })), 'waiting for the owner, call again', 'a program that can cost money asks');
    assert.equal(text(await call(url, 'key-c-plan', 'bakery_doc', args)), 'waiting for the owner, call again', 'the mode goes by chat');
    assert.equal(text(await call(url, 'key-c-lost', 'bakery_doc', args)), 'waiting for the owner, call again', 'who opened the turn is not known: it asks');
    assert.equal(got.length, 1);
    const push = (k: string) => call(url, k, 'bakery_call', { id: 'git.push', args: { project: 'a' } });
    await push('key-c-1'); const mine = needs.at(-1); assert.equal(mine.chat, 'c-1');
    t.answer(mine.card, true);
    assert.equal(text(await push('key-c-2')), 'waiting for the owner, call again', 'a yes for one chat is none for another'); assert.equal(needs.at(-1).chat, 'c-2');
    assert.equal(text(await push('key-c-1')), 'git.push for c-1');
  } finally { t.close(); }
});

test('the door: no token, a wrong token, a browser, another host and an address that is not loopback are refused; the right one is served', async () => {
  const { t } = setup();
  const { url } = await t.start();
  const token = t.rotate();
  try {
    const hello = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
    assert.equal((await post(url, null, hello)).status, 401, 'no token');
    assert.equal((await post(url, 'f'.repeat(48), hello)).status, 401, 'a wrong token');
    assert.equal((await post(url, token, hello, { origin: 'http://evil.test' })).status, 403, 'a page in a browser');
    assert.equal((await post(url, token, hello, { host: 'evil.test' })).status, 403, 'another host name (DNS rebinding)');
    const ok = await post(url, token, hello);
    assert.equal(ok.status, 200);
    const names = ok.json.result.tools.map((x: any) => x.name);
    assert.deepEqual(names.slice(0, 2), ['bakery_find', 'bakery_call'], 'find and call first');
    assert.ok(names.includes('bakery_nav_project') && !names.includes('bakery_git_commit'), 'the menu lists the named actions the desk has, and no others');
    assert.ok(names.every((n: string) => TOOL_NAMES.includes(n)), 'every tool is one the runtime was told to allow');
    assert.equal((await post(url, token, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202, 'a notification has no reply');
    assert.equal((await post(url, token, { jsonrpc: '2.0', id: 2, method: 'nope' })).json.error.code, -32601);
    const init = await post(url, token, { jsonrpc: '2.0', id: 3, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
    assert.equal(init.json.result.protocolVersion, '2025-06-18');
    // a new token ends the old one
    const next = t.rotate();
    assert.equal((await post(url, token, hello)).status, 401, 'the old run\'s token'); assert.equal((await post(url, next, hello)).status, 200);
  } finally { t.close(); }

  // the address and the headers, as the server reads them
  const req = (addr: string, headers: Record<string, string>) => ({ socket: { remoteAddress: addr }, headers });
  const good = { host: '127.0.0.1:5000', authorization: 'Bearer abc' };
  assert.equal(door(req('127.0.0.1', good), 5000, 'abc'), 0);
  assert.equal(door(req('::ffff:127.0.0.1', good), 5000, 'abc'), 0, 'loopback written the other way');
  assert.equal(door(req('192.168.1.20', good), 5000, 'abc'), 403, 'another machine');
  assert.equal(door(req('10.0.0.2', { ...good, host: '10.0.0.2:5000' }), 5000, 'abc'), 403);
  assert.equal(door(req('127.0.0.1', good), 5000, ''), 401, 'no token set: nobody is let in');
  assert.equal(door(req('127.0.0.1', { host: '127.0.0.1:5000' }), 5000, 'abc'), 401);
  assert.equal(door(req('127.0.0.1', { ...good, authorization: 'Basic abc' }), 5000, 'abc'), 401);
});

test('bakery_find lists actions with their arguments; a read action runs; an unknown one is an error', async () => {
  const { t, ran } = setup();
  const { url } = await t.start();
  const token = t.rotate();
  try {
    const f = JSON.parse(text(await call(url, token, 'bakery_find', { query: 'project' })));
    assert.deepEqual(f.map((x: any) => x.id), ['nav.project']);
    assert.deepEqual(f[0].args, [{ name: 'project', label: 'Project', kind: 'pick', required: true, options: ['a'] }]);
    assert.equal(text(await call(url, token, 'bakery_find', { query: 'zzz' })), 'no action matches');
    const r = await call(url, token, 'bakery_call', { id: 'nav.project', args: { project: 'a', stray: 'x', n: 5 } });
    assert.equal(text(r), 'did nav.project'); assert.equal(r.json.result.isError, undefined);
    assert.deepEqual(ran, [['nav.project', { project: 'a' }]], 'only the declared string arguments go to the desk');
    const bad = await call(url, token, 'bakery_call', { id: 'nope' });
    assert.equal(bad.json.result.isError, true); assert.match(text(bad), /unknown action/);
    assert.equal((await call(url, token, 'bakery_call', {})).json.result.isError, true);
    assert.equal((await call(url, token, 'bakery_nothing', {})).json.result.isError, true);
    // a menu tool takes the same road
    assert.equal(text(await call(url, token, toolName('nav.project'), { project: 'a' })), 'did nav.project');
  } finally { t.close(); }
});

test('a write in plan mode raises a card; Allow releases exactly that call, once; Deny returns denied', async () => {
  const { t, ran, needs, dones } = setup({ mode: 'plan' });
  const { url } = await t.start();
  const token = t.rotate();
  try {
    const args = { setting: 'calm', value: 'on' };
    const p = call(url, token, 'bakery_call', { id: 'settings.set', args });
    for (let i = 0; i < 100 && !needs.length; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(needs.length, 1, 'a card was raised'); assert.deepEqual([needs[0].id, needs[0].risk, needs[0].args], ['settings.set', 'write', args]);
    assert.equal(ran.length, 0, 'nothing ran before the answer');
    assert.equal(t.pending().length, 1);
    assert.equal(t.answer('nope', true), false, 'no such card');
    assert.equal(t.answer(needs[0].card, 'yes' as any), false, 'only a true or false answers');
    assert.equal(t.answer(needs[0].card, true), true);
    assert.equal(text(await p), 'did settings.set'); assert.deepEqual(ran, [['settings.set', args]]);
    assert.deepEqual(dones, [[needs[0].card, true]]); assert.equal(t.pending().length, 0);
    assert.equal(t.answer(needs[0].card, true), false, 'a card answers once');
    // the same call again is a new card: one card allows one exact call
    const p2 = call(url, token, 'bakery_call', { id: 'settings.set', args });
    for (let i = 0; i < 100 && needs.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(needs.length, 2); assert.notEqual(needs[1].card, needs[0].card);
    t.answer(needs[1].card, false);
    const denied = await p2;
    assert.equal(denied.json.result.isError, true); assert.equal(text(denied), 'denied by the owner'); assert.equal(ran.length, 1, 'a denied call never ran');
    // a different call is a different card
    const p3 = call(url, token, 'bakery_call', { id: 'settings.set', args: { setting: 'calm', value: 'off' } });
    for (let i = 0; i < 100 && needs.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(needs.length, 3); t.answer(needs[2].card, true); await p3;
    // the same call twice at once: one card, and its Allow runs one of them; the other is told to call again
    const before = ran.length, twin = () => call(url, token, 'bakery_call', { id: 'settings.set', args: { setting: 'calm', value: 'twin' } });
    const both = [twin(), twin()];
    for (let i = 0; i < 100 && needs.length < 4; i++) await new Promise((r) => setTimeout(r, 10));
    await new Promise((r) => setTimeout(r, 150));   // the second request is in and waiting on the same card
    assert.equal(needs.length, 4, 'one card for both'); t.answer(needs[3].card, true);
    assert.deepEqual((await Promise.all(both)).map(text).sort(), ['did settings.set', 'waiting for the owner, call again']);
    assert.equal(ran.length, before + 1, 'one Allow, one run');
  } finally { t.close(); }
});

test('a write runs without asking; a push, a delete and an answer to a request ask even in full', async () => {
  const { t, ran, needs, mode } = setup({ mode: 'auto', wait: 60 });
  const { url } = await t.start();
  const token = t.rotate();
  try {
    assert.equal(text(await call(url, token, 'bakery_call', { id: 'settings.set', args: { setting: 'a', value: 'b' } })), 'did settings.set', 'a write runs in auto');
    assert.equal(needs.length, 0);
    for (const [id, args] of [['git.push', { project: 'a' }], ['space.delete', { space: 's' }], ['approval.resolve', {}]] as const) {
      mode('full');
      assert.equal(text(await call(url, token, 'bakery_call', { id, args })), 'waiting for the owner, call again', `${id} asks even in full`);
    }
    assert.equal(needs.length, 3); assert.equal(ran.length, 1);
  } finally { t.close(); }
});

test('a call that waits says call again, the card stays, and the same call within 10 minutes takes the answer given since (once)', async () => {
  let now = 1_000_000;
  const { t, ran, needs, dones } = setup({ mode: 'plan', wait: 50, now: () => now });
  const { url } = await t.start();
  const token = t.rotate();
  try {
    const args = { setting: 'calm', value: 'on' }, go = () => call(url, token, 'bakery_call', { id: 'settings.set', args });
    const first = await go();
    assert.equal(text(first), 'waiting for the owner, call again'); assert.equal(first.json.result.isError, true);
    assert.equal(needs.length, 1); assert.equal(t.pending().length, 1, 'the card stays');
    const again = await go();   // still unanswered: the same card, no second one
    assert.equal(text(again), 'waiting for the owner, call again'); assert.equal(needs.length, 1, 'no new card');
    now += 5 * 60_000; t.answer(needs[0].card, true);   // answered later
    assert.deepEqual(dones, [[needs[0].card, true]]); assert.equal(ran.length, 0, 'answering with nobody waiting runs nothing');
    assert.equal(text(await go()), 'did settings.set', 'the next identical call takes it'); assert.equal(ran.length, 1);
    assert.equal(text(await go()), 'waiting for the owner, call again', 'and it was used up: this is a new card'); assert.equal(needs.length, 2);
    // a deny given since is kept too
    t.answer(needs[1].card, false);
    assert.equal(text(await go()), 'denied by the owner');
    // an answer older than 10 minutes is gone, and the card with it
    assert.equal(text(await go()), 'waiting for the owner, call again'); const n = needs.length;
    now += 11 * 60_000; t.answer(needs.at(-1).card, true);
    assert.equal(text(await go()), 'waiting for the owner, call again', 'too old'); assert.equal(needs.length, n + 1);
  } finally { t.close(); }
});

test('an unanswered card goes away after 10 minutes and the windows are told', async () => {
  const { t, needs, dones } = setup({ wait: 20, keep: 1500 });
  const { url } = await t.start();
  const token = t.rotate();
  try {
    await call(url, token, 'bakery_call', { id: 'git.push', args: { project: 'a' } });
    assert.equal(t.pending().length, 1);
    for (let i = 0; i < 100 && t.pending().length; i++) await new Promise((r) => setTimeout(r, 50));   // a busy Mac is slow: the times here leave room for it
    assert.equal(t.pending().length, 0); assert.deepEqual(dones, [[needs[0].card, null]]);
  } finally { t.close(); }
});
