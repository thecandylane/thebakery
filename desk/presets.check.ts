// node --test desk/presets.check.ts: using a preset, going back, and saving one's own. Nothing is granted by any of it.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { RecipeStep } from '../flows/types.ts';
import { whyNot } from '../flows/recipe.ts';
import { readPreset } from '../client/preset-core.ts';
import { appsIn } from './apps.ts';
import { keepHanded, lineOf, serversOf, setupOf } from './engine/server/setups.ts';
import { handSetup, setupIn } from './own-setup.ts';
import { readPack, writePack } from './pack.ts';
import { presetsIn } from './presets.ts';

const ROOT = join(import.meta.dirname, '..'), OLD: RecipeStep[] = [{ id: 'build', kind: 'build', name: 'Mine' }, { id: 'you', kind: 'you', name: 'You' }, { id: 'commit', kind: 'commit', name: 'Commit' }];
const manifest = (id: string, more: object = {}) => ({ id, publisher: id.split('.')[0], version: '1.0.0', title: 'Tally', bakery: '>=1.0.0', platforms: ['darwin', 'linux', 'win32'], windows: [{ id: 'main', page: 'index.html', w: 300, h: 300 }], rights: { storage: true }, ...more });
const packOf = (preset: object, apps: Record<string, Record<string, string>> = {}) => writePack('preset', new Map([['bakery-preset.json', Buffer.from(JSON.stringify(preset))], ...Object.entries(apps).flatMap(([id, l]) => Object.entries(l).map(([p, t]): [string, Buffer] => [`apps/${id}/${p}`, Buffer.from(t)]))]));
const ONE = { name: 'One', bakery: '>=1.0.0', apps: ['acme.tally', 'bakery.focus'], windows: [{ id: 'acme.tally:main', x: 0, y: 0 }] }, TALLY = { 'bakery-app.json': JSON.stringify(manifest('acme.tally')), 'index.html': '<p>hi' };
const setup = async (go: (x: any) => Promise<void>, names: string[] = []) => {
  const dir = mkdtempSync(join(tmpdir(), 'preset-')), data = join(dir, 'data'), all: Record<string, RecipeStep[]> = {};
  const apps = await appsIn({ data, own: join(ROOT, 'apps'), log: () => {}, read: {}, run: { call: async () => null, stop: () => {} }, net: { fetch: async () => ({}) } as any, mine: [dir] });
  const open = async () => presetsIn({ setup: await setupIn(data), agents: async () => ['claude', 'codex'], data, own: join(ROOT, 'presets'), apps, recipes: { all: () => all, save: (l) => { assert.equal(whyNot(l), ''); all['*'] = l; }, drop: () => { delete all['*']; } }, names: async () => names });
  try { await go({ dir, data, apps, all, open, presets: await open() }); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const ids = (apps: any) => apps.list().apps.map((a: any) => a.id).sort();

test('using one: first what changes, then its apps one card after another, and nothing by itself', () => setup(async ({ apps, all, presets }) => {
  assert.equal(presets.list().list.length, 5); const l = await presets.press({ op: 'look', id: 'solo-developer' }); assert.match(l.changes[0], /^Adds Pull requests, Checks, Usage, Focus timer\./); assert.ok(l.words.some((w: any) => w.name === 'Plan' && w.texts[0].text.startsWith('Read the code this touches first')) && l.words.some((w: any) => w.name === 'What next'), 'every word an agent will hear is shown before'); assert.deepEqual([ids(apps), all], [[], {}], 'looking changes nothing');
  const u = await presets.press({ op: 'use', token: l.token }); assert.equal(u.todo.length, 4); assert.deepEqual(ids(apps), [], 'still nothing is in'); assert.deepEqual(all['*']!.map((s: any) => s.id), ['plan', 'build', 'review', 'you', 'commit']); assert.equal(presets.list().prompts.length, 3);
  const c = await presets.press({ op: 'next' }); assert.equal(c.app, 'bakery.pulls'); assert.ok(c.card.rights.every((r: any) => !r.on)); await apps.press({ op: 'install', token: c.card.token, grants: [] });
  const d = await presets.press({ op: 'next' }); assert.deepEqual([d.app, d.left], ['bakery.checks', 3]); assert.equal((await presets.press({ op: 'next', skip: 'bakery.checks' })).app, 'bakery.usage', 'one passed over comes no more');
  await assert.rejects(presets.press({ op: 'use', token: l.token }), /again/); assert.deepEqual(ids(apps), ['bakery.pulls']); assert.ok(apps.list().apps[0].rights.every((r: any) => !r.on));
}));
test('one press brings back what was: the workflow, the prompts, and only the apps it brought go', () => setup(async ({ apps, all, presets, open }) => {
  all['*'] = OLD; await apps.press({ op: 'install', token: (await apps.press({ op: 'look', own: 'bakery.focus' })).token, grants: ['storage'] });
  await presets.press({ op: 'use', token: (await presets.press({ op: 'look', id: 'solo-developer' })).token }); await apps.press({ op: 'install', token: (await presets.press({ op: 'next' })).card.token, grants: [] }); assert.deepEqual(ids(apps), ['bakery.focus', 'bakery.pulls']);
  const later = await open(), mark = later.list().now.mark; assert.equal(later.list().now.name, 'Solo developer', 'it outlives a restart'); assert.deepEqual(await later.press({ op: 'back' }), { mark });
  assert.deepEqual([ids(apps), all['*'], later.list().now, later.list().prompts], [['bakery.focus'], OLD, null, []]); assert.ok(apps.list().apps[0].rights.some((r: any) => r.on), 'what was there keeps its rights'); assert.equal(apps.list().trash.length, 1); await assert.rejects(later.press({ op: 'back' }), /No preset/);
  assert.match((await later.press({ op: 'look', id: 'solo-developer' })).changes[0], /Pull requests/, 'one that lies in the trash can come again');
}));
test('an app packed in it is a stranger\'s: read as strictly, and asked for', () => setup(async ({ data, apps, presets }) => {
  const l = await presets.press({ op: 'look', pack: packOf(ONE, { 'acme.tally': TALLY }) }); assert.match(l.changes[0], /Tally, Focus timer/); await presets.press({ op: 'use', token: l.token });
  const c = await presets.press({ op: 'next' }); assert.equal(c.card.publisher, 'acme'); assert.ok(c.card.rights.every((r: any) => !r.on)); await apps.press({ op: 'install', token: c.card.token, grants: ['storage'] });
  await presets.press({ op: 'next', skip: 'bakery.focus' }); assert.ok(!existsSync(join(data, 'preset.bakery')), 'its file is gone once it is of no use');
}));
test('a hostile file is refused whole', () => setup(async ({ data, presets }) => {
  const bad = async (raw: string, why: RegExp) => { await assert.rejects(presets.press({ op: 'look', pack: raw }), why); assert.ok(!existsSync(data)); };
  await bad(packOf(ONE), /acme\.tally is not in this Bakery/); await bad(packOf(ONE, { 'acme.tally': { ...TALLY, 'bakery-app.json': JSON.stringify(manifest('acme.other')) } }), /another app inside/);
  await bad(packOf(ONE, { 'acme.tally': TALLY, 'acme.more': TALLY }), /belongs to no app/); await bad(packOf({ ...ONE, rights: ['storage'] }, { 'acme.tally': TALLY }), /"rights" is not known/);
  const out = JSON.parse(packOf(ONE, { 'acme.tally': TALLY })); out.files[0].path = 'apps/acme.tally/../../x'; await bad(JSON.stringify(out), /no path inside/); await bad(writePack('app', new Map([['bakery-app.json', Buffer.from('{}')]])), /app, not a preset/);
}));
test('saving one\'s own holds what one may give away, and it can be used', () => setup(async ({ dir, apps, all, presets }) => {
  const at = join(dir, 'tally'); mkdirSync(at); for (const [n, t] of Object.entries(TALLY)) writeFileSync(join(at, n), t);
  for (const from of [{ path: at }, { own: 'bakery.focus' }]) await apps.press({ op: 'install', token: (await apps.press({ op: 'look', ...from })).token, grants: ['storage'] });
  await apps.call('acme.tally', 'bakery.store', { op: 'set', key: 'k', value: 'my own words' }, { kind: 'owner' } as any).catch(() => {});
  all.p1 = [{ id: 'build', kind: 'build', name: 'Build', words: 'Work on the Garden app', who: { runtime: 'x', model: 'y', mode: '', effort: '' } }, { id: 'c', kind: 'check', name: 'Test', command: 'npm test' }, { id: 'review', kind: 'review', name: 'Read it', words: 'Look twice' }, ...OLD.slice(1)];
  const s = await presets.press({ op: 'save', name: 'My desk', ticks: ['look', 'windows', 'apps', 'app:acme.tally', 'workflow'], windows: [{ id: 'notepad', x: 0, y: 0, w: 40, h: 40 }, { id: 'acme.tally:main', x: 50, y: 0 }, { id: 'gone.app:main', x: 0, y: 50 }], look: { sea: 'garden app pond', time: 'day', pins: ['bakery.focus:main', 'gone.app:main'] } }); assert.equal(s.name, 'my-desk.bakery');
  const p = readPreset(readPack(s.text, 'preset').files.get('bakery-preset.json')!.toString()); assert.deepEqual([p.apps.sort(), p.windows.map((w) => w.id), p.look], [['acme.tally', 'bakery.focus'], ['notepad', 'acme.tally:main'], { time: 'day', pins: ['bakery.focus:main'] }]); assert.deepEqual(p.workflow.map((x) => [x.kind, x.words]), [['build', undefined], ['review', 'Look twice'], ['you', undefined], ['commit', undefined]]);
  for (const w of ['my own words', 'arden', 'npm test', dir, 'grants', 'storage":{']) assert.ok(!s.text.toLowerCase().includes(w.toLowerCase()), w);
  assert.ok((await presets.press({ op: 'look', pack: s.text })).token); await assert.rejects(presets.press({ op: 'save', name: 'me@example.com', windows: [] }), /address/);
}, ['Garden app']));

// ---- rules, skills and tools
const SKILL = { 'SKILL.md': '---\nname: release-notes\ndescription: Writing what changed\n---\nKeep it short.', 'more/words.txt': 'Plain words.' };
const FULL = { name: 'Full', bakery: '>=1.0.0', agents: ['claude', 'codex'], rules: [{ title: 'Small steps', text: 'One thing at a time.\nSay what you did.' }], skills: ['release-notes'], tools: [{ name: 'time', about: 'Tells the time', npm: 'mcp-time@1.2.3', args: ['--zone=UTC'] }, { name: 'docs', url: 'https://docs.example.com/mcp' }, { name: 'paid', url: 'https://paid.example.com/mcp', key: true }] };
const fullPack = (more: object = {}, skill: Record<string, string> = SKILL, name = 'release-notes') => writePack('preset', new Map([['bakery-preset.json', Buffer.from(JSON.stringify({ ...FULL, ...more }))], ...Object.entries(skill).map(([p, t]): [string, Buffer] => [`skills/${name}/${p}`, Buffer.from(t)])]));
const put = async (presets: any, pack: string) => presets.press({ op: 'use', token: (await presets.press({ op: 'look', pack })).token });
test('all that agents will go by is shown before, word for word; tools come switched off, and all of it goes again', () => setup(async ({ data, presets, open }) => {
  const l = await presets.press({ op: 'look', pack: fullPack() }); assert.equal(l.made, 'Made for Claude Code and Codex'); assert.deepEqual(l.changes, ['Gives your agents 1 rule and 1 skill, in all projects', 'Brings 3 tools, switched off']);
  assert.deepEqual(l.words.map((w: any) => [w.kind, w.name, w.texts]), [['Rule', 'Small steps', [{ name: '', text: FULL.rules[0]!.text }]], ['Skill', 'release-notes', Object.entries(SKILL).map(([name, text]) => ({ name, text }))]]); assert.deepEqual(l.tools.map((t: any) => [t.name, t.net, t.key]), [['time', false, false], ['docs', true, false], ['paid', true, true]]);
  assert.equal(setupOf(data), null, 'looking changes nothing'); await presets.press({ op: 'use', token: l.token }); const s = setupOf(data)!; assert.deepEqual([s.rules.length, s.skills.length, s.tools.length], [1, 1, 3]); assert.equal(readFileSync(join(s.dir, 'release-notes/SKILL.md'), 'utf8'), SKILL['SKILL.md']);
  assert.deepEqual(serversOf(s, {}), {}, 'none is on by itself'); assert.ok(presets.list().setup.rules[0].came);
  // the card's line is what starts; a token is good for that line alone
  const t = await presets.press({ op: 'tool-look', name: 'time' }); assert.equal(t.line, l.tools[0].line); await presets.press({ op: 'tool-on', token: t.token }); const on = serversOf(setupOf(data), { HOME: '/h' }) as any; assert.deepEqual(Object.keys(on), ['setup-time']); assert.equal([on['setup-time'].command, ...on['setup-time'].args].join(' '), t.line); assert.deepEqual(serversOf(setupOf(data)), {}, 'no package starts where there is no fence');
  await assert.rejects(presets.press({ op: 'tool-on', token: t.token }), /again/); await assert.rejects(presets.press({ op: 'tool-look', name: 'paid' }), /needs a key/); await presets.press({ op: 'tool', was: 'paid', name: 'paid', about: 'Other words', what: 'https://paid.example.com/mcp' }); await assert.rejects(presets.press({ op: 'tool-look', name: 'paid' }), /needs a key/);
  const u = await presets.press({ op: 'tool-look', name: 'docs' }); await presets.press({ op: 'tool', was: 'docs', name: 'docs', about: '', what: 'https://other.example.com/mcp' }); await assert.rejects(presets.press({ op: 'tool-on', token: u.token }), /again/, 'a tool that changed after the card is not turned on by it');
  await presets.press({ op: 'tool', was: 'time', name: 'time', about: '', what: 'mcp-time@1.2.4' }); assert.deepEqual(serversOf(setupOf(data), {}), {}, 'changed, so off again');
  await (await open()).press({ op: 'back' }); assert.equal(setupOf(data), null); assert.deepEqual(readdirSync(join(data, 'setup/skills')), []);
}));
test('one\'s own stays through use and back; a second preset takes the place of the first, and back brings the first', () => setup(async ({ data, presets }) => {
  await presets.press({ op: 'rule', title: 'Mine', text: 'See ~/notes' }); await presets.press({ op: 'skill', files: { 'SKILL.md': '---\nname: release-notes\ndescription: My own\n---\nx' } });
  await put(presets, fullPack()); let s = setupOf(data)!; assert.deepEqual([s.rules.map((r) => r.title), s.skills.map((k) => k.name)], [['Mine', 'Small steps'], ['release-notes', 'release-notes-2']]);
  assert.ok((await presets.press({ op: 'look', pack: fullPack() })).changes.at(-1).startsWith('Takes out')); await put(presets, fullPack({ rules: [{ title: 'Other', text: 'Else' }], skills: [], tools: [] }, {})); s = setupOf(data)!; assert.deepEqual([s.rules.map((r) => r.title), s.skills.map((k) => k.name), s.tools.length], [['Mine', 'Other'], ['release-notes'], 0]);
  await presets.press({ op: 'back' }); s = setupOf(data)!; assert.deepEqual([s.rules.map((r) => r.title), s.skills.map((k) => k.name), s.tools.length], [['Mine', 'Small steps'], ['release-notes', 'release-notes-2'], 3]); assert.ok(existsSync(join(s.dir, 'release-notes-2/more/words.txt')));
}));
test('a skill or tool of a hostile file is refused, and nothing is written', () => setup(async ({ data, presets }) => {
  const bad = async (raw: string, why: RegExp) => { await assert.rejects(presets.press({ op: 'look', pack: raw }), why); assert.ok(!existsSync(data)); }, md = SKILL['SKILL.md'];
  await bad(fullPack({}, {}), /not in the file/); await bad(fullPack({}, SKILL, 'other'), /belongs to no skill/); await bad(fullPack({ skills: ['other'] }, SKILL, 'other'), /another skill inside/); await bad(fullPack({}, { ...SKILL, 'run.sh': 'x' }), /not Markdown/); await bad(fullPack({}, { 'SKILL.md': `${md}\u200b` }), /hidden/);
  await bad(fullPack({}, { 'SKILL.md': md, 'a.md': 'see https://example.com' }), /address/); await bad(fullPack({ tools: [{ name: 'a', npm: 'x@1.0.0', on: true }] }), /"on" is not known/); await bad(fullPack({ rules: [{ title: 'a', text: 'b\u{e0041}' }] }), /hidden/);
}));
test('the list with ticks: what names a place is not ticked and says why, and only what is ticked goes', () => setup(async ({ presets, data }) => {
  const P = (b: object) => presets.press(b); for (const [title, text] of [['Plain', 'Be brief'], ['Path', 'Look in ~/notes'], ['Web', 'See https://example.com'], ['Mail', 'Ask me@example.com'], ['Name', 'As in the Garden app'], ['Key', `use sk-${'a1'.repeat(12)}`]]) await P({ op: 'rule', title, text });
  await P({ op: 'skill', files: SKILL }); await P({ op: 'tool', was: '', name: 'time', about: '', what: 'mcp-time@1.2.3' }); await P({ op: 'tool', was: '', name: 'docs', about: '', what: 'https://docs.example.com/mcp' });
  const rows = await P({ op: 'parts', windows: [] }), row = (n: string) => { const r = rows.find((x: any) => x.name === n); return [r.on, r.can, r.why]; };
  assert.deepEqual(['Plain', 'Path', 'Web', 'Mail', 'Name', 'Key', 'release-notes', 'time', 'docs'].map(row), [[true, true, undefined], [false, false, 'Holds a path'], [false, false, 'Holds an address'], [false, false, 'Holds a mail address'], [false, true, 'Names a project or a machine'], [false, false, 'Looks like it holds a key'], [true, true, undefined], [true, true, undefined], [false, true, 'Its address goes along']]);
  const all = rows.map((r: any) => r.k), read = (f: any) => readPreset(readPack(f.text, 'preset').files.get('bakery-preset.json')!.toString()), every = read(await P({ op: 'save', name: 'All', ticks: all })); assert.deepEqual([every.rules.map((r) => r.title), every.skills, every.tools.map((t) => t.name), every.agents], [['Plain', 'Name'], ['release-notes'], ['time', 'docs'], ['claude', 'codex']], 'a tick that may not be is no tick');
  const few = await P({ op: 'save', name: 'Few', ticks: [rows.find((r: any) => r.name === 'time').k] }); assert.deepEqual([read(few).rules, read(few).skills, read(few).tools.map(lineOf)], [[], [], setupOf(data)!.tools.slice(0, 1).map(lineOf)]); assert.ok(!few.text.includes(Buffer.from('Keep it short').toString('base64').slice(4, 12)));
}, ['Garden app']));
test('the engines of linked machines get the setup, the one changed last counts, and it goes there when it goes here', () => setup(async ({ dir, data, presets }) => {
  const far = join(dir, 'far'), own = await setupIn(data), sent: number[] = []; const until = async (f: () => boolean) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(f()); };
  let fails = 1; const stop = handSetup(own, async () => ['far'], async (_h, h) => { if (fails-- > 0) throw new Error('away'); sent.push(h.at); keepHanded(far, h); }, 10);
  try {
    await new Promise((r) => setTimeout(r, 60)); assert.deepEqual([sent, fails], [[], 1], 'with no setup nothing is said');
    await own.press({ op: 'skill', files: SKILL }); await until(() => fails === 0); await own.press({ op: 'rule', title: 'Mine', text: 'x' }); await until(() => sent.length === 1); const s = setupOf(far)!; assert.deepEqual([s.rules[0]!.title, readFileSync(join(s.dir, 'release-notes/more/words.txt'), 'utf8')], ['Mine', 'Plain words.']);
    keepHanded(far, { desk: 'other', at: 1, rules: [{ title: 'Old', text: 'x' }], skills: [], tools: [] }); keepHanded(far, { desk: 'other', at: 9e15, rules: [], skills: [], tools: [] }); assert.equal(setupOf(far)!.rules[0]!.title, 'Mine', 'neither an older one nor an empty one of another desk');
    assert.throws(() => keepHanded(far, { desk: 'other', at: 9e15, rules: [], skills: [{ name: 'a', about: 'x', files: { '../../x.md': 'x' } }], tools: [] }), /Not a path/); assert.equal(setupOf(far)!.rules[0]!.title, 'Mine');
    await own.press({ op: 'skill-drop', name: 'release-notes' }); await own.press({ op: 'rule-drop', id: own.list().rules[0]!.id }); await until(() => setupOf(far) === null);
  } finally { stop(); } void presets;
}));

test('the Bakery\'s own apps are one tick; every other app is a line of its own, off until ticked, and one with a mail address, a key or the home folder in it cannot go', () => setup(async ({ dir, apps, presets }) => {
  const add = async (id: string, page: string) => { const at = join(dir, id); mkdirSync(at); writeFileSync(join(at, 'index.html'), page); writeFileSync(join(at, 'bakery-app.json'), JSON.stringify(manifest(id, { title: id.split('.')[1] }))); await apps.press({ op: 'install', token: (await apps.press({ op: 'look', path: at })).token, grants: [] }); };
  await apps.press({ op: 'install', token: (await apps.press({ op: 'look', own: 'bakery.focus' })).token, grants: [] });
  await add('acme.plain', '<script>const token = readToken(); fetch("https://api.example.com/v1/x"); // three@0.160, icon@2x.png, me@example.com, /usr/bin</script>'); await add('acme.mail', 'write to jo@bakers.net'); await add('acme.key', `const k = "sk-${'a1'.repeat(12)}"`); await add('acme.garden', 'the Garden app'); await add('acme.home', `open ${dir}/notes`);
  const P = (b: object) => presets.press(b), rows = await P({ op: 'parts', windows: [{ id: 'acme.plain:main', x: 0, y: 0 }] }), row = (n: string) => { const r = rows.find((x: any) => x.name === n); return [r.kind, r.on, r.can, r.why, r.note]; };
  assert.deepEqual(rows.find((r: any) => r.k === 'apps').note, 'Focus timer'); assert.deepEqual(['plain', 'mail', 'key', 'garden'].map(row), [['App', false, true, undefined, undefined], ['App', false, false, 'Holds a mail address', 'index.html'], ['App', false, false, 'Looks like it holds a key', 'index.html'], ['App', false, true, 'Names a project or a machine', 'index.html']]); assert.deepEqual(row('home').slice(0, 3), ['App', false, false]); assert.match(row('home')[3], /index\.html holds a path of this machine/);
  const went = async (ticks?: string[]) => { const f = readPack((await P({ op: 'save', name: 'A', windows: [{ id: 'acme.plain:main', x: 0, y: 0 }], ...(ticks ? { ticks } : {}) })).text, 'preset').files, p = readPreset(f.get('bakery-preset.json')!.toString()); return [p.apps.sort(), p.windows.length, [...f.keys()].filter((k) => k.startsWith('apps/')).length]; };
  assert.deepEqual(await went(), [['bakery.focus'], 0, 0], 'nobody\'s app goes by itself'); assert.deepEqual(await went(rows.map((r: any) => r.k)), [['acme.garden', 'acme.plain', 'bakery.focus'], 1, 4]);
}, ['Garden app']));
