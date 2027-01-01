// The space panel against the stand-in DOM: loads the real desktop, opens spaces as a page does, and presses every control of the panel.
// Five runs, each in its own process (the shell keeps its state in modules): a wide screen, a phone, reduced motion, a real project (git) and a
// docked panel (dock). The first three each then start a
// fourth process that begins with the layout the first one saved, to see that a reload brings it back.
// It cannot tell how anything looks, where a menu lands, or whether a drag is smooth: the stand-in has no layout engine, so the drags
// are driven over rectangles this file lays out itself.
import { execFile, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { installDom, ROOT } from './dom.ts';
import type { Dom, Element } from './dom.ts';

const SCENES = { wide: { width: 1440, height: 800 }, phone: { width: 390, height: 640 }, reduced: { width: 1440, height: 800, reduced: true }, git: { width: 1440, height: 800 }, dock: { width: 1440, height: 800 } } as const;   // git: a short run with a real project; dock: the panel docked, and the layout calls
type Name = keyof typeof SCENES;

if (!process.argv[2]) {
  const self = fileURLToPath(import.meta.url);
  const runs: boolean[] = [];   // one after another: checks.sh says how many programs run at once
  for (const n of (Object.keys(SCENES) as Name[])) runs.push(await new Promise<boolean>((done) => {
    execFile(process.execPath, [self, n], { timeout: 280000, env: { ...process.env, NODE_NO_WARNINGS: '1' } }, (err, out, errOut) => { process.stdout.write(out + errOut); done(!err); });
  }));
  const ok = runs.every(Boolean);
  console.log(ok ? 'SPACE OK' : 'SPACE FAILED');
  process.exit(ok ? 0 : 1);
}

const name = process.argv[2] as Name;
const reload = process.argv[3] === 'reload';   // the layout the first run saved is in the environment
const cfg = SCENES[name];
const phone = name === 'phone', reduced = name === 'reduced';
const dom: Dom = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 20261129, ...cfg });
const { $, $$, run, press, fire, key, doc } = dom;
const A = (x: number, y: number) => ({ clientX: x, clientY: y });
const KEY = 'bakery.spaces.v1';
if (reload) dom.store.set(KEY, process.env.SPACES_SAVED!);

// ---- the git scene: the app's repos and git as an in-memory stand-in (window.bakery); the other scenes have no app
type FileSt = { path: string; staged: string; unstaged: string };
type DH = { id: string; header: string; lines: { k: string; t: string }[]; plus: number; minus: number };
const fake = {
  calls: [] as string[], pushFails: false, dirty: false, removes: [] as string[],
  repo: { branch: 'main', upstream: 'origin/main' as string | null, ahead: 0, behindMain: 0, files: [] as FileSt[], loose: {} as Record<string, DH[]>, staged: {} as Record<string, DH[]> },
  api: {} as Record<string, unknown>,
};
if (name === 'git') {
  const hk = (id: string, header: string, k: string): DH => ({ id, header, lines: [{ k: ' ', t: 'keep' }, { k: '-', t: 'old ' + k }, { k: '+', t: 'new ' + k }, { k: '+', t: 'more ' + k }], plus: 2, minus: 1 });
  const R = fake.repo, ok = (data?: unknown) => Promise.resolve({ ok: true, data });
  R.files = [{ path: 'src/a.ts', staged: 'M', unstaged: '' }, { path: 'src/b.ts', staged: '', unstaged: 'M' }, { path: 'notes.txt', staged: '', unstaged: '?' }];
  R.staged['src/a.ts'] = [hk('s1', '@@ -1,3 +1,4 @@', 'a')];
  R.loose['src/b.ts'] = [hk('h1', '@@ -3,3 +3,4 @@', 'b1'), hk('h2', '@@ -20,3 +21,4 @@', 'b2')];
  const note = (): DH[] => [{ id: 'n1', header: '@@ -0,0 +1,2 @@', lines: [{ k: '+', t: 'x' }, { k: '+', t: 'y' }], plus: 2, minus: 0 }];
  R.loose['notes.txt'] = note();
  const file = (f: string) => R.files.find((x) => x.path === f)!;
  fake.api = {
    status: async () => { fake.calls.push('status'); return { ok: true, data: { branch: R.branch, upstream: R.upstream, ahead: R.ahead, behind: 0, behindMain: R.behindMain, files: structuredClone(R.files) } }; },
    diff: async (_id: string, f: string, staged: boolean) => ok({ hunks: structuredClone((staged ? R.staged : R.loose)[f] ?? []) }),
    stage: async (_id: string, f: string, hunk?: string) => {
      fake.calls.push(`stage ${f}${hunk ? ' ' + hunk : ''}`);
      const x = file(f), mv = hunk ? (R.loose[f] ?? []).filter((q) => q.id === hunk) : R.loose[f] ?? [];
      R.loose[f] = (R.loose[f] ?? []).filter((q) => !mv.includes(q)); R.staged[f] = [...(R.staged[f] ?? []), ...mv];
      x.staged = x.unstaged === '?' ? 'A' : 'M'; if (!R.loose[f]!.length) x.unstaged = '';
      return ok();
    },
    unstage: async (_id: string, f: string, hunk?: string) => {
      fake.calls.push(`unstage ${f}${hunk ? ' ' + hunk : ''}`);
      const x = file(f), mv = hunk ? (R.staged[f] ?? []).filter((q) => q.id === hunk) : R.staged[f] ?? [];
      R.staged[f] = (R.staged[f] ?? []).filter((q) => !mv.includes(q)); R.loose[f] = [...(R.loose[f] ?? []), ...mv];
      if (!R.staged[f]!.length) x.staged = ''; x.unstaged = x.unstaged || 'M';
      return ok();
    },
    discard: async (_id: string, f: string, hunk?: string) => {
      fake.calls.push(`discard ${f}${hunk ? ' ' + hunk : ''}`);
      const x = file(f);
      R.loose[f] = hunk ? (R.loose[f] ?? []).filter((q) => q.id !== hunk) : [];
      if (!R.loose[f]!.length) { x.unstaged = ''; if (!x.staged) R.files = R.files.filter((q) => q !== x); }
      return ok({ undo: `1-${fake.calls.length}.patch` });
    },
    restore: async (_id: string, token: string) => {
      fake.calls.push(`restore ${token}`);
      if (!R.files.some((q) => q.path === 'notes.txt')) R.files.push({ path: 'notes.txt', staged: '', unstaged: '?' });
      R.loose['notes.txt'] = note();
      return ok();
    },
    commit: async (_id: string, msg: string) => { fake.calls.push(`commit ${msg}`); R.files = R.files.map((x) => ({ ...x, staged: '' })).filter((x) => x.unstaged); R.staged = {}; R.ahead++; return ok('abc1234'); },
    push: async () => {
      fake.calls.push('push');
      if (fake.pushFails) return ok({ ok: false, out: 'To origin\n ! [rejected] main -> main (fetch first)\nerror: failed to push some refs' });
      R.ahead = 0; return ok({ ok: true, out: '' });
    },
    fetch: async () => { fake.calls.push('fetch'); return ok(); },
    worktreeRemove: async (id: string, space: string, force?: boolean) => { fake.removes.push(`${space} ${!!force}`); if (fake.dirty && !force) return { ok: false, error: 'has changes' }; store.setRealSpaces(id, []); return ok(); },
    files: async () => { fake.calls.push('files'); return ok(['src/ui/x.tsx', 'src/b.ts', 'notes.txt', 'src/a.ts', 'README.md', 'src/b.ts']); },
  };
  const list = [{ id: 'acme', name: 'acme', path: '/Users/x/acme', color: 'lcyan' }];
  (globalThis as any).bakery = {
    repos: { list: async () => ({ ok: true, data: list }), add: async () => ({ ok: true }), remove: async () => ({ ok: true }), onChange: () => {} },
    git: fake.api,
  };
}

const store = await import('../store.ts');
const core = await import('../panes-core.ts');
const S = () => store.getState();
const mark = (s: string) => console.log(`${name}${reload ? ' (reload)' : ''}: ${s}`);
await import('../desktop.ts');
store.stopSim();   // the demo feed rests: every change below is ours
dom.settle(); await dom.idle(); run(2);

// ---- helpers
const side = $('#side'), desk = $('#desk');
const winOf = (id: string) => doc.querySelector(`.win[data-id="${id}"]`);
const P = (): Element => winOf('space')!;
const layout = () => JSON.parse(dom.store.get('bakery.layout.v1') ?? 'null');
const isOut = () => !!winOf('space') && !winOf('space')!.hidden && layout().wins.space.state === 'open';
const frontSpace = () => JSON.parse(dom.store.get('bakery.front.v1') ?? 'null')?.space;   // the space the panel showed last
const toSpace = (id: string) => dom.message({ t: 'nav', kind: 'space', id }, winOf('needs')!.querySelector('iframe')!.contentWindow);   // the list has no row for a space: a page asks for it
const agentRow = (id: string) => side.querySelectorAll('[data-thread]').find((b) => b.dataset.thread === id)!;
const drawerOpen = () => { if (phone && side.hidden) { press($('#spaces')); assert.ok(!side.hidden, 'the chip opens the drawer'); } };
const open = (id: string) => { drawerOpen(); if (!isMine(id)) { toSpace(id); run(1); } assert.ok(isOut(), `${id} is out`); };
const isMine = (id: string) => isOut() && frontSpace() === id;
const openAgent = (id: string) => { drawerOpen(); press(agentRow(id)); run(1); assert.ok(isOut(), `${id} is out`); };
const away = () => { press(P().querySelector('[data-away]')!); run(1); assert.ok(!isOut(), 'the panel is put away'); };
const saved = () => JSON.parse(dom.store.get(KEY) ?? 'null');
const tabs = () => P().querySelectorAll('[data-tab]');
const tabOn = () => tabs().filter((t) => t.attrs['aria-selected'] === 'true');
const panes = () => P().querySelectorAll('.pane');
const pane = (id: string) => P().querySelector(`.pane[data-pane="${id}"]`)!;
const paneIdsNow = () => panes().map((p) => p.attrs['data-pane']!);
// a pane's bar ends in ⋯ and ✕: ⋯ is an agent's own menu, a terminal's own, or the pane's. menuOf opens it; rowOf opens it and gives one of the pane's rows
// (row, col, zoom, tab, attach, detach), or ✕ itself; rowsOf gives what is in it, and shuts it again.
const moreOf = (p: Element): Element => p.querySelector('[data-k="menu"]') ?? p.querySelector('[data-k="tp-more"]') ?? p.querySelector('[data-pact="more"]')!;
const menuOf = (p: Element): Element => { press(moreOf(p)); const am = p.querySelector('.amenu'), tm = p.querySelector('.tp-menu'); return am && !am.hidden ? am : tm && !tm.hidden ? tm : doc.querySelector('.k-menu')!; };
const rowOf = (p: Element, a: string): Element => (a === 'close' ? p.querySelector('[data-pact="close"]')! : menuOf(p).querySelector(`[data-k="m-pane-${a}"]`)!);
const rowsOf = (p: Element): string[] => { const ks = menuOf(p).querySelectorAll('button').map((b) => b.attrs['data-k']!); press(moreOf(p)); return ks; };
const pact = (id: string, a: string) => rowOf(pane(id), a);
const focusedPane = () => P().querySelector('.pane.foc')!.attrs['data-pane']!;
const view = (space: string) => saved()[space] as import('../panes-core.ts').SpaceView;
const tabNow = (space: string) => { const v = view(space); return v.tabs[v.at]!; };
const kinds = (space: string) => paneIdsNow().map((id) => view(space).panes[id]!.kind);
const menu = () => P().querySelector('.sp-menu')!;
const menuOpen = () => !menu().hidden;
const logOf = (id: string) => pane(id).querySelector('.tlog')!.textContent;
const threadIds = () => S().threads.map((t) => t.id).sort();
const btn = (sel: string) => P().querySelector(sel)!;

// stand-in rectangles for what the drags need: panes side by side from x 100, 300 wide; the tab row on top; one split over all panes
dom.setLayout((el) => {
  if (!el.closest('.win.space')) return null;
  if (el.classList.contains('pane')) { const i = P().querySelectorAll('.sp-tree .pane').indexOf(el); return { left: 100 + i * 300, top: 100, width: 300, height: 400 }; }
  if (el.classList.contains('split')) { const n = el.querySelectorAll('.pane').length; const first = el.closest('.sp-tree')!.querySelector('.split') === el; return { left: 100, top: 100, width: first ? 300 * P().querySelectorAll('.sp-tree .pane').length : 300 * n, height: 400 }; }
  if (el.classList.contains('sp-bar')) return { left: 0, top: 0, width: 1000, height: 30 };
  if (el.classList.contains('body')) return { left: 0, top: 30, width: 1000, height: 500 };
  return null;
});

const hubAgents = () => S().threads.filter((t) => t.space === 'hub').map((t) => t.id);
const hub0 = hubAgents();

if (name === 'git') {
  // ---- a real project: its main space, the drawer, Keep, Undo and Restore, the primary button, the diff pane
  const flush = async (t = 0.2) => { await dom.idle(); run(t); await dom.idle(); };
  const sp = () => S().spaces.find((x) => x.project === 'acme')!;
  const R = fake.repo, calls = () => fake.calls.filter((c) => c !== 'status' && c !== 'fetch' && c !== 'files');
  assert.deepEqual([S().projects.find((x) => x.id === 'acme')?.path, sp().id, sp().title, sp().worktree, sp().path, sp().machine], ['/Users/x/acme', 'acme-main', 'main', 'acme', '/Users/x/acme', 'laptop'], 'a real project has its main space');
  store.navigate('space', 'acme-main'); run(1);
  open('acme-main'); await flush();
  assert.equal(tabs().length, 1); assert.equal(kinds('acme-main')[0], 'term', 'no agents: one shell');
  assert.equal(P().querySelector('.tp-name')!.attrs.title, '/Users/x/acme', 'the terminal starts in the real path, which its name says in a tooltip');
  assert.ok(!P().querySelector('.phd') && !P().querySelector('.tp-cc') && P().querySelector('.tp-strip')!.hidden, 'a lone terminal has one header and no path in it');
  for (const k of ['[data-away]', '[data-k="plus"]', '[data-drawer="files"]', '[data-drawer="changes"]']) assert.ok(btn(k), `${k} is in the tab row`);
  assert.ok(!btn('[data-k="more"]'), 'no delete for a real space');
  press(btn('[data-k="plus"]')); assert.deepEqual(menu().querySelectorAll('button').map((b) => b.textContent), ['New terminal'], 'no new agent in a real space'); press(btn('[data-k="plus"]'));
  // a worktree space can be deleted: the menu goes through git, and a space with changes needs the button that discards them
  store.setRealSpaces('acme', [{ id: 'acme-fix', title: 'fix', path: '/Users/x/acme-spaces/fix', branch: 'fix', main: false }]); run(0.5);
  open('acme-fix'); await flush();
  press(btn('[data-k="more"]')); const del = () => menu().querySelector('[data-k="m-delete"]')!;
  assert.equal(del().textContent, 'Delete space'); press(del()); assert.equal(del().textContent, 'Sure? Delete space', 'the first press only asks');
  fake.dirty = true; press(del()); await flush();
  assert.equal(fake.removes.at(-1), 'acme-fix false'); assert.ok(S().spaces.some((x) => x.id === 'acme-fix') && menuOpen(), 'git refused: the space stays and so does the menu');
  const force = menu().querySelector('[data-k="m-force"]')!;
  assert.ok(force && force.classList.contains('k-btn') && force.textContent === 'Discard changes and delete', 'a kit button in the same menu');
  press(force); await flush();
  assert.equal(fake.removes.at(-1), 'acme-fix true'); assert.ok(!S().spaces.some((x) => x.id === 'acme-fix'), 'it goes'); assert.ok(!isOut(), 'and the panel with it');
  fake.dirty = false; open('acme-main'); await flush();
  const drawer = () => P().querySelector('.sp-drawer')!;
  assert.ok(drawer().hidden);
  // Files: git's list as folders that open and shut; a file opens a pane
  {
    const rows = () => drawer().querySelectorAll('.frow').map((r) => (r.attrs['data-dir'] ? `/${r.attrs['data-dir']}` : r.attrs['data-file']));
    const row = (k: string) => drawer().querySelectorAll('.frow').find((r) => r.attrs['data-k'] === k)!;
    press(btn('[data-drawer="files"]')); await flush();
    assert.ok(!drawer().hidden && !drawer().classList.contains('git') && btn('[data-drawer="files"]').attrs['aria-checked'] === 'true');
    assert.equal(fake.calls.filter((c) => c === 'files').length, 1, 'git is asked once');
    assert.deepEqual(rows(), ['/src', 'README.md', 'notes.txt'], 'folders first, shut; a file listed twice is one');
    assert.equal(row('d-src').attrs['aria-expanded'], 'false');
    press(row('d-src')); assert.deepEqual(rows(), ['/src', '/src/ui', 'src/a.ts', 'src/b.ts', 'README.md', 'notes.txt']); assert.equal(row('d-src').attrs['aria-expanded'], 'true');
    press(row('d-src/ui')); assert.deepEqual(rows().slice(0, 4), ['/src', '/src/ui', 'src/ui/x.tsx', 'src/a.ts']);
    press(row('d-src')); assert.deepEqual(rows(), ['/src', 'README.md', 'notes.txt'], 'a folder shut hides what is in it');
    press(row('d-src')); assert.equal(rows().length, 7, 'and opens again as it was');
    const n = panes().length;
    press(row('f-src/a.ts')); await flush();
    assert.equal(panes().length, n + 1, 'a file opens a pane'); assert.equal(kinds('acme-main').at(-1), 'file');
    assert.equal(P().querySelector('.code')!.textContent.split('\n')[0], '// src/a.ts');
    for (const id of paneIdsNow().filter((q) => view('acme-main').panes[q]!.kind === 'file')) press(pact(id, 'close'));
    press(btn('[data-drawer="files"]')); assert.ok(drawer().hidden);
    press(btn('[data-drawer="files"]')); await flush(); assert.equal(fake.calls.filter((c) => c === 'files').length, 2, 'opened again: asked again');
    assert.equal(rows().length, 7, 'the folders stay open');
    press(btn('[data-drawer="files"]')); assert.ok(drawer().hidden);
    assert.deepEqual(calls(), [], 'no git write');
  }
  press(btn('[data-drawer="changes"]')); await flush();
  assert.ok(!drawer().hidden && drawer().querySelector('.gv'), 'the real Changes drawer');
  const g = (sel: string) => drawer().querySelector(sel)!, gs = (sel: string) => drawer().querySelectorAll(sel);
  const files = () => gs('.gv-name').map((r) => r.attrs['data-file']);
  assert.equal(g('.gv-br').textContent, '⎇ main'); assert.ok(g('.gv-chip').hidden, 'no chip while nothing is ahead or behind');
  assert.deepEqual(gs('.gv-cap').map((c) => c.textContent), ['STAGED', 'CHANGES']);
  assert.deepEqual(files(), ['src/a.ts', 'src/b.ts', 'notes.txt']);
  assert.deepEqual(gs('.gv-st').map((x) => x.textContent), ['M', 'M', '?']);
  assert.deepEqual(gs('.gv-row').map((r) => r.querySelectorAll('.gv-act').map((a) => a.attrs['data-gv']).join()), ['unstage', 'keep,undo', 'keep,undo']);
  assert.deepEqual([sp().branch, sp().changes.length], ['main', 3], 'the store follows the status');
  assert.ok(calls().length === 0 && fake.calls.includes('fetch'), 'opening reads; one fetch');
  // the primary button: Commit, off until there is a message
  assert.equal(g('.gv-go').textContent, 'Commit'); assert.ok(g('.gv-go').disabled, 'no message: off');
  const ta = g('.gv-msg') as unknown as { value: string };
  ta.value = 'fix a'; fire(g('.gv-msg'), 'input'); assert.ok(!g('.gv-go').disabled);
  ta.value = 'l1\nl2\nl3\nl4\nl5\nl6\nl7\nl8'; fire(g('.gv-msg'), 'input'); assert.equal(g('.gv-msg').attrs.rows, '6', 'it grows to 6 rows');
  ta.value = 'fix a'; fire(g('.gv-msg'), 'input'); assert.equal(g('.gv-msg').attrs.rows, '2');
  // Keep and Undo
  press(gs('.gv-row')[1]!.querySelector('[data-gv="keep"]')!); await flush();
  assert.deepEqual(calls(), ['stage src/b.ts']);
  assert.deepEqual(gs('.gv-row').map((r) => r.querySelector('.gv-name')!.attrs['data-side']), ['staged', 'staged', 'unstaged']);
  assert.ok(g('.gv-undo').hidden);
  press(g('[data-gv="undo"]')); await flush();
  assert.deepEqual(calls(), ['stage src/b.ts', 'discard notes.txt']);
  assert.ok(!g('.gv-undo').hidden && g('.gv-un').textContent === 'notes.txt', 'the undo row names the file');
  assert.equal(doc.activeElement, g('.gv-restore'), 'the keyboard is on Restore, so Escape reaches it');
  assert.deepEqual(gs('.gv-cap').map((c) => c.textContent), ['STAGED'], 'the file is gone from CHANGES');
  press(g('.gv-restore')); await flush();
  assert.ok(calls().at(-1)!.startsWith('restore 1-')); assert.ok(g('.gv-undo').hidden); assert.deepEqual(files(), ['src/a.ts', 'src/b.ts', 'notes.txt'], 'the file is back');
  press(g('[data-gv="undo"]')); await flush(); assert.ok(!g('.gv-undo').hidden);
  key(g('.gv-restore'), 'Escape'); assert.ok(g('.gv-undo').hidden, 'Escape dismisses the undo row');
  // Cmd+Enter commits; then Push ↑1, a rejected push, then nothing
  ta.value = 'fix a and b'; fire(g('.gv-msg'), 'input'); key(g('.gv-msg'), 'Enter', { metaKey: true }); await flush();
  assert.equal(calls().at(-1), 'commit fix a and b'); assert.equal(ta.value, '', 'the message is cleared');
  assert.equal(g('.gv-go').textContent, 'Push ↑1'); assert.ok(!g('.gv-go').disabled); assert.equal(g('.gv-chip').textContent, '↑1');
  assert.equal(sp().ahead, 1);
  fake.pushFails = true; press(g('.gv-go')); await flush();
  assert.ok(!g('.gv-err').hidden && g('.gv-err').textContent === 'error: failed to push some refs', 'a failed push shows the last line'); assert.equal(g('.gv-go').textContent, 'Push ↑1');
  fake.pushFails = false; press(g('.gv-go')); await flush();
  assert.ok(g('.gv-err').hidden); assert.ok(g('.gv-go').hidden, 'nothing to do: no button'); assert.ok(g('.gv-chip').hidden);
  R.behindMain = 12; await flush(3.5); assert.equal(g('.gv-chip').textContent, '12 behind'); assert.ok(!g('.gv-chip').hidden); R.behindMain = 0; await flush(3.5); assert.ok(g('.gv-chip').hidden, 'nothing when it has all of main');
  R.upstream = null; await flush(3.5); assert.equal(g('.gv-go').textContent, 'Publish', 'no upstream');
  R.upstream = 'origin/main';
  // the poll: every 3 s while the drawer shows
  const n0 = fake.calls.filter((c) => c === 'status').length;
  for (let i = 0; i < 4; i++) await flush(3.1);
  assert.ok(fake.calls.filter((c) => c === 'status').length >= n0 + 3, 'the status is read again and again');
  away(); const n2 = fake.calls.length; await flush(12); assert.equal(fake.calls.length, n2, 'a panel put away asks git nothing');
  open('acme-main'); await flush(3.5); assert.ok(!drawer().hidden && fake.calls.length > n2, 'out again: the drawer reads again');
  const hk = (id: string, header: string, k: string): DH => ({ id, header, lines: [{ k: ' ', t: 'keep' }, { k: '-', t: 'old ' + k }, { k: '+', t: 'new ' + k }, { k: '+', t: 'more ' + k }], plus: 2, minus: 1 });
  R.files.push({ path: 'src/c.ts', staged: '', unstaged: 'M' }); R.loose['src/c.ts'] = [hk('h1', '@@ -3,3 +3,4 @@', 'b1'), hk('h2', '@@ -20,3 +21,4 @@', 'b2')]; await flush(3.5);
  assert.ok(files().includes('src/c.ts'), 'an edit made elsewhere shows up');
  // the diff pane: real hunks, Keep and Undo for a hunk
  press(gs('.gv-name').find((n) => n.attrs['data-file'] === 'src/c.ts')!); await flush();
  const dp = () => P().querySelector('.gv-diff')!;
  assert.ok(dp(), 'a diff pane opened');
  assert.equal(dp().querySelectorAll('.gv-hunk').length, 2);
  assert.deepEqual(dp().querySelectorAll('.gv-cap').map((c) => c.textContent), ['CHANGES']);
  const hunks = () => dp().querySelectorAll('.gv-hunk');
  assert.deepEqual(hunks().map((x) => x.querySelector('.hh span')!.textContent), ['@@ -3,3 +3,4 @@', '@@ -20,3 +21,4 @@']);
  assert.deepEqual(hunks()[0]!.querySelectorAll('.gn').map((n) => n.textContent), ['3', '4', '4', '5'], 'line numbers from the header');
  assert.deepEqual(hunks()[0]!.querySelectorAll('.gl').map((l) => (l.classList.contains('add') ? '+' : l.classList.contains('del') ? '-' : ' ')), [' ', '-', '+', '+'], 'tinted by kind');
  press(hunks()[0]!.querySelector('[data-gv="keep"]')!); await flush();
  assert.equal(calls().at(-1), 'stage src/c.ts h1');
  assert.deepEqual(dp().querySelectorAll('.gv-cap').map((c) => c.textContent), ['CHANGES', 'STAGED'], 'unstaged first, then staged');
  press(dp().querySelector('.gv-hunk [data-gv="unstage"]')!); await flush();
  assert.equal(calls().at(-1), 'unstage src/c.ts h1');
  press(hunks()[0]!.querySelector('[data-gv="undo"]')!); await flush();
  assert.equal(calls().at(-1), 'discard src/c.ts h2');
  assert.ok(!dp().querySelector('.gv-undo')!.hidden, 'the diff pane has the undo row too'); assert.ok(!g('.gv-undo').hidden, 'and so has the drawer');
  press(dp().querySelector('.gv-restore')!); await flush();
  assert.ok(dp().querySelector('.gv-undo')!.hidden && g('.gv-undo').hidden);
  // the demo feed never touches the real space
  const before = JSON.stringify(sp());
  for (let i = 0; i < 300; i++) store.simStep(S(), Math.random);
  assert.equal(JSON.stringify(sp()), before, 'the sim never adds changes to the real space');
  assert.equal(S().threads.filter((t) => t.space === 'acme-main').length, 0, 'no agents in a real space');
  // closing the diff and the drawer stops the polling
  for (const id of paneIdsNow().filter((q) => view('acme-main').panes[q]!.kind === 'diff')) press(pact(id, 'close'));
  press(btn('[data-drawer="changes"]')); await flush(); assert.ok(drawer().hidden);
  const n1 = fake.calls.length; await flush(12); assert.equal(fake.calls.length, n1, 'nothing is asked while nothing is shown');
  // a space on another machine: its terminals run there (window.bakery.farTerm). This Mac's shells are never asked for one, even where that machine's cannot be reached
  {
    const asked: string[] = [], quiet = { write() {}, resize() {}, kill() {}, replay: async () => '', onData() {}, onExit() {} }, B = (globalThis as any).bakery;
    B.term = { ...quiet, open: async (id: string) => { asked.push(`here ${id}`); return { ok: true }; } };
    B.farTerm = (space: string) => ({ ...quiet, onAway() {}, open: async (id: string) => { asked.push(`there ${space} ${id}`); return { ok: true }; } });
    store.setRealProjects([{ id: 'acme', name: 'acme', path: '/Users/x/acme', color: 'lcyan' }, { id: 'opera', name: 'opera', path: '/srv/opera', color: 'lgreen', machine: 'mini' }]); run(0.5);
    store.navigate('space', 'opera-main'); run(1); open('opera-main'); await flush();
    assert.equal(kinds('opera-main')[0], 'term', 'no agents: one shell');
    assert.deepEqual(asked, ['there opera-main opera-main/p1:t1'], 'it runs there');
    press(btn('[data-k="plus"]')); press(menu().querySelector('[data-k="m-term"]')!); await flush();
    assert.equal(asked.length, 2); assert.ok(asked.every((a) => a.startsWith('there opera-main ')), 'a new one too');
    delete B.farTerm;   // a page that cannot reach that machine's shells
    press(btn('[data-k="plus"]')); press(menu().querySelector('[data-k="m-term"]')!); await flush();
    assert.equal(asked.length, 2, 'none of this Mac in their place');
    assert.equal(P().querySelector('.pane.foc .tp-away')?.textContent, 'Not on this machineTry again', 'it says so');
    delete B.term;
  }
  // the project goes: its space and the panel with it
  store.setRealProjects([]); run(1);
  assert.ok(!S().projects.some((x) => x.id === 'acme') && !isOut(), 'a removed project takes its space and the panel away');
  assert.deepEqual(dom.misses(), []); assert.deepEqual(dom.noise, []);
  mark('git ok');
  process.exit(0);
}

if (name === 'dock') {
  // ---- the panel docked in the project window: no bar controls, the drawer in the shell's element, layouts, add
  const { createPanel } = await import('../space-panel.ts');
  const { defaults } = await import('../settings.ts');
  const LKEY = 'bakery.layouts.v1';
  const mk = (c: string) => { const e = doc.createElement('div'); e.setAttribute('class', c); doc.body.append(e); return e; };
  const flush = () => { dom.settle(); run(0.3); };
  const api = { state: store.getState, settings: defaults, nav: () => {}, away: () => { aways++; }, guardChanged: () => {}, run: () => [] as string[], openDrawer: (k: 'files' | 'changes') => panel.drawer(k) };   // the shell's drawer
  let aways = 0;
  const lay = () => JSON.parse(dom.store.get(LKEY) ?? 'null');
  const proj = S().spaces.find((x) => x.id === 'hub')!.project, sib = S().spaces.find((x) => x.id !== 'hub' && x.project === proj)!.id;
  const first = hub0[0]!, second = hub0[1]!, T0 = threadIds();
  const bar = mk('bar sp-bar'), body = mk('body'), dr = mk('shell-drawer');
  const panel = createPanel(bar, body, api, { docked: true, drawer: dr });
  const ps = () => body.querySelectorAll('.pane'), ids = () => ps().map((p) => p.attrs['data-pane']!);
  const pv = (space = 'hub') => saved()[space] as import('../panes-core.ts').SpaceView;
  const front = (space = 'hub') => { const v = pv(space); return v.tabs[v.at]!; };
  const kindsOf = (space = 'hub') => ids().map((id) => pv(space).panes[id]!.kind);
  const threadsOf = (space = 'hub') => ids().map((id) => pv(space).panes[id]!.thread);
  const act = (id: string, a: string) => rowOf(body.querySelector(`.pane[data-pane="${id}"]`)!, a);
  assert.equal(bar.childElementCount, 0, 'no bar controls before a space');
  panel.show('hub'); flush();
  assert.equal(bar.childElementCount, 0, 'no `_`, no tab strip, no Files, no Changes, no +, no menu');
  assert.equal(bar.querySelectorAll('[data-away], [data-k], [data-drawer], .k-tab, .sp-tabs').length, 0);
  assert.deepEqual(panel.layouts(), { names: ['Code'], at: 0 }, 'the default layout, in front');
  assert.equal(front().name, 'Code'); assert.equal(pv().tabs.length, hub0.length + 1, 'the layout is a tab of its own beside the agents\' tabs');
  assert.deepEqual([kindsOf(), threadsOf()], [['agent'], [first]], 'the default tree: one pane of the first agent');
  assert.ok(ps()[0]!.classList.contains('foc'));
  assert.ok(!rowsOf(ps()[0]!).includes('m-pane-tab'), 'no way to a tab of its own');
  assert.equal(panel.space(), 'hub'); assert.equal(aways, 0);
  assert.equal(JSON.stringify(lay()), 'null', 'the names are saved when one is added');
  // the drawer: the shell's element
  assert.ok(dr.hidden && panel.drawerKind() === '' && !body.querySelector('.sp-drawer'), 'no drawer of its own in the body');
  const sp = () => S().spaces.find((x) => x.id === 'hub')!;
  panel.drawer('files'); flush();
  assert.ok(!dr.hidden && panel.drawerKind() === 'files' && saved().hub.drawer === 'files');
  assert.equal(dr.querySelectorAll('[data-file]').length, sp().files.length); assert.equal(dr.querySelector('h3'), null, 'no caption of its own');
  press(dr.querySelector('[data-file="hub/log.ts"]')!); flush();
  assert.deepEqual(kindsOf(), ['agent', 'file'], 'a file opens beside the focused pane');
  panel.drawer('changes'); flush();
  assert.equal(dr.querySelectorAll('[data-diff]').length, sp().changes.length); assert.equal(dr.querySelectorAll('[data-file]').length, 0);
  press(dr.querySelectorAll('[data-diff]')[0]!); flush();
  assert.deepEqual(kindsOf(), ['agent', 'file', 'diff']);
  panel.drawer('changes'); assert.equal(panel.drawerKind(), 'changes');
  panel.drawer(''); flush();
  assert.ok(dr.hidden && panel.drawerKind() === '' && saved().hub.drawer === '');
  assert.equal(bar.childElementCount, 0);
  // add: a terminal beside the focused pane; an agent once
  const before = ids();
  panel.add('term'); flush();
  assert.equal(ids().length, 4); assert.equal(kindsOf().at(-1), 'term'); assert.ok(!pv().panes[ids().find((i) => !before.includes(i))!]!.att, 'not attached to anything');
  assert.equal(focusedNow(), ids().find((i) => !before.includes(i)), 'the new pane has the focus');
  assert.ok(body.querySelector('.tin'), 'a terminal pane has its prompt');
  panel.add('agent', second); flush();
  assert.equal(ids().length, 5); assert.ok(threadsOf().includes(second));
  panel.add('agent', second); flush();
  assert.equal(ids().length, 5, 'an agent already shown is only focused');
  assert.equal(pv().panes[focusedNow()]!.thread, second);
  panel.add('agent', 'fix-lock'); panel.add('agent'); flush();
  assert.equal(ids().length, 5, 'an agent of another space, or none, adds nothing');
  assert.equal(pv().tabs.length, hub0.length + 1, 'no tab was made');
  assert.deepEqual(threadIds(), T0, 'no agent made or stopped');
  function focusedNow() { return body.querySelector('.pane.foc')!.attrs['data-pane']!; }
  // layouts: save as, switch, reset, shared by the spaces of the project
  const code = ids(), codeKinds = kindsOf();
  panel.saveLayoutAs('  Review  '); flush();
  assert.deepEqual(panel.layouts(), { names: ['Code', 'Review'], at: 1 });
  assert.equal(front().name, 'Review');
  assert.deepEqual(lay(), { [proj]: ['Code', 'Review'] }, 'the name is saved for the project');
  assert.deepEqual(kindsOf(), codeKinds, 'a copy of the layout in front');
  assert.ok(ids().every((i) => !code.includes(i)), 'with panes of its own');
  assert.deepEqual(threadsOf().filter(Boolean), [first, second]);
  panel.add('term'); flush(); assert.equal(ids().length, 6);
  panel.layout(0); flush();
  assert.equal(panel.layouts().at, 0); assert.deepEqual(ids(), code, 'Code is as it was');
  panel.layout(1); flush(); assert.equal(ids().length, 6, 'Review is as it was left');
  panel.layout(7); panel.layout(-1); flush(); assert.equal(panel.layouts().at, 1, 'no such layout: nothing');
  panel.saveLayoutAs('   '); flush(); assert.deepEqual(panel.layouts().names, ['Code', 'Review'], 'a blank name saves nothing');
  panel.saveLayoutAs('Review'); flush(); assert.equal(pv().tabs.filter((t) => t.name === 'Review').length, 1, 'the same name is no second layout');
  panel.resetLayout(); flush();
  assert.deepEqual([kindsOf(), threadsOf()], [['agent'], [first]], 'reset: the default tree');
  assert.equal(front().name, 'Review', 'it keeps its name');
  assert.deepEqual(threadIds(), T0, 'no agent is touched');
  panel.layout(0); flush(); assert.deepEqual(ids(), code, 'the other layout is untouched by a reset');
  // the project's names reach its other spaces
  panel.show(sib); flush();
  assert.equal(panel.space(), sib);
  assert.deepEqual(panel.layouts().names, ['Code', 'Review']);
  assert.deepEqual(pv(sib).tabs.map((t) => t.name).filter(Boolean), ['Code', 'Review'], 'a tab for each layout, in order');
  assert.equal(panel.layouts().at, 0, 'the first layout in front');
  assert.deepEqual([kindsOf(sib), threadsOf(sib)], [['agent'], ['fix-lock']], 'the default tree of that space');
  panel.saveLayoutAs('Run'); flush(); panel.show('hub'); flush();
  assert.deepEqual(panel.layouts().names, ['Code', 'Review', 'Run']);
  assert.equal(pv().tabs.filter((t) => t.name === 'Run').length, 1, 'the new name reached this space too');
  assert.equal(panel.layouts().at, 0, 'the layout it was left on');
  panel.layout(2); flush(); assert.deepEqual([kindsOf(), threadsOf()], [['agent'], [first]]);
  // closing the last pane never stops an agent: the layout stays, empty, with the grid of four buttons in it
  const only = ids()[0]!;
  press(act(only, 'close')); flush();
  const grid = () => body.querySelector('.sp-empty'), gb = (k: string) => body.querySelector(`.sp-empty [data-empty="${k}"]`)!;
  assert.equal(ids().length, 0); assert.ok(grid(), 'the empty layout shows its grid'); assert.equal(front().name, 'Run', 'the layout stays in front'); assert.equal(aways, 0, 'the panel is not put away');
  assert.deepEqual(body.querySelectorAll('.sp-empty .eb').map((b) => b.textContent), ['Agent', 'Terminal', 'Files', 'Changes'], 'names only, nothing else said');
  assert.deepEqual(threadIds(), T0); assert.deepEqual(panel.layouts(), { names: ['Code', 'Review', 'Run'], at: 2 });
  press(gb('agent')); flush();
  assert.ok(!grid(), 'a button fills the layout'); assert.deepEqual([kindsOf(), threadsOf()], [['agent'], [first]], 'Agent opens the first agent of the space'); assert.deepEqual(threadIds(), T0, 'and makes none');
  press(act(ids()[0]!, 'close')); flush(); press(gb('term')); flush(); assert.deepEqual(kindsOf(), ['term'], 'Terminal opens a terminal');
  press(act(ids()[0]!, 'close')); flush(); press(gb('files')); flush(); assert.equal(dr.hidden, false, 'Files opens the drawer'); assert.ok(grid(), 'the layout is still empty');
  press(gb('changes')); flush(); assert.equal(panel.drawerKind(), 'changes', 'Changes too');
  panel.layout(0); panel.resetLayout(); press(act(ids()[0]!, 'row')); flush(); assert.equal(ids().length, 2);
  press(act(ids()[0]!, 'close')); flush();   // the agent's pane takes the terminal attached to it along
  assert.equal(ids().length, 0, 'both panes closed: empty'); assert.equal(front().name, 'Code'); assert.ok(grid());
  panel.resetLayout(); flush(); assert.equal(ids().length, 1, 'Reset layout fills it again');
  // an agent asked for by show: beside the focused pane, in the layout in front; no tab is made
  const t0 = pv().tabs.length;
  panel.show('hub', second); flush();
  assert.ok(threadsOf().includes(second)); assert.equal(pv().tabs.length, t0, 'no tab of its own');
  const n = ids().length; panel.show('hub', second); flush(); assert.equal(ids().length, n, 'shown already: only focused');
  assert.equal(pv().panes[focusedNow()]!.thread, second);
  // a reload of the panel: layouts come back, names and trees
  panel.dispose();
  const bar2 = mk('bar sp-bar'), body2 = mk('body'), dr2 = mk('shell-drawer');
  const again = createPanel(bar2, body2, api, { docked: true, drawer: dr2 });
  again.show('hub'); flush();
  assert.deepEqual(again.layouts(), { names: ['Code', 'Review', 'Run'], at: 0 });
  assert.deepEqual(body2.querySelectorAll('.pane').map((p) => p.attrs['data-pane']), core.paneIds(front().tree), 'the same panes');
  again.dispose();
  // undocked: the same calls on the floating panel's own bar; its controls are all there
  const sp2 = S().spaces.find((x) => x.project === 'shop-site' && x.id === 'edge')!;
  const ubar = mk('bar sp-bar'), ubody = mk('body');
  const up = createPanel(ubar, ubody, api);
  up.show(sp2.id); flush();
  for (const k of ['[data-away]', '[data-k="plus"]', '[data-drawer="files"]', '[data-drawer="changes"]', '[data-k="more"]']) assert.ok(ubar.querySelector(k), `${k} is in the tab row of an undocked panel`);
  assert.ok(ubody.querySelector('.sp-drawer') && ubody.querySelectorAll('.sp-drawer').length === 1, 'its own drawer');
  const tabsOf = () => ubar.querySelectorAll('[data-tab]').map((t) => t.querySelector('.tt')!.textContent);
  const up0 = tabsOf();
  assert.deepEqual(up.layouts(), { names: ['Code'], at: -1 }, 'a plain tab in front is no layout');
  assert.deepEqual(tabsOf(), up0, 'asking made no tab');
  up.layout(0); flush();
  assert.deepEqual(tabsOf(), [...up0, 'Code'], 'the layout is a tab, called by its name'); assert.deepEqual(up.layouts(), { names: ['Code'], at: 0 });
  up.add('term'); flush(); assert.equal(ubody.querySelectorAll('.pane').length, 2);
  up.saveLayoutAs('Mine'); flush();
  assert.deepEqual(tabsOf(), [...up0, 'Code', 'Mine']); assert.deepEqual(up.layouts(), { names: ['Code', 'Mine'], at: 1 });
  assert.equal(ubody.querySelectorAll('.pane').length, 2);
  up.resetLayout(); flush(); assert.equal(ubody.querySelectorAll('.pane').length, 1);
  up.layout(0); flush(); assert.equal(ubody.querySelectorAll('.pane').length, 2, 'Code was not reset');
  up.drawer('files'); flush();
  assert.ok(!ubody.querySelector('.sp-drawer')!.hidden && ubar.querySelector('[data-drawer="files"]')!.attrs['aria-checked'] === 'true', 'the button follows the call');
  up.drawer(''); flush();
  assert.ok(ubody.querySelector('.sp-drawer')!.hidden);
  up.dispose();
  assert.deepEqual(dom.misses(), []); assert.deepEqual(dom.noise, []);
  mark('dock ok');
  process.exit(0);
}

if (reload) {
  // ---- a reload: the space comes back as it was saved
  const was = core.mergeViews(S(), saved()).hub!;   // the demo store is not saved: an agent made last time is not there now, and its tab is not
  assert.ok(was.tabs.length >= 2 && saved().hub.tabs.length > was.tabs.length, 'a tab of an agent that is gone is dropped');
  open('hub');
  assert.deepEqual(tabs().map((t) => t.attrs['data-tab']), was.tabs.map((t) => t.id), 'the same tabs');
  assert.equal(tabOn()[0]!.attrs['data-tab'], was.tabs[was.at]!.id, 'the same tab in front');
  const t = was.tabs[was.at]!;
  assert.deepEqual(paneIdsNow(), t.zoom ? [t.zoom] : core.paneIds(t.tree), 'the same panes in the same places');
  for (const g of P().querySelectorAll('.gut')) assert.equal(g.attrs['aria-valuenow'], String(Math.round(core.nodeOf(t.tree, g.attrs['data-gut']!)!.r * 100)), 'the same share');
  assert.equal(P().querySelector('.sp-drawer')!.hidden, !was.drawer, 'the same drawer');
  assert.equal(focusedPane(), t.focus, 'the same pane has the light border');
  assert.deepEqual(dom.misses(), []); assert.deepEqual(dom.noise, []);
  mark('ok');
  process.exit(0);
}

// ---- opening: one tab for each agent, one pane in the front tab, every control there
open('hub');
assert.equal(tabs().length, hub0.length, 'one tab for each agent of the space');
assert.equal(tabOn().length, 1);
assert.equal(panes().length, 1);
assert.ok(panes()[0]!.classList.contains('foc'), 'the focused pane has the light border');
{
  assert.equal(panes()[0]!.querySelectorAll('.phd').length, 1, 'one header row in the pane');
  const head = panes()[0]!.querySelector('.phd')!;
  assert.ok(head.querySelector('.atitle')!.textContent, 'the title');
  assert.ok(!head.querySelector('.pa') && !head.textContent.includes('~/hub') && !head.querySelector('[data-k="link-project"], [data-k="link-space"]'), 'no path, no project, no space in it');
  assert.ok(head.querySelector('canvas.mark') && !head.querySelector('.mid'), 'the mark; no dots: the bar itself is the handle');
  assert.deepEqual(head.querySelectorAll('.ptl .cb-i').map((b) => b.attrs['aria-label']), ['Close'], 'its end: the agent\'s ⋯, then ✕');
  assert.deepEqual(rowsOf(panes()[0]!), ['delete-session', 'm-pane-row', 'm-pane-col', 'm-pane-zoom'], 'the agent\'s own first, then where the pane lies');
  for (const k of ['[data-away]', '[data-k="plus"]', '[data-drawer="files"]', '[data-drawer="changes"]', '[data-k="more"]']) assert.ok(btn(k), `${k} is in the tab row`);
  for (const t of tabs()) assert.ok(P().querySelector(`[data-tclose="${t.attrs['data-tab']}"]`), 'every tab has its close x');
  assert.ok(tabs().every((t) => t.querySelector('canvas.mark')), 'every tab shows the mark of its agent');
}
const view0 = view('hub');
assert.deepEqual(view0.tabs.map((t) => view0.panes[t.focus]!.thread), hub0, 'the tabs follow the agents');
mark('open ok');

// ---- the tabs
for (const [i, t] of tabs().entries()) {
  press(t); run(0.2);
  assert.equal(tabOn().length, 1);
  assert.equal(tabs()[i]!.attrs['aria-selected'], 'true', 'the selected tab is the one in front');
  assert.equal(P().querySelector('.apane')!.attrs['data-thread'], hub0[i], 'its agent is in the pane');
  assert.equal(saved().hub.at, i, 'the tab in front is saved');
}
press(tabs()[0]!); run(0.2);
{ // the strip is a tablist: one stop for the Tab key, Left and Right move and choose, Home and End jump; the close is a button inside its tab
  const strip = tabs()[0]!.parentElement!, stops = () => tabs().map((t) => t.attrs.tabindex), at = (i: number) => tabs().map((_, j) => (j === i ? '0' : '-1'));
  const go = (k: string) => { key(doc.activeElement, k); run(0.2); };
  assert.equal(strip.attrs.role, 'tablist'); assert.ok(strip.classList.contains('k-tabs')); assert.ok(tabs().every((t) => t.attrs.role === 'tab' && t.classList.contains('k-tab')));
  assert.deepEqual(stops(), at(0), 'the tab in front takes the Tab key');
  tabs()[0]!.focus(); go('ArrowRight'); assert.equal(saved().hub.at, 1, 'Right chooses the next tab'); assert.equal(doc.activeElement, tabs()[1], 'and the keyboard goes with it'); assert.deepEqual(stops(), at(1));
  go('End'); assert.equal(saved().hub.at, tabs().length - 1, 'End the last'); go('ArrowRight'); assert.equal(saved().hub.at, 0, 'Right from the last wraps to the first'); go('ArrowLeft'); assert.equal(saved().hub.at, tabs().length - 1); go('Home'); assert.equal(saved().hub.at, 0);
  tabs()[1]!.focus(); key(tabs()[1]!, 'Enter'); run(0.2); assert.equal(saved().hub.at, 1, 'Enter on a tab chooses it'); key(tabs()[0]!, ' '); run(0.2); assert.equal(saved().hub.at, 0, 'so does Space');
  const x = P().querySelector(`[data-tclose="${tabs()[0]!.attrs['data-tab']}"]`)!; assert.equal(x.tagName, 'BUTTON'); assert.ok(tabs()[0]!.contains(x) && x.classList.contains('k-x'));
  // Files and Changes: a toggle of two radios, neither on when the drawer is shut
  const seg = btn('[data-drawer="files"]').parentElement!;
  assert.equal(seg.attrs.role, 'radiogroup'); assert.ok(seg.classList.contains('k-seg')); assert.deepEqual(seg.querySelectorAll('button').map((b) => b.textContent), ['Files', 'Changes'], 'Title Case');
  assert.deepEqual(seg.querySelectorAll('button').map((b) => b.attrs['aria-checked']), ['false', 'false']); assert.deepEqual(seg.querySelectorAll('button').map((b) => b.attrs.tabindex), ['0', '-1'], 'the first takes the Tab key while none is on');
  btn('[data-drawer="files"]').focus(); key(btn('[data-drawer="files"]'), 'ArrowRight'); run(0.2);
  assert.equal(btn('[data-drawer="changes"]').attrs['aria-checked'], 'true', 'Right opens Changes'); assert.equal(doc.activeElement, btn('[data-drawer="changes"]'));
  key(doc.activeElement, 'Home'); run(0.2); assert.equal(btn('[data-drawer="files"]').attrs['aria-checked'], 'true'); assert.equal(btn('[data-drawer="changes"]').attrs['aria-checked'], 'false');
  press(btn('[data-drawer="files"]')); run(0.2); assert.ok(P().querySelector('.sp-drawer')!.hidden, 'pressing the one that is on shuts the drawer');
}
mark('tabs ok');

// ---- the guard: a decision in a pane makes the panel a guarded surface (the shell also keeps it so while the space has any approval)
{
  const guarded = () => P().classList.contains('guard');
  assert.ok(P().querySelector('.apane [data-decide="allow"]'), 'review-inbox asks, in its pane');
  assert.ok(guarded(), 'the panel is guarded while its pane shows a decision');
  for (const id of ['sea1', 'sea2']) assert.match($('#' + id).style.clipPath, /Z M/, `${id} is cut around the panel`);
  press(tabs()[1]!); run(0.3); press(tabs()[0]!); run(0.3);
  assert.ok(guarded());
  press(pact(paneIdsNow()[0]!, 'row')); run(0.3);                // an agent pane and its terminal
  const [ag, tm] = paneIdsNow();
  assert.ok(guarded());
  press(pact(tm!, 'zoom')); run(0.3); press(pact(tm!, 'zoom')); run(0.3);   // the shell asks again at each: no throw, still guarded
  assert.ok(guarded());
  press(pact(tm!, 'close')); run(0.3);
  assert.deepEqual(paneIdsNow(), [ag]);
}
mark('guard ok');

// ---- the split, the terminal attached to its agent, detach and attach, zoom
const agent0 = paneIdsNow()[0]!;
press(pact(agent0, 'row')); run(0.3);
assert.equal(panes().length, 2);
const term1 = paneIdsNow()[1]!;
assert.equal(view('hub').panes[term1]!.att, agent0, 'a split from an agent pane is a terminal attached to it');
assert.equal(pane(term1).querySelector('.att'), null, 'no box for it in the bar');
assert.equal(focusedPane(), term1, 'the new pane has the light border');
assert.equal(doc.activeElement, pane(term1).querySelector('.tin'), 'and the keyboard');
assert.ok(P().querySelector('.gut[role="separator"]'), 'a border between them');
assert.equal(pact(term1, 'detach').textContent.trim(), 'Detach from review inbox', 'its ⋯ says so'); press(moreOf(pane(term1)));
press(pact(term1, 'detach')); run(0.2);
assert.equal(view('hub').panes[term1]!.att, undefined);
assert.equal(pact(term1, 'attach').textContent.trim(), 'Attach to review inbox', 'a detached terminal can attach again'); press(moreOf(pane(term1)));
press(pact(term1, 'attach')); run(0.2);
assert.equal(view('hub').panes[term1]!.att, agent0);
press(pact(term1, 'col')); run(0.3);                           // from a terminal: a plain terminal, stacked
assert.equal(panes().length, 3);
const term2 = paneIdsNow()[2]!;
assert.equal(view('hub').panes[term2]!.att, undefined); assert.ok(!rowsOf(pane(term2)).some((k) => /m-pane-(at|de)tach/.test(k)), 'a split from a terminal is not attached');
assert.equal(view('hub').panes[term2]!.kind, 'term');
assert.equal(P().querySelectorAll('.gut').length, 2);
// zoom: the pane alone, a Z on its tab, and back
press(pact(term2, 'zoom')); run(0.2);
assert.deepEqual(paneIdsNow(), [term2]);
assert.ok(tabOn()[0]!.querySelector('.z') && tabOn()[0]!.querySelector('.z')!.textContent === 'Z', 'a zoomed tab shows Z');
{ const z = pact(term2, 'zoom'); assert.equal(z.textContent.trim(), 'Restore'); press(z); run(0.2); }
assert.equal(panes().length, 3); assert.equal(tabOn()[0]!.querySelector('.z'), null);
assert.equal(pact(term2, 'zoom').textContent.trim(), 'Expand'); press(moreOf(pane(term2)));
// a double-click on the bar, where it has no control: the same
fire(pane(term2).querySelector('.tp-gap')!, 'dblclick', {}); run(0.2); assert.deepEqual(paneIdsNow(), [term2], 'a double-click on the bar expands');
fire(pane(term2).querySelector('.tp-gap')!, 'dblclick', {}); run(0.2); assert.equal(panes().length, 3, 'and again restores');
fire(pane(term2).querySelector('.tp-name')!, 'dblclick', {}); run(0.2); assert.equal(panes().length, 3, 'not on its name: that renames');
key(pane(term2).querySelector('.tp-ren')!, 'Escape'); run(0.1);
mark('split ok');

// ---- the terminal: its own commands, the shell's, a draft, a long line
{
  const T = pane(term1), inp = () => pane(term1).querySelector('.tin')!;
  const say = (line: string) => { inp().value = line; fire(inp(), 'input'); fire(T.querySelector('form')!, 'submit'); run(0.1); return logOf(term1); };
  assert.match(say('help'), /\$ help[^]*apps[^]*close <id>[^]*agents[^]*git status[^]*clear/, 'help lists the shell\'s commands and the terminal\'s');
  assert.equal(inp().value, '', 'the prompt is empty after a line');
  assert.match(say('agents'), /review inbox {2}needs[^]*hub core and history log {2}needs[^]*hub docs {2}working/);
  assert.match(say('ls'), /hub\/inbox\.ts[^]*hub\/main\.ts/);
  assert.match(say('git status'), /On branch hub[^]*ahead 3[^]*modified {2}hub\/inbox\.ts/);
  assert.match(say('apps'), /sonar/);
  assert.match(say('ps'), /needs/);
  assert.match(say('run toolkit'), /started toolkit/); run(0.5);
  assert.ok(winOf('toolkit') && !winOf('toolkit')!.hidden, 'the shell\'s run starts the window');
  assert.match(say('close toolkit'), /closed toolkit/);
  assert.match(say('close ghost'), /not running: ghost/);
  assert.match(say('bogus'), /unknown command: bogus/);
  say('   '); say('');
  const long = say('x'.repeat(900));
  assert.ok(!long.includes('x'.repeat(401)), 'a line is cut at 400');
  for (let i = 0; i < 120; i++) say(`echo ${i}`);
  assert.ok(pane(term1).querySelector('.tlog')!.childElementCount <= 200, 'the log is capped');
  assert.equal(say('clear'), '', 'clear empties the log');
  say('ls');
  // a draft and the log survive the panel being put away
  inp().value = 'half a line'; fire(inp(), 'input');
  away(); open('hub');
  assert.equal(panes().length, 3);
  assert.equal(inp().value, 'half a line', 'the draft survives putting the panel away');
  assert.match(logOf(term1), /hub\/inbox\.ts/, 'and so does what the terminal said');
  inp().value = ''; fire(inp(), 'input');
  // a terminal's own space: another space has its own log
}
mark('terminal ok');

// ---- the borders: keys, the pointer, and nothing drawn again
{
  const g = P().querySelector('.gut')!, node = g.attrs['data-gut']!;
  const share = () => core.nodeOf(core.paneIds(tabNow('hub').tree).length ? tabNow('hub').tree : tabNow('hub').tree, node)!.r;
  g.focus();
  const before = Number(g.attrs['aria-valuenow']);
  key(g, 'ArrowRight'); assert.equal(Number(g.attrs['aria-valuenow']), before + 5, 'an arrow moves the border 5 points');
  key(g, 'ArrowLeft'); key(g, 'ArrowLeft'); assert.equal(Number(g.attrs['aria-valuenow']), before - 5);
  for (let i = 0; i < 40; i++) key(g, 'ArrowLeft'); assert.equal(g.attrs['aria-valuenow'], '10', 'not past 10');
  for (let i = 0; i < 40; i++) key(g, 'ArrowDown'); assert.equal(g.attrs['aria-valuenow'], '90', 'not past 90');
  assert.ok(Math.abs(share() - 0.9) < 1e-9, 'saved');
  key(g, 'Home'); key(g, 'a');
  assert.equal(P().querySelector('.gut'), g, 'the border is the same element: nothing was drawn again');
  assert.equal(doc.activeElement, g, 'the keyboard stays on it');
  // the pointer: down, move, up over the split's rectangle
  const split = g.parentElement!, r = split.getBoundingClientRect();
  fire(g, 'pointerdown', { buttons: 1, ...A(r.left + 10, r.top + 10) });
  fire(g, 'pointermove', A(r.left + r.width * 0.3, r.top + r.height * 0.3));
  assert.ok(Math.abs(Number(g.attrs['aria-valuenow']) - (split.classList.contains('row') ? 30 : 30)) <= 1, `the pointer sets the share: ${g.attrs['aria-valuenow']}`);
  fire(g, 'pointermove', A(r.left - 500, r.top - 500)); assert.equal(g.attrs['aria-valuenow'], '10');
  fire(g, 'pointermove', A(r.left + r.width * 0.55, r.top + r.height * 0.55));
  fire(g, 'pointerup', A(r.left + r.width * 0.55, r.top + r.height * 0.55));
  fire(g, 'pointermove', A(r.left + 1, r.top + 1)); assert.ok(Number(g.attrs['aria-valuenow']) >= 50, 'a border that was let go does not follow');
  assert.ok(Math.abs(share() - 0.55) < 0.02, `the share is saved: ${share()}`);
  assert.equal(P().querySelector('.gut'), g);
  // another change of the store does not draw the panes again either
  const p0 = panes()[0]; store.sendLine('hub-core', 'noise'); run(0.2); assert.equal(panes()[0], p0, 'a store change leaves the panes be');
}
mark('borders ok');

// ---- docking: onto a half of another pane, onto the tab row, a cancel
{
  const ids0 = paneIdsNow(), [a, b] = ids0 as [string, string, string];
  const mid = (id: string) => pane(id).querySelector('.phd') ?? pane(id).querySelector('.tp-head')!;   // the bar is the handle
  const drag = (id: string, to: { clientX: number; clientY: number }, up = true) => {
    fire(mid(id), 'pointerdown', { buttons: 1, ...A(0, 0) });
    fire(mid(id), 'pointermove', to);
    if (up) fire(mid(id), 'pointerup', to);
    run(0.2);
  };
  const dropEl = () => P().querySelector('.sp-drop')!;
  // over the left half of the first pane: a mark shows where it would land
  fire(mid(b), 'pointerdown', { buttons: 1, ...A(0, 0) });
  fire(mid(b), 'pointermove', A(120, 300)); assert.ok(!dropEl().hidden, 'a drop mark shows over a pane');
  assert.equal(parseFloat(dropEl().style.width), 150, 'on its left half');
  fire(mid(b), 'pointermove', A(500, 10)); assert.ok(dropEl().hidden); assert.ok(btn('.sp-bar').classList.contains('drop'), 'and the tab row lights up over it');
  fire(mid(b), 'pointermove', A(5000, 5000)); assert.ok(dropEl().hidden && !btn('.sp-bar').classList.contains('drop'));
  fire(mid(b), 'pointercancel', A(0, 0)); run(0.1);
  assert.deepEqual(paneIdsNow(), ids0, 'a drag that is cancelled changes nothing');
  fire(mid(b), 'pointermove', A(120, 300)); fire(mid(b), 'pointerup', A(120, 300)); assert.deepEqual(paneIdsNow(), ids0, 'a move with no press changes nothing');
  drag(b, A(5000, 5000)); assert.deepEqual(paneIdsNow(), ids0, 'a drop on nothing changes nothing');
  drag(a, A(120, 300)); assert.deepEqual(paneIdsNow(), ids0, 'a pane dropped on itself stays');
  // onto the left half of the first pane: it takes its place before it
  drag(b, A(120, 300));
  assert.equal(paneIdsNow().length, 3);
  assert.equal(paneIdsNow()[0], b, 'the dragged pane lands before the one it was dropped on');
  assert.equal(focusedPane(), b);
  // into a tab of its own: dragged onto the tab row, or (under reduced motion) Enter on the handle
  const n = tabs().length;
  if (reduced) press(pact(b, 'tab')); else drag(b, A(500, 10));
  run(0.2);
  assert.equal(tabs().length, n + 1, 'a drop on the tab row makes a tab');
  assert.deepEqual(paneIdsNow(), [b], 'in front, with that pane alone');
  assert.ok(!rowsOf(pane(b)).includes('m-pane-tab'), 'a lone pane has no tab of its own to go to');
  assert.equal(tabOn()[0], tabs().at(-1));
  assert.equal(dropEl().hidden, true);
  // the tab holds a terminal now: close it with its x, and the front goes to its neighbour
  press(P().querySelector(`[data-tclose="${tabNow('hub').id}"]`)!); run(0.2);
  assert.equal(tabs().length, n);
  assert.ok(!view('hub').panes[b], 'the terminal went with its tab');
  assert.equal(tabOn()[0], tabs().at(-1), 'the front is the neighbour on its left');
  press(tabs()[0]!); run(0.2);
  assert.equal(panes().length, 2);
}
mark('docking ok');

// ---- closing never ends an agent
{
  const before = threadIds();
  const ag = paneIdsNow().find((id) => view('hub').panes[id]!.kind === 'agent')!;
  press(pact(ag, 'row')); run(0.2);
  const attached = paneIdsNow().filter((id) => view('hub').panes[id]!.att === ag);
  assert.equal(attached.length, 1, 'the terminal is attached to the agent pane');
  const asks = S().approvals.length;
  press(pact(ag, 'close')); run(0.3);
  assert.deepEqual(threadIds(), before, 'closing a pane ends no agent');
  assert.equal(S().approvals.length, asks, 'and drops no approval');
  assert.ok(!view('hub').panes[ag] && !view('hub').panes[attached[0]!], 'the attached terminal went with the agent pane');
  assert.equal(tabs().length, hub0.length, 'the detached terminal keeps the tab');
  assert.equal(panes().length, 1);
  assert.ok(agentRow('review-inbox'), 'the agent stays in the sidebar');
  assert.equal(S().threads.find((t) => t.id === 'review-inbox')!.status, 'needs', 'still running');
  // closing a tab with its x ends no agent either
  const x = P().querySelector(`[data-tclose="${tabNow('hub').id}"]`)!;
  press(x); run(0.3);
  assert.deepEqual(threadIds(), before);
  assert.equal(tabs().length, hub0.length - 1);
  // opening the agent again brings its transcript back, in a tab made for it
  openAgent('review-inbox');
  assert.equal(P().querySelector('.apane')!.attrs['data-thread'], 'review-inbox');
  assert.equal(tabs().length, hub0.length);
  assert.ok(P().querySelector('.apane .alog')!.childElementCount > 0, 'with what it said');
  // closing every tab: the panel goes away, and the space starts over when it comes back
  for (let i = 0; i < 10 && isOut(); i++) { press(P().querySelector('[data-tclose]')!); run(0.3); }
  assert.ok(!isOut(), 'the last tab closed puts the panel away');
  assert.deepEqual(threadIds(), before, 'with every agent still there');
  open('hub');
  assert.equal(tabs().length, hub0.length, 'a tab for each agent again');
  // the last pane of the last tab: the tab stays, empty, with its grid, and the panel stays out (`_` still puts it away)
  while (tabs().length > 1) { press(P().querySelector('[data-tclose]')!); run(0.3); }
  press(pact(paneIdsNow()[0]!, 'close')); run(0.3);
  assert.ok(isOut(), 'the panel stays out'); assert.equal(tabs().length, 1); assert.equal(panes().length, 0);
  assert.ok(P().querySelector('.sp-empty') && !P().querySelector('.phd'), 'with the grid and no header left');
  press(P().querySelector('[data-empty="term"]')!); run(0.3);
  assert.deepEqual(kinds('hub'), ['term'], 'a button makes a pane again'); assert.ok(!P().querySelector('.sp-empty'));
  press(pact(paneIdsNow()[0]!, 'close')); run(0.3);
  assert.ok(P().querySelector('.sp-empty') && isOut(), 'and the same again'); assert.deepEqual(threadIds(), before, 'no agent ended');
  away(); open('hub'); assert.ok(P().querySelector('.sp-empty'), 'put away and back, still empty');
  press(P().querySelector('[data-tclose]')!); run(0.3);
  assert.ok(!isOut(), 'closing the empty tab itself puts the panel away');
  open('hub');
  assert.equal(tabs().length, hub0.length, 'a tab for each agent again');
  // an empty tab gives way to the next tab that comes: an agent's, from the sidebar
  while (tabs().length > 1) { press(P().querySelector('[data-tclose]')!); run(0.3); }
  press(pact(paneIdsNow()[0]!, 'close')); run(0.3); assert.ok(P().querySelector('.sp-empty'));
  openAgent('review-inbox');
  assert.equal(tabs().length, 1, 'the empty tab went'); assert.ok(!P().querySelector('.sp-empty')); assert.equal(P().querySelector('.apane')!.attrs['data-thread'], 'review-inbox');
  press(P().querySelector('[data-tclose]')!); run(0.3); assert.ok(!isOut());
  open('hub'); assert.equal(tabs().length, hub0.length);
}
mark('closing ok');

// ---- the + menu
{
  const before = threadIds(), n = tabs().length;
  press(btn('[data-k="plus"]'));
  assert.ok(menuOpen(), 'the menu opens'); assert.equal(btn('[data-k="plus"]').attrs['aria-expanded'], 'true');
  const items = menu().querySelectorAll('button');
  assert.deepEqual(items.map((b) => b.textContent), ['New agent', 'New terminal']);
  assert.equal(doc.activeElement, items[0], 'the keyboard goes into it');
  key(items[0]!, 'ArrowDown'); assert.equal(doc.activeElement, items[1]); key(items[1]!, 'ArrowDown'); assert.equal(doc.activeElement, items[0]); key(items[0]!, 'ArrowUp'); assert.equal(doc.activeElement, items[1]);
  fire(items[1]!, 'keydown', { key: 'Escape' }); run(0.5);
  assert.ok(!menuOpen(), 'Escape closes the menu'); assert.ok(isOut(), 'and leaves the panel be');
  assert.equal(doc.activeElement, btn('[data-k="plus"]'), 'the keyboard goes back to the button');
  press(btn('[data-k="plus"]')); assert.ok(menuOpen());
  press(btn('[data-k="plus"]')); assert.ok(!menuOpen(), 'the button again closes it');
  press(btn('[data-k="plus"]')); fire(P().querySelector('.pane')!, 'pointerdown', { buttons: 1 }); assert.ok(!menuOpen(), 'a press outside closes it'); assert.ok(isOut());
  press(btn('[data-k="plus"]')); press(btn('[data-k="more"]')); assert.ok(menuOpen()); assert.deepEqual(menu().querySelectorAll('button').map((b) => b.textContent), ['Delete space'], 'the other menu replaces it');
  press(btn('[data-k="more"]')); assert.ok(!menuOpen());
  // a new agent: in the store, in a tab of its own, in front
  press(btn('[data-k="plus"]')); press(menu().querySelectorAll('button')[0]!); run(0.3);
  assert.ok(!menuOpen());
  const made = S().threads.filter((t) => t.space === 'hub' && !hub0.includes(t.id));
  assert.equal(made.length, 1, 'the store has a new agent in this space');
  assert.equal(made[0]!.status, 'idle');
  assert.equal(tabs().length, n + 1);
  assert.equal(P().querySelector('.apane')!.attrs['data-thread'], made[0]!.id, 'its tab is in front');
  assert.equal(tabOn()[0], tabs().at(-1));
  assert.ok(threadIds().length === before.length + 1);
  // a new terminal: a tab, a prompt, the keyboard in it
  press(btn('[data-k="plus"]')); press(menu().querySelectorAll('button')[1]!); run(0.3);
  assert.equal(tabs().length, n + 2);
  assert.ok(P().querySelector('.tp'), 'a terminal panel');
  assert.equal(doc.activeElement, P().querySelector('.tin'));
  assert.equal(threadIds().length, before.length + 1, 'a terminal is no agent');
  assert.equal(tabOn()[0]!.querySelector('.sh')!.textContent, '>_', 'its tab shows the shell glyph');
  // a terminal in one tab does not share its log with another space
  const t = P().querySelector('.tin')!; t.value = 'ls'; fire(t.closest('form')!, 'submit');
  assert.match(P().querySelector('.tlog')!.textContent, /inbox/);
  open('invite'); press(btn('[data-k="plus"]')); press(menu().querySelectorAll('button')[1]!); run(0.2);
  assert.equal(P().querySelector('.tlog')!.textContent, '', 'a terminal of another space starts empty');
  open('hub');
}
mark('menu ok');

// ---- the terminal panel: groups, the tab list, rename, the keys (the plain log stands in for xterm here)
{
  press(btn('[data-k="plus"]')); press(menu().querySelectorAll('button')[1]!); run(0.3);   // a terminal in a tab of its own
  const pid = tabNow('hub').focus, TKEY = 'bakery.terms.v1';
  const tp = () => P().querySelector('.tp')!;
  const tb = (k: string) => tp().querySelector(`[data-k="${k}"]`)!;
  const rows = () => tp().querySelectorAll('.tp-row');
  const cells = () => tp().querySelectorAll('.tp-cell');
  const terms = () => JSON.parse(dom.store.get(TKEY)!)[`hub/${pid}`] as import('../term-core.ts').TermState;
  const shape = () => terms().groups.map((g) => g.terms.length);
  // the bar: its name, the machine when it is another, then ＋ ⋯ ✕. All the rest the old bar had is under ⋯, in this order, with a line between the parts
  assert.deepEqual(tp().querySelectorAll('.tp-head button').map((b) => b.attrs['data-k']), ['tp-new', 'tp-more', `close-${pid}`], 'the bar: ＋ ⋯ ✕');
  for (const k of ['tp-new', 'tp-more']) assert.ok(tb(k).attrs.title, `${k} has a tooltip`);
  const more = () => { press(tb('tp-more')); return tp().querySelector('.tp-menu')!.children.map((e) => e.attrs['data-k'] ?? '-'); };
  assert.deepEqual(more(), ['tp-m-new-with', 'tp-m-split', 'm-pane-row', 'm-pane-col', 'm-pane-zoom', '-', 'tp-m-rename', 'tp-m-colour', 'tp-m-clear', 'tp-m-find', '-', 'tp-m-kill'], 'everything else, under ⋯ (alone in its tab: no tab of its own to go to)');
  assert.deepEqual(['tp-m-split', 'tp-m-clear', 'tp-m-find'].map((k) => tb(k).querySelector('kbd')!.textContent), ['⌘\\', '⌘K', '⌘F'], 'with their keys');
  press(tb('tp-more')); assert.ok(tp().querySelector('.tp-menu')!.hidden, 'its own button shuts it');
  assert.equal(tp().querySelector('.tp-mach')!.textContent, 'mini', 'the machine, named because it is not this one');
  assert.equal(tp().querySelector('.tp-name')!.textContent, 'zsh');
  assert.ok(!pane(pid).querySelector('.phd'), 'the terminal panel\'s header is the pane\'s only one');
  assert.equal(tb('tp-new').attrs.title, 'New terminal ⌃⇧`');
  assert.equal(rows().length, 1); assert.ok(tp().querySelector('.tp-list')!.hidden, 'no tab list while there is one terminal');
  assert.equal(cells().length, 1); assert.equal(pane(pid).querySelector('.nm')!.textContent, 'zsh');
  // ＋: a second terminal, the list shows, the keyboard is in it
  press(tb('tp-new')); run(0.2);
  assert.equal(rows().length, 2); assert.ok(!tp().querySelector('.tp-list')!.hidden, 'the tab list shows with two');
  assert.deepEqual(shape(), [1, 1]); assert.equal(cells().length, 1, 'one group in front');
  assert.equal(doc.activeElement, tp().querySelector('.tin'), 'the keyboard is in the new terminal');
  assert.equal(rows().filter((r) => r.classList.contains('on')).length, 1);
  assert.equal(rows()[1]!.attrs['data-term'], terms().active);
  // it answers: its own commands, apart from the first terminal's log
  { const i = tp().querySelector('.tin')!; i.value = 'ls'; fire(i.closest('form')!, 'submit'); run(0.1); assert.match(tp().querySelector('.tlog')!.textContent, /hub\/inbox\.ts/); }
  // split: two terminals in one group, side by side, with a divider between
  press(tb('tp-more')); press(tb('tp-m-split')); run(0.2);
  assert.deepEqual(shape(), [1, 2]); assert.equal(rows().length, 3); assert.equal(cells().length, 2);
  assert.equal(tp().querySelectorAll('.tp-div').length, 1); assert.equal(tp().querySelectorAll('.tp-grp.multi').length, 1, 'a group of two is drawn joined');
  assert.ok(cells().every((c) => !c.querySelector('.tp-strip')!.hidden && c.querySelector('.tp-strip b')!.textContent && !c.querySelector('.tp-cc')), 'two terminals in a group: each shows its name, and no path'); assert.equal(tp().querySelector('.tp-strip .tp-m')!.textContent, 'mini');
  assert.equal(tp().querySelectorAll('.tlog').at(-1)!.textContent, '', 'the new terminal starts empty');
  assert.equal(doc.activeElement, tp().querySelectorAll('.tin').at(-1), 'and has the keyboard');
  const sizes = () => terms().groups[1]!.sizes;
  assert.deepEqual(sizes(), [0.5, 0.5]);
  // the divider: drag, then a double-click equalises
  const dv = tp().querySelector('.tp-div')!;
  dom.setLayout((el) => (el.classList.contains('tp-body') ? { left: 0, top: 100, width: 800, height: 300 } : null));
  fire(dv, 'pointerdown', { buttons: 1, ...A(400, 200) }); fire(dv, 'pointermove', A(600, 200)); fire(dv, 'pointerup', A(600, 200));
  assert.ok(Math.abs(sizes()[0]! - 0.75) < 1e-9, `the divider moved a quarter: ${sizes()}`);
  fire(dv, 'pointerdown', { buttons: 1, ...A(400, 200) }); fire(dv, 'pointermove', A(-9000, 200)); fire(dv, 'pointerup', A(0, 200));
  assert.ok(sizes()[0]! >= 0.05 - 1e-9, 'a terminal keeps some room');
  fire(dv, 'dblclick'); assert.deepEqual(sizes(), [0.5, 0.5]);
  // the keys: Alt+Cmd+Left/Right move between the panes of the group, Cmd+Shift+[ ] between groups
  const act = () => terms().active;
  const first = terms().groups[1]!.terms[0]!, second = terms().groups[1]!.terms[1]!;
  assert.equal(act(), second);
  fire(tp(), 'keydown', { key: 'ArrowLeft', metaKey: true, altKey: true }); assert.equal(act(), first);
  fire(tp(), 'keydown', { key: 'ArrowRight', metaKey: true, altKey: true }); assert.equal(act(), second);
  fire(tp(), 'keydown', { key: '[', code: 'BracketLeft', metaKey: true, shiftKey: true }); assert.equal(act(), terms().groups[0]!.terms[0]);
  fire(tp(), 'keydown', { key: ']', code: 'BracketRight', metaKey: true, shiftKey: true }); assert.equal(act(), first);
  { const e = fire(tp().querySelector('.tin')!, 'keydown', { key: 'x' }); assert.equal(e.defaultPrevented, false, 'every other key goes to the shell'); }
  { const e = fire(tp(), 'keydown', { key: '\\', metaKey: true }); assert.equal(e.defaultPrevented, true); assert.deepEqual(shape(), [1, 3], 'Cmd+\\ splits'); }
  { const e = fire(tp(), 'keydown', { key: '~', code: 'Backquote', ctrlKey: true, shiftKey: true }); assert.equal(e.defaultPrevented, true); assert.deepEqual(shape(), [1, 3, 1], 'Ctrl+Shift+` makes a terminal'); }
  // the tab list: a click chooses, the right-click menu, unsplit
  press(rows()[0]!.querySelector('.tp-rm')!); run(0.1);
  assert.equal(act(), terms().groups[0]!.terms[0]); assert.equal(rows()[0]!.classList.contains('on'), true);
  fire(rows()[2]!, 'contextmenu', { clientX: 10, clientY: 10 }); run(0.1);
  const items = () => P().querySelector('.tp-menu')!.querySelectorAll('button').map((b) => b.textContent);
  assert.deepEqual(items(), ['Split', 'Unsplit', 'Rename', 'Colour', 'Kill'], 'a terminal in a split can leave it');
  press(P().querySelector('[data-k="tp-m-unsplit"]')!); run(0.1);
  assert.deepEqual(shape(), [1, 2, 1, 1]);
  fire(rows()[0]!, 'contextmenu', { clientX: 10, clientY: 10 }); assert.ok(!items().includes('Unsplit'), 'a lone terminal has no Unsplit');
  key(P().querySelector('.tp-menu')!.querySelector('button')!, 'Escape'); assert.ok(P().querySelector('.tp-menu')!.hidden, 'Escape closes the menu'); assert.ok(isOut(), 'and leaves the panel be');
  // colour
  press(tb('tp-more')); press(P().querySelector('[data-k="tp-m-colour"]')!); run(0.1);
  assert.equal(P().querySelectorAll('.tp-menu .sw').length, 15, 'fifteen colours');
  press(P().querySelector('[data-k="tp-c-55FFFF"]')!); run(0.1);
  assert.equal(terms().colors[act()], '#55FFFF'); assert.match(rows().find((r) => r.attrs['data-term'] === act())!.querySelector('.tp-ic')!.attrs.style, /#55FFFF/);
  // rename: the name chip turns into an input; the pane takes the name
  fire(tb('tp-name'), 'dblclick');
  const ren = tp().querySelector('.tp-ren')!; assert.equal(doc.activeElement, ren);
  ren.value = 'build'; key(ren, 'Enter'); run(0.1);
  assert.equal(tp().querySelector('.tp-name')!.textContent, 'build'); assert.equal(terms().names[act()], 'build');
  assert.equal(pane(pid).querySelector('.nm')!.textContent, 'build', 'the pane is called what its terminal is called');
  assert.equal(view('hub').panes[pid]!.name, 'build'); assert.equal(tabOn()[0]!.querySelector('.tt')!.textContent, 'build', 'and so is its tab');
  assert.equal(tp().querySelector('.tp-ren'), null);
  fire(tb('tp-name'), 'dblclick'); { const r2 = tp().querySelector('.tp-ren')!; r2.value = 'ignored'; key(r2, 'Escape'); }
  assert.equal(terms().names[act()], 'build', 'Escape keeps the old name');
  // a drag in the tab list: the middle of a row of another group joins it; an edge reorders
  dom.setLayout((el) => (el.classList.contains('tp-row') ? { left: 800, top: 100 + rows().indexOf(el) * 26, width: 176, height: 26 } : null));
  const ids0 = terms().groups.flatMap((g) => g.terms);
  const drag = (i: number, y: number, up = true) => { const r = rows()[i]!; fire(r, 'pointerdown', { buttons: 1, ...A(850, 100 + i * 26 + 13) }); fire(r, 'pointermove', A(850, y)); if (up) fire(r, 'pointerup', A(850, y)); run(0.1); };
  assert.deepEqual(shape(), [1, 2, 1, 1]);
  drag(0, 100 + 3 * 26 + 13);   // the middle of the row of another group: joins it
  assert.deepEqual(shape(), [2, 2, 1], 'the middle of a row joins its group');
  drag(4, 100 + 2); // the top edge of the first row: stands alone before it
  assert.deepEqual(shape(), [1, 2, 2], 'an edge puts it before or after');
  drag(1, 100 + 4 * 26 + 13, false);
  assert.equal(P().querySelectorAll('.tp-row.d-join').length, 1, 'the drop mark shows while dragging');
  fire(rows()[1]!, 'pointercancel'); run(0.1);
  assert.equal(P().querySelectorAll('.tp-row.d-join, .tp-row.d-up, .tp-row.d-down').length, 0, 'a cancelled drag leaves no mark');
  assert.deepEqual(shape(), [1, 2, 2]);
  drag(2, 100 + 2 * 26 + 13);   // onto its own row: nothing
  assert.deepEqual(shape(), [1, 2, 2]);
  assert.deepEqual(terms().groups.flatMap((g) => g.terms).sort(), [...ids0].sort(), 'a drag loses no terminal');
  press(rows()[0]!.querySelector('.tp-rm')!); run(0.1); assert.equal(rows()[0]!.classList.contains('on'), true, 'a click after a drag still chooses a row');
  // kill: the keyboard goes to the neighbour; Cmd+Backspace in the list; the last one is replaced
  const n0 = rows().length;
  press(rows()[0]!.querySelector('[data-k^="tp-rk-"]')!); run(0.1);
  assert.equal(rows().length, n0 - 1, 'kill removes one');
  const lonely = () => rows().length === 1;
  for (let i = 0; i < 10 && !lonely(); i++) { const r = rows()[0]!.querySelector('.tp-rm')!; r.focus(); fire(r, 'keydown', { key: 'Backspace', metaKey: true }); run(0.1); }
  assert.equal(rows().length, 1); assert.ok(tp().querySelector('.tp-list')!.hidden, 'one terminal, no list');
  press(tb('tp-more')); press(tb('tp-m-kill')); run(0.1);
  assert.equal(rows().length, 1, 'the last terminal is replaced, a panel always has one'); assert.equal(cells().length, 1);
  assert.equal(pane(pid).querySelector('.nm')!.textContent, 'zsh', 'the pane is called zsh again');
  const ids = terms().groups.flatMap((g) => g.terms); assert.equal(ids.length, 1); assert.ok(!ids0.includes(ids[0]!), 'a new id, never a reused one');
  // New with…: the profiles; pick one, it opens and becomes the default
  press(tb('tp-more')); press(tb('tp-m-new-with')); assert.deepEqual(P().querySelectorAll('.tp-menu button').map((b) => b.textContent.replace(/^✓/, '')), ['zsh', 'bash', 'fish']);
  press(P().querySelector('[data-k="tp-p-bash"]')!); run(0.1);
  assert.equal(terms().def, 'bash'); assert.equal(terms().profile[act()], 'bash'); assert.equal(pane(pid).querySelector('.nm')!.textContent, 'bash');
  // a saved state merges back to itself, and a page that reloads gets the same groups
  const sv = JSON.parse(JSON.stringify(terms()));
  assert.deepEqual(JSON.parse(JSON.stringify((await import('../term-core.ts')).mergeTermState(sv))), sv);
  // closing the pane forgets its terminals
  press(pact(pid, 'close')); run(0.2);
  assert.equal(JSON.parse(dom.store.get(TKEY)!)[`hub/${pid}`], undefined, 'a pane that is gone leaves no terminals behind');
  dom.setLayout(() => null);
}
mark('terminal panel ok');

// ---- Files and Changes
{
  const sp = () => S().spaces.find((x) => x.id === 'hub')!;
  const drawer = () => P().querySelector('.sp-drawer')!;
  assert.ok(drawer().hidden, 'no drawer at first');
  const n0 = panes().length;
  press(btn('[data-drawer="files"]'));
  assert.ok(!drawer().hidden && btn('[data-drawer="files"]').attrs['aria-checked'] === 'true');
  assert.equal(drawer().querySelectorAll('[data-file]').length, sp().files.length, 'every file of the space');
  assert.equal(saved().hub.drawer, 'files');
  press(drawer().querySelector('[data-file="hub/log.ts"]')!); run(0.2);
  assert.equal(panes().length, n0 + 1, 'a file opens in a pane');
  const f = panes().find((p) => p.querySelector('.code'))!;
  assert.match(f.querySelector('.code')!.textContent, /^\/\/ hub\/log\.ts/);
  assert.equal(f.querySelector('.nm')!.textContent, 'log.ts'); assert.equal(f.querySelector('.phd')!.attrs.title, 'hub', 'the folder is a tooltip only'); assert.ok(!f.querySelector('.pa'), 'and no text');
  assert.equal(f.attrs['data-pane'], focusedPane(), 'the file pane is focused');
  assert.ok(!f.querySelector('textarea, input'), 'a file is read only');
  press(drawer().querySelector('[data-file="hub/log.ts"]')!); assert.equal(panes().length, n0 + 1, 'the same file is only focused');
  press(drawer().querySelector('[data-file="hub/main.ts"]')!); assert.equal(panes().length, n0 + 2);
  press(btn('[data-drawer="changes"]'));
  assert.equal(btn('[data-drawer="files"]').attrs['aria-checked'], 'false'); assert.equal(btn('[data-drawer="changes"]').attrs['aria-checked'], 'true');
  const rows = () => drawer().querySelectorAll('[data-diff]');
  assert.equal(rows().length, sp().changes.length);
  const rowOf = (file: string) => drawer().querySelector(`[data-diff="${file}"]`)!;
  assert.match(rowOf('hub/inbox.ts').textContent, /inbox\.ts\+38-4/, 'the counts of what is still to decide');
  press(rowOf('hub/inbox.ts')); run(0.2);
  const d = panes().find((p) => p.querySelector('.diff'))!;
  assert.equal(d.querySelectorAll('.hunk').length, 2); assert.equal(d.querySelectorAll('[data-hunk="accept"]').length, 2); assert.equal(d.querySelectorAll('[data-hunk="reject"]').length, 2);
  assert.match(d.querySelector('.hh')!.textContent, /@@ -10,5 \+10,27 @@\+24-2/);
  assert.ok(d.querySelector('pre .good') && d.querySelector('pre .bad'), 'plus and minus lines');
  const dn = d.attrs['data-pane']!, nPanes = panes().length;
  press(rowOf('hub/inbox.ts')); assert.equal(panes().length, nPanes, 'the same diff is only focused');
  // accept the first hunk: the store, the pane and the drawer follow
  press(pane(dn).querySelector('[data-hunk="accept"]')!); run(0.2);
  assert.equal(sp().changes[0]!.hunks[0]!.state, 'accepted');
  assert.equal(pane(dn).querySelectorAll('.hunk')[0]!.classList.contains('accepted'), true);
  assert.equal(pane(dn).querySelectorAll('[data-hunk="accept"]').length, 1, 'a decided hunk has no buttons');
  assert.match(rowOf('hub/inbox.ts').textContent, /\+14-2/, 'the counts drop');
  press(pane(dn).querySelector('[data-hunk="reject"]')!); run(0.2);
  assert.equal(sp().changes[0]!.hunks[1]!.state, 'rejected');
  assert.equal(pane(dn).querySelectorAll('[data-hunk]').length, 0);
  assert.match(rowOf('hub/inbox.ts').textContent, /\+0-0/);
  assert.equal(pane(dn).querySelectorAll('.hunk.rejected').length, 1);
  assert.equal(pane(dn).querySelector('.hunk.rejected .hh b')!.textContent, 'rejected');
  assert.equal(pane(dn).querySelector('.hunk.accepted .hh b')!.textContent, 'accepted');
  // a decision made elsewhere shows in the open pane
  press(rowOf('hub/log.ts')); run(0.2);
  const d2 = panes().find((p) => p.attrs['data-pane'] === focusedPane())!;
  store.setHunk('hub', 'h3', 'accepted'); run(0.2);
  assert.equal(pane(d2.attrs['data-pane']!).querySelectorAll('[data-hunk]').length, 0, 'the pane follows the store');
  assert.match(rowOf('hub/log.ts').textContent, /\+0-0/);
  press(btn('[data-drawer="changes"]')); assert.ok(drawer().hidden, 'the toggle closes the drawer'); assert.equal(saved().hub.drawer, '');
  for (const id of paneIdsNow().filter((q) => ['file', 'diff'].includes(view('hub').panes[q]!.kind))) press(pact(id, 'close'));
  run(0.2);
}
mark('files and changes ok');

// ---- one agent managing others, an agent deleted under its pane, a new space
{
  // an agent that is deleted from the store loses its pane and its attached terminal, with no throw
  openAgent('fix-lock'); press(pact(paneIdsNow()[0]!, 'row')); run(0.2);
  assert.equal(panes().length, 2);
  assert.equal(store.deleteSession('fix-lock'), true); run(0.3);
  assert.ok(P().querySelectorAll('.apane').length === 0, 'the agent pane is gone');
  assert.ok(!panes().some((p) => p.querySelector('.att')), 'and its attached terminal');
}
{
  // a space made now: one shell tab; an agent; then deleted with a second press
  const id = store.addSpace('bakery-hq')!;
  assert.ok(id); run(0.3);
  open(id);
  assert.equal(tabs().length, 1); assert.ok(P().querySelector('.tp'), 'a space with no agent opens with a shell tab');
  press(btn('[data-k="plus"]')); press(menu().querySelectorAll('button')[0]!); run(0.2);
  const mine = S().threads.filter((t) => t.space === id).map((t) => t.id);
  assert.equal(mine.length, 1);
  const total = S().threads.length;
  press(btn('[data-k="more"]'));
  assert.equal(btn('[data-k="more"]').attrs['aria-expanded'], 'true');
  const del = menu().querySelector('[data-k="m-delete"]')!;
  assert.equal(del.textContent, 'Delete space');
  press(del);
  assert.equal(del.textContent, 'Sure? Delete space', 'the first press only asks');
  assert.ok(S().spaces.some((x) => x.id === id) && S().threads.length === total, 'nothing was deleted');
  assert.ok(menuOpen());
  key(del, 'Escape'); run(0.4);
  assert.ok(!menuOpen() && isOut(), 'Escape cancels, and leaves the panel be');
  press(btn('[data-k="more"]')); assert.equal(menu().querySelector('[data-k="m-delete"]')!.textContent, 'Delete space', 'the ask starts over');
  press(menu().querySelector('[data-k="m-delete"]')!);
  assert.ok(S().spaces.some((x) => x.id === id));
  press(btn('[data-away]')); run(1); assert.ok(!isOut());
  open(id); press(btn('[data-k="more"]')); assert.equal(menu().querySelector('[data-k="m-delete"]')!.textContent, 'Delete space', 'putting the panel away cancels it');
  press(menu().querySelector('[data-k="m-delete"]')!);
  press(menu().querySelector('[data-k="m-delete"]')!); run(1);
  assert.ok(!S().spaces.some((x) => x.id === id), 'the second press deletes the space');
  assert.ok(mine.every((t) => !S().threads.some((x) => x.id === t)), 'and its agents');
  assert.equal(S().threads.length, total - 1);
  assert.ok(!isOut(), 'the panel is put away');
  assert.equal(saved()[id], undefined, 'and its layout is forgotten');
  assert.ok(mine.every((t) => !agentRow(t)), 'the sidebar lost their rows');
}
mark('delete ok');

// ---- the layout is saved with the space; leave hub in a state worth reloading
{
  open('hub');
  const n = tabs().length;
  press(tabs()[1]!); run(0.2);
  const first = paneIdsNow()[0]!;
  press(pact(first, 'row')); run(0.2);
  const g = P().querySelector('.gut')!;
  g.focus(); key(g, 'ArrowLeft'); key(g, 'ArrowLeft');
  press(btn('[data-drawer="files"]'));
  assert.equal(tabs().length, n);
  const sv = saved();
  assert.deepEqual(Object.fromEntries(Object.entries(core.mergeViews(S(), JSON.parse(JSON.stringify(sv)))).filter(([id]) => id in sv)), JSON.parse(JSON.stringify(sv)), 'what is saved merges back to itself (a space never touched is not saved: it starts fresh)');
  assert.equal(sv.hub.at, 1); assert.equal(sv.hub.drawer, 'files');
  const t = sv.hub.tabs[1];
  assert.equal(core.nodeOf(t.tree, g.attrs['data-gut']!)!.r, 0.4);
  assert.equal(g.attrs['aria-valuenow'], '40');
  assert.ok(Object.keys(sv).every((id) => S().spaces.some((x) => x.id === id)), 'only spaces that exist are saved');
  // bad saved data on load is the check\'s job (panes-core.check.ts); here the panel keeps working when storage fails
  const realSet = (globalThis as any).localStorage.setItem;
  (globalThis as any).localStorage.setItem = () => { throw new Error('full'); };
  press(btn('[data-drawer="files"]')); assert.ok(P().querySelector('.sp-drawer')!.hidden, 'the panel works with storage full');
  (globalThis as any).localStorage.setItem = realSet;
  press(btn('[data-drawer="files"]'));
  assert.equal(saved().hub.drawer, 'files');
}
mark('saved ok');

// ---- another window saves into the same storage: this window's save keeps its views, terminals and layout names; its storage event brings them in
{
  open('hub');
  const TK = 'bakery.terms.v1', LK = 'bakery.layouts.v1', put = (k: string, v: unknown) => dom.store.set(k, JSON.stringify(v)), get = (k: string) => JSON.parse(dom.store.get(k) ?? '{}');
  const theirs = (name: string, id = 'p7') => ({ tabs: [{ id: 't1', tree: { k: 'p', id }, focus: id, zoom: '' }], at: 0, drawer: '', panes: { [id]: { id, kind: 'term', name } } });
  const before = JSON.stringify(saved().hub);
  put(KEY, { ...saved(), invite: theirs('theirs') });   // the other window, behind this one's back
  put(TK, { ...get(TK), 'invite/p7': { x: 1 } });
  put(LK, { ...get(LK), 'theirs-project': ['Code', 'Wide'] });
  press(btn('[data-drawer="files"]')); run(0.2);
  assert.notEqual(JSON.stringify(saved().hub), before, 'this window saved its own change');
  assert.equal(saved().invite.panes.p7.name, 'theirs', 'its save left the other window\'s space view');
  assert.deepEqual(Object.keys(get(TK)).filter((k) => k === 'invite/p7'), ['invite/p7'], 'and its terminal state');
  assert.deepEqual(get(LK)['theirs-project'], ['Code', 'Wide'], 'and its layout names');
  // the storage event: the other window changed its view; this window (showing hub) takes it in without a redraw
  const drawn = P().querySelectorAll('.pane').length;
  const next = JSON.stringify({ ...saved(), invite: theirs('later', 'p8'), hub: theirs('not mine to take') });
  dom.store.set(KEY, next);
  fire(dom.win as any, 'storage', { key: KEY, newValue: next });
  assert.equal(P().querySelectorAll('.pane').length, drawn, 'nothing is drawn by the event');
  open('invite');
  assert.ok(pane('p8') && !P().querySelector('.pane[data-pane="p7"]'), 'the view of a space that was not shown comes in');
  open('hub');
  assert.ok(!paneIdsNow().includes('p7'), 'the view of the space in front is its own');
  // a space deleted while another is in front is erased from storage: a saved view would keep its terminals from the next start sweep
  const gone = store.addSpace('bakery-hq')!; run(0.3);
  open(gone); press(btn('[data-drawer="files"]')); run(0.2);
  assert.ok(saved()[gone], 'the new space was saved');
  open('hub');
  assert.equal(store.deleteSpace(gone), true); run(0.3);
  assert.equal(saved()[gone], undefined, 'the deleted space is erased though it was not in front');
  const rest = saved(); delete rest.invite; put(KEY, rest);   // leave the page as it was for the reload
}

// ---- a few more presses that must do nothing wrong
{
  open('hub');
  // Escape inside a pane with no menu open puts the panel away
  const t = P().querySelector('.pane')!; (t as any).focus(); key(t, 'Escape'); run(1);
  assert.ok(!isOut(), 'Escape puts the panel away');
  open('hub-fix'); assert.ok(panes().length >= 1);
  open('hub');
  // the panel keeps working while the demo feed runs again
  store.startSim(); run(30); store.stopSim();
  assert.ok(isOut());
  assert.ok(tabs().length >= 1);
  // every panel button, once more, in a row, on whatever is there
  for (const b of [...P().querySelectorAll('[data-k]')].filter((x) => /^(row|col|zoom)-/.test(x.attrs['data-k']!))) { if (b.isConnected) { press(b); run(0.1); } }
  for (const g of P().querySelectorAll('.gut')) { key(g, 'ArrowRight'); }
}
mark('presses ok');

// ---- the end: the page is whole, and a reload brings the layout back
dom.setLayout(() => null);
run(2);
assert.deepEqual(dom.misses(), [], 'an element id the code asked for is missing');
assert.deepEqual(dom.noise, [], 'the app warned or logged an error');
for (const el of $$('.win.space *')) {
  for (const [k, v] of Object.entries(el.attrs)) assert.ok(!/undefined|NaN|\[object/.test(v), `${k}="${v}" on <${el.tag}>`);
}
assert.ok(!/undefined|NaN/.test(P().textContent), 'no undefined or NaN on the panel');
assert.equal(dom.animating(), 0);
// the panel's own code never builds markup from text
for (const f of ['space-panel.ts', 'term-panel.ts', 'term-core.ts']) assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(readFileSync(ROOT + '/' + f, 'utf8')), `no markup from text in ${f}`);
open('hub');
execFileSync(process.execPath, [fileURLToPath(import.meta.url), name, 'reload'], { env: { ...process.env, NODE_NO_WARNINGS: '1', SPACES_SAVED: dom.store.get(KEY)! }, stdio: 'inherit', timeout: 120000 });
mark(`ok, ${dom.frames()} frames`);
process.exit(0);
