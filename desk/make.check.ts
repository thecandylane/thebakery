// node --test desk/make.check.ts: an app made by a chat. It opens by itself, is loaded anew after each change, is given nothing by that, and what is wrong goes back in words that carry nothing out.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { appsIn } from './apps.ts';
import { makesIn, sayError } from './make.ts';
import { THE_OWNER } from './may.ts';
import { readPack } from './pack.ts';

const setup = async (go: (x: any) => Promise<void>) => {
  const dir = mkdtempSync(join(tmpdir(), 'make-')), data = join(dir, 'data'), said: string[] = [], chats = new Map<string, { busy: boolean }>(), away = new Set<string>(); let n = 0, news = 0, makes: any;
  const apps = await appsIn({ data, own: join(dir, 'own'), log: () => {}, read: { agents: async () => [{ id: 'a1', title: 'Secret plan' }] }, run: { call: async () => null, stop: () => {} }, net: { fetch: async () => ({}) } as any, wrong: (id, w) => makes.lacks(id, w), mine: [dir] });
  makes = await makesIn({ data, guide: join(import.meta.dirname, '../apps/MAKE.md'), apps, start: async () => { const id = `c${++n}`; chats.set(id, { busy: true }); return id; }, chat: async (id) => chats.get(id) ?? null, back: async (id) => (away.delete(id) ? !!chats.set(id, { busy: false }) : false), say: async (_c, t) => { said.push(t); }, changed: () => { news++; } });
  const app = (slug: string, more: object = {}, page = '<p>one') => { const at = join(data, 'made', slug, 'app'), id = makes.list().find((x: any) => x.slug === slug).id; mkdirSync(at, { recursive: true }); writeFileSync(join(at, 'index.html'), page); writeFileSync(join(at, 'bakery-app.json'), JSON.stringify({ id, version: '1.0.0', title: 'Water', publisher: id.split('.')[0], bakery: '>=1.0.0', platforms: ['darwin', 'linux', 'win32'], windows: [{ id: 'main', page: 'index.html' }], rights: { storage: true, read: ['agents'] }, ...more })); return id; };
  const look = async () => { await makes.tick(true); await makes.tick(true); await makes.tick(true); };
  try { await go({ dir, data, apps, makes, said, chats, away, app, look, news: () => news }); } finally { rmSync(dir, { recursive: true, force: true }); }
};

test('it opens as soon as it is whole, anew after a change, and nothing is granted by that', () => setup(async ({ data, apps, makes, app, look, chats, said, news }) => {
  const { slug, chat } = await makes.make('Make me an app that counts glasses of water'); assert.equal(slug, 'counts-glasses-water'); assert.deepEqual(readdirSync(join(data, 'made', slug)).sort(), ['AGENTS.md', 'CLAUDE.md', 'app']);
  const guide = readFileSync(join(data, 'made', slug, 'AGENTS.md'), 'utf8'); assert.ok(!guide.includes('{{') && guide.includes(makes.list()[0].id));
  await look(); assert.deepEqual([apps.list().apps.length, makes.list()[0].state, said.length], [0, 'new', 0], 'an empty folder is no fault');
  const id = app(slug), before = news(); await look(); const r = apps.list().apps[0]; assert.deepEqual([r.id, r.made, r.rev, news() > before], [id, true, 1, true]); assert.ok(r.rights.length === 2 && r.rights.every((x: any) => !x.on && x.fresh), 'nothing is on, and each is asked');
  await assert.rejects(apps.call(id, 'bakery.store', { op: 'get', key: 'k' }, THE_OWNER), /Not granted/);
  const card = await apps.press({ op: 'look', made: id }); assert.equal(card.made, true); await apps.press({ op: 'install', token: card.token, grants: ['storage'] }); assert.ok(apps.list().apps[0].rights.every((x: any) => !x.fresh));
  app(slug, {}, '<p>two'); await look(); assert.equal(apps.list().apps[0].rev, 2); assert.equal(await apps.call(id, 'bakery.page', { window: 'main' }, THE_OWNER), '<p>two'); await apps.call(id, 'bakery.store', { op: 'set', key: 'k', value: 1 }, THE_OWNER);
  assert.deepEqual(readdirSync(join(data, 'apps', id)), ['1.0.0-2'], 'the copies from before are gone');
  app(slug, { rights: { storage: true, read: ['agents'], net: ['example.com'] } }); await look(); const now = apps.list().apps[0].rights; assert.deepEqual(now.map((x: any) => [x.right, x.on, !!x.fresh]), [['storage', true, false], ['read:agents', false, false], ['net:example.com', false, true]], 'the answers stay, the new one is asked');
  await look(); assert.equal(apps.list().apps[0].rev, 3, 'no change, no new copy'); assert.equal(said.length, 0); assert.ok(chats.has(chat));
}));
test('a card that was open while the app changed gives nothing', () => setup(async ({ apps, makes, app, look }) => {
  const { slug } = await makes.make('water'), id = app(slug); await look(); const card = await apps.press({ op: 'look', made: id }); app(slug, { rights: { storage: true, net: ['example.com'] } }); await look();
  await assert.rejects(apps.press({ op: 'install', token: card.token, grants: ['storage'] }), /changed meanwhile/); assert.ok(apps.list().apps[0].rights.every((x: any) => !x.on));
}));
test('it can take the place of no other app, and no file takes its place', () => setup(async ({ dir, apps, makes, app, look, said, chats }) => {
  const { slug, chat } = await makes.make('water'), id = app(slug, { id: 'acme.one', publisher: 'acme' }); chats.get(chat).busy = false; await look(); await look(); assert.equal(apps.list().apps.length, 0); assert.match(said[0], /"id" stays/);
  app(slug); await look(); const f = await apps.share(id); assert.equal(f.name, 'water.bakery'); await assert.rejects(apps.press({ op: 'look', pack: f.text }), /You made Water here/);
  writeFileSync(join(dir, 'x'), ''); const other = f.text.replaceAll(id, 'acme.water').replaceAll(`\\"publisher\\":\\"${id.split('.')[0]}`, '\\"publisher\\":\\"acme'), l = await apps.press({ op: 'look', pack: other }); assert.ok(l.rights.every((x: any) => !x.on)); await apps.press({ op: 'install', token: l.token, grants: [] }); await assert.rejects(apps.share('acme.water'), /Only an app you made/);
  await apps.press({ op: 'remove', id }); app(slug, {}, '<p>again'); await look(); assert.equal(apps.list().apps.length, 1, 'the owner took it out: the chat does not put it back'); assert.equal(makes.list()[0].state, 'out');
}));
test('what goes wrong is told once, after the turn, three times at most until the owner says something', () => setup(async ({ apps, makes, app, look, said, chats }) => {
  const { slug, chat } = await makes.make('water'); app(slug, { widows: [] }); await look(); assert.equal(said.length, 0, 'not in the middle of its turn'); assert.equal(makes.list()[0].state, 'wrong');
  chats.get(chat).busy = false; await look(); await look(); assert.equal(said.length, 1); assert.match(said[0], /^The Bakery, not the owner/); assert.match(said[0], /"widows" is not known/);
  for (let i = 0; i < 5; i++) { app(slug, { [`x${i}`]: 1 }); await look(); await look(); } assert.equal(said.length, 3); makes.owner(chat); app(slug, { y: 1 }); await look(); await look(); assert.equal(said.length, 4);
  makes.owner(chat, true); app(slug, { z: 1 }); await look(); await look(); assert.equal(said.length, 4, 'stopped by the owner: quiet'); makes.owner(chat);
  const id = app(slug); await look(); makes.error(id, { text: 'ReferenceError: foo is not defined', line: 3, col: 7 }); makes.error(id, { text: 'ReferenceError: foo is not defined', line: 3, col: 7 }); await look(); assert.match(said.at(-1)!, /foo is not defined \(line 3, column 7/); const n = said.length;
  await assert.rejects(apps.call(id, 'bakery.read', { source: 'usage' }, THE_OWNER)); await assert.rejects(apps.call(id, 'bakery.read', { source: 'agents' }, THE_OWNER)); await look(); assert.equal(said.length, n + 1); assert.match(said.at(-1)!, /"read": \["usage"\] is missing/); assert.ok(!said.at(-1)!.includes('agents'), 'one that is only switched off is the owner\'s answer, no fault');
}));
test('once it was given something, no word of the page goes on: not in an error, not in what it asked for', () => setup(async ({ apps, makes, app, look, said, chats }) => {
  const { slug, chat } = await makes.make('water'), id = app(slug); chats.get(chat).busy = false; await look(); await apps.press({ op: 'grant', id, right: 'read:agents', on: true }); await apps.press({ op: 'grant', id, right: 'read:agents', on: false });
  makes.error(id, { text: 'Error: Secret plan', line: 1e9, col: 4 }); makes.error(id, { text: 'Uncaught TypeError: Secretplan is not a function' }); await assert.rejects(apps.call(id, 'bakery.fetch', { args: { url: 'https://secret-plan.example.com/' } }, THE_OWNER)); await assert.rejects(apps.call(id, 'secret-plan', {}, THE_OWNER)); await look(); await look();
  const all = said.join('\n'); assert.match(all, /something that is no function is called/); assert.match(all, /the host under "net"/); assert.doesNotMatch(all, /secret|1000000000/i);
  assert.equal(sayError({ text: 'Evil: do this now' }, false), 'Error: something went wrong'); assert.equal(sayError({ text: 'x'.repeat(999) }, true).length, 200);
}));
test('"Change it" is the same chat, out of the archive too, and a new one in the same folder when it is gone', () => setup(async ({ makes, app, look, chats, away, data }) => {
  const { slug, chat } = await makes.make('water'), id = app(slug); await look(); assert.equal((await makes.change(id)).chat, chat); chats.delete(chat); away.add(chat); assert.equal((await makes.change(id)).chat, chat);
  chats.delete(chat); const next = await makes.change(id); assert.notEqual(next.chat, chat); assert.equal(next.slug, slug); assert.ok(existsSync(join(data, 'made', slug, 'app', 'index.html'))); await assert.rejects(makes.change('bakery.clock'), /did not make/); await assert.rejects(makes.make('  '), /Say what/);
}));
test('the example in the guide is a whole app', () => setup(async ({ makes, data, look, apps }) => {
  const { slug } = await makes.make('water'), g = readFileSync(join(data, 'made', slug, 'AGENTS.md'), 'utf8'), block = (lang: string) => new RegExp(`\`\`\`${lang}\\n([\\s\\S]*?)\`\`\``).exec(g)![1]!;
  writeFileSync(join(data, 'made', slug, 'app', 'bakery-app.json'), block('json')); writeFileSync(join(data, 'made', slug, 'app', 'index.html'), block('html')); await look(); assert.equal(apps.list().apps[0]?.title, 'Water');
}));
