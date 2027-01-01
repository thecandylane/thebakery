// The Keys window's words and states: only the owner's approved words, one for each way the app says the key is, and the projects found by their folders.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listOf, only, onKey, SAYS, stateOf } from './keys-core.ts';

test('each way the key can be has its approved word', () => {
  assert.deepEqual(stateOf({}), ['Not set', '']);
  assert.deepEqual(stateOf({ slot: 'anthropic', state: 'none' }), ['Not set', '']);
  assert.deepEqual(stateOf({ state: 'again' }), ['Enter it again', 'bad']);
  assert.deepEqual(stateOf({ state: 'here', kept: 'store', works: 'works' }), ['Works', 'good']);
  assert.deepEqual(stateOf({ state: 'here', kept: 'session', works: 'works' }), ['Until you quit', '']);
  assert.deepEqual(stateOf({ state: 'here', kept: 'session', works: 'refused' }), ['Refused by Anthropic', 'bad'], 'a refused key says so, also when kept until you quit');
  assert.deepEqual(stateOf({ state: 'here', kept: 'store', works: 'unreachable' }), ['Anthropic didn’t answer', 'bad']);
  assert.deepEqual(stateOf({ state: 'here', kept: 'store', works: '' }), ['', ''], 'not tried yet: no word, never "Works"');
  assert.deepEqual([stateOf({ state: 'here', works: 'refused' }, 'OpenAI'), stateOf({ state: 'here', works: 'unreachable' }, 'OpenAI')], [['Refused by OpenAI', 'bad'], ['OpenAI didn’t answer', 'bad']], 'another maker: its name put in');
});
test('the projects on a key are found by their folders, and one of another slot or not listed is not', () => {
  const l = { slots: [{ slot: 'anthropic', held: true, projects: ['/a/shop', '/a/gone'] }], projects: [{ id: 'shop', path: '/a/shop' }, { id: 'till', path: '/a/till' }] };
  assert.deepEqual([...onKey(l, 'anthropic')], ['shop']); assert.deepEqual([...onKey(l, 'openai')], []); assert.deepEqual([...onKey({}, 'anthropic')], []);
});
test('the page says only approved words, and never asks for or shows a key', () => {
  const approved = ['Keys', 'Enter key', 'Replace', 'Remove', 'Projects on this key', 'Enter keys in The Bakery app.'];
  assert.equal(only('Claude Code'), 'Claude Code only, behind the fence. Never on your plan.');
  assert.deepEqual(Object.values(SAYS).sort(), approved.sort());
  const page = readFileSync(new URL('./keys.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /type: '(password|text)'|<input[^>]*text|\.key\b|sk-ant/, 'no field for a key, and nothing reads one');
});
test('twenty makers: the first ones and those in use are listed, the rest only when the search finds them', () => {
  const s = (slot: string, o = {}) => ({ slot, held: false, projects: [] as string[], maker: slot.toUpperCase(), proposed: true, ...o });
  const slots = [s('a', { first: true }), s('b', { first: true }), ...Array.from({ length: 18 }, (_, i) => s('m' + i))], names = (l: { slot: string }[]) => l.map((x) => x.slot);
  let r = listOf(slots, {}, ''); assert.deepEqual([names(r.list), r.more, r.found], [['a', 'b'], true, []]);
  r = listOf(slots, {}, ' M17 '); assert.deepEqual(names(r.found), ['m17']); assert.deepEqual(listOf(slots, {}, 'sk-ant-x').found, []);
  slots[5]!.held = true; slots[6]!.projects = ['/a']; r = listOf(slots, { m9: { state: 'here' }, m10: { state: 'again' }, m11: { state: 'none' } }, 'm');
  assert.deepEqual(names(r.list), ['a', 'b', 'm3', 'm4', 'm9', 'm10']); assert.equal(r.found.length, 14);
  assert.equal(listOf([s('a'), s('b')], {}, '').list.length, 2, 'an engine that names no first ones: all are listed');
});
