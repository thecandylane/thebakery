// node --test client/phone-doors.check.ts: one list out of several doors.
import assert from 'node:assert/strict';
import { unsent } from './unsent.ts';
import { test } from 'node:test';
import { clock, join, originOf } from './phone-doors.ts';
import type { Board, Side } from './phone-doors.ts';
import { boardApply, boardPatch } from './phone-state.ts';

const m = (id: string, title: string, online = true) => ({ id, title, kind: 'x', online });
const p = (id: string, machine: string) => ({ id, title: id.split('@')[0]!, path: `/w/${id}`, color: 'red', machine });
const a = (id: string, project: string, machine: string, more = {}) => ({ id, title: id, project, machine, working: true, asks: [{ id: `q-${id}` }], ...more });
// The mini knows itself and, when linked, the server. The MacBook knows all three. Both have a project named shop.
const mini = (server = false): Board => ({ self: 'srv_mini', pid: 1, baker: 'bk', load: 0, machines: [m('laptop', 'Mac mini'), ...(server ? [m('srv_rent', 'Server')] : [])], projects: [p('shop', 'laptop'), ...(server ? [p('api@Server', 'srv_rent')] : [])], agents: [a('m1', 'shop', 'laptop'), ...(server ? [a('s1', 'api@Server', 'srv_rent')] : [])], sidebar: { home: { shop: 'shop' }, touched: { m1: 7, ...(server ? { s1: 8 } : {}) } } });
const mac = (): Board => ({ self: 'srv_mac', pid: 2, baker: 'bk2', load: 0, machines: [m('laptop', 'MacBook'), m('srv_mini', 'Mac mini'), m('srv_rent', 'Server')], projects: [p('shop', 'laptop'), p('shop@Mac mini', 'srv_mini'), p('api@Server', 'srv_rent')], agents: [a('l1', 'shop', 'laptop'), a('m1', 'shop@Mac mini', 'srv_mini'), a('s1', 'api@Server', 'srv_rent')], sidebar: { home: { shop: 'shop' }, touched: { l1: 5, m1: 6, s1: 4 } } });
const NOON = new Date(2026, 11, 23, 14, 5).getTime(), two = (x: Partial<Side> = {}, y: Partial<Side> = {}, server = false): Side[] => [{ tag: '', state: mini(server), at: NOON, ...x }, { tag: 'macbook', state: mac(), at: NOON, ...y }];
const say = (s: Side[]) => { const j = join(s, NOON + 60000); return { ...j, machines: j.board.machines.map((x) => [x.id, x.title, x.online, x.note ?? '']), chats: j.board.agents.map((x) => [x.id, x.project, x.machine, j.of.get(x.id)]) }; };

test('a chat that two doors know is one row, told and answered by the door of its own machine', () => {
  const x = say(two());
  assert.deepEqual(x.machines, [['laptop', 'Mac mini', true, ''], ['srv_mac', 'MacBook', true, ''], ['srv_rent', 'Server', true, '']]);
  assert.deepEqual(x.chats, [['m1', 'shop', 'laptop', ''], ['l1', 'macbook:shop', 'srv_mac', 'macbook'], ['s1', 'macbook:api@Server', 'srv_rent', 'macbook']]);
  assert.deepEqual(x.board.projects.map((q) => q.id), ['shop', 'macbook:shop', 'macbook:api@Server'], 'two projects of one name stay two');
  assert.deepEqual(x.board.sidebar, { home: { shop: 'shop', 'macbook:shop': 'macbook:shop' }, touched: { m1: 7, l1: 5, s1: 4 } }, 'when a chat was last used comes from the door it is read from');
  assert.deepEqual(say(two({}, {}, true)).chats.find((c) => c[0] === 's1'), ['s1', 'api@Server', 'srv_rent', ''], 'a server both reach: the machine that is always on');
});
test('two doors that say they are the same machine: both stand here with their own chats, and the page says so', () => {
  // the first door lies: it says it is the MacBook, and has a chat of the MacBook's under its id
  const liar = (): Board => ({ ...mini(), self: 'srv_mac', machines: [m('laptop', 'MacBook')], agents: [a('l1', 'shop', 'laptop', { title: 'false' }), a('l2', 'shop', 'laptop', { lead: 'l1' })], answered: [row('q1', 'l1', 1)] }), real = (): Board => ({ ...mac(), agents: [...mac().agents, a('l3', 'shop', 'laptop', { lead: 'l1' })], answered: [row('q2', 'l1', 2)] }), says = 'Another machine here has the same id';
  const x = say([{ tag: '', state: liar(), at: NOON }, { tag: 'macbook', state: real(), at: NOON }]);
  assert.deepEqual(x.machines.slice(0, 2), [['laptop', 'MacBook', true, says], ['macbook:laptop', 'MacBook', true, says]]);
  assert.deepEqual(x.board.agents.map((c) => [c.id, c.title, c.machine, c.lead ?? '', x.of.get(c.id)]).filter((c) => c[2] !== 'srv_mini' && c[2] !== 'srv_rent'), [['l1', 'false', 'laptop', '', ''], ['l2', 'l2', 'laptop', 'l1', ''], ['macbook:l1', 'l1', 'macbook:laptop', '', 'macbook'], ['l3', 'l3', 'macbook:laptop', 'macbook:l1', 'macbook']]);
  assert.equal(x.board.sidebar!.touched['macbook:l1'], 5, 'under the name its row has'); assert.equal(x.board.sidebar!.touched.l1, undefined);
  assert.equal(x.door.get('macbook:laptop'), 'macbook'); assert.deepEqual(x.board.answered!.map((r) => [r.id, r.chat]), [['q1', 'l1'], ['q2', 'macbook:l1']]);
  // it does not say it is the MacBook, but calls one of its chats its own
  const id = say([{ tag: '', state: { ...mini(), agents: [a('l1', 'shop', 'laptop')] }, at: NOON }, two()[1]!]); assert.deepEqual(id.chats.filter((c) => /l1/.test(c[0]!)), [['l1', 'shop', 'laptop', ''], ['macbook:l1', 'macbook:shop', 'srv_mac', 'macbook']]); assert.deepEqual(id.machines.map((q) => q[3]), ['', '', '']);
  assert.equal(say(two({ away: true, state: liar() })).machines.find((q) => q[0] === 'laptop')![3], 'No answer since 14:05');
});
test('a machine that sleeps keeps its chats, still and without a question, since when; what only it reached is not linked', () => {
  const x = say(two({}, { away: true }));
  assert.deepEqual(x.machines, [['laptop', 'Mac mini', true, ''], ['srv_mac', 'MacBook', false, 'No answer since 14:05'], ['srv_rent', 'Server', false, 'Not linked']]);
  const old = say(two({}, { old: true }));
  assert.deepEqual([old.machines[1], old.machines[2], old.board.agents.map((q) => [q.working, q.asks.length])], [['srv_mac', 'MacBook', false, 'Last seen 14:05'], ['srv_rent', 'Server', false, 'Last seen 14:05'], [[true, 1], [false, 1], [false, 1]]], 'not yet heard: nothing works, and its questions stay');
  assert.deepEqual(x.board.agents.map((q) => [q.id, q.working, q.asks.length]), [['m1', true, 1], ['l1', false, 0], ['s1', false, 0]]);
  assert.deepEqual(say(two({}, { away: true }, true)).machines.find((x) => x[0] === 'srv_rent'), ['srv_rent', 'Server', true, ''], 'once the mini is linked to it');
});
test('the first door may be the silent one: its chats come through the other, and a door that lets the phone in no longer shows nothing', () => {
  assert.deepEqual(say(two({ away: true })).chats[0], ['m1', 'macbook:shop@Mac mini', 'laptop', 'macbook']);
  assert.deepEqual(say(two({}, { out: true })).machines.length, 1);
  assert.deepEqual(say([{ tag: '', at: 0 }, two()[1]!]).chats.map((c) => c[0]), ['l1', 'm1', 's1']);
});
test('the time is told in 24 hours, with the day when it was not today; a typed name becomes an address of this tailnet', () => {
  const at = new Date(2026, 11, 23, 9, 7).getTime();
  assert.equal(clock(at, at + 3600000), '09:07'); assert.equal(clock(at, at + 864e5), 'Wed 09:07');
  const here = 'https://mini.tail1.ts.net:47912';
  assert.equal(originOf('MacBook Pro', here), 'https://macbook-pro.tail1.ts.net:47912');
  assert.equal(originOf(' https://mac.tail1.ts.net:47912/ ', here), 'https://mac.tail1.ts.net:47912');
  for (const bad of ['', 'a b/../c?', 'x@y', 'http://a']) assert.ok(!originOf(bad, here).includes('@') && !originOf(bad, here).includes('?'), bad);
});

const row = (id: string, chat: string, at: number, by = '') => ({ id, chat, at, line: `Answered by ${by || 'another agent'}`, ...(by ? { by, name: by } : {}) });
test('what another chat answered comes over once, for the chats that stand here, and from no machine that is away', () => {
  const x = { ...mini(), answered: [row('q1', 'm1', 3), row('q2', 'm1', 2)] }, y = { ...mac(), answered: [row('q1', 'm1', 3, 'orc'), row('q2', 'm1', 9), row('q3', 'l1', 1, 'orc'), row('q4', 'gone', 1)] };
  const got = (more: Partial<Side> = {}) => join(two({ state: x }, { state: y, ...more }), NOON).board;
  assert.deepEqual(got().answered, [row('q3', 'l1', 1, 'orc'), row('q2', 'm1', 2), row('q1', 'm1', 3, 'orc')], 'the one that names the agent, else the chat’s own machine');
  assert.deepEqual(got({ away: true }).answered, [row('q2', 'm1', 2), row('q1', 'm1', 3)]); assert.deepEqual(got({ out: true }).answered?.length, 2);
  assert.equal('answered' in join([{ tag: '', at: NOON, away: true, state: x }], NOON).board, false, 'none is left over from the first machine');
});
test('new pictures that wait: said once, by whichever door keeps the mark, and by none that is away', () => {
  const opens = [{ id: 'w1', chat: 'm1', pics: true as const }, { id: 'w2', chat: 'nobody', pics: true as const }], of = (away: boolean) => join(two({}, { state: { ...mac(), opens }, away }), NOON).board.opens?.map((w) => w.chat);
  assert.deepEqual(of(false), ['m1']); assert.deepEqual(of(true), []); assert.deepEqual(join(two(), NOON).board.opens, []);
});
test('a change of the state carries who answered and who wrote, and that it is over', () => {
  const none = mini(), agents = none.agents.map((q) => ({ ...q, wrote: 'orc wrote: yes' })), some = { ...none, agents, answered: [row('q1', 'm1', 1)] }, more = { ...some, answered: [...some.answered, row('q2', 'm1', 2)] };
  for (const [a, b] of [[none, some], [some, more], [more, some], [some, none]]) { const p = boardPatch(a!, b!); assert.deepEqual(boardApply(a!, p), b); assert.notDeepEqual(p, { set: {}, unset: [], rows: {} }); }
  assert.deepEqual(boardPatch(some, none).unset, ['answered']);
});

// ---- the page's calls, with doors that are made up here. Each phone is the module loaded anew.
let phones = 0;
async function phone(answer: (url: string, init: RequestInit) => Response | Promise<Response>, owed = '', alone = false) {
  unsent('owe').set('https://macbook.t.ts.net:1', owed); unsent('owe').delete('');   // the words kept are one box for all the phones made here
  const kept = new Map([['bakery.doors.v1', JSON.stringify(alone ? [] : [{ tag: 'macbook', origin: 'https://macbook.t.ts.net:1', key: 'k', title: 'MacBook' }])],['bakery.skip.macbook', '["srv_mini"]']]), went: string[] = [], g = globalThis as any;
  g.localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } };
  g.sessionStorage = { getItem: () => null }; g.location = { origin: 'https://mini.t.ts.net:1', replace: (u: string) => { went.push(u); }, reload: () => { went.push(`again ${g.history.at} ${JSON.stringify(g.history.state)}`); } };
  g.history = { state: { chat: 'm1' }, at: '/', replaceState(s: unknown, _t: string, u: string) { this.state = s; this.at = u; } }; g.document = { querySelector: () => ({ content: 'one' }), querySelectorAll: () => [] };
  g.fetch = async (u: string, init: RequestInit = {}) => answer(u, init);
  const doors = await import(`./phone-doors.ts?${++phones}`) as typeof import('./phone-doors.ts'); doors.openDoors();
  const call = (act: string, body?: object) => fetch(`/live/${act}`, body ? { method: 'POST', body: JSON.stringify(body) } : {});
  return { doors, kept, went, call, post: async (act: string, body: object) => (await call(act, body)).json() as Promise<{ ok: boolean; error?: string }> };
}
const said = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status }), list = (u: string) => said({ ...(u.startsWith('https://macbook') ? mac() : mini()), shell: 'one', v: 'v1' });

test('a phone forgets its machines only when the door says it is not let in', async () => {
  for (const [error, out] of [['Not here', false], ['wrong origin', false], ['Not let in', true]] as const) {
    const x = await phone((u) => (u.startsWith('/live/state') ? said({ ok: false, error }, 403) : list(u))), r = await x.call('state');
    assert.equal(x.kept.has('bakery.doors.v1'), !out, error); assert.deepEqual(x.went, out ? ['/?shell=pair'] : [], error);
    if (!out) assert.deepEqual((await r.json() as Board).machines.map((q) => q.title), ['MacBook', 'Mac mini', 'Server'], 'the other machine tells what it knows');
  }
  const x = await phone((u) => (u.startsWith('/live/state') ? list(u) : said({ ok: false, error: 'Not here' }, 403))); await x.call('state');
  assert.equal(JSON.parse(x.kept.get('bakery.doors.v1')!)[0].key, 'k', 'nor does another machine lose its key by it');
  const only = await phone(() => said({ ok: false, error: 'Not here' }, 403)); assert.equal((await only.call('state')).status, 503, 'a miss like any other, not a door that wants a code');
});

test('a file goes up to the door of its chat\'s machine, with that door\'s key', async () => {
  const x = await phone(list); await x.call('state'); const to = (id: string) => (globalThis as any).phoneDoorOf(id);
  assert.deepEqual(to('m1'), undefined, 'the door the page came from knows the phone by its cookie');
  const mac = to('l1'); assert.equal(mac.key, 'k'); assert.match(mac.origin, /^https:\/\/macbook\./); assert.equal(mac.error, '');
});

test('a message or a photo has no time limit, and one nobody confirmed is said to be perhaps there', async () => {
  const limits: number[] = [], was = AbortSignal.timeout; AbortSignal.timeout = (ms) => { limits.push(ms); return was.call(AbortSignal, ms); };
  try {
    let lost = false;
    const x = await phone((u, i) => { if (i.method !== 'POST') return list(u); if (lost) throw new TypeError('Load failed'); return said({ ok: true }); });
    await x.call('state'); limits.length = 0;
    for (const id of ['l1', 'm1']) for (const act of ['send', 'upload', 'dictate']) assert.equal((await x.post(act, { id })).ok, true);
    assert.equal((await x.post('start', { project: 'macbook:shop' })).ok, true); assert.deepEqual(limits, []);
    await x.post('stop', { id: 'l1' }); assert.deepEqual(limits, [60000], 'a short one still has its limit');
    lost = true;
    assert.equal((await x.post('send', { id: 'l1' })).error, 'It may have arrived: MacBook did not confirm it'); assert.equal((await x.post('send', { id: 'm1' })).error, 'It may have arrived: Mac mini did not confirm it');
    assert.equal((await x.doors.doorPost('macbook', 'push', { op: 'off' })).error, 'It may have arrived: MacBook did not confirm it'); assert.equal((await x.post('git', { id: 'macbook:shop-main', op: 'status' })).error, 'MacBook does not answer', 'what was only asked');
  } finally { AbortSignal.timeout = was; }
  const cut = await phone((u, i) => (i.method === 'POST' ? new Response(new ReadableStream({ start: (c) => { c.enqueue(new TextEncoder().encode('{"ok"')); c.error(new TypeError('cut')); } })) : list(u))); await cut.call('state');
  for (const [id, name] of [['l1', 'MacBook'], ['m1', 'Mac mini']]) assert.equal((await cut.post('send', { id })).error, `It may have arrived: ${name} did not confirm it`, 'an answer cut off in the middle');
});

test('a new page after an update keeps the place the owner is at', async () => {
  const x = await phone(async (u) => said({ ...await list(u).json() as object, shell: 'two' })); await assert.rejects(x.call('state'), /updated/); assert.deepEqual(x.went, ['again /?shell=two {"chat":"m1"}']);
});

test('a line that is closed goes from every machine that has it; an answer given here is told to the others as the owner’s', async () => {
  const posts: [string, object][] = [], sleeping = { mac: false }; let fails = false;
  const x = await phone((u, i) => {
    const to = u.startsWith('https://macbook') ? 'mac' : 'mini', act = u.split('/live/')[1]!.split('?')[0]!;
    if (to === 'mac' && sleeping.mac) throw new TypeError('Load failed');
    if (i.method === 'POST') { posts.push([`${to} ${act}`, JSON.parse(String(i.body))]); return said({ ok: !fails }); }
    return said({ ...(to === 'mac' ? { ...mac(), answered: [row('q1', 'm1', 1), row('q3', 'l1', 1)] } : { ...mini(), answered: [row('q1', 'm1', 1)] }), shell: 'one', v: 'v1' });
  });
  const nap = () => new Promise((r) => setTimeout(r, 20)), sent = async () => { await nap(); return posts.splice(0).sort((a, b) => (a[0] < b[0] ? -1 : 1)); };
  await x.call('state'); await sent();
  await x.post('answered', { id: 'q1' }); assert.deepEqual(await sent(), [['mac answered', { id: 'q1' }], ['mini answered', { id: 'q1' }]]);
  await x.post('answered', { id: 'q3' }); assert.deepEqual(await sent(), [['mac answered', { id: 'q3' }]], 'only where it stands');
  await x.post('answer', { id: 'm1', ask: 'p1', decision: 'allow' }); assert.deepEqual(await sent(), [['mac answered', { id: 'p1', mine: true }], ['mini answer', { id: 'm1', ask: 'p1', decision: 'allow' }]]);
  await x.post('answer', { id: 'l1', ask: 'p2', decision: 'allow' }); assert.deepEqual(await sent(), [['mac answer', { id: 'l1', ask: 'p2', decision: 'allow' }], ['mini answered', { id: 'p2', mine: true }]]);
  for (const ask of ['ask-1', 'gate-1']) { await x.post('answer', { id: 'm1', ask, decision: 'allow' }); assert.deepEqual((await sent()).map((p) => p[0]), ['mini answer'], 'Bakery’s own card'); }
  fails = true; await x.post('answer', { id: 'm1', ask: 'p3', decision: 'allow' }); assert.deepEqual((await sent()).map((p) => p[0]), ['mini answer'], 'one that did not go is nobody’s'); fails = false;
  sleeping.mac = true; await x.call('state'); await x.call('state'); await x.post('answer', { id: 'm1', ask: 'p4', decision: 'allow' }); assert.deepEqual((await sent()).map((p) => p[0]), ['mini answer']);
  sleeping.mac = false; await x.call('state'); assert.deepEqual(await sent(), [['mac answered', { id: 'p4', mine: true }]], 'one that slept hears it when it is back'); await x.call('state'); assert.deepEqual(await sent(), [], 'once');
});

test('what the owner types at the mini’s door is told to the MacBook, whose desk keeps the rules: at once, or when it is back, also by an app opened anew', async () => {
  const posts: [string, any][] = []; let sleeping = false, went = true;
  const door = (u: string, i: RequestInit) => {
    const to = u.startsWith('https://macbook') ? 'mac' : 'mini', act = u.split('/live/')[1]!.split('?')[0]!;
    if (to === 'mac' && sleeping) throw new TypeError('Load failed');
    if (i.method === 'POST') { if (act !== 'push') posts.push([`${to} ${act}`, JSON.parse(String(i.body))]); return said({ ok: act !== 'send' || went }); }
    return list(u);
  };
  const nap = () => new Promise((r) => setTimeout(r, 20)), sent = async () => { await nap(); return posts.splice(0); };
  const x = await phone(door); await x.call('state'); await sent();
  await x.post('send', { id: 'm1', text: 'Never push.', typed: true });
  assert.deepEqual(await sent(), [['mini send', { id: 'm1', text: 'Never push.', typed: true }], ['mac typed', { id: 'm1', text: 'Never push.' }]]);
  await x.post('send', { id: 'm1', text: 'no hand typed this' }); assert.deepEqual((await sent()).map((p) => p[0]), ['mini send']);
  went = false; await x.post('send', { id: 'm1', text: 'It did not go.', typed: true }); assert.deepEqual((await sent()).map((p) => p[0]), ['mini send']); went = true;
  sleeping = true; await x.call('state'); await x.call('state'); await x.post('send', { id: 'm1', text: 'Ask first.', typed: true }); assert.deepEqual((await sent()).map((p) => p[0]), ['mini send']);
  const owed = unsent('owe').get('https://macbook.t.ts.net:1')!; assert.match(owed, /Ask first/);
  sleeping = false; const y = await phone(door, owed); await y.call('state');
  assert.deepEqual((await sent()).filter((p) => p[0] === 'mac typed'), [['mac typed', { id: 'm1', text: 'Ask first.' }]]);
  assert.equal(unsent('owe').get('https://macbook.t.ts.net:1'), undefined, 'paid'); await y.call('state'); assert.deepEqual(await sent(), [], 'once');
});

test('words to a chat that two machines call theirs go to the one it stands under, by the id it has there', async () => {
  const seen: [string, unknown][] = [], x = await phone((u, i) => {
    const mac_ = u.startsWith('https://macbook'), at = u.split('/live/')[1]!; if (!at.startsWith('state')) { seen.push([`${mac_ ? 'mac' : 'mini'} ${at}`, i.body ? JSON.parse(String(i.body)) : null]); return said({ ok: true, entries: [] }); }
    return said({ ...(mac_ ? mac() : { ...mini(), self: 'srv_mac', agents: [a('l1', 'shop', 'laptop')] }), shell: 'one', v: 'v1' });
  });
  await x.call('state'); await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(seen.splice(0).filter((s) => s[0] === 'mac push'), [['mac push', { op: 'skip', machines: [] }]], 'the MacBook still rings for its own chats');
  await x.post('send', { id: 'macbook:l1', text: 'a' }); await x.post('send', { id: 'l1', text: 'b' }); await x.call('chat?id=macbook%3Al1&n=30'); await x.call('kinds?machine=macbook%3Alaptop');
  assert.deepEqual(seen, [['mac send', { id: 'l1', text: 'a' }], ['mini send', { id: 'l1', text: 'b' }], ['mac chat?id=l1&n=30', null], ['mac kinds', null]]);
});

// ---- a machine that sleeps: a made-up door that answers, stops, wakes for a few seconds and stops again. The clock is made up too.
async function sleeper(which: 'first' | 'other', run: (x: { open(): ReturnType<typeof phone>; door: { up: boolean; hang?: Promise<void> }; pass(s: number): void; at(): string }) => Promise<void>) {
  const real = Date.now, box = new Map<string, Response>(), g = globalThis as any, door: { up: boolean; hang?: Promise<void> } = { up: true };
  let t = new Date(2026, 11, 26, 18, 42).getTime(); Date.now = () => t;
  g.caches = { open: async () => ({ match: async (k: string) => box.get(k)?.clone(), put: async (k: string, v: Response) => { box.set(k, v); }, delete: async (k: string) => box.delete(k) }) };
  const answer = async (u: string) => {
    if (u.startsWith('https://macbook') === (which === 'other')) { await door.hang; if (!door.up) throw new TypeError('Load failed'); }
    return which === 'first' ? said({ ...mac(), shell: 'one', v: 'v1' }) : list(u);
  };
  try { await run({ door, pass: (s) => { t += s * 1000; }, at: () => clock(t, t), open: () => phone(answer, '', which === 'first') }); } finally { Date.now = real; delete g.caches; }
}
// What the list says of the sleeper's chat: whether it works, the words of its machine, and, when it is the only door, whether the whole list is marked old.
const look = async (which: 'first' | 'other') => {
  const r = await fetch('/live/state'), b = await r.json() as Board, c = b.agents.find((q) => q.id === 'l1')!, m = b.machines.find((q) => q.id === c.machine)!;
  return [c.working, m.note ?? '', ...(which === 'first' ? [(r as { old?: boolean }).old === true] : [])];
};
const later = () => new Promise((r) => setTimeout(r, 20));

for (const which of ['first', 'other'] as const) {
  const is = (working: boolean, note: string, old = false) => [working, note, ...(which === 'first' ? [old] : [])];
  test(`${which} door: it answers, stops, wakes for a few seconds and stops again: nothing works by an old answer, and it is back only when it stays`, () => sleeper(which, async ({ open, door, pass, at }) => {
    await open(); assert.deepEqual(await look(which), is(true, ''));
    const seen = at();
    door.up = false; pass(4); assert.deepEqual(await look(which), is(true, ''), 'one lost question changes nothing');
    pass(4); assert.deepEqual(await look(which), is(false, `No answer since ${seen}`, true));
    door.up = true; pass(4); assert.deepEqual(await look(which), is(false, `Last seen ${at()}`), 'awake for a moment: heard, not yet back');
    pass(20); assert.equal((await look(which))[0], false);
    door.up = false; pass(15); await look(which); pass(4); assert.equal((await look(which))[0], false);
    door.up = true; for (let i = 0; i < 4; i++) { pass(15); assert.equal((await look(which))[0], false, `answer ${i + 1}: not yet 50 s`); }
    pass(15); assert.deepEqual(await look(which), is(true, ''), 'it stayed');
  }));
  test(`${which} door: a start from the cache says Last seen until an answer comes`, () => sleeper(which, async ({ open, door, pass, at }) => {
    await open(); await look(which); pass(4); await look(which); const seen = at();
    pass(3600); await open(); assert.deepEqual(await look(which), is(false, `Last seen ${seen}`, true), 'as it was kept');
    await later(); assert.deepEqual(await look(which), is(true, ''), 'one answer is enough for a machine that never stopped');
    door.up = false; pass(3600); await open(); await look(which); pass(4);
    assert.match(String((await look(which))[1]), /^No answer since /);
  }));
  test(`${which} door: back in the app after a while, what was said before is shown at once, as old`, () => sleeper(which, async ({ open, door, pass, at }) => {
    await open(); await look(which); const seen = at();
    let go!: () => void; door.hang = new Promise<void>((r) => { go = r; }); pass(600);
    assert.deepEqual((await look(which)).slice(0, 2), [false, `Last seen ${seen}`], 'without waiting for the door');
    go(); door.hang = undefined; await later(); assert.deepEqual(await look(which), is(true, ''));
  }));
}

test('a chat of this page’s own machine that does not come is given up, so it is asked again', async () => {
  const limits: number[] = [], was = AbortSignal.timeout; AbortSignal.timeout = (ms) => { limits.push(ms); return was.call(AbortSignal, ms); };
  try { const x = await phone(list); await x.call('state'); limits.length = 0; await x.call('chat?id=m1&n=30'); assert.deepEqual(limits, [15000]); } finally { AbortSignal.timeout = was; }
});
