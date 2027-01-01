// node --test desk/usage.check.ts: the right read:usage gives numbers and names, never a word of a chat and no path; and a rise is counted once, on its day, from what the programs really tell.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { dayOf, hostsIn, name, site, trouble, usageBook } from './usage.ts';

const T = new Date(2026, 11, 26, 14, 5).getTime(), HOUR = 36e5;
const setup = async (go: (x: { dir: string; clock: { t: number }; start(): ReturnType<typeof usageBook> }) => Promise<void>) => {
  const dir = mkdtempSync(join(tmpdir(), 'usage-')), clock = { t: T };
  try { await go({ dir, clock, start: () => usageBook({ file: join(dir, 'usage.json'), now: () => clock.t, plan: async (_h, p) => p === 'claude' }) }); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const agent = (more: object) => ({ id: 'a1', provider: 'claude', model: 'claude-opus-5-6', projectName: 'mill', status: 'idle', createdAt: new Date(T + 1000).toISOString(), ...more });
const none = { now: null, trouble: null, hosts: null };

test('no word of a chat and no path comes out, wherever one is put', () => setup(async ({ dir, start }) => {
  const SAID = 'pistachio', words = `please keep the ${SAID} recipe secret`, path = `/Users/${SAID}/private/mill`;
  const u = await start(); await u.saw('', [agent({ title: words, cwd: path, projectName: path, model: `${path}/llama`, lastError: words, labels: { note: words }, pendingPermissions: [{ title: words }], lastUsage: { inputTokens: 5, outputTokens: 7, totalCostUsd: 1, note: words } })]);
  mkdirSync(join(dir, 'events')); const bad = [
    { actor: { kind: 'user', id: words }, action: `git.${SAID}`, resource: path, why: words }, { actor: { kind: 'user', id: 'owner' }, action: SAID, resource: words, why: `ENOENT: ${path}` },
    { actor: { kind: SAID, id: SAID }, action: words, resource: SAID, why: 'not allowed' }, { actor: { kind: 'app', id: 'acme.weather' }, action: SAID, resource: SAID, why: 'not granted' }, { actor: { kind: 'app', id: `../${SAID}` }, action: 'read', resource: SAID, why: SAID },
  ].map((e) => JSON.stringify({ v: 1, at: new Date(T).toISOString(), ok: false, ...e })).join('\n'); writeFileSync(join(dir, 'events', `${new Date(T).toISOString().slice(0, 7)}.jsonl`), bad + `\n${SAID} is no line\n`);
  const reached = [{ host: `${SAID}.evil.example`, count: 2, at: T, refused: true }, { host: `${SAID}.co.uk`, count: 1, at: T, refused: false }];
  const out = u.view({ now: { working: 1, waiting: 0, failed: 0 }, trouble: await trouble(dir, T), hosts: hostsIn(reached, T) }), text = JSON.stringify(out);
  assert.ok(JSON.stringify([bad, reached, path]).includes(SAID), 'the control: the word was put in'); assert.ok(!text.includes(SAID), text); assert.doesNotMatch(text, /[\\/]|secret|recipe|ENOENT|private/);
  assert.deepEqual([out.projects.map((p) => p.name), out.models.map((p) => p.name), out.hosts!.map((h) => h.host)], [['mill'], ['llama'], ['evil.example']], 'names do come out');
  assert.deepEqual(out.trouble!.map((t) => [t.who, t.what, t.refused, t.count]).sort(), [['Other', 'Other', false, 1], ['Other', 'Other', true, 1], ['You', 'Git', false, 1], ['You', 'Other', false, 1], ['acme.weather', 'Other', true, 1]]);
}));
test('a name is the last part of a path, and a host is its site', () => {
  assert.deepEqual([name('C:\\Users\\x\\mill', '-'), name('openrouter/meta/llama', '-'), name('/', '-'), name(undefined, '-')], ['mill', 'llama', '-', '-']);
  assert.deepEqual([site('a.b.example.com'), site('words.shop.co.uk'), site('10.0.0.7'), site('localhost'), site('...')], ['example.com', 'shop.co.uk', '10.0.0.7', 'localhost', 'unknown']);
});
test('a rise is counted once and on its day; an older chat, a crash and a total that begins again are not taken for more', () => setup(async ({ dir, start, clock }) => {
  let u = await start(); const say = (id: string, lastUsage: object, more: object = {}) => u.saw('', [agent({ id, lastUsage, updatedAt: new Date(clock.t).toISOString(), ...more })]), today = () => { const { cost, in: i, out, read } = u.view(none).days.at(-1)!; return [cost, i, out, read]; };
  clock.t = T + 2000; await say('old', { inputTokens: 900, outputTokens: 900, totalCostUsd: 50 }, { createdAt: new Date(T - HOUR).toISOString() }); assert.deepEqual(today(), [null, 0, 0, 0], 'what an older chat had spent has no day');
  await say('a1', { inputTokens: 10, outputTokens: 20, cachedInputTokens: 300, totalCostUsd: 1 }); await say('a1', { inputTokens: 10, outputTokens: 20, cachedInputTokens: 300, totalCostUsd: 1 }); assert.deepEqual(today(), [1, 10, 20, 300], 'seen twice, counted once');
  await say('a1', { contextWindowUsedTokens: 5 }, { status: 'running' }); await say('a1', { totalCostUsd: 0 }); assert.deepEqual(today(), [1, 10, 20, 300], 'a turn at work and a crash say nothing');
  u = await start(); await say('a1', { inputTokens: 4, outputTokens: 5, cachedInputTokens: 6, totalCostUsd: 1.5 }); assert.deepEqual(today(), [1.5, 14, 25, 306], 'the next turn, after the desk began again');
  await say('a1', { inputTokens: 1, outputTokens: 1, totalCostUsd: 0.25 }); assert.deepEqual(today(), [1.75, 15, 26, 306], 'a total that began again');
  await say('o1', { inputTokens: 100, outputTokens: 10, totalCostUsd: 2 }, { provider: 'omp', model: 'grok' }); await say('o1', { inputTokens: 130, outputTokens: 15, totalCostUsd: 3 }, { provider: 'omp', model: 'grok' }); assert.deepEqual(today(), [4.75, 145, 41, 306], 'omp tells the whole session');
  await say('c1', { inputTokens: 5000, outputTokens: 50 }, { provider: 'codex', model: 'gpt', status: 'running' }); assert.deepEqual(today(), [4.75, 145, 41, 306]); const v = u.view(none);
  assert.deepEqual([v.silent, v.plan], [{ cost: ['codex'], tokens: ['codex'] }, 1.75], 'a program that tells no sum is named, and what a plan covers is told apart');
  clock.t = T + 30 * HOUR; assert.equal(today()[0], null); assert.equal(u.view(none).days.at(-1)!.day, dayOf(clock.t)); await say('a1', { inputTokens: 1, outputTokens: 2, totalCostUsd: 0.5 }, { updatedAt: new Date(T + HOUR).toISOString() });
  assert.deepEqual([today()[0], u.view(none).days.at(-2)!.cost], [null, 5], 'the desk was shut: it is of the day the chat was last at work'); assert.deepEqual(u.view(none).days.map((d) => d.counted), [...Array(12).fill(false), true, true]);
  assert.ok(!/mill\/|title/.test(readFileSync(join(dir, 'usage.json'), 'utf8')));
}));
test('a log that is not there is no trouble, one that cannot be read is said', () => setup(async ({ dir }) => { assert.deepEqual(await trouble(dir, T), []); writeFileSync(join(dir, 'events'), ''); assert.equal(await trouble(dir, T), null); }));
test('a chat on the owner’s own key is not on the plan, though its program is', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'usage-')), asked: string[] = [];
  try {
    const u = await usageBook({ file: join(dir, 'usage.json'), now: () => T, plan: async (_h, p, id) => { asked.push(id); return p === 'claude' && id !== 'own'; } });
    await u.saw('', [agent({ id: 'own', lastUsage: { inputTokens: 5, outputTokens: 7, totalCostUsd: 2 } }), agent({ id: 'planned', lastUsage: { inputTokens: 5, outputTokens: 7, totalCostUsd: 3 } })]);
    assert.deepEqual(asked.sort(), ['own', 'planned'], 'each chat is asked by its id');
    assert.equal(u.view(none).plan, 3, 'only the chat on the plan counts as paid by it');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
