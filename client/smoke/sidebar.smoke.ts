// The sidebar, driven through the real desktop (index.html + desktop.ts) on the stand-in DOM: it presses every control the sidebar has.
// Four runs, each in its own process (the shell keeps its state in modules): a wide screen, a screen under 1100 px (it starts as the
// rail), a phone (a drawer), and reduced motion. It finds a throw, a missing control, a wrong row order, a rebuilt edge, an
// `undefined` or `NaN` on the page. It cannot tell how anything looks: glass, the drag feel and the slurp curve are not checked here.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { installDom, ROOT } from './dom.ts';
import type { Dom } from './dom.ts';

const SCENES = {
  wide: { width: 1440, height: 800 }, narrow: { width: 1000, height: 700 }, phone: { width: 390, height: 640 }, reduced: { width: 1440, height: 800, reduced: true },
} as const;
type Name = keyof typeof SCENES;

if (!process.argv[2]) {
  const self = fileURLToPath(import.meta.url);
  const runs: boolean[] = [];   // one after another: checks.sh says how many programs run at once
  for (const n of (Object.keys(SCENES) as Name[])) runs.push(await new Promise<boolean>((done) => {
    execFile(process.execPath, [self, n], { timeout: 280000, env: { ...process.env, NODE_NO_WARNINGS: '1' } }, (err, out, errOut) => { process.stdout.write(out + errOut); done(!err); });
  }));
  const ok = runs.every(Boolean);
  console.log(ok ? 'SIDEBAR OK' : 'SIDEBAR FAILED');
  process.exit(ok ? 0 : 1);
}

const name = process.argv[2] as Name;
const cfg = SCENES[name];
const phone = name === 'phone', start = name === 'narrow' ? 'rail' : phone ? 'bar' : 'open';
const dom: Dom = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 20261130, ...cfg });
const { $, $$, run, press, fire, key, doc } = dom;
const store = await import('../store.ts');
const settings = () => JSON.parse(dom.store.get('bakery.settings.v1') ?? 'null');
const S = () => store.getState();
const mark = (s: string) => console.log(`${name}: ${s}`);

await import('../desktop.ts');
store.stopSim();   // the demo feed rests: the rows stay as the test left them
dom.settle(); await dom.idle(); run(2);

(globalThis as any).CSS ??= { escape: (t: string) => t };   // the stand-in has none; the ids here need no escape
const side = $('#side'), desk = $('#desk');
const rows = (sel: string) => side.querySelectorAll(sel);
const by = (k: string) => rows('[data-k]').find((b) => b.dataset.k === k)!;   // the control of that name
const agentRow = (id: string) => rows('[data-thread]').find((b) => b.dataset.thread === id)!;
const agentIds = () => rows('.ag-list [data-thread]').map((b) => b.dataset.thread);
const heading = (id: string) => rows('[data-project]').find((b) => b.dataset.project === id)!;
const head = (id: string) => by(`mc-${id}`), card = (id: string) => rows('.fleet').find((c) => c.dataset.machine === id)!;
const group = (k: string) => rows('[data-group]').find((b) => b.dataset.group === k)!;
const edge = () => side.querySelector('.edge')!;
const panelWin = () => doc.querySelector('.win[data-id="space"]');
const isOut = () => !!panelWin() && !panelWin()!.hidden && JSON.parse(dom.store.get('bakery.layout.v1') ?? 'null').wins.space.state === 'open';
const isRail = () => side.classList.contains('rail');
// a press on the bare sea, as the shell hears it
const bare = (s = 1) => { (desk as any).captured = null; fire(desk, 'pointerdown', { clientX: cfg.width - 40, clientY: cfg.height - 60, buttons: 1 }); fire(desk, 'pointerup', { clientX: cfg.width - 40, clientY: cfg.height - 60 }); run(s); };
// on a phone the sidebar is a drawer: the chip brings it out
const drawer = () => { if (phone && side.hidden) { press($('#spaces')); assert.ok(!side.hidden, 'the chip opens the drawer'); } };
const tap = (el: any) => { drawer(); el.focus(); press(el); run(0.5); };
const word = /working|needs you|done|idle|stopped/;
const clean = (when: string) => { for (const x of [side, ...rows('*')]) for (const [k, v] of Object.entries(x.attrs)) assert.doesNotMatch(String(v), /undefined|NaN|\[object/, `${when}: ${k} of ${x.className}`); assert.doesNotMatch(side.textContent!, /undefined|NaN|\[object/, when); };
// Each machine's projects, and the agents in the order of the list: one under its lead, after it.
const HOMES: Record<string, string[]> = { mini: ['bakery-hq'], laptop: ['shop-site'], homelab: ['nightly'], phone: [], 'vps-1': [], 'edge-1': [] };
const IN: Record<string, string[]> = { 'bakery-hq': ['hub-core', 'review-inbox', 'hub-docs', 'fix-lock', 'shell', 'relay-sync'], 'shop-site': ['invite-flow', 'edge-watch', 'pocket-note'], nightly: ['nightly-recon', 'lab-scan'] };
const ORDER = Object.values(IN).flat();

// ---- the rail: marks only, every row named
function railChecks() {
  assert.ok(isRail(), 'it is the rail');
  assert.equal(side.style.width, '56px');
  assert.equal(rows('[data-project]').length + rows('.fleet').length + rows('.fold').length, 0, 'no headings, no cards and no arrows on the rail');
  if (settings().side.group === 'machine') {
    assert.equal(rows('.psep').length, 0);
    assert.deepEqual(rows('.msep').map((b) => b.dataset.machineHead), S().machines.map((m) => m.id), 'a small vessel for each machine');
    for (const b of rows('.msep')) { assert.ok(b.querySelector('.vessel'), 'a vessel'); assert.ok(b.attrs['aria-label']!.startsWith(b.dataset.machineHead!), 'named'); }
  } else { assert.equal(rows('.msep').length, 0); assert.equal(rows('.psep').length, S().projects.length, 'a bar for each project'); }
  for (const t of S().threads) { const b = agentRow(t.id); assert.ok(b, `the rail holds ${t.id}`); assert.match(b.attrs['aria-label']!, word); assert.ok(b.attrs['aria-label']!.startsWith(t.title)); assert.equal(b.attrs.title, b.attrs['aria-label']); }
  assert.ok(!edge().hidden, 'its edge can be drawn out');
  assert.equal(rows('[data-fold]').map((b) => b.dataset.fold).join(), 'open', 'one button'); assert.equal(rows('[data-fold]')[0]!.attrs['aria-pressed'], 'false');
  clean('the rail');
}
const unrail = () => { press(rows('[data-fold="open"]')[0]!); run(0.5); assert.ok(!isRail()); assert.equal(settings().side.fold, 'open'); };

// ---- start
assert.equal(side.hidden, start === 'bar', 'a phone starts folded');
assert.equal($('#spaces').hidden, start !== 'bar');
if (start === 'rail') {
  railChecks();
  assert.equal(settings().side.fold, 'open', 'a rail from a narrow screen is not a saved choice');
  unrail();
}
drawer();
assert.ok(!isRail());
assert.ok(S().demo, 'the made-up data');
assert.equal(rows('.ag-pane').length, 1); assert.equal(rows('[data-sort], [data-space], .gut').length, 0, 'one list: no sort, no rows of spaces, no divider');
assert.ok(rows('.mark').every((m) => word.test(m.attrs['aria-label']!)), 'every mark names its state');
assert.equal(edge().attrs['aria-valuenow'], '264'); assert.equal(edge().hidden, phone, 'the drawer has no edge');
if (phone) assert.equal(rows('[data-fold="rail"]').length, 0, 'a phone has no rail');
clean('the start');
mark('start ok');

// ---- by machine: a glass card for each, its projects, their agents
{
  assert.equal(settings().side.group, 'machine', 'by machine is the first look');
  assert.deepEqual(rows('.fleet').map((c) => c.dataset.machine), S().machines.map((m) => m.id), "a card for each machine, in the store's order");
  assert.deepEqual(agentIds(), ORDER, 'an agent follows the one that leads it');
  for (const m of S().machines) {
    const hd = head(m.id), mine = HOMES[m.id]!, n = mine.flatMap((p) => IN[p]!).length;
    assert.ok(hd.querySelector('.vessel'), `${m.id} shows its vessel`); assert.equal(hd.querySelector('.nm')!.textContent, m.id);
    assert.equal(hd.querySelector('.dot')!.classList.contains('off'), m.online === false, `${m.id} dot`);
    assert.ok(hd.attrs['aria-label']!.startsWith(`Fold ${m.id}, ${m.online === false ? 'offline' : 'online'}, ${n} agents`), hd.attrs['aria-label']);
    assert.deepEqual(card(m.id).querySelectorAll('[data-project]').map((b) => b.dataset.project), mine, `the projects of ${m.id}`);
  }
  assert.ok(card('edge-1').classList.contains('dim') && !card('mini').classList.contains('dim'), 'an offline card is dimmed'); assert.match(head('edge-1').textContent!, /offline/);
  for (const [p, ids] of Object.entries(IN)) assert.equal(heading(p).closest('.phr')!.querySelector('.n')!.textContent, String(ids.length), `how many agents ${p} has`);
  const ago = (id: string) => agentRow(id).querySelector('.age')!.textContent!.trim();
  assert.equal(ago('fix-lock'), '', 'one on the machine of its project says no machine'); assert.equal(ago('shell'), 'laptop', 'one elsewhere says where'); assert.equal(ago('relay-sync'), 'vps-1');
  assert.deepEqual(rows('.ag-list .below').map((b) => b.dataset.thread), ['review-inbox', 'hub-docs'], 'those with a lead are indented');
  assert.equal(agentRow('review-inbox').querySelector('.sub')!.textContent, '1 waiting'); assert.ok(agentRow('review-inbox').classList.contains('hot'));
  assert.equal(agentRow('fix-lock').querySelectorAll('canvas').length + agentRow('fix-lock').querySelectorAll('svg').length, 1, "one icon: the program's, with the state on it");
  assert.equal(rows('.fh .dots').length, 0, 'nothing can be added to a made-up machine: no ＋');
}
mark('cards ok');

// ---- the folds: a machine, a project, and the agents that are done under their lead; kept for the next start
{
  const folds = () => JSON.parse(dom.store.get('bakery.folds.v1') ?? '[]');
  tap(head('homelab'));
  assert.equal(head('homelab').attrs['aria-expanded'], 'false'); assert.equal(heading('nightly'), undefined); assert.equal(agentRow('lab-scan'), undefined); assert.deepEqual(folds(), ['m:homelab'], 'saved');
  assert.equal(head('homelab').querySelector('.mark')!.attrs['aria-label'], 'working', 'a folded one shows its most pressing state'); assert.equal(head('homelab').querySelector('.n')!.textContent, '2', 'and how many are in it');
  assert.ok(agentRow('fix-lock'), 'the other cards stay'); assert.equal(doc.activeElement?.dataset.k, 'mc-homelab', 'the keyboard stays on it');
  tap(head('homelab')); assert.ok(agentRow('lab-scan')); assert.deepEqual(folds(), []);
  const arrow = () => by('fd-p:bakery-hq');
  assert.equal(arrow().attrs['aria-label'], 'Fold bakery-hq'); tap(arrow());
  assert.equal(arrow().attrs['aria-expanded'], 'false'); assert.match(arrow().attrs['aria-label']!, /^Unfold/);
  assert.deepEqual(agentIds(), ['review-inbox', ...ORDER.slice(6)], 'a folded project keeps the agent that needs the owner');
  assert.equal(heading('bakery-hq').closest('.phr')!.querySelector('.mark')!.attrs['aria-label'], 'needs you');
  if (!phone) { press(rows('[data-fold="rail"]')[0]!); run(0.5); railChecks(); unrail(); assert.deepEqual(agentIds(), ['review-inbox', ...ORDER.slice(6)], 'the rail shows all of them, and the fold is still there'); }
  tap(arrow()); assert.deepEqual(agentIds(), ORDER);
}
mark('folds ok');

// ---- a row opens what it is for
{
  const mapState = () => JSON.parse(dom.store.get('bakery.layout.v1') ?? 'null')?.wins.map.state;
  tap(heading('shop-site')); assert.equal(S().scope.project, 'shop-site'); if (phone) assert.ok(side.hidden, 'choosing a project closes the drawer');
  tap(heading('bakery-hq')); assert.equal(S().scope.project, 'bakery-hq');
  tap(agentRow('shell'));
  assert.equal(S().current, 'shell'); assert.ok(isOut(), 'an agent row opens its space'); assert.equal(panelWin()!.querySelector('.apane')!.attrs['data-thread'], 'shell'); if (phone) assert.ok(side.hidden, 'and closes the drawer');
  drawer(); assert.deepEqual(rows('.cur').map((b) => b.dataset.thread), ['shell'], 'the chat in front is lit, and no other'); assert.equal(agentRow('shell').attrs['aria-current'], 'true'); assert.ok(heading('bakery-hq').classList.contains('in'), 'and its project');
  tap(head('mini')); assert.ok(head('mini').classList.contains('hold'), 'folded away, its card is lit'); assert.equal(mapState(), 'min', 'a card only folds: Estate stays as it was'); tap(head('mini'));
  if (phone) press($('#spaces')); bare(1); assert.ok(!isOut(), 'a press on the sea puts it away');
  drawer(); press(by('do-fix-lock')); assert.ok($$('.k-menu .k-mi').some((b) => b.dataset.k === 'm-open'), 'the ⋯ of a row has its options');
  press($('.k-menu [data-k="m-open"]')); run(1); assert.equal(S().current, 'fix-lock'); assert.ok(isOut()); bare(1); assert.ok(!isOut());
  if (!phone) {
    press(rows('[data-fold="rail"]')[0]!); run(0.5);
    press(agentRow('invite-flow')); run(1); assert.ok(isOut() && S().current === 'invite-flow', 'a mark on the rail opens its agent'); bare(1); assert.ok(!isOut());
    press(rows('.msep').find((b) => b.dataset.machineHead === 'homelab')!); run(0.5); assert.equal(S().machine, 'homelab', 'a vessel on the rail opens its machine'); assert.equal(mapState(), 'open', 'in Estate');
    unrail();
  }
}
mark('rows ok');

// ---- by project: one list without the machines, and a button that opens a project in its own window
{
  tap(group('project'));
  assert.equal(settings().side.group, 'project'); assert.deepEqual(rows('[data-group]').map((b) => b.attrs['aria-checked']), ['false', 'true']);
  assert.equal(rows('.fleet').length + rows('[data-machine-head]').length, 0, 'no cards'); assert.deepEqual(rows('[data-project]').map((b) => b.dataset.project), S().projects.map((p) => p.id)); assert.deepEqual(agentIds(), ORDER);
  assert.equal(agentRow('fix-lock').querySelector('.age .at')!.textContent, 'mini', 'an agent says its machine'); assert.equal(agentRow('invite-flow').querySelector('.age .at'), null, 'but not this one');
  if (!phone) { press(rows('[data-fold="rail"]')[0]!); run(0.5); railChecks(); unrail(); }
  const pw = (id: string) => by(`pw-${id}`), g = globalThis as any, tabs: unknown[][] = [], asked: string[] = [], scope = JSON.stringify(S().scope);
  for (const p of S().projects) { assert.equal(pw(p.id).tag, 'button'); assert.equal(pw(p.id).attrs['aria-label'], `Open ${p.id} in its own window`); assert.equal(pw(p.id).parentNode, heading(p.id).parentNode, 'beside its heading'); }
  g.open = (...a: unknown[]) => { tabs.push(a); return null; };
  tap(pw('shop-site'));
  assert.deepEqual(tabs, [['?project=shop-site', '_blank']], 'without the app: a new tab on ?project=');
  g.bakery = { app: true, openProject: (id: string) => asked.push(id) };
  tap(pw('nightly'));
  assert.deepEqual(asked, ['nightly'], 'in the app: openProject'); assert.equal(tabs.length, 1);
  assert.equal(JSON.stringify(S().scope), scope, 'popping out does not move this window');
  delete g.bakery; delete g.open;
  tap(group('machine')); assert.equal(rows('.fleet').length, S().machines.length);
}
mark('project ok');

// ---- the edge: drag, keys, double click; it is never rebuilt
{
  drawer();
  const e = edge();
  const drag = (el: any, from: [number, number], to: [number, number]) => {
    el.captured = null;
    fire(el, 'pointerdown', { clientX: from[0], clientY: from[1], buttons: 1 }); assert.notEqual(el.captured, null, 'the pointer is captured');
    fire(el, 'pointermove', { clientX: to[0], clientY: to[1], buttons: 1 });
    fire(el, 'pointerup', { clientX: to[0], clientY: to[1] });
  };
  if (phone) assert.ok(e.hidden, 'a drawer has no edge');
  else {
    drag(e, [272, 300], [372, 300]);   // the sidebar's left edge is 8 px in
    assert.equal(settings().side.w, 364); assert.equal(side.style.width, '364px'); assert.equal(e.attrs['aria-valuenow'], '364'); assert.equal(edge(), e, 'the edge is not rebuilt');
    for (const w of $$('.win:not([hidden])')) assert.ok(parseFloat(w.style.left) >= 364 + 16 - 0.5, `${w.attrs['data-id']} keeps clear of the wider sidebar`);
    drag(e, [372, 300], [180, 300]); assert.equal(settings().side.w, 200, 'the narrowest');
    drag(e, [200, 300], [40, 300]); assert.ok(side.classList.contains('rail'), 'far to the left it is the rail'); assert.ok(!(e as any).hidden); assert.equal(settings().side.w, 200, 'and keeps its width');
    drag(e, [64, 300], [110, 300]); assert.ok(side.classList.contains('rail'), 'not far enough'); drag(e, [64, 300], [272, 300]); assert.ok(!side.classList.contains('rail'), 'its edge drawn out'); assert.equal(settings().side.w, 264);
    drag(e, [200, 300], [9000, 300]); assert.equal(settings().side.w, 420, 'the widest');
    for (const w of $$('.win:not([hidden])')) assert.ok(parseFloat(w.style.left) >= 420 + 16 - 0.5, `${w.attrs['data-id']} keeps clear of the widest sidebar`);
    assert.ok(fire(e, 'keydown', { key: 'ArrowLeft' }).defaultPrevented); assert.equal(settings().side.w, 404);
    fire(e, 'keydown', { key: 'ArrowRight' }); fire(e, 'keydown', { key: 'ArrowRight' }); assert.equal(settings().side.w, 420);
    assert.ok(!fire(e, 'keydown', { key: 'Enter' }).defaultPrevented);
    fire(e, 'dblclick'); assert.equal(settings().side.w, 264, 'a double click resets the width'); assert.equal(side.style.width, '264px');
    for (const w of $$('.win:not([hidden])')) assert.ok(parseFloat(w.style.left) >= 264 + 16 - 0.5);
    // dragging with a panel out does not put it away
    tap(agentRow('shell')); assert.ok(isOut());
    drag(e, [272, 300], [292, 300]); assert.ok(isOut(), 'a press on the edge is not a press on the sea');
    fire(e, 'dblclick');
    bare(1); assert.ok(!isOut());
  }
}
mark('edge ok');

// ---- the Machine | Project toggle: one stop for the Tab key, Left and Right move and choose, Home and End jump
{
  drawer(); tap(group('machine'));
  const seg = (attr: string) => rows(`[${attr}]`) as any[];
  const stops = (attr: string) => seg(attr).map((b) => b.attrs.tabindex);
  const arrow = (attr: string, from: number, k: string) => { const b = seg(attr)[from]; b.focus(); key(b, k); run(0.3); };
  const now = () => settings().side.group;
  assert.deepEqual(stops('data-group'), ['0', '-1'], 'the chosen one takes the Tab key');
  arrow('data-group', 0, 'ArrowRight'); assert.equal(now(), 'project', 'Right chooses the next'); assert.equal(doc.activeElement, seg('data-group')[1], 'and the keyboard goes with it');
  assert.deepEqual(stops('data-group'), ['-1', '0']); assert.deepEqual(seg('data-group').map((b) => b.attrs['aria-checked']), ['false', 'true']);
  arrow('data-group', 1, 'ArrowLeft'); assert.equal(now(), 'machine', 'Left chooses the one before');
  arrow('data-group', 0, 'End'); assert.equal(now(), 'project', 'End the last'); arrow('data-group', 1, 'Home'); assert.equal(now(), 'machine', 'Home the first');
  arrow('data-group', 0, 'ArrowLeft'); assert.equal(now(), 'project', 'Left from the first wraps to the last'); arrow('data-group', 1, 'ArrowRight'); assert.equal(now(), 'machine');
  const e = fire(seg('data-group')[0], 'keydown', { key: 'ArrowRight', metaKey: true }); assert.ok(!e.defaultPrevented && now() === 'machine', 'a chord is not ours');
  assert.ok(rows('[data-group]').every((b) => b.attrs['aria-label'] && b.attrs.role === 'radio'), 'named radios'); assert.equal(group('machine').parentElement!.attrs.role, 'radiogroup');
}
mark('toggle ok');

// ---- the head: the folds
{
  assert.equal(rows('.sh .k-seg').length, 0, 'the head holds only the folds');
  if (!phone) {
    press(rows('[data-fold="rail"]')[0]!); run(0.5); assert.ok(isRail()); press(rows('[data-fold="open"]')[0]!); run(0.5); assert.ok(!isRail());
    // the same button all the time, so the keyboard stays on it and a second press undoes the first; its menu has the three ways, the one it is in marked
    const b = rows('[data-k="fold"]')[0]!, ways = () => { fire(b, 'contextmenu'); return doc.querySelectorAll('[data-k^="m-fold-"]').map((x: any) => `${x.querySelector('.k-lb').textContent}${x.attrs['aria-checked'] === 'true' ? '*' : ''}`); };
    assert.equal(b.attrs['aria-pressed'], 'true'); b.focus(); press(b); run(0.5); assert.ok(isRail()); assert.ok(rows('[data-k="fold"]')[0] === b && doc.activeElement === b, 'the keyboard stays'); assert.deepEqual(ways(), ['Full', 'Icons*', 'Hidden']);
    press(doc.querySelector('[data-k="m-fold-open"]')!); run(0.5); assert.ok(!isRail()); assert.deepEqual(ways(), ['Full*', 'Icons', 'Hidden']);
    press(doc.querySelector('[data-k="m-fold-bar"]')!); run(1);
    assert.ok(side.hidden && !$('#spaces').hidden, 'into the task bar: the chip stands for it'); assert.equal(settings().side.fold, 'bar');
    press($('#spaces')); run(1);
    assert.ok(!side.hidden && $('#spaces').hidden && settings().side.fold === 'open', 'the chip brings it back');
    assert.equal(side.style.width, '264px'); 
  } else {
    drawer(); press(rows('[data-fold="bar"]')[0]!); run(0.3); assert.ok(side.hidden, 'on a phone the button shuts the drawer'); assert.equal(rows('[data-fold="rail"]').length, 0);
  }
}
mark('head ok');

// ---- New: the head's menu with its targets, and the ⌘K bar form it opens
const newBtn = () => side.querySelector('[data-k="new"]')!;
const menuKeys = () => $$('.k-menu .k-mi').map((b) => b.dataset.k);
const barOpen = () => !$('.cb').hidden, barTitle = () => $('.cb-title').textContent;
const lines = () => $$('.cb-f').map((l) => !l.hidden), pills = () => $$('.cb-f').filter((l) => !l.hidden).flatMap((l) => l.querySelectorAll('.k-sel')).map((b) => b.attrs['aria-label']);
const arg = (n: string) => $$('.cb-field').find((f) => f.attrs['data-arg'] === n)!;
const esc = () => { key($('.cb-box'), 'Escape'); run(0.2); assert.ok(!barOpen(), 'Escape closes the bar'); };
{
  const n = S().spaces.length;
  tap(heading('bakery-hq'));
  assert.ok(newBtn().classList.contains('k-btn') && newBtn().classList.contains('warn') && newBtn().textContent!.startsWith('＋ New'), 'the primary button');
  tap(newBtn());
  assert.deepEqual(menuKeys(), ['new-space'], 'a project is in scope and no space: no agent row; a browser has no folder picker, so no Project…');
  assert.ok($('.k-menu .k-mi').textContent!.endsWith('Space in bakery-hq'), 'its target is named');
  tap($('.k-menu .k-mi')); await dom.idle(); run(0.2);
  assert.ok(barOpen(), 'the row runs the action: the bar opens on its form'); assert.equal(barTitle(), 'New space');
  assert.deepEqual(lines(), [false, true, false, false], 'a made-up project asks for no name and no branch'); assert.deepEqual(pills(), ['Project: bakery-hq']);
  press($('[data-key="run"]')); await dom.idle(); run(0.3);
  assert.equal(S().spaces.length, n + 1, 'a space was made'); assert.equal(S().spaces.at(-1)!.project, 'bakery-hq', 'in the selected project'); assert.ok(!barOpen());
  assert.ok(store.deleteSpace(S().spaces.at(-1)!.id));
  // a space in scope adds the agent row
  tap(agentRow('hub-core')); assert.equal(S().scope.space, 'hub');
  tap(newBtn());
  assert.deepEqual(menuKeys(), ['new-space', 'new-agent'], 'a space in scope: Agent in it too'); assert.ok($$('.k-menu .k-mi')[1]!.textContent!.endsWith('Agent in hub'));
  tap($$('.k-menu .k-mi')[1]!); await dom.idle(); run(0.2);
  assert.equal(barTitle(), 'New agent'); assert.deepEqual(pills(), ['Space: bakery-hq / hub']);
  const m = S().threads.length;
  press($('[data-key="run"]')); await dom.idle(); run(0.3);
  assert.equal(S().threads.length, m + 1); assert.equal(S().threads.at(-1)!.space, 'hub'); assert.ok(store.deleteSession(S().threads.at(-1)!.id));
  bare(0.5); store.selectProject('bakery-hq');
}
mark('new ok');

// ---- the app's side: a real project, its worktrees as spaces, the picker, and a machine's ＋
{
  const g = globalThis as any, calls: unknown[][] = [];
  const projects: any[] = [], spaces: any[] = [{ id: 'acme-main', title: 'main', path: '/x/acme', branch: 'main', main: true }, { id: 'acme-pay-fix', title: 'pay-fix', path: '/x/acme-spaces/pay-fix', branch: 'pay-fix', main: false }];
  let dirty = true;
  g.bakery = {
    app: true,
    repos: {
      list: async () => ({ ok: true, data: projects }), onChange() {}, add: async () => { calls.push(['add']); return { ok: true, data: null }; },
      clone: async (url: string) => { calls.push(['clone', url]); return { ok: false, error: 'fatal: repository not found' }; },
      create: async (name: string) => { calls.push(['create', name]); const p = { id: name, name, path: `/x/${name}`, color: 'lblue' }; projects.push(p); return { ok: true, data: p }; },
      remove: async (id: string) => { calls.push(['remove', id]); return { ok: true }; },
    },
    git: {
      commit: async () => ({ ok: true }), push: async () => ({ ok: true }), fetch: async () => ({ ok: true }),
      worktrees: async (id: string) => ({ ok: true, data: id === 'acme' ? spaces : [] }), branches: async () => ({ ok: true, data: ['main', 'dev'] }),
      worktreeAdd: async (id: string, name: string, base: string) => { calls.push(['space', id, name, base]); spaces.push({ id: `acme-${name}`, title: name, path: `/x/acme-spaces/${name}`, branch: name, main: false }); return { ok: true, data: { id: `acme-${name}`, path: `/x/acme-spaces/${name}` } }; },
      worktreeRemove: async (id: string, space: string, force: boolean) => { calls.push(['drop', id, space, force]); if (dirty && !force) return { ok: false, error: 'has changes' }; spaces.splice(spaces.findIndex((x) => x.id === space), 1); return { ok: true, data: null }; },
    },
    agents: { runtimes: async () => ({ ok: true, data: [{ runtime: 'claude', ok: true, modes: ['ask', 'plan'] }] }), list: async () => ({ ok: true, data: [] }), start: async () => ({ ok: false }), onEvent() {} },
  };
  projects.push({ id: 'acme', name: 'acme', path: '/x/acme', color: 'lcyan' });
  const first = S().sidebar!;
  store.setRealProjects(projects); store.setSidebar({ ...first, home: { ...first.home, acme: 'acme' } }); await dom.idle(); run(0.3); drawer();
  assert.deepEqual(S().spaces.filter((x) => x.project === 'acme').map((x) => [x.id, x.title, x.path]), [['acme-main', 'main', '/x/acme'], ['acme-pay-fix', 'pay-fix', '/x/acme-spaces/pay-fix']], "git's worktrees are the project's spaces");
  const none = by('fd-n:laptop'); assert.match(none.textContent!, /No agents1$/, 'a project without agents sits in one folded row'); assert.equal(heading('acme'), undefined);
  tap(none); assert.ok(heading('acme'), 'which opens');
  // New: Project… is there now, and a real project's space form asks for a name and a branch
  tap(heading('acme'));
  tap(newBtn());
  assert.deepEqual(menuKeys(), ['new-project', 'new-space']); assert.ok($('.k-menu .k-mi').textContent!.endsWith('Project…'));
  tap($('.k-menu .k-mi'));
  const pk = () => $$('.pk')[0]!, tabs = () => $$('.pk .k-tab'), field = (k: string) => $$('.pk [data-k]').find((x) => x.dataset.k === k)!;
  assert.ok(!pk().hidden, 'Project… opens the picker'); assert.deepEqual(tabs().map((t) => t.textContent), ['Folder', 'Clone', 'New']); assert.deepEqual(tabs().map((t) => t.attrs['aria-selected']), ['true', 'false', 'false']);
  assert.ok(!field('pk-folder').hidden && field('pk-url').hidden && field('pk-name').hidden, 'Local folder: the folder button');
  assert.ok(!$$('.pk .pk-row')[0]!.hidden && !$$('.pk').some((x) => x.textContent!.includes(' on ')), 'no machine pill: there is one machine');
  press(field('pk-folder')); await dom.idle(); assert.deepEqual(calls.at(-1), ['add'], 'the folder button runs project.add (the native picker)'); assert.ok(!pk().hidden, 'a cancelled picker leaves it open');
  press(tabs()[1]!); assert.deepEqual(tabs().map((t) => t.attrs['aria-selected']), ['false', 'true', 'false']);
  assert.ok(field('pk-folder').hidden && !field('pk-url').hidden && field('pk-name').hidden, 'Clone: a URL field');
  assert.equal(field('pk-go').attrs.disabled !== undefined || (field('pk-go') as any).disabled === true, true, 'Add waits for a URL');
  (field('pk-url') as any).value = 'https://example.test/shop.git'; fire(field('pk-url'), 'input'); run(0.1);
  press(field('pk-go')); await dom.idle(); run(0.1);
  assert.deepEqual(calls.at(-1), ['clone', 'https://example.test/shop.git']); assert.equal(field('pk-err').textContent, 'fatal: repository not found'); assert.ok(!field('pk-err').hidden && !pk().hidden, 'the error stays in the picker');
  press(tabs()[2]!); assert.ok(field('pk-url').hidden && !field('pk-name').hidden, 'New: a name field'); assert.ok(field('pk-err').hidden, 'the error went with the tab');
  (field('pk-name') as any).value = 'fresh'; fire(field('pk-name'), 'input'); press(field('pk-go')); await dom.idle(); run(0.3);
  assert.deepEqual(calls.at(-1), ['create', 'fresh']); assert.ok(pk().hidden, 'added: the picker closes'); assert.equal(S().scope.project, 'fresh', 'and the new project is opened');
  assert.ok(S().projects.some((x) => x.id === 'fresh' && x.path === '/x/fresh'));
  tap(newBtn()); tap($('.k-menu .k-mi')); key(pk(), 'Escape'); assert.ok(pk().hidden, 'Escape closes it');
  tap(newBtn()); tap($('.k-menu .k-mi')); press(field('pk-cancel')); assert.ok(pk().hidden, 'Cancel closes it');
  // a real project's space: a name and a branch pill, then git worktree add
  tap(heading('acme'));
  tap(newBtn()); tap($('.k-menu [data-k="new-space"]')); assert.equal(barTitle(), 'New space'); assert.deepEqual(lines(), [false, true, true, true]); await dom.idle(); run(0.2);
  assert.deepEqual(pills(), ['Project: acme', 'From: from main'], 'the branch pill starts on the checked-out branch');
  arg('name').value = 'pay-2'; fire(arg('name'), 'input'); run(0.1);
  press($('[data-key="run"]')); await dom.idle(); run(0.3);
  assert.deepEqual(calls.at(-1), ['space', 'acme', 'pay-2', 'main']); assert.equal(S().spaces.find((x) => x.id === 'acme-pay-2')!.path, '/x/acme-spaces/pay-2');
  // an agent in a real space: the start form, in that space
  store.navigate('space', 'acme-pay-fix'); run(0.2);
  tap(newBtn()); tap($('.k-menu [data-k="new-agent"]')); await dom.idle(); run(0.2); assert.equal(barTitle(), 'Start agent'); assert.deepEqual(pills(), ['Space: acme / pay-fix', 'Runtime: claude']); esc();
  // deleting a worktree: refused while it has changes, then the same call with force
  const actions = await import('../actions.ts');
  const e1 = await actions.run('space.delete', { space: 'acme-pay-2' }); assert.deepEqual([e1.ok, e1.text], [false, 'has changes']); assert.ok(S().spaces.some((x) => x.id === 'acme-pay-2'), 'a dirty space stays');
  // from the ⌘K bar the same delete starts on keeping the changes (a lone Discard option would be picked for the person)
  fire(doc, 'keydown', { key: 'k', metaKey: true }); $('.cb-input').value = 'delete space'; fire($('.cb-input'), 'input'); key($('.cb-box'), 'Enter'); await dom.idle(); run(0.2);
  press($('.cb-form [data-k="cb-space"]')); press($('.k-menu [data-value="acme-pay-2"]')); await dom.idle(); run(0.2);
  assert.deepEqual(pills(), ['Space: acme / pay-2', 'Changes: Keep them'], 'a worktree: the Changes pill starts on keeping them'); esc();
  const e2 = await actions.run('space.delete', { space: 'acme-pay-2', force: 'yes' }); assert.equal(e2.ok, true); run(0.2);
  assert.deepEqual(calls.slice(-2), [['drop', 'acme', 'acme-pay-2', false], ['drop', 'acme', 'acme-pay-2', true]]); assert.ok(!S().spaces.some((x) => x.id === 'acme-pay-2'), 'and it goes with force');
  assert.equal((await actions.run('space.delete', { space: 'acme-main' })).ok, false, 'the repo itself is not a space to delete');
  // a machine's ＋: an agent and a space where it has a real project, a project on each; none on one that is away
  const plus = (id: string) => by(`nm-${id}`);
  assert.deepEqual(S().machines.map((m) => !!plus(m.id)), S().machines.map((m) => m.online !== false)); assert.equal(plus('mini').attrs['aria-label'], 'New on mini');
  tap(plus('mini')); assert.deepEqual(menuKeys(), ['m-project']); tap(plus('mini')); assert.equal($$('.k-menu').length, 0, 'its own button shuts it');
  tap(plus('laptop')); assert.deepEqual(menuKeys(), ['m-agent', 'm-space', 'm-project']); tap($('.k-menu [data-k="m-project"]')); assert.ok(!pk().hidden, 'Project opens the picker'); key(pk(), 'Escape'); assert.ok(pk().hidden);
  tap(by('fd-n:laptop')); assert.equal(heading('acme'), undefined, 'the row folds again');
  // the real projects go again: the demo is what the rest of this run counts
  projects.length = 0; store.setRealProjects(projects); store.setSidebar(first); run(0.3); store.selectProject('bakery-hq'); run(0.3); drawer();
  assert.ok(!S().projects.some((x) => x.path) && !S().spaces.some((x) => x.path), 'no real project or space is left');
  delete g.bakery;
}
mark('app ok');

// ---- the store changes while the sidebar is there: rows follow, the keyboard stays, text stays text
{
  drawer();
  const b = agentRow('fix-lock'), state = (id: string) => agentRow(id).querySelector('.mark')!.dataset.state; b.focus(); assert.equal(doc.activeElement, b);
  assert.ok(store.sendLine('fix-lock', 'go on')); run(0.3); drawer();
  assert.equal(state('fix-lock'), 'working', 'a mark follows its agent');
  assert.equal(doc.activeElement!.dataset.k, 'ag-fix-lock', 'the keyboard stays on the row after it was drawn again'); assert.ok(doc.activeElement!.isConnected);
  const same = agentRow('lab-scan'); store.navigate('project', 'bakery-hq'); run(0.1); drawer(); assert.equal(agentRow('lab-scan'), same, 'news that changes no row draws no row again');
  assert.ok(store.stopAgent('fix-lock')); run(0.3); drawer(); assert.equal(state('fix-lock'), 'stopped', 'a stopped agent has its own mark');
  // one that no longer works folds away under its lead
  assert.ok(store.stopAgent('hub-docs')); run(0.3); drawer(); assert.equal(agentRow('hub-docs'), undefined); assert.ok(agentRow('review-inbox'), 'who needs the owner stays by name');
  tap(by('fd-kids:hub-core')); assert.ok(agentRow('hub-docs'), 'the line under the lead opens'); assert.match(by('fd-kids:hub-core').textContent!, /1 stopped/); tap(by('fd-kids:hub-core'));
  const id = store.addAgent('shell')!; run(0.3); drawer();
  assert.ok(agentRow(id), 'a new agent has a row'); assert.equal(agentRow(id).querySelectorAll('.mark.icon').length, 1, 'one icon on a chat row'); assert.match(agentRow(id).attrs.title!, /on|Claude/);
  assert.ok(store.deleteSession(id)); run(0.3); drawer(); assert.equal(agentRow(id), undefined, 'a deleted session leaves no row');
  // what the store holds reaches the page as text
  const t = S().threads.find((x) => x.id === 'nightly-recon')!, p = S().projects.find((x) => x.id === 'nightly')!, was = t.title;
  t.title = '<img src=x onerror=1> & <b>'; p.title = '<i id="x">nightly</i>';
  const other = store.addAgent('shell')!; run(0.3); drawer();
  assert.equal(agentRow('nightly-recon').querySelector('.nm')!.textContent, t.title); assert.equal(heading('nightly').querySelector('.nm')!.textContent, p.title);
  assert.equal(side.querySelector('img'), null); assert.equal(side.querySelector('#x'), null); assert.equal(side.querySelector('b'), null);
  t.title = was; delete p.title; store.deleteSession(other); run(0.3);
  // a lead that is deleted: what it managed stands on its own
  assert.ok(store.deleteSession('hub-core')); run(0.3); drawer();
  assert.ok(agentRow('review-inbox') && agentRow('hub-docs'), 'the agents it managed stay'); assert.ok(!agentRow('review-inbox').classList.contains('below'), 'and stand on their own');
  // what went wrong with the order is said over the list
  store.setSidebar({ ...S().sidebar!, error: 'The list was not read' }); run(0.1); drawer(); const said = rows('.ag-pane .cerr')[0]!; assert.ok(!said.hidden); assert.equal(said.textContent, 'The list was not read');
  store.setSidebar({ home: S().sidebar!.home, touched: {} }); run(0.1); assert.ok(said.hidden);
  clean('after the changes');
}
mark('store ok');

// ---- the empty state: no project in the store. The cards stay, each with a ＋ that adds one (last: it empties the store)
{
  const g = globalThis as any;
  g.bakery = { app: true, repos: { list: async () => ({ ok: true, data: [] }), add: async () => ({ ok: true, data: null }), onChange() {} } };
  S().projects.length = 0; S().spaces.length = 0; S().threads.length = 0; S().approvals.length = 0;
  store.navigate('project', 'all'); run(0.3); drawer();
  assert.equal(rows('[data-project]').length + agentIds().length, 0, 'no projects: no rows'); assert.equal(rows('.fleet').length, S().machines.length);
  assert.equal(newBtn(), null, 'and no New in the head');
  tap(by('nm-laptop')); assert.deepEqual(menuKeys(), ['m-project']); tap($('.k-menu .k-mi')); assert.ok(!$$('.pk')[0]!.hidden, 'it opens the picker'); key($$('.pk')[0]!, 'Escape');
  clean('empty');
  delete g.bakery;
}
mark('empty ok');

assert.equal(dom.animating(), 0, 'every animation ended');
assert.deepEqual(dom.misses(), [], 'every id the page asked for exists');
assert.deepEqual(dom.noise, [], 'no warning or error');
mark('ok');
