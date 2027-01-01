import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { originKey } from '../node/git.ts';
import { sidebarBook } from './sidebar-book.ts';

const dir = () => mkdtempSync(join(tmpdir(), 'sidebar-book-'));
const tick = () => new Promise(resolve => setImmediate(resolve));
const folder = (id: string, machine = 'laptop', path = '/' + id) => ({ id, path, machine });
const chat = (project: string) => ({ id: 'chat-' + project, project, touched: 7 });

test('an unresponsive machine never blocks another, first candidates freeze and Git is cached', async t => {
  const d = dir(); t.after(() => rmSync(d, { recursive: true }));
  const gate = Promise.withResolvers<void>();
  let calls = 0;
  const b = sidebarBook(d, async (path, machine) => {
    calls++;
    if (machine === 'server') await gate.promise;
    return { common: 'repo', worktree: path === '/tree' };
  });
  const far = folder('far', 'server', '/main'), here = [folder('main'), folder('tree'), folder('new')];
  const agents = [chat('main'),chat('tree'),chat('far')];
  b.observe('server', [far], [chat('far')]);
  b.observe('laptop', here, agents);
  b.change('laptop', '/new', true);
  await tick();
  for (let i = 0; i < 50; i++) b.observe('laptop', here, agents);
  assert.equal(calls, 4);
  assert.deepEqual(b.view([...here, far], agents).home, { main:'main', tree:'main', new:'new' });
  b.change('laptop','/main',false);
  gate.resolve(); await tick();
  const again = sidebarBook(d, async () => ({}));
  again.observe('laptop',here,agents);
  await tick();
  assert.deepEqual(again.view([...here,far], agents).home,{ new:'new', far:'far' });
});
test('only a failed first candidate may be added on retry, even across a restart', async t => {
  const d = dir(); t.after(() => rmSync(d, { recursive: true }));
  const ps = [folder('ok'),folder('missing'),folder('later')];
  const b = sidebarBook(d, async p => { if (p === '/missing') throw new Error(); return {}; });
  b.observe('laptop',ps,[chat('ok'),chat('missing'),{ ...chat('later'), lead: 'ok' }]); await tick();
  assert.deepEqual(b.view(ps,[]).home,{ ok:'ok' });
  assert.ok(b.view(ps,[]).error);
  const again = sidebarBook(d, async () => ({}));
  again.observe('laptop',ps,ps.map(p => chat(p.id))); await tick();
  assert.deepEqual(again.view(ps,[]).home,{ ok:'ok', missing:'missing' });
});
test('damaged lists are set aside intact with a visible warning', async t => {
  const d = dir(); t.after(() => rmSync(d, { recursive: true }));
  const bad = '{"version":1,"machines":{"laptop":false}}';
  writeFileSync(join(d,'sidebar.json'),bad);
  const b = sidebarBook(d,async () => ({}));
  b.observe('laptop',[],[]); await tick();
  assert.match(b.view([],[]).error!, /damaged/);
  assert.equal(readFileSync(join(d,readdirSync(d).find(x => x.startsWith('sidebar.damaged-'))!), 'utf8'),bad);
});
test('origin comparison drops login, query and fragment, retains the repository and host', () => {
  const key = originKey('https://example.invalid/desk/map.git');
  assert.ok(key);
  assert.equal(originKey('https://reader@example.invalid/desk/map?view=1#readme'),key);
  assert.equal(originKey('git@example.invalid:desk/map.git'),key);
  assert.notEqual(originKey('https://example.invalid/other/map.git'),key);
  assert.notEqual(originKey('https://elsewhere.invalid/desk/map.git'),key);
  assert.ok(!key.includes('example'));
});
