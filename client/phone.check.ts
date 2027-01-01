// The phone's lists: the Inbox's four places and their order, helpers as a count under their lead, search, the Baker kept out, and what Go may answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { byMachine, chats, failLine, greeting, inbox, yes } from './phone-order.ts';
import type { State, Thread } from './types.ts';

const t = (id: string, o: Partial<Thread> = {}): Thread => ({ id, title: id, project: 'shop', space: 'shop-main', machine: 'laptop', runtime: 'Claude Code', status: 'idle', lines: [], ...o });
const state = (threads: Thread[], more: Partial<State> = {}): State => ({
  threads, approvals: [], spaces: [], projects: [{ id: 'shop', color: 'yellow', x: 0, path: '/w/shop' }, { id: 'radar', color: 'lcyan', x: 0, path: '/w/radar', title: 'rye-toast', machine: 'mini' }],
  machines: [{ id: 'laptop', title: 'MacBook', kind: 'node' }, { id: 'mini', title: 'Mac mini', kind: 'node', online: false }], ...more,
} as unknown as State);
const born = new Map([['old', 1], ['new', 2]]);
const titles = (l: { id: string }[]) => l.map((c) => c.id);

test('a failed start is said after the card is gone, and names the chat', () => {
  assert.equal(failLine('Sort the fruit', 'Not started: This space has changes. Commit them first.'), 'Sort the fruit: Not started: This space has changes. Commit them first.');
  assert.equal(failLine('Sort the fruit', undefined), '');
});

test('Needs You, Done, Working, Idle; the newest on top', () => {
  const got = inbox(chats(state([
    t('old'), t('new'), t('w', { status: 'working' }), t('d', { status: 'done', attention: { reason: 'finished', at: '2026-12-23T10:00:00Z' } }),
    t('n', { status: 'needs' }), t('bad', { failed: true, attention: { reason: 'error', at: '' } }), t('off', { stopped: true }),
  ]), born, ''));
  assert.deepEqual(titles(got.needs), ['n']);
  assert.deepEqual(titles(got.done), ['d', 'bad']);
  assert.deepEqual(titles(got.working), ['w']);
  assert.deepEqual(titles(got.idle), ['new', 'old', 'off']);
  assert.equal(got.done[0]!.at, Date.parse('2026-12-23T10:00:00Z'), 'a finished chat counts from when it finished');
  assert.deepEqual([got.done[1]!.mark, got.idle[2]!.mark], ['stopped', 'stopped']);
});

test('the idle ones by their last use, not by when they were made', () => {
  const now = Date.now(), day = 86400000, made = new Map(Array.from({ length: 10 }, (_, i) => [`c${i}`, now - day - i]));
  made.set('mine', now - 90 * day); made.set('lead', now - 80 * day);
  const touched = { ...Object.fromEntries([...made.keys()].map((id) => [id, now - day])), mine: now - 60000, lead: now - 70 * day, kid: now - 30000 };
  const { idle } = inbox(chats(state([...made.keys()].map((id) => t(id)).concat(t('kid', { lead: 'lead' })), { sidebar: { home: {}, touched } }), made, ''));
  assert.deepEqual(titles(idle).slice(0, 2), ['lead', 'mine'], 'a lead stands where the newest use in its family is, and both are among the first eight');
  assert.deepEqual([idle[0]!.at, idle[1]!.at], [now - 30000, now - 60000], 'its age counts from there too');
});

test('helpers are a count on their lead, and theirs lift it', () => {
  const got = inbox(chats(state([t('lead'), t('kid', { lead: 'lead', status: 'working' }), t('grand', { lead: 'kid', status: 'needs' })]), born, ''));
  assert.deepEqual(titles(got.needs), ['lead']);
  assert.deepEqual([got.needs[0]!.helpers, got.needs[0]!.asking], [2, ['grand']]);
  assert.equal(got.working.length + got.idle.length + got.done.length, 0, 'a helper is never a row of its own');
  const ring = inbox(chats(state([t('a', { lead: 'b' }), t('b', { lead: 'a' })]), born, ''));
  assert.deepEqual([ring.idle.length, ring.idle[0]!.helpers], [1, 1], 'two that lead each other are not lost');
});

test('new pictures of a chat are said on its row, not on its lead', () => {
  const l = chats(state([t('lead'), t('kid', { lead: 'lead' }), t('other')], { opens: [{ id: '1', chat: 'other', doc: '', pics: true }, { id: '2', chat: 'kid', doc: '', pics: true }, { id: '3', chat: 'lead', doc: 'd' }] }), born, '');
  assert.deepEqual(l.filter((c) => c.pics).map((c) => c.id), ['other']);
});

test('the project, the machine, the Baker and search', () => {
  const all = chats(state([
    t('Search ranking fix', { project: 'radar', machine: 'mini' }), t('in a builder', { project: 'build' }), t('baker', { project: 'home' }), t('its own', { project: 'home' }),
  ], { sidebar: { home: { build: 'shop' }, touched: {} }, projects: [{ id: 'shop', color: 'yellow', x: 0 }, { id: 'radar', color: 'lcyan', x: 0, title: 'rye-toast' }, { id: 'build', color: 'white', x: 0 }, { id: 'home', color: 'white', x: 0 }] }), born, 'baker');
  assert.deepEqual(titles(all).sort(), ['Search ranking fix', 'in a builder', 'its own']);
  assert.deepEqual([all.find((c) => c.id === 'its own')!.project, all.find((c) => c.id === 'its own')!.projectId], ['', ''], 'one in the folder of the Baker has no project');
  const far = all.find((c) => c.id === 'Search ranking fix')!;
  assert.deepEqual([far.project, far.machine, far.away], ['rye-toast', 'Mac mini', 'offline']);
  assert.equal(all.find((c) => c.id === 'in a builder')!.project, 'shop');
  assert.deepEqual(titles(inbox(all, 'TOAST').idle), ['Search ranking fix'], 'by project');
  assert.deepEqual(titles(inbox(all, 'builder').idle), ['in a builder'], 'by title');
  assert.equal(inbox(all, 'nothing').idle.length, 0);
});

test('projects stand under their machines, those that need the owner first', () => {
  const s = state([t('n', { status: 'needs' }), t('i'), t('baker', { project: 'home' }), t('r', { project: 'radar', machine: 'mini' })],
    { projects: [{ id: 'aa', color: 'white', x: 0 }, { id: 'shop', color: 'yellow', x: 0 }, { id: 'radar', color: 'lcyan', x: 0, machine: 'mini' }, { id: 'home', color: 'white', x: 0 }] });
  const got = byMachine(s, chats(s, born, 'baker'), 'baker');
  assert.deepEqual(got.map((m) => [m.title, m.online, m.projects.map((p) => [p.id, p.chats, p.needs])]), [['MacBook', true, [['shop', 2, 1], ['aa', 0, 0]]], ['Mac mini', false, [['radar', 1, 0]]]]);
});

test('a folder where the Baker lived before is no project, its chats stay, and the Baker that moved is no second one', () => {
  const s = state([t('baker', { project: 'home' }), t('was', { project: 'home@Attic', title: 'Baker (moved to Desk)', machine: 'mini' }), t('left', { project: 'home@Attic', machine: 'mini' })], { bakers: ['baker', 'was', 'left'], projects: [{ id: 'home', color: 'white', x: 0 }, { id: 'home@Attic', title: 'Baker', color: 'white', x: 0, machine: 'mini' }] });
  const l = chats(s, born, 'baker'); assert.deepEqual(l.map((c) => [c.id, c.project, c.projectId]), [['left', '', '']]); assert.ok(byMachine(s, l, 'baker').every((m) => !m.projects.length));
});

test('nothing is said to work on a machine that is not there, whatever was said last', () => {
  const got = inbox(chats(state([t('w', { status: 'working', machine: 'mini' }), t('lead', { machine: 'mini' }), t('kid', { lead: 'lead', machine: 'mini', status: 'working' })]), born, ''));
  assert.deepEqual([got.working.length, got.idle.map((c) => c.away)], [0, ['offline', 'offline']]);
});

test('Go answers only a question with two plain answers, the first a yes; all else is opened', () => {
  const ask = (o: object) => yes({ ask: 'a', kind: 'question', title: 'The tests are green. Put it live?', ...o } as any), q = (labels: string[], o: object = {}) => ask({ kind: 'question', questions: [{ q: 'Put it live?', head: '', options: labels.map((label) => ({ label })), many: false, text: false, empty: false, ...o }] });
  assert.equal(ask({ options: ['Yes', 'No'] }), 'Yes'); assert.equal(ask({ options: ['Go ahead', 'Wait'] }), 'Go ahead'); assert.equal(q(['Yes, put it live', 'No']), JSON.stringify({ picks: [[0]], texts: [''] }));
  for (const options of [['No', 'Yes'], ['Go back', 'Stay'], ['Goose', 'Duck'], ['Yes', 'No', 'Later'], ['Yes'], []]) assert.equal(ask({ options }), null, options.join());
  assert.equal(q(['Yes', 'No'], { many: true }), null); assert.equal(q(['Yes', 'No'], { text: true }), null); assert.equal(q(['Yes', 'No'], { options: [{ label: 'Yes', note: 'It deletes the old one' }, { label: 'No' }] }), null, 'what an answer means is read first');
  assert.equal(ask({ options: ['Yes', 'No'], title: 'x'.repeat(141) }), null); for (const kind of ['command', 'plan', 'network']) assert.equal(ask({ kind, options: ['Yes', 'No'] }), null, 'never a permission');
  assert.deepEqual([4, 5, 12, 18].map(greeting), ['Good evening', 'Good morning', 'Good afternoon', 'Good evening']);
});
