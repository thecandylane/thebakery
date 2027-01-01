// The project window against the stand-in DOM: index.html and boot.ts with ?project=<id>, driven like a person would.
// Four runs, each in its own process (the modules keep their state): a demo project, a real one (with the app's registry and git as
// stand-ins), a start from a saved shell, and an unknown id, which is home.
// It finds a throw at start, a missing id, a control that does nothing, and a message the shell takes that it should not.
// It cannot tell how anything looks, where a menu lands, or whether the terminal and the drag are smooth: no layout engine.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { installDom, ROOT } from './dom.ts';
import type { Dom } from './dom.ts';

const SCENES = {
  shop: { width: 1440, height: 800, search: '?project=shop-site' },
  real: { width: 1440, height: 800, search: '?project=acme' },
  saved: { width: 1440, height: 800, search: '?project=shop-site' },
  unknown: { width: 1440, height: 800, search: '?project=nope' },
} as const;
type Name = keyof typeof SCENES;

if (!process.argv[2]) {
  const self = fileURLToPath(import.meta.url);
  const runs: boolean[] = [];   // one after another: checks.sh says how many programs run at once
  for (const n of (Object.keys(SCENES) as Name[])) runs.push(await new Promise<boolean>((done) => {
    execFile(process.execPath, [self, n], { timeout: 280000, env: { ...process.env, NODE_NO_WARNINGS: '1' } }, (err, out, errOut) => { process.stdout.write(out + errOut); done(!err); });
  }));
  const ok = runs.every(Boolean);
  console.log(ok ? 'PROJECT OK' : 'PROJECT FAILED');
  process.exit(ok ? 0 : 1);
}

const name = process.argv[2] as Name;
const dom: Dom = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 20261129, ...SCENES[name] });
const { $, $$, run, press, fire, key, doc } = dom;
const g = globalThis as any;
const SHELL = 'bakery.shell.v1';
const saved = (): any => JSON.parse(dom.store.get(SHELL) ?? 'null');

// the app's side: a registry with one real project, git, and the window calls, as the preload gives them
const calls: string[] = [];
const acme = { id: 'acme', name: 'acme', path: '/Users/x/acme', color: 'lcyan' };
if (name === 'real') {
  g.bakery = {
    app: true, openProject: (id: string) => calls.push('open ' + id), closeProject: (id: string) => calls.push('close ' + id), home: () => calls.push('home'),
    repos: { list: async () => ({ ok: true, data: [acme] }), add: async () => { calls.push('add'); return { ok: true, data: null }; }, onChange: () => {} },
    git: {
      status: async () => ({ ok: true, data: { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [{ path: 'a.ts', staged: '', unstaged: 'M' }, { path: 'b.ts', staged: 'M', unstaged: '' }] } }),
      files: async () => ({ ok: true, data: ['a.ts', 'b.ts'] }), diff: async () => ({ ok: true, data: { hunks: [] } }),
    },
  };
}
const TERMS = 'bakery.terms.v1', terms = (): string[] => Object.keys(JSON.parse(dom.store.get(TERMS) ?? '{}'));
if (name === 'saved') {
  dom.store.set(SHELL, JSON.stringify({ 'shop-site': { drawer: 'crew', bottom: true, h: 200 }, nightly: { drawer: 'files', bottom: false, h: 0 } }));
  // the panel's start sweeps saved terminals that have no pane: a bottom terminal has none, and stays while its space does
  dom.store.set('bakery.spaces.v1', '{}');
  dom.store.set(TERMS, JSON.stringify({ 'edge/bottom': {}, 'gone/bottom': {}, 'edge/p99': {} }));
}

const store = await import('../store.ts');
await import('../boot.ts');
store.stopSim();
dom.settle(); await dom.idle(); run(3);
const root = doc.documentElement, S = () => store.getState();
const text = (sel: string) => $(sel).textContent;
const shown = (sel: string) => { const e = $(sel); for (let n: any = e; n; n = n.parentElement) if (n.hidden) return false; return true; };
const k = (data: string) => $(`[data-k="${data}"]`);
const menu = () => $$('.ps-menu')[0] ?? null;
const items = () => $$('.ps-menu [data-k]').map((b) => b.dataset.k!);
const tabs = () => $$('.ps-tabs [role="tab"]').map((b) => b.dataset.space!);
const active = () => $$('.ps-tabs [aria-selected="true"]').map((b) => b.dataset.space!);
const panes = () => $$('.ps-body .pane').length;

if (name === 'unknown') {
  assert.equal(root.dataset.window, 'home'); assert.equal(root.dataset.project, undefined); assert.equal(doc.title, 'Bakery');
  assert.equal($$('.ps').length, 0, 'an unknown project is home: no project shell'); assert.equal($$('#desk').length, 1); assert.equal($$('#bar').length, 1);
  assert.deepEqual($$('#side [data-project]').map((b) => b.dataset.project!).sort(), S().projects.map((x) => x.id).sort(), 'home shows every project');
} else if (name === 'shop') {
  // ---- the page: a project window has no desk and no task bar
  assert.equal(root.dataset.window, 'project'); assert.equal(root.dataset.project, 'shop-site'); assert.equal(doc.title, 'shop-site · Bakery');
  assert.deepEqual([$$('#desk').length, $$('#bar').length, $$('#side').length, $$('.sea').length], [0, 0, 0, 0], 'no desk, no sea, no task bar');
  assert.equal(S().scope.project, 'shop-site'); assert.equal(S().threads.find((t) => t.id === S().current)!.project, 'shop-site');

  // ---- header: the project, its spaces, the layout, the approvals; no home button in a browser
  const mineIds = S().spaces.filter((x) => x.project === 'shop-site').map((x) => x.id);
  assert.equal(text('[data-k="project"] .k-t'), 'shop-site'); assert.deepEqual(tabs(), mineIds, 'every space of the project, and no other');
  assert.equal(active().length, 1); assert.ok(mineIds.includes(active()[0]!));
  for (const b of $$('.ps-hdr button')) assert.ok(b.title, `a header control has a tooltip: ${b.dataset.k}`);
  assert.equal($$('[data-k="home"]').length, 0, 'no home button without the app');
  assert.equal($$('[data-k="approvals"]').length, 1);
  assert.equal(text('[data-k="approvals"]'), `! ${S().approvals.filter((a) => S().threads.find((t) => t.id === a.thread)!.project === 'shop-site').length}`);

  // ---- the project menu: every project, a mark on this one, no New project without the app; another opens its window (a tab in a browser)
  press(k('project')); run(0.2);
  assert.deepEqual(items(), S().projects.map((p) => `project-${p.id}`), 'every project, no ＋ New project in a browser');
  assert.equal($$('.ps-menu [data-k="project-shop-site"] .k-ck')[0]!.textContent, '✓'); assert.equal($$('.ps-menu [data-k="project-nightly"] .k-ck')[0]!.textContent, '');
  const tabsOpened: unknown[][] = [];
  g.open = (...a: unknown[]) => { tabsOpened.push(a); return null; };
  press(k('project-nightly')); assert.deepEqual(tabsOpened, [['?project=nightly', '_blank']]); assert.equal(menu(), null, 'a pick closes the menu');
  press(k('project')); key(doc, 'Escape'); assert.equal(menu(), null, 'Escape closes the menu'); delete g.open;
  press(k('project')); press(k('project')); assert.equal(menu(), null, 'the button again closes it');

  // ---- switching the space: a click, and Cmd+number
  const other = mineIds.find((id) => id !== active()[0])!;
  press(k(`space-${other}`)); run(0.2);
  assert.deepEqual(active(), [other]); assert.ok(panes() > 0, 'the space shows its panes');
  key(doc, '1', { metaKey: true }); run(0.2); assert.deepEqual(active(), [mineIds[0]!], 'Cmd+1 shows the first space');
  key(doc, '9', { metaKey: true }); assert.deepEqual(active(), [mineIds[0]!], 'no ninth space: nothing happens');
  { // the tab strip: one stop for the Tab key, Left and Right move and choose, Home and End jump, and the keyboard stays on the tabs
    const els = () => $$('.ps-tabs [role="tab"]'), stops = () => els().map((b) => b.attrs.tabindex), at = (i: number) => mineIds.map((_, j) => (j === i ? '0' : '-1'));
    const go = (key_: string) => { key(doc.activeElement, key_); run(0.2); };
    assert.equal(els()[0]!.parentElement!.attrs.role, 'tablist'); assert.ok(els()[0]!.parentElement!.classList.contains('k-tabs')); assert.deepEqual(stops(), at(0), 'the tab in front takes the Tab key');
    assert.deepEqual(els().map((b) => b.attrs['aria-selected']), mineIds.map((_, j) => String(j === 0)));
    els()[0]!.focus(); go('ArrowRight');
    assert.deepEqual(active(), [mineIds[1]!], 'Right chooses the next space'); assert.equal(doc.activeElement?.dataset.space, mineIds[1], 'and the keyboard stays on the tab'); assert.deepEqual(stops(), at(1));
    go('End'); assert.deepEqual(active(), [mineIds.at(-1)!], 'End the last'); go('ArrowRight'); assert.deepEqual(active(), [mineIds[0]!], 'Right from the last wraps to the first');
    go('ArrowLeft'); assert.deepEqual(active(), [mineIds.at(-1)!], 'Left from the first wraps to the last'); go('Home'); assert.deepEqual(active(), [mineIds[0]!], 'Home the first'); assert.deepEqual(stops(), at(0));
    press(els()[1]!); run(0.2); assert.deepEqual(active(), [mineIds[1]!], 'a click still works'); press(els()[0]!); run(0.2);
  }
  const inv = 'invite';
  press(k(`space-${inv}`)); run(0.2);

  // ---- the new space button (demo projects only)
  const n0 = tabs().length;
  press(k('new-space')); run(0.2);
  assert.equal(tabs().length, n0 + 1, 'a new space'); assert.equal(active().length, 1); assert.ok(!mineIds.includes(active()[0]!));
  press(k(`space-${inv}`)); run(0.2);

  // ---- layouts: the chip shows the active one; save as, switch, reset
  assert.equal(text('[data-k="layout"] .k-t'), 'Code');
  press(k('layout')); assert.deepEqual(items(), ['layout-0', 'save-layout', 'reset-layout']);
  assert.equal($$('.ps-menu [data-k="layout-0"]')[0]!.getAttribute('aria-checked'), 'true');
  press(k('save-layout'));
  const inp = k('layout-name');
  assert.equal(doc.activeElement, inp, 'the field takes the keyboard');
  inp.value = '  Wide  '; key(inp, 'Enter'); run(0.2);
  assert.equal(menu(), null); assert.equal(text('[data-k="layout"] .k-t'), 'Wide', 'saved, and in front');
  assert.deepEqual(JSON.parse(dom.store.get('bakery.layouts.v1')!)['shop-site'], ['Code', 'Wide']);
  press(k('layout')); assert.deepEqual(items(), ['layout-0', 'layout-1', 'save-layout', 'reset-layout']);
  press(k('layout-0')); run(0.2); assert.equal(text('[data-k="layout"] .k-t'), 'Code');
  press(k(`space-${other}`)); run(0.2); press(k('layout')); assert.ok(items().includes('layout-1'), 'a layout reaches every space of the project'); key(doc, 'Escape');
  press(k(`space-${inv}`)); run(0.2);
  press(k('layout')); press(k('save-layout')); key(k('layout-name'), 'Escape'); assert.equal(menu(), null, 'Escape in the field closes the menu');
  press(k('layout')); press(k('reset-layout')); run(0.2); assert.equal(text('[data-k="layout"] .k-t'), 'Code');

  // ---- the rail: each drawer opens and closes; the Changes badge counts the files
  const col = '.ps-drawer', rb = (n: string) => k(`rail-${n}`);
  assert.equal(shown(col), true, 'the Files drawer is open at the first start'); assert.equal(rb('files').getAttribute('aria-pressed'), 'true');
  assert.ok($$('.ps-pd [data-file]').length > 0, 'files of the space');
  press(rb('files')); assert.equal(shown(col), false); assert.equal(saved()['shop-site'].drawer, '');
  press(rb('changes')); assert.equal(shown(col), true); assert.equal(rb('changes').getAttribute('aria-pressed'), 'true'); assert.equal(rb('files').getAttribute('aria-pressed'), 'false');
  assert.ok($$('.ps-pd [data-diff]').length > 0, 'the changes of the space');
  assert.equal($$('.ps-bdg')[0]!.textContent, String(S().spaces.find((x) => x.id === inv)!.changes.length), 'the badge counts the changed files');
  press(rb('crew')); assert.equal(shown('.ps-crew'), true); assert.equal(saved()['shop-site'].drawer, 'crew');
  const crewIds = () => $$('.ps-crew [data-agent]').map((b) => b.dataset.agent!);
  assert.deepEqual(crewIds(), S().threads.filter((t) => t.space === inv).map((t) => t.id), 'the agents of the space');
  assert.ok($$('.ps-crew [data-agent]')[0]!.querySelectorAll('canvas').length === 1 && $$('.ps-rt').length > 0, 'a mark and a runtime on each row');
  assert.deepEqual($$('.ps-crew [data-agent]').map((b) => b.querySelector('.ps-mc')?.textContent ?? ''), S().threads.filter((t) => t.space === inv).map((t) => (t.machine === 'laptop' ? '' : t.machine)), 'the machine only when it is not this one');
  press(rb('crew')); assert.equal(shown(col), false);
  key(doc, 'e', { metaKey: true, shiftKey: true }); assert.equal(shown(col), true); assert.equal(rb('files').getAttribute('aria-pressed'), 'true', 'Cmd+Shift+E');
  key(doc, 'g', { metaKey: true, shiftKey: true }); assert.equal(rb('changes').getAttribute('aria-pressed'), 'true', 'Cmd+Shift+G');
  key(doc, 'g', { metaKey: true, shiftKey: true }); assert.equal(shown(col), false);
  // a drawer stays through a space switch
  press(rb('files')); press(k(`space-${other}`)); run(0.2); assert.equal(shown(col), true);

  // ---- the Crew drawer: a click opens the agent's pane; a new agent for a demo space
  press(k(`space-${inv}`)); run(0.2); press(rb('crew'));
  const a0 = crewIds().length, p0 = panes();
  press($$('.ps-crew [data-agent]')[0]!); run(0.2); assert.ok(panes() >= p0, 'the agent has a pane');
  press(k('new-agent')); run(0.2);
  assert.equal(crewIds().length, a0 + 1, 'a new agent in the crew'); assert.ok(panes() > p0, 'and its pane');
  press(rb('crew'));

  // ---- Add pane: grouped, a terminal pane, the bottom terminal
  press(rb('add'));
  assert.deepEqual($$('.ps-menu .k-hd').map((c) => c.textContent), ['CODE', 'RUN', 'AGENTS']);
  const agentItems = items().filter((i) => i.startsWith('add-agent-'));
  assert.deepEqual(agentItems, S().threads.filter((t) => t.space === inv).map((t) => `add-agent-${t.id}`), 'each agent of the space');
  assert.deepEqual(items().filter((i) => !i.startsWith('add-agent-')), ['add-files', 'add-changes', 'add-term', 'add-bottom', 'add-crew']);
  const p1 = panes(), term0 = $$('.tp-host').length;
  press(k('add-term')); run(0.2); assert.equal(panes(), p1 + 1, 'a terminal pane'); assert.equal($$('.ps-body .tp-host').length, term0 + 1);
  press(rb('add')); press(k('add-changes')); assert.equal(rb('changes').getAttribute('aria-pressed'), 'true');
  press(rb('add')); press(k('add-crew')); assert.equal(shown('.ps-crew'), true); press(rb('crew'));

  // ---- the last pane of a layout closing: the layout stays, empty, with its buttons; Files and Changes open the shell's own drawer
  {
    const lay = text('[data-k="layout"]');
    for (let i = 0; i < 30 && panes(); i++) { press($$('.ps-body [data-pact="close"]')[0]!); run(0.2); }
    assert.equal(panes(), 0, 'every pane closed'); assert.equal($$('.ps-body .sp-empty').length, 1, 'the empty layout shows its grid'); assert.equal(text('[data-k="layout"]'), lay, 'in the same layout');
    assert.equal($$('.ps-body .phd').length + $$('.ps-body .tp-head').length, 0, 'no header over nothing');
    assert.equal(shown(col), false); press(k('empty-files')); assert.equal(shown(col), true, 'Files opens the drawer'); assert.equal(rb('files').getAttribute('aria-pressed'), 'true');
    press(k('empty-changes')); assert.equal(rb('changes').getAttribute('aria-pressed'), 'true', 'Changes too'); press(rb('changes'));
    press(k('empty-term')); run(0.2); assert.equal(panes(), 1, 'Terminal fills it'); assert.equal($$('.ps-body .sp-empty').length, 0);
    assert.equal($$('.ps-body .pane .phd').length, 0, 'the terminal pane\'s one header is the terminal panel\'s'); assert.equal($$('.ps-body .pane .tp-head').length, 1);
  }

  // ---- the bottom terminal: its button, Ctrl+`, the divider, and what is saved
  assert.equal(shown('.ps-bottom'), false); assert.equal($$('.ps-bottom .tp').length, 0, 'no shell until it shows');
  press(rb('term')); run(0.2);
  assert.equal(shown('.ps-bottom'), true); assert.equal(shown('.ps-split'), true); assert.equal($$('.ps-bottom .tp').length, 1); assert.equal(saved()['shop-site'].bottom, true);
  assert.equal($('.ps-bottom').style.flexBasis, '30%', '30% until it is dragged');
  press(k('space-' + other)); run(0.2); assert.equal($$('.ps-bottom .tp').length, 2, 'one terminal panel for each space');
  assert.deepEqual($$('.ps-term').map((e) => e.hidden), [true, false], 'only the space in front shows');
  const sp = k('split');
  fire(sp, 'pointerdown', { clientY: 0, buttons: 1 }); fire(sp, 'pointermove', { clientY: -150 }); fire(sp, 'pointerup', {});
  assert.equal($('.ps-bottom').style.flexBasis, '170px'); assert.equal(saved()['shop-site'].h, 170, 'the height is saved when it is let go');
  key(sp, 'ArrowUp'); assert.equal(saved()['shop-site'].h, 190);
  key(doc, '`', { ctrlKey: true }); assert.equal(shown('.ps-bottom'), false, 'Ctrl+` hides it'); assert.equal(saved()['shop-site'].bottom, false);
  key(doc, '`', { ctrlKey: true }); assert.equal(shown('.ps-bottom'), true, 'and shows it again'); assert.equal($$('.ps-bottom .tp').length, 2, 'its shells were kept');
  assert.ok(doc.activeElement && $('.ps-bottom').contains(doc.activeElement), 'the keyboard goes in when it opens');
  // keys inside a text field or a terminal are not the shell's, except Ctrl+`
  const field = $$('.ps-bottom input, .ps-bottom textarea')[0] ?? $$('.ps-bottom [contenteditable]')[0];
  const t0 = tabs(), d0 = shown('.ps-drawer');
  if (field) { key(field, '2', { metaKey: true }); key(field, 'e', { metaKey: true, shiftKey: true }); assert.deepEqual([active()[0], shown('.ps-drawer')], [active()[0], d0]); key(field, '`', { ctrlKey: true }); assert.equal(shown('.ps-bottom'), false, 'Ctrl+` works from a terminal'); key(doc, '`', { ctrlKey: true }); }
  assert.deepEqual(tabs(), t0);
  // xterm stops every key it sends to the shell: Ctrl+` still reaches the window (and not the shell); Ctrl+Shift+` stays the terminal's
  const xt = doc.createElement('div');
  xt.className = 'xterm'; xt.addEventListener('keydown', (e: any) => e.stopPropagation()); $('.ps-bottom').append(xt);
  const b0 = shown('.ps-bottom');
  key(xt, '`', { ctrlKey: true }); assert.equal(shown('.ps-bottom'), !b0, 'Ctrl+` from inside xterm');
  key(doc, '`', { ctrlKey: true, shiftKey: true }); assert.equal(shown('.ps-bottom'), !b0, 'Ctrl+Shift+` is not the window\'s');
  key(doc, '`', { ctrlKey: true }); assert.equal(shown('.ps-bottom'), b0);
  xt.remove();

  // ---- approvals: the button shows the space and agent of the oldest one
  press(k(`space-${other}`)); run(0.2);
  const oldest = S().approvals.find((a) => S().threads.find((t) => t.id === a.thread)!.project === 'shop-site')!, owner = S().threads.find((t) => t.id === oldest.thread)!;
  press(k('approvals')); run(0.3);
  assert.deepEqual(active(), [owner.space], 'the space of the oldest approval'); assert.ok($$('.ps-body [data-pane]').length > 0);
  store.resolveApproval(oldest.id, 'allow'); run(0.3);
  const left = S().approvals.filter((a) => S().threads.find((t) => t.id === a.thread)!.project === 'shop-site').length;
  assert.equal($$('[data-k="approvals"]').length, left > 0 ? 1 : 0, 'the button goes with the last approval');

  // ---- marks, and the end of the run
  assert.ok($$('.ps-tabs canvas').every((c) => c.dataset.state), 'a state mark on each space tab');
  assert.equal(tabs().length, mineIds.length + 1);
  assert.deepEqual(dom.misses(), [], 'an element id the code asked for is missing');
  assert.deepEqual(dom.noise, [], 'the app warned or logged an error');
} else if (name === 'real') {
  assert.equal(root.dataset.window, 'project'); assert.equal(root.dataset.project, 'acme'); assert.equal(doc.title, 'acme · Bakery');
  assert.deepEqual(tabs(), ['acme-main'], 'a real project has its one space'); assert.deepEqual(active(), ['acme-main']);
  assert.equal($$('[data-k="new-space"]').length, 0, 'a real project takes no new space');
  assert.equal($$('[data-k="home"]').length, 1); press(k('home')); assert.deepEqual(calls, ['home']);
  assert.equal($$('[data-k="approvals"]').length, 0, 'no approvals, no button');
  // the app's registry: New project, and another project opens its window
  press(k('project'));
  assert.deepEqual(items(), [...S().projects.map((p) => `project-${p.id}`), 'new-project']); assert.ok(items().includes('project-acme'));
  press(k('project-nightly')); assert.deepEqual(calls.slice(1), ['open nightly']);
  press(k('project')); press(k('new-project')); await dom.idle(); assert.deepEqual(calls.slice(2), ['add']);
  // git: the badge counts the changed files, from the app's status
  await dom.idle(); run(0.2);
  assert.equal(S().spaces.find((x) => x.id === 'acme-main')!.branch, 'main', 'the status was asked for');
  assert.equal($$('.ps-bdg')[0]?.textContent, '2', 'two files changed');
  press(k('rail-crew')); assert.equal($$('[data-k="new-agent"]').length, 0, 'agents in a real project come later'); press(k('rail-crew'));
  { // with the app's agents, the Crew drawer starts a real one: the runtimes that are installed, that runtime's modes by name, a name, Start
    const started: any[] = [], ok = async () => ({ ok: true });
    g.bakery.agents = {
      runtimes: async () => ({ ok: true, data: [{ runtime: 'claude', ok: true, modes: ['ask', 'plan', 'edits', 'auto', 'dontask', 'full'] }, { runtime: 'codex', ok: true, modes: ['ask', 'full'] }, { runtime: 'grok', ok: false, modes: ['ask'] }] }),
      start: async (o: any) => { started.push(o); return { ok: true, data: { id: 'fix-bug-1' } }; },
      list: async () => ({ ok: true, data: started.map((o) => ({ id: 'fix-bug-1', agent: o.agent, project: o.project, space: o.space, runtime: o.runtime, mode: o.mode, title: o.title, live: true })) }),
      replay: async () => ({ ok: true, data: [] }), onEvent: () => {}, send: ok, answer: ok, stop: ok, kill: ok,
    };
    press(k('rail-crew')); run(0.2);
    assert.equal($$('[data-k="new-agent"]').length, 1); assert.equal(shown('.ps-nf'), false, 'the form is closed');
    press(k('new-agent')); await dom.idle(); run(0.2);
    assert.equal(shown('.ps-nf'), true);
    // runtime and mode are select pills: the menu lists the rows, a pick changes the pill and, for the runtime, the modes
    const opts = (d: string) => { press(k(d)); const r = $$('.k-menu .k-mi').map((o) => o.textContent.replace('✓', '')); key(doc.activeElement, 'Escape'); return r; };
    const pick = (d: string, text: string) => { press(k(d)); press($$('.k-menu .k-mi').find((o) => o.textContent.replace('✓', '') === text)!); };
    const shownIn = (d: string) => $(`[data-k="${d}"] .k-t`).textContent;
    assert.ok(k('agent-runtime').classList.contains('k-sel') && k('agent-mode').classList.contains('k-sel'));
    assert.deepEqual(opts('agent-runtime'), ['Claude Code', 'Codex'], 'only the installed runtimes');
    assert.deepEqual(opts('agent-mode'), ['Ask', 'Plan', 'Accept edits', 'Auto', "Don't ask", 'Full access']); assert.equal(k('agent-name').value, 'Claude Code'); assert.equal(shownIn('agent-runtime'), 'Claude Code'); assert.equal(shownIn('agent-mode'), 'Ask');
    pick('agent-runtime', 'Codex'); run(0.2);
    assert.deepEqual(opts('agent-mode'), ['Ask', 'Full access']); assert.equal(k('agent-name').value, 'Codex', 'the name follows the runtime until it is typed over'); assert.equal(shownIn('agent-runtime'), 'Codex');
    k('agent-name').value = 'Fix Bug'; fire(k('agent-name'), 'input'); pick('agent-mode', 'Full access');
    press(k('agent-start')); await dom.idle(); run(0.3);
    assert.deepEqual(started, [{ agent: 'fix-bug', project: 'acme', space: 'acme-main', runtime: 'codex', mode: 'full', title: 'Fix Bug' }]);
    assert.equal(shown('.ps-nf'), false, 'the form closes'); assert.deepEqual($$('.ps-crew [data-agent]').map((b) => b.dataset.agent), ['fix-bug-1']);
    assert.deepEqual([S().threads.find((t) => t.id === 'fix-bug-1')?.runtime, S().threads.find((t) => t.id === 'fix-bug-1')?.real?.mode], ['Codex', 'full']);
    assert.ok(panes() >= 1, 'its pane opened');
    press(k('rail-crew'));
  }
  press(k('rail-files')); await dom.idle(); run(0.2);
  assert.equal(shown('.ps-drawer'), true); assert.ok($('.ps-drawer').textContent.includes('a.ts'), 'the work tree from git');
  // the project going away from the registry closes its window
  const acmeSaved = () => [Object.hasOwn(JSON.parse(dom.store.get('bakery.spaces.v1') ?? '{}'), 'acme-main'), terms().some((t) => t.startsWith('acme-main/'))];
  assert.deepEqual(acmeSaved(), [true, true], 'its view and terminals are saved');
  store.setRealProjects([]); run(0.2); assert.deepEqual(calls.slice(3), ['close acme']);
  assert.deepEqual(acmeSaved(), [false, false], 'they go with it: no later start sweep keeps its shells');
  assert.deepEqual(dom.misses(), [], 'an element id the code asked for is missing');
  assert.deepEqual(dom.noise, [], 'the app warned or logged an error');
} else {
  // a start from a saved shell: the drawer, the bottom panel and its height come back; another project's state is its own
  assert.equal(shown('.ps-drawer'), true); assert.equal(shown('.ps-crew'), true); assert.equal(k('rail-crew').getAttribute('aria-pressed'), 'true');
  assert.equal(shown('.ps-bottom'), true); assert.equal($('.ps-bottom').style.flexBasis, '200px'); assert.equal($$('.ps-bottom .tp').length, 1);
  assert.equal(JSON.parse(dom.store.get(SHELL)!).nightly.drawer, 'files', 'another project\'s state is kept as it was');
  assert.ok(terms().includes('edge/bottom'), 'a bottom terminal outlives the sweep while its space lives');
  assert.ok(!terms().includes('gone/bottom') && !terms().includes('edge/p99'), 'the sweep still ends what has no pane or no space');
  // ---- ⌘K: the bar is here too; with no app there is no Baker to ask, so no Ask Baker row, and the action list is the one the desk has
  fire(doc, 'keydown', { key: 'k', metaKey: true });
  assert.ok(!$('.cb').hidden, '⌘K opens the bar in a project window');
  assert.equal($$('.cb-row').some((r) => r.attrs['data-key'] === 'ask'), false, 'no Baker to hand words to');
  assert.ok($$('.cb-row').some((r) => r.attrs['data-key'] === 'space.add'), 'the actions are the shared list');
  key($('.cb-box'), 'Escape'); assert.ok($('.cb').hidden, 'Esc shuts it');
  // a space deleted elsewhere (the home window) takes its bottom terminal with it, and the window moves to another space
  const was = active()[0]!;
  assert.ok(terms().includes(`${was}/bottom`), 'the bottom terminal in front is saved');
  assert.ok(store.deleteSpace(was)); run(0.3);
  assert.equal(active().length, 1); assert.notEqual(active()[0], was);
  assert.ok(!terms().includes(`${was}/bottom`), 'its shells end with the space');
  assert.deepEqual($$('.ps-bottom [data-tp-root]').map((e) => e.getAttribute('data-tp-root')), [`${active()[0]}/bottom`], 'and its panel goes');
  assert.deepEqual(dom.misses(), [], 'an element id the code asked for is missing');
  assert.deepEqual(dom.noise, [], 'the app warned or logged an error');
}
console.log(`${name}: ok`);
process.exit(0);
