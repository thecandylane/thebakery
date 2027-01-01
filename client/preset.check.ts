// node --test client/preset.check.ts: the reader of bakery-preset.json, the five that come with the Bakery, and where their windows stand at two sizes.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MOST, WINDOWS, changes, frameOn, mayGo, placeOn, readPreset, readRule, readSkill, readTool, whyAppStays, whyStays } from './preset-core.ts';
import { createPreset } from './preset.ts';
import type { Desk } from './preset.ts';
import { registry } from './registry.ts';
import { defaults } from './settings.ts';
import type { WinFrame } from './wm-core.ts';

const root = join(import.meta.dirname, '..'), base = { name: 'One', bakery: '>=1.0.0', apps: ['bakery.focus'], windows: [{ id: 'notepad', x: 0, y: 0, w: 50, h: 50 }, { id: 'bakery.focus:tile', x: 60, y: 0 }] };
const read = (more: object = {}) => readPreset(JSON.stringify({ ...base, ...more }));
const wins = (app: string): { id: string; w: number; h: number }[] => { const m = JSON.parse(readFileSync(join(root, 'apps', app, 'bakery-app.json'), 'utf8')); return [...m.windows, ...m.widgets ?? []]; };

test('a word that is not known is refused, wherever it stands', () => {
  assert.equal(read().windows.length, 2);
  for (const [more, why] of [[{ rights: {} }, /"rights" is not known/], [{ keys: [] }, /"keys"/], [{ look: { font: 'x' } }, /"font"/], [{ windows: [{ id: 'notepad', x: 0, y: 0, open: 1 }] }, /"open"/], [{ workflow: [{ kind: 'build', name: 'B', who: {} }] }, /"who"/], [{ workflow: [{ kind: 'check', name: 'C', command: 'ls' }] }, /"command"/], [{ prompts: [{ title: 'a', text: 'b', send: true }] }, /"send"/]] as [object, RegExp][]) assert.throws(() => read(more), why);
  assert.throws(() => readPreset('{'), /not JSON/); assert.throws(() => read({ bakery: '>=9.0.0' }), /needs Bakery 9/); assert.throws(() => read({ name: '' }), /name/);
});
test('it names no window that is a chat or of an app it does not bring', () => {
  for (const id of ['space', 'baker', 'bakery.cve:main', 'x', '__proto__']) assert.throws(() => read({ windows: [{ id, x: 0, y: 0 }] }), /no window of the desk/);
  assert.throws(() => read({ windows: [{ id: 'notepad', x: 0, y: 0 }, { id: 'notepad', x: 9, y: 0 }] }), /twice/); assert.throws(() => read({ windows: [{ id: 'notepad', x: -1, y: 0 }] }), /x is not a number/); assert.throws(() => read({ windows: [{ id: 'notepad', x: 0, y: 0, w: 50 }] }), /go together/);
  assert.deepEqual([...WINDOWS].sort(), registry.map((d) => d.id).filter((id) => id !== 'space' && id !== 'baker').sort(), 'the list is the registry without the chat windows');
});
test('no address, no path and no mail address goes along', () => {
  for (const text of ['see https://example.com', 'open ~/notes', 'cat /etc/hosts', 'C:\\work', 'ask me@example.com', 'ping 10.0.0.2', '\u202eabc']) assert.throws(() => read({ prompts: [{ title: 'a', text }] }), /address or a path|not right/, text);
  assert.equal(read({ prompts: [{ title: 'a', text: 'this and/or that, 24/7\nnext line' }] }).prompts.length, 1); assert.ok(!mayGo('Tidy the Garden app', ['garden app']) && mayGo('Tidy it', ['garden app']) && !mayGo('go to ../x', []));
});
test('the workflow ends with you and a commit', () => {
  assert.throws(() => read({ workflow: [{ kind: 'build', name: 'B' }, { kind: 'commit', name: 'C' }] }), /one build/); assert.throws(() => read({ workflow: [{ kind: 'you', name: 'Y' }, { kind: 'build', name: 'B' }, { kind: 'commit', name: 'C' }] }), /one build/);
});
test('what changes is said before it does', () => {
  assert.deepEqual(changes(read({ look: { time: 'day' } }), [], { 'bakery.focus': 'Focus timer' }), ['Adds Focus timer. You allow each one', 'Puts 2 windows in place and closes the others', 'Changes the sea and the look']);
  assert.ok(!changes(read(), ['bakery.focus'], {}).some((l) => l.startsWith('Adds')));
});
test('the five are whole: each app and window is there, and nothing stands on another or over the edge at either size', () => {
  const five = readdirSync(join(root, 'presets')).sort(); assert.deepEqual(five, ['calm-desk', 'security-research', 'small-business', 'solo-developer', 'student']);
  for (const id of five) {
    const p = readPreset(readFileSync(join(root, 'presets', id, 'bakery-preset.json'), 'utf8'));
    for (const a of [{ w: 1280, h: 686, left: 280 }, { w: 1440, h: 866, left: 280 }]) {
      const at = p.windows.map((x) => { const [app, win] = x.id.split(':'), d = win ? wins(app!).find((v) => v.id === win) : registry.find((r) => r.id === x.id); assert.ok(d, `${id}: ${x.id}`); return { id: x.id, ...frameOn(x, d!, a) }; });
      for (const f of at) assert.ok(f.x >= a.left && f.y >= 0 && f.x + f.w <= a.w && f.y + f.h <= a.h, `${id}: ${f.id} at ${a.w}`);
      for (const f of at) for (const g of at) if (f !== g) assert.ok(f.x + f.w <= g.x || g.x + g.w <= f.x || f.y + f.h <= g.y || g.y + g.h <= f.y, `${id}: ${f.id} on ${g.id} at ${a.w}`);
    }
    for (const x of p.look.pins ?? []) if (x.includes(':')) assert.ok(wins(x.split(':')[0]!).some((v) => v.id === x.split(':')[1]), x);
  }
});
test('where a window stands is said in percent and comes back', () => {
  const a = { w: 1440, h: 866, left: 280 }, f = frameOn({ id: 'x', x: 30, y: 20, w: 40, h: 50 }, { w: 1, h: 1 }, a), p = placeOn('x', f, a, true), g = frameOn(p, { w: 1, h: 1 }, a);
  for (const k of ['x', 'y', 'w', 'h'] as const) assert.ok(Math.abs(f[k] - g[k]) <= 1, k);
});
test('using one moves the desk, and back brings windows, look and the Baker back, but not the window it is pressed in', () => {
  const f = (state: WinFrame['state'], x: number): WinFrame => ({ x, y: 0, w: 300, h: 200, state }), ids = ['mods', 'jobs', 'docs', 'notepad', 'terminal'];
  const wins: Record<string, WinFrame> = { mods: f('open', 500), jobs: f('open', 40), docs: f('min', 60), notepad: f('closed', 80), terminal: f('closed', 90) }, was = structuredClone(wins), store = new Map<string, string>();
  let order = [...ids], set = defaults(), baker = { place: 'dock', open: true }; const first = structuredClone(set);
  const desk: Desk = { area: () => ({ w: 1200, h: 700, left: 200 }), defs: () => registry.filter((d) => ids.includes(d.id)), wins: () => wins, order: () => order, shown: (id) => wins[id]!, settings: () => set, set: (p) => { set = { ...set, ...p }; },
    put: (id, r) => { wins[id] = { x: r.x, y: r.y, w: r.w, h: r.h, state: 'open' }; order = [...order.filter((x) => x !== id), id]; }, shut: (id) => { wins[id]!.state = 'closed'; }, low: (id) => { wins[id]!.state = 'min'; }, baker: () => baker, setBaker: (b) => { baker = b; } };
  const p = createPreset(desk, { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) });
  p.use('m1', readPreset(JSON.stringify({ name: 'One', bakery: '>=1.0.0', windows: [{ id: 'notepad', x: 0, y: 0, w: 50, h: 50 }], look: { time: 'night', sea: 'quiet lagoon' }, baker: 'away' })), 'mods');
  assert.deepEqual(ids.map((id) => wins[id]!.state), ['open', 'closed', 'closed', 'open', 'closed']); assert.equal(set.time, 'night'); assert.equal(baker.open, false); assert.equal(order.at(-1), 'mods');
  wins.mods!.x = 420; assert.equal(p.back('other', 'mods'), false, 'only the use it belongs to'); assert.equal(p.back('m1', 'mods'), true);
  assert.deepEqual(ids.map((id) => wins[id]!.state), ids.map((id) => was[id]!.state)); assert.deepEqual(wins.jobs, was.jobs); assert.equal(wins.mods!.x, 420); assert.equal(order.at(-1), 'mods'); assert.deepEqual(set, first); assert.equal(baker.open, true);
  assert.equal(p.back('m1', 'mods'), false, 'once');
});

test('rules, skills and tools: the limits hold, nothing hidden, no key, no address but the one of a tool', () => {
  assert.equal(read({ rules: Array.from({ length: MOST.rules }, (_, i) => ({ title: `r${i}`, text: 'x'.repeat(MOST.rule) })) }).rules.length, MOST.rules); assert.deepEqual(read().tools, []);
  for (const [more, why] of [[{ rules: Array.from({ length: MOST.rules + 1 }, (_, i) => ({ title: `r${i}`, text: 'x' })) }, /rules/], [{ rules: [{ title: 'a', text: 'x'.repeat(MOST.rule + 1) }] }, /longer/], [{ rules: [{ title: 'a', text: 'b' }, { title: 'a', text: 'c' }] }, /twice/], [{ rules: [{ title: 'a\nb', text: 'c' }] }, /hidden/], [{ rules: [{ title: 'a', text: 'b', when: 1 }] }, /"when"/], [{ agents: ['mine'] }, /agents/], [{ skills: ['../x'] }, /skills/],
    [{ tools: Array.from({ length: MOST.tools + 1 }, (_, i) => ({ name: `t${i}`, npm: 'x@1.0.0' })) }, /tools/]] as [object, RegExp][]) assert.throws(() => read(more), why);
  for (const h of ['\u200b', '\u202e', '\u2066', '\ufeff', '\u{e0061}', '\u3164', '\u00ad', '\r', '\u001b', '\ud800']) assert.throws(() => readRule({ title: 'a', text: `b${h}c` }), /hidden/, JSON.stringify(h)); assert.equal(readRule({ title: 'a', text: 'fine ✔️ 👍 é 漢\n\t- x' }).title, 'a');
  for (const npm of ['x', 'x@latest', 'x@^1.0.0', 'x@1', '../x@1.0.0', 'git+ssh://x@1.0.0', 'x@1.0.0 y', '-x@1.0.0', 'https://x/y.tgz']) assert.throws(() => readTool({ name: 'a', npm }), /exact version/, npm); assert.equal(readTool({ name: 'a', npm: '@scope/x@1.0.0-beta.1' }).npm, '@scope/x@1.0.0-beta.1');
  for (const args of [['$(id)'], ['a;b'], ['--api-key=x'], ['--token', 'x'], ['/etc/passwd'], ['https://x.com'], ['a\nb'], ['a b'], 'a']) assert.throws(() => readTool({ name: 'a', npm: 'x@1.0.0', args }), undefined, String(args));
  for (const url of ['http://x.com', 'https://u:p@x.com', 'https://x.com?key=1', 'https://x.com/#a', 'https://127.0.0.1', 'https://localhost', 'https://nas.local', 'https://[::1]/', 'https://2130706433/', 'file:///x', `https://x.com/sk-${'a1'.repeat(10)}`]) assert.throws(() => readTool({ name: 'a', url }), undefined, url);
  assert.equal(readTool({ name: 'a', url: 'https://nas.local/mcp' }, 'x', true).url, 'https://nas.local/mcp', 'one\'s own may be at home'); assert.throws(() => readTool({ name: 'a' }), /one of them/); assert.throws(() => readTool({ name: 'a', npm: 'x@1.0.0', url: 'https://x.com' }), /one of them/);
  const md = '---\nname: a\ndescription: >\n  what it\n  is for\nallowed-tools: Bash\n---\nx'; assert.equal(readSkill({ 'SKILL.md': md }).about, 'what it is for');
  for (const f of [{ 'a.md': 'x' }, { 'SKILL.md': 'x' }, { 'SKILL.md': md, 'x.py': 'x' }, { 'SKILL.md': md, '../x.md': 'x' }, { 'SKILL.md': md, 'A.md': 'x', 'a.md': 'x' }, { 'SKILL.md': md, 'a.md': 'x'.repeat(MOST.file + 1) }, { 'SKILL.md': md, ...Object.fromEntries(Array.from({ length: MOST.files }, (_, i) => [`${i}.md`, 'x'])) }]) assert.throws(() => readSkill(f as unknown as Record<string, string>));
  assert.equal(whyStays('password: hunter2hunter2', []), 'Looks like it holds a key'); assert.equal(whyStays('Keep the secret of good bread', []), '');
});

test('no text of a stranger holds the desk up: the longest file of a skill is read in under 100 ms, whatever stands in it', () => {
  const fill = (x: string, n: number = MOST.file) => x.repeat(Math.ceil(n / x.length)).slice(0, n), head = '---\nname: a\ndescription: b\n---\n';
  for (const x of ['a', '1', 'a-', 'a.', 'a1', 'a_', 'eyJ-', 'token ', 'token', 'bearer', 'bearer ', '@a', 'a@', 'a@a', '1.', '/', '.', '~', ' ', '\n', '\t', '-', '---\n', "'", '"a', '["', ':', 'a:', '://', '=', '\\', 'sk-', 'www', '-----BEGI', 'é', '👍', '\ud83d']) for (const [what, s] of [['', fill(x)], ['bearer', `bearer${fill(x, MOST.file - 6)}`], ['token', `token${fill(x, MOST.file - 5)}`], ['token=', `token=${fill(x, MOST.file - 6)}`], ['a@', `a@${fill(x, MOST.file - 2)}`], ['---', `---\n${fill(x, MOST.file - 4)}`]] as [string, string][]) {
    for (const [name, f] of Object.entries({ rest: () => readSkill({ 'SKILL.md': head, 'a.md': s }), top: () => readSkill({ 'SKILL.md': s }), about: () => readSkill({ 'SKILL.md': `---\nname: a\ndescription: ${s.slice(0, -40)}\n---\n` }), save: () => whyStays(s, ['garden']), app: () => whyAppStays(s, ['garden']) })) {
      const t = performance.now(); try { f(); } catch { /* refused is fine too */ } const ms = performance.now() - t; assert.ok(ms < 100, `${name}: ${what} ${JSON.stringify(x)} took ${Math.round(ms)} ms`);
    }
  }
  assert.equal(whyStays('write to jo.b+x@bakers.net', []), 'Holds a mail address'); assert.equal(whyStays('git+ssh://x', []), 'Holds an address'); assert.equal(whyStays(`eyJ${'a'.repeat(20)}.x`, []), 'Looks like it holds a key');
});
