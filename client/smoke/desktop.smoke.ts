// Loads the real desktop (index.html + desktop.ts) against the stand-in DOM and drives it like a person would.
// Three runs, each in its own process (the shell keeps its state in modules): a wide screen, a phone, and reduced motion.
// It finds a throw at start, a missing id, an import that does not resolve, and a message the shell takes that it should not.
// It cannot tell how anything looks.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { installDom, ROOT } from './dom.ts';
import type { Dom } from './dom.ts';

const SCENES = {
  wide: { width: 1440, height: 800 }, phone: { width: 390, height: 640 }, reduced: { width: 1440, height: 800, reduced: true },
  saved: { width: 1440, height: 800 }, garbage: { width: 1440, height: 800 },   // short runs: a start from saved state
  away: { width: 1440, height: 800 }, gone: { width: 1440, height: 800 },   // the space last in front: its machine away, or no more
} as const;
type Name = keyof typeof SCENES;

if (!process.argv[2]) {
  const self = fileURLToPath(import.meta.url);
  const runs: boolean[] = [];   // one after another: checks.sh says how many programs run at once
  for (const n of (Object.keys(SCENES) as Name[])) runs.push(await new Promise<boolean>((done) => {
    execFile(process.execPath, [self, n], { timeout: 280000, env: { ...process.env, NODE_NO_WARNINGS: '1' } }, (err, out, errOut) => { process.stdout.write(out + errOut); done(!err); });
  }));
  const ok = runs.every(Boolean);
  console.log(ok ? 'DESKTOP OK' : 'DESKTOP FAILED');
  process.exit(ok ? 0 : 1);
}

const name = process.argv[2] as Name;
const cfg = SCENES[name];
const phone = name === 'phone', reduced = name === 'reduced';
const dom: Dom = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 20261129, ...cfg });
const { $, $$, run, press, fire, key, doc, win } = dom;
const frontSpace = () => JSON.parse(dom.store.get('bakery.front.v1') ?? 'null')?.space;   // the space the panel showed last
const A = (x: number, y: number) => ({ clientX: x, clientY: y });   // a point on the desk (the task bar is under it)

// ---- the space last in front comes back at the start, with its tab and pane; its machine away, or the space gone: nothing in front, never another space
if (name === 'away' || name === 'gone') {
  const open = { x: 300, y: 40, w: 600, h: 500, state: 'open' };
  dom.store.set('bakery.layout.v1', JSON.stringify({ order: ['space'], mods: [], wins: { space: open } }));
  dom.store.set('bakery.front.v1', JSON.stringify({ space: name === 'away' ? 'edge' : 'nope' }));
  const store = await import('../store.ts');
  await import('../desktop.ts');
  dom.settle(); await dom.idle(); run(3);
  const shown = () => !doc.querySelector('.win[data-id="space"]')!.hidden;
  assert.ok(!shown(), 'nothing in front');
  if (name === 'away') {   // its machine answers in the first seconds: it comes
    store.setMachines(store.getState().machines.map((m) => (m.id === 'edge-1' ? { ...m, online: true } : m))); run(1);
    assert.ok(shown() && frontSpace() === 'edge', 'a machine that answers in time brings it');
  } else { run(10); assert.ok(!shown(), 'and none comes later'); }
  assert.deepEqual(dom.misses(), [], 'an element id the code asked for is missing');
  assert.deepEqual(dom.noise, [], 'the app warned or logged an error');
  console.log(`${name}: ok`);
  process.exit(0);
}

// ---- a start from state saved before this slice (old windows, a saved open panel, odd settings), or from none that parses.
// The stand-in DOM already fails on NaN or undefined in a style.
if (name === 'saved' || name === 'garbage') {
  const saved = name === 'saved';
  if (saved) {
    dom.store.set('bakery.layout.v1', JSON.stringify({
      order: ['threads', 'checks', 'thread', 'workshop', 'needs', 'brain'], mods: [],
      wins: { checks: { x: 30, y: 30, w: 420, h: 260, state: 'open' }, workshop: { x: 40, y: 40, w: 460, h: 320, state: 'min' }, brain: { x: 50, y: 50, w: 400, h: 280, state: 'open' }, threads: { x: 10, y: 10, w: 400, h: 300, state: 'open' }, thread: { x: 20, y: 20, w: 400, h: 300, state: 'min' }, space: { x: 300, y: 40, w: 600, h: 500, state: 'open' } },
    }));
    dom.store.set('bakery.settings.v1', JSON.stringify({ side: { fold: 'bar', w: 'x' }, tray: [1, 'clock', 'clock'], desk: 'baker', pins: ['machines', 'checks', 'brain'] }));
    // the space that was in front (not the first), on its second tab, the keyboard in its last pane
    dom.store.set('bakery.front.v1', JSON.stringify({ space: 'relay' }));
    const f = (id: string) => ({ id, kind: 'file', file: 'relay/main.ts' });
    dom.store.set('bakery.spaces.v1', JSON.stringify({ relay: { at: 1, drawer: '', panes: { p1: f('p1'), p2: f('p2'), p3: f('p3') }, tabs: [
      { id: 't1', tree: { k: 'p', id: 'p1' }, focus: 'p1', zoom: '' },
      { id: 't2', tree: { k: 's', id: 's1', dir: 'row', r: 0.5, a: { k: 'p', id: 'p2' }, b: { k: 'p', id: 'p3' } }, focus: 'p3', zoom: '' }] } }));
  } else for (const k of ['bakery.layout.v1', 'bakery.settings.v1', 'bakery.spaces.v1']) dom.store.set(k, '{not json');
  await import('../desktop.ts');
  dom.settle(); await dom.idle(); run(3);
  const st = () => JSON.parse(dom.store.get('bakery.settings.v1') ?? 'null');
  assert.equal($('#spaces').hidden, !saved, 'the Spaces chip shows only while the sidebar is folded into the bar');
  for (const id of ['threads', 'checks', 'workshop', 'brain']) assert.equal(doc.querySelector(`.win[data-id="${id}"], #shelf [data-id="${id}"]`), null, `the old window ${id} is gone, and its chip`);
  if (saved) {
    assert.deepEqual(st().tray, ['clock']); assert.ok(Number.isFinite(st().side.w));
    press($('#spaces')); run(1);
    assert.equal(st().side.fold, 'open', 'the chip brings the sidebar back');
    assert.ok(!('desk' in st()), 'an old saved desk is ignored, and gone once the settings are saved again');
    assert.ok(!doc.querySelector('.win[data-id="space"]')!.hidden, 'an old saved Baker desk hides nothing: the saved open panel is there');
    assert.equal(frontSpace(), 'relay', 'with the space that was in front, not the first');
    assert.equal(doc.querySelector('.win[data-id="space"] .pane.foc')?.attrs['data-pane'], 'p3', 'on its tab and pane');
    assert.equal(doc.documentElement.dataset.desk, undefined, 'and the page carries no desk');
  }
  assert.deepEqual(dom.misses(), [], 'an element id the code asked for is missing');
  assert.deepEqual(dom.noise, [], 'the app warned or logged an error');
  console.log(`${name}: ok`);
  process.exit(0);
}

// the page's own script and styles must exist
for (const el of $$('script[src], link[href]')) assert.ok(readFileSync(ROOT + '/' + (el.attrs.src ?? el.attrs.href)), `${el.attrs.src ?? el.attrs.href} is missing`);
assert.match(readFileSync(ROOT + '/desktop.css', 'utf8'), /#desk \{[^}]*overflow: clip/, '#desk clips, so a window over its edge cannot scroll it');

const { registry } = await import('../registry.ts');
const store = await import('../store.ts');
const settings = () => JSON.parse(dom.store.get('bakery.settings.v1') ?? 'null');
const layout = () => JSON.parse(dom.store.get('bakery.layout.v1') ?? 'null');
const S = () => store.getState();
const mark = (s: string) => console.log(`${name}: ${s}`);

// the app's window list, as the preload gives it: the project windows open now, told again when one opens or closes
const appOpen: string[] = [], appHear: ((ids: string[]) => void)[] = [], appAsked: string[] = [], appClosed: string[] = [];
(globalThis as any).bakery = { app: true, openProject: (id: string) => appAsked.push(id), projects: async () => [...appOpen], onProjects: (cb: (ids: string[]) => void) => appHear.push(cb), closeProject: (id: string) => appClosed.push(id) };
const appTell = () => { for (const f of appHear) f([...appOpen]); run(0.1); };

const { view } = await import('../desktop.ts');
// Whatever swims, sails or crawls where a press is about to land is set aside first: what a press on the bare sea does never depends on the dice.
const sea = (x: number, y: number) => { for (const c of view.creatures()) for (let i = 0; i < 9 && Math.abs((c.S.space === 'glass' ? c.x : c.x - view.camera()) - x) < 90 && Math.abs((c.S.space === 'top' ? view.world.top : c.y) - y) < 90; i++) c.x += c.x > 200 ? -190 : 190; };
dom.settle(); await dom.idle(); run(3);

// ---- start: every window and tile of the registry is where its start state says
const winOf = (id: string) => doc.querySelector(`.win[data-id="${id}"]`);
for (const r of registry) {
  const w = winOf(r.id);
  if (r.start === 'closed') assert.equal(w, null, `${r.id} starts closed`);
  else { assert.ok(w, `${r.id} is mounted`); assert.equal(w.hidden, r.start === 'min', `${r.id} start state`); }
}
assert.equal(doc.documentElement.dataset.win, 'glass', 'glass is the default');
assert.ok(S().mods.every((m) => !m.on), 'the built-in mods start off');
assert.equal(settings().win, 'glass');
const frameOf = (id: string) => winOf(id)!.querySelector('iframe')!;
const pages = () => registry.filter((q) => q.src && winOf(q.id));
for (const r of pages()) {
  const f = frameOf(r.id), cw = f.contentWindow;
  assert.ok(cw.sent.some((s: any) => s.msg.t === 'state'), `${r.id} got the state at load`);
  assert.equal(cw.document.documentElement.dataset.win, 'glass', `${r.id} is painted glass`);
  assert.ok(cw.sent.every((s: any) => s.origin === dom.origin), `${r.id} is only ever told with the origin`);
}
assert.ok($('#sea0').width > 0 && $('#sea0').height > 0, 'the sea has a size');
assert.ok($('#sea0').ctx.stat.draws > 300, `the bed and the sky were drawn: ${$('#sea0').ctx.stat.draws}`);
const sonar = () => winOf('sonar')!.querySelector('canvas')!;
const dots = () => { run(0.2); return sonar().ctx.stat.draws; };   // the sonar never clears: what it has drawn since its last full repaint
assert.ok(dots() > 90, `the sea is thin: ${dots()} marks on the sonar`);
assert.equal($('#sea1').classList.contains('hold'), false);
const chip0 = (id: string) => $(`#shelf [data-id="${id}"]`).attrs['data-state'];
const guards = () => $$('.win.guard').map((w) => w.attrs['data-id']).sort();
assert.deepEqual(guards(), ['needs'], 'the windows that show a decision button are guarded');
for (const id of ['sea1', 'sea2', 'mods']) assert.match($('#' + id).style.clipPath, /Z M/, `${id} is cut around them`);
// the task bar is the only bar; the sidebar floats over the left of the desk and the windows keep clear of it
assert.equal(doc.querySelector('header'), null, 'no top bar');
assert.ok($('#bar').contains($('#launch')) && $('#bar').contains($('#shelf')) && $('#bar').contains($('#tray')), 'home, chips and tray are in the task bar');
assert.ok(!$('#needs').hidden && $('#needs-n').textContent === String(S().approvals.length), 'Needs You shows its count');
const side = $('#side'), lft = () => settings().side.w + 16;
assert.equal(side.hidden, phone, 'the sidebar is out on a wide screen, folded on a phone');
assert.equal($('#spaces').hidden, !phone, 'the Spaces chip stands for it when it is folded');
if (!phone) for (const w of $$('.win:not([hidden])')) assert.ok(parseFloat(w.style.left) >= lft(), `${w.attrs['data-id']} starts clear of the sidebar`);
const agentRow = (id: string) => side.querySelectorAll('[data-thread]').find((b) => b.dataset.thread === id)!;
for (const p of S().projects) assert.ok(side.querySelectorAll('[data-project]').some((b) => b.dataset.project === p.id), `a row for the project ${p.id}`);
for (const t of S().threads) assert.ok(agentRow(t.id), `a row for the agent ${t.id}`);
assert.ok(side.querySelector('.mark')!.ctx.stat.draws > 0, 'the marks are drawn');
assert.ok(side.querySelectorAll('.mark').every((m) => /working|needs you|done|idle/.test(m.attrs['aria-label']!)), 'every mark names its state');
// the bar at start: the four pinned windows in their order, then the other windows that are up; a tile, Needs You and the panel never take a chip
{
  const ids = $$('#shelf .chip').map((c) => c.attrs['data-id']);
  assert.deepEqual(settings().pins, ['machines', 'map', 'terminal', 'baker']);
  assert.deepEqual(ids.slice(0, 4), settings().pins, 'the pinned chips come first, in their saved order');
  assert.deepEqual([chip0('machines'), chip0('map'), chip0('terminal'), chip0('baker')], ['open', 'min', 'min', 'min']);
  assert.deepEqual(ids.slice(4), ['mods', 'notepad'], 'then the others that are up');
  for (const id of ['needs', 'sonar', 'bomb', 'scenes', 'urchins', 'status', 'crawler', 'space']) assert.ok(!ids.includes(id), `${id} never takes a chip`);
}
// a window still at its default frame keeps its gap to the real right edge, also when the desk grows (full screen comes after the load)
if (!phone) {
  const gap = () => $('#desk').clientWidth - parseFloat(winOf('machines')!.style.left);
  assert.equal(gap(), 1440 - 1106);
  dom.resize(cfg.width + 288, cfg.height); run(0.5); assert.equal(gap(), 1440 - 1106, 'it follows the edge');
  dom.resize(cfg.width, cfg.height); run(0.5);
}
mark('start ok');

// ---- the launcher, the shelf, and every window: open, minimize, restore, close
const items = () => $$('#menu [role^="menuitem"]');
const menuOpen = () => !$('#menu').hidden;
press($('#launch')); assert.ok(menuOpen());
const heads = $$('#menu .menu-head').map((h) => h.textContent);
assert.deepEqual(heads, ['Windows', 'Tiles', 'Creatures', 'Sky']);
assert.deepEqual(['glass', 'rate', 'sound', 'calm'].filter((k) => $$(`#menu [data-key="${k}"]`).length), [], 'glass, 30 fps, sound and calm live only in the control center');
key($('#bar'), 'ArrowDown'); const f1 = doc.activeElement; key($('#bar'), 'ArrowUp'); key($('#bar'), 'ArrowDown');
assert.ok(items().includes(doc.activeElement) && f1 !== undefined);
key($('#bar'), 'Escape'); assert.ok(!menuOpen()); assert.equal(doc.activeElement, $('#launch'));
{ // ＋ New project is there only when the app has a registry of real projects (window.bakery.repos)
  const newItem = () => $$('#menu [data-key="new-project"]');
  assert.equal(newItem().length, 0, 'no registry, no ＋ New project');
  const g = globalThis as any, asked: number[] = [];
  g.bakery.repos = { list: async () => ({ ok: true, data: [] }), add: async () => { asked.push(1); return { ok: false, error: 'not in a git work tree' }; }, onChange: () => {} };
  press($('#launch')); assert.ok(menuOpen());
  assert.equal(newItem().length, 1); assert.equal(newItem()[0]!.textContent, '＋ New project'); assert.equal(items()[0], newItem()[0], 'first in the menu');
  assert.deepEqual($$('#menu .menu-head').map((x) => x.textContent), ['Windows', 'Tiles', 'Creatures', 'Sky'], 'no new heading');
  press(newItem()[0]!); await dom.idle(); run(0.2);
  assert.deepEqual(asked, [1], 'it asks the app to add one'); assert.ok(menuOpen(), 'a refusal keeps the menu open');
  assert.match($('#menu .menu-note').textContent, /not in a git work tree/, 'and says why');
  key($('#bar'), 'Escape'); assert.ok(!menuOpen());
  delete g.bakery.repos;
  press($('#launch')); assert.equal(newItem().length, 0, 'gone with the registry'); key($('#bar'), 'Escape');
}
const chip =(id: string) => $(`#shelf [data-id="${id}"]`);
const open = (id: string) => { if (!menuOpen()) press($('#launch')); press($(`#menu [data-key="${id}"]`)); assert.ok(!menuOpen(), 'the menu closes'); run(0.4); const w = winOf(id); assert.ok(w && !w.hidden, `${id} is open`); };
for (const r of registry.filter((q) => q.id !== 'space')) {   // the space panel has no launcher entry: the sidebar opens it
  open(r.id);
  assert.equal(layout().wins[r.id].state, 'open');
  const barred = r.kind !== 'tile' && r.id !== 'needs';       // a tile and Needs You (it has its red button) take no chip
  if (barred) {
    assert.equal(chip(r.id).attrs['aria-pressed'], 'true', `${r.id} is in front`);
    press(chip(r.id)); run(0.4);                        // the front window's chip minimizes it
    assert.equal(layout().wins[r.id].state, 'min'); assert.ok(winOf(r.id)!.hidden, `${r.id} is minimized`); assert.equal(chip0(r.id), 'min');
    press(chip(r.id)); run(0.4);                        // and a minimized one's chip restores it
    assert.equal(layout().wins[r.id].state, 'open'); assert.ok(!winOf(r.id)!.hidden); assert.equal(chip0(r.id), 'open');
  } else assert.equal(doc.querySelector(`#shelf [data-id="${r.id}"]`), null, `${r.id} takes no chip`);
  if (r.id === 'baker') { press($('.win[data-id="baker"] .bkp-more')); press($('.bkp-menu [data-key="close"]')); }   // the widget has no title bar: its ⋯ menu closes it
  else press($(`.win[data-id="${r.id}"] button[aria-label="Close ${r.title}"]`));
  run(0.4);
  assert.equal(winOf(r.id), null, `${r.id} closed`); assert.equal(layout().wins[r.id].state, 'closed');
  const kept = doc.querySelector(`#shelf [data-id="${r.id}"]`);   // a pinned window keeps its chip, drawn as an outline; any other chip goes
  if (settings().pins.includes(r.id)) assert.equal(kept?.attrs['data-state'], 'closed', `${r.id} keeps its chip`); else assert.equal(kept, null);
  assert.equal(doc.activeElement, $('#launch'), 'focus goes to the launcher after a close');
  open(r.id);
}
press($('.win[data-id="agents"] button[aria-label="Close Agents"]')); run(0.4);   // it starts closed, and while it is open it is guarded as Needs You is
assert.equal(dom.animating(), 0, 'every animation ended');
assert.ok(!$$('#menu [data-key="space"]').length && !$$('#shelf [data-id="space"]').length, 'the space panel is not in the launcher or the shelf');
assert.deepEqual(guards(), ['needs']);
for (const id of ['mods', 'sea1', 'sea2']) assert.ok(!$('#' + id).classList.contains('hold'), `${id} is not held`);
mark('windows and tiles ok');

// ---- the bar: closed pins, project chips, the menu of a chip, drag to reorder
{
  const ids = () => $$('#shelf .chip').map((c) => c.attrs['data-id']);
  const pins = () => settings().pins as string[];
  const menu = () => $('#bar .ctx');
  const menuItems = () => $$('#bar .ctx [role^="menuitem"]');
  const rightClick = (id: string) => { fire(chip(id), 'contextmenu'); assert.ok(!menu().hidden, `the menu of ${id} opens`); };
  const cx = (id: string) => 260 + ids().indexOf(id) * 110;   // the stand-in lays the chips 110 px apart, 100 wide
  const closeWin = (id: string, title: string) => { press($(`.win[data-id="${id}"] button[aria-label="Close ${title}"]`)); run(0.4); };
  const drag = (id: string, to: number, p: Record<string, unknown> = {}) => {
    const c = chip(id), x0 = cx(id);
    fire(c, 'pointerdown', { buttons: 1, button: 0, clientX: x0 }); fire(c, 'pointermove', { buttons: 1, clientX: x0 + (to < x0 ? -2 : 2) });
    assert.ok(!c.classList.contains('lift'), 'a move of 4 px or less is no drag');
    fire(c, 'pointermove', { buttons: 1, clientX: to });
    assert.ok(c.classList.contains('lift'), 'the chip is lifted'); assert.equal(c.style.transform, `translateX(${to - x0}px)`, 'and follows the pointer');
    if (p.escape) fire(doc, 'keydown', { key: 'Escape' });
    fire(c, 'pointerup', { clientX: to }); fire(c, 'click', { detail: 1, clientX: to }); run(0.1);
    assert.ok(!$$('#shelf .lift').length && !$$('#shelf .chip').some((e) => e.style.transform), 'the lift ends with the drag');
  };
  assert.ok(menu().hidden);

  // a pinned window that is closed keeps its chip as an outline; its chip opens it again
  closeWin('terminal', 'Terminal');
  assert.equal(chip0('terminal'), 'closed'); assert.deepEqual(ids().slice(0, 4), pins(), 'in its place');
  assert.equal(chip('terminal').attrs['aria-pressed'], 'false');
  press(chip('terminal')); run(0.4);
  assert.ok(winOf('terminal') && !winOf('terminal')!.hidden, 'a closed pin opens its window'); assert.equal(chip0('terminal'), 'open');

  // the menu: Keep in bar is a checkbox, ticked while pinned; Close only while it is open
  rightClick('terminal');
  assert.deepEqual(menuItems().map((i) => i.attrs.role), ['menuitemcheckbox', 'menuitem']); assert.equal(menuItems()[0]!.attrs['aria-checked'], 'true');
  assert.deepEqual(menuItems().map((i) => i.textContent.replace(/on$/, '')), ['Keep in bar', 'Close']);
  assert.ok(menu().contains(doc.activeElement), 'the keyboard is in the menu'); assert.equal(doc.activeElement, menuItems()[0]);
  key(doc.activeElement, 'Escape'); assert.ok(menu().hidden, 'Escape closes it'); assert.equal(doc.activeElement, chip('terminal'), 'and the keyboard returns to the chip');
  rightClick('terminal'); fire($('#desk'), 'pointerdown', { ...A(700, 300), buttons: 1 }); fire($('#desk'), 'pointerup', A(700, 300)); assert.ok(menu().hidden, 'a press elsewhere closes it');
  rightClick('terminal'); press($('#launch')); assert.ok(menu().hidden && menuOpen(), 'the home menu takes its place'); press($('#launch')); assert.ok(!menuOpen());
  // Close, from the menu
  rightClick('terminal'); press(menuItems()[1]!); run(0.4);
  assert.ok(menu().hidden); assert.equal(winOf('terminal'), null, 'Close closes the window'); assert.equal(chip0('terminal'), 'closed');
  // and unpinning a closed pin takes its chip away
  rightClick('terminal'); assert.equal(menuItems().length, 1, 'a closed one has no Close'); press(menuItems()[0]!);
  assert.ok(menu().hidden); assert.ok(!pins().includes('terminal')); assert.equal(doc.querySelector('#shelf [data-id="terminal"]'), null, 'the chip is gone');
  assert.deepEqual(ids().slice(0, 3), ['machines', 'map', 'baker']);
  // pinning an open one: it joins the pinned chips, at the end
  rightClick('mods'); assert.equal(menuItems()[0]!.attrs['aria-checked'], 'false'); press(menuItems()[0]!);
  assert.deepEqual(pins(), ['machines', 'map', 'baker', 'mods']); assert.deepEqual(ids().slice(0, 4), pins()); assert.equal(chip('mods').attrs['data-pin'], '1');
  // Close on a window that is not pinned: its chip goes with it
  open('toolkit'); rightClick('toolkit'); press(menuItems()[1]!); run(0.4);
  assert.equal(winOf('toolkit'), null); assert.equal(doc.querySelector('#shelf [data-id="toolkit"]'), null);

  // the keyboard: Shift+F10 or the menu key, the arrows, Enter
  chip('baker').focus(); key(chip('baker'), 'F10'); assert.ok(menu().hidden, 'F10 alone does nothing');
  key(chip('baker'), 'F10', { shiftKey: true }); assert.ok(!menu().hidden, 'Shift+F10 opens it');
  key(doc.activeElement, 'ArrowDown'); assert.equal(doc.activeElement, menuItems()[1]); key(doc.activeElement, 'ArrowDown'); assert.equal(doc.activeElement, menuItems()[0], 'the arrows wrap');
  key(doc.activeElement, 'ArrowUp'); assert.equal(doc.activeElement, menuItems()[1]);
  key(doc.activeElement, 'Escape'); assert.equal(doc.activeElement, chip('baker'));
  key(chip('mods'), 'ContextMenu'); assert.ok(!menu().hidden, 'the menu key opens it');
  key(doc.activeElement, 'Enter'); assert.ok(menu().hidden); assert.ok(!pins().includes('mods'), 'Enter on Keep in bar unpins'); assert.ok(winOf('mods'), 'the window stays up'); assert.equal(chip0('mods'), 'open');
  assert.deepEqual(pins(), ['machines', 'map', 'baker']);

  // Alt+Left and Alt+Right move a pinned chip; the ends stay
  chip('map').focus(); key(chip('map'), 'ArrowLeft', { altKey: true });
  assert.deepEqual(pins(), ['map', 'machines', 'baker']); assert.deepEqual(ids().slice(0, 3), pins()); assert.equal(doc.activeElement, chip('map'), 'the keyboard stays on the chip');
  key(chip('map'), 'ArrowLeft', { altKey: true }); assert.deepEqual(pins(), ['map', 'machines', 'baker'], 'the first cannot go left');
  key(chip('map'), 'ArrowRight', { altKey: true }); key(chip('map'), 'ArrowRight', { altKey: true }); assert.deepEqual(pins(), ['machines', 'baker', 'map']);
  key(chip('map'), 'ArrowRight', { altKey: true }); assert.deepEqual(pins(), ['machines', 'baker', 'map'], 'the last cannot go right');
  key(chip('map'), 'ArrowLeft'); assert.deepEqual(pins(), ['machines', 'baker', 'map'], 'Alt is needed');
  key(chip('mods'), 'ArrowLeft', { altKey: true }); assert.deepEqual(pins(), ['machines', 'baker', 'map'], 'a chip that is not pinned does not move this way');

  // drag: a pinned chip between two others; the click that ends the drag does nothing else
  const before = layout().wins.map.state;
  drag('map', cx('machines') + 40);     // right of the middle of Machines, left of the middle of Baker
  assert.deepEqual(pins(), ['machines', 'map', 'baker'], 'the drag is saved'); assert.deepEqual(ids().slice(0, 3), pins());
  assert.equal(layout().wins.map.state, before, 'and the click after it did nothing');
  drag('machines', 5000); assert.deepEqual(pins(), ['map', 'baker', 'machines'], 'past the last: the end');
  drag('machines', -50); assert.deepEqual(pins(), ['machines', 'map', 'baker'], 'before the first: the start');
  press(chip('baker')); run(0.3); press(chip('baker')); run(0.3);   // a plain press still works after a drag (and leaves it as it was)
  // Escape cancels, and a drag of an unpinned chip outside the pinned ones pins nothing
  drag('baker', cx('machines'), { escape: true }); assert.deepEqual(pins(), ['machines', 'map', 'baker'], 'Escape cancels the drag');
  drag('notepad', 5000); assert.deepEqual(pins(), ['machines', 'map', 'baker'], 'dropped beyond the pinned chips: not pinned');
  // an unpinned chip dropped among the pinned ones is pinned there
  drag('notepad', cx('map') + 10); assert.deepEqual(pins(), ['machines', 'map', 'notepad', 'baker'], 'dropped among the pinned chips: pinned there');
  assert.equal(chip('notepad').attrs['data-pin'], '1');
  assert.deepEqual(ids().slice(0, 4), pins());

  // project chips: the project windows open now, pinned ones first, the colour of the project, a click opens it
  assert.equal($$('#shelf [data-project]').length, 0, 'no project window open, none pinned');
  appOpen.push('shop-site', 'nightly'); appTell();
  const proj = () => $$('#shelf [data-project]').map((c) => c.attrs['data-project']);
  assert.deepEqual(proj(), ['nightly', 'shop-site'], 'by name'); assert.equal(ids().indexOf('p:nightly'), pins().length, 'after the pinned chips');
  assert.deepEqual([chip('p:nightly').attrs['data-state'], chip('p:shop-site').attrs['data-state']], ['open', 'open']);
  assert.ok(chip('p:nightly').classList.contains('bg-lmagenta') && chip('p:shop-site').classList.contains('bg-lgreen'), 'in the colour of the project');
  assert.equal(chip('p:nightly').textContent, 'nightly'); assert.ok(chip('p:nightly').querySelector('svg'), 'with a play triangle');
  assert.ok(ids().indexOf('p:shop-site') < ids().indexOf('mods'), 'the other windows follow the projects');
  press(chip('p:nightly')); assert.deepEqual(appAsked, ['nightly']);
  rightClick('p:shop-site'); assert.deepEqual(menuItems().map((i) => i.attrs.role), ['menuitemcheckbox', 'menuitem']); assert.equal(menuItems()[0]!.attrs['aria-checked'], 'false');
  press(menuItems()[0]!); assert.deepEqual(settings().pinProjects, ['shop-site']); assert.deepEqual(proj(), ['shop-site', 'nightly'], 'a pinned project comes first');
  rightClick('p:nightly'); press(menuItems()[1]!); assert.deepEqual(appClosed, ['nightly'], 'Close asks the app to close that project window');
  appOpen.splice(appOpen.indexOf('nightly'), 1); appTell();
  assert.deepEqual(proj(), ['shop-site'], 'an unpinned project goes when its window does');
  appOpen.length = 0; appTell();
  assert.deepEqual(proj(), ['shop-site'], 'a pinned one stays'); assert.equal(chip('p:shop-site').attrs['data-state'], 'closed');
  press(chip('p:shop-site')); assert.deepEqual(appAsked, ['nightly', 'shop-site'], 'a closed pin opens its window');
  rightClick('p:shop-site'); assert.equal(menuItems().length, 1); press(menuItems()[0]!);
  assert.deepEqual(settings().pinProjects, []); assert.deepEqual(proj(), [], 'unpinned: gone');
  assert.ok(!doc.querySelector('#shelf [data-id="p:nightly"]') && !doc.querySelector('#shelf [data-id="p:shop-site"]'));

  // the windows this section closed come back; the desk is as the next sections expect
  open('terminal');
  assert.ok(menu().hidden); assert.equal(dom.animating(), 0);
}
mark('bar ok');

// ---- the sidebar and the space panel: open, the guard, the slurp, Escape, another space, the fold, the Baker desk
const desk = $('#desk');
const panelWin = () => winOf('space');
const isOut = () => !!panelWin() && !panelWin()!.hidden && layout().wins.space.state === 'open';
const drawerOpen = () => { if (phone && side.hidden) { press($('#spaces')); assert.ok(!side.hidden, 'the chip opens the drawer'); } };
const toSpace = (id: string) => dom.message({ t: 'nav', kind: 'space', id }, frameOf('needs').contentWindow);   // the list has no row for a space: a page asks for it
const showSpace = (id: string) => { drawerOpen(); toSpace(id); run(1); };
const row = (el: () => any) => { drawerOpen(); press(el()); run(1); };
const bare = () => { (desk as any).captured = null; sea(cfg.width - 40, cfg.height - 60); fire(desk, 'pointerdown', { ...A(cfg.width - 40, cfg.height - 60), buttons: 1 }); fire(desk, 'pointerup', A(cfg.width - 40, cfg.height - 60)); run(1); };
{
  const hubAgents = S().threads.filter((t) => t.space === 'hub');
  showSpace('hub');
  assert.ok(isOut(), 'a space opens in the panel');
  assert.equal(frontSpace(), 'hub');
  if (phone) assert.ok(side.hidden, 'a space that comes out closes the drawer');
  else {
    const f = layout().wins.space;
    assert.ok(f.x >= lft() && f.w <= 900 && f.w < cfg.width - lft() && f.h < cfg.height, `the panel opens beside the sidebar, not full screen: ${JSON.stringify(f)}`);
  }
  assert.equal(panelWin()!.querySelectorAll('[data-tab]').length, hubAgents.length, 'one tab for each agent of the space');
  assert.equal(panelWin()!.querySelector('[data-away]')?.tagName, 'BUTTON');
  // the agent that needs you: its tab comes forward, its card shows, and the panel is guarded
  const asks = S().approvals.find((a) => S().threads.find((t) => t.id === a.thread)?.space === 'hub')!;
  row(() => agentRow(asks.thread));
  assert.ok(isOut());
  assert.equal(panelWin()!.querySelector('.apane')!.attrs['data-thread'], asks.thread, 'an agent row brings its own tab forward');
  assert.ok(panelWin()!.querySelector('.apane [data-decide="allow"]') && panelWin()!.querySelector('.apane [data-decide="deny"]'), 'the decision is in the agent pane');
  assert.ok(guards().includes('space') && panelWin()!.classList.contains('guard'), 'the panel is a guarded surface while it shows a decision');
  for (const id of ['sea1', 'sea2', 'mods']) assert.match($('#' + id).style.clipPath, /Z M/);
  // the slurp: with the panel out, a press on the bare sea only puts it away
  const crawled = !!winOf('crawler');
  bare();
  assert.ok(!isOut() && panelWin()!.hidden, 'a press on the bare sea puts the panel away');
  assert.equal(layout().wins.space.state, 'min');
  assert.equal((desk as any).captured, null, 'and that press does nothing else: no pan');
  assert.equal(!!winOf('crawler'), crawled, 'no creature was chosen');
  if (!phone) { (desk as any).captured = null; sea(cfg.width - 40, cfg.height - 60); fire(desk, 'pointerdown', { ...A(cfg.width - 40, cfg.height - 60), buttons: 1 }); assert.notEqual((desk as any).captured, null, 'the next press is the sea\'s again'); fire(desk, 'pointerup', A(cfg.width - 40, cfg.height - 60)); }
  // it comes back with what was typed
  showSpace('hub');
  assert.ok(isOut());
  const ta = () => panelWin()!.querySelector('.apane textarea')!;
  ta().value = 'a draft'; fire(ta(), 'input');
  press(panelWin()!.querySelector('[data-away]')!); run(1);
  assert.ok(!isOut(), 'the _ button puts it away');
  showSpace('hub');
  assert.equal(ta().value, 'a draft', 'the draft survives putting the panel away');
  // Escape inside the panel puts it away, and on a phone the keyboard goes to the chip
  ta().focus(); key(ta(), 'Escape'); run(1);
  assert.ok(!isOut(), 'Escape puts it away');
  if (phone) assert.equal(doc.activeElement, $('#spaces'), 'the keyboard goes to the chip');
  // opening another space with the panel out swaps what it holds in the same frame: no flight, no putting away
  showSpace('hub');
  const win0 = panelWin(), frame0 = JSON.stringify(layout().wins.space), anims0 = dom.animating();
  drawerOpen(); toSpace('invite');
  assert.equal(dom.animating(), anims0, 'a swap starts no flight');
  assert.ok(panelWin() === win0 && isOut() && !win0!.hidden, 'the same panel stays out');
  assert.equal(JSON.stringify(layout().wins.space), frame0, 'in the same frame');
  assert.equal(win0!.querySelector('.apane')!.attrs['data-thread'], S().threads.find((t) => t.space === 'invite')!.id, 'and it shows the new space at once');
  assert.equal(frontSpace(), 'invite');
  run(1);
  assert.ok(isOut());
  assert.equal(panelWin()!.querySelector('.apane')!.attrs['data-thread'], S().threads.find((t) => t.space === 'invite')!.id, 'the panel holds the other space');
  // no Bakery | Baker toggle: the head holds only the folds
  assert.equal(side.querySelectorAll('[data-desk]').length, 0, 'no desk toggle in the sidebar'); assert.ok(!('desk' in settings()));
  // the fold: to the rail and back, and into the task bar and back out of the Spaces chip
  if (!phone) {
    const hide = () => { fire(side.querySelector('[data-k="fold"]')!, 'contextmenu'); press(doc.querySelector('[data-k="m-fold-bar"]')!); };   // the menu of the one button
    press(side.querySelector('[data-fold="rail"]')!); run(0.5);
    assert.equal(settings().side.fold, 'rail'); assert.ok(side.classList.contains('rail'));
    assert.ok(parseFloat(panelWin()!.style.left) >= 56 + 16);
    press(side.querySelector('[data-fold="open"]')!); run(0.5);
    assert.equal(settings().side.fold, 'open'); assert.ok(!side.classList.contains('rail'));
    assert.equal(side.querySelectorAll('[data-fold]').length, 1, 'one button'); hide(); run(1);
    assert.equal(settings().side.fold, 'bar'); assert.ok(side.hidden, 'the sidebar folds into the task bar'); assert.ok(!$('#spaces').hidden, 'and the Spaces chip stands for it');
    bare();
    assert.ok(!isOut(), 'with the sidebar folded, the panel goes into the chip');
    press($('#spaces')); run(1);
    assert.equal(settings().side.fold, 'open'); assert.ok(!side.hidden && $('#spaces').hidden, 'the chip brings the sidebar back');
  } else {
    drawerOpen(); press(side.querySelector('[data-fold="bar"]')!); assert.ok(side.hidden, 'on a phone the fold button closes the drawer');
    drawerOpen(); key(side, 'Escape'); assert.ok(side.hidden, 'so does Escape'); assert.equal(doc.activeElement, $('#spaces'));
    drawerOpen(); bare(); assert.ok(side.hidden, 'and a press on the sea');
    bare();
  }
  assert.ok(!isOut());
  assert.equal(dom.animating(), 0);
}
mark('sidebar and panel ok');

// ---- messages from window pages, as the shell must take them
const from = (id: string, msg: unknown, source: unknown = frameOf(id).contentWindow, origin = dom.origin) => dom.message(msg, source, origin);
const told = (id: string) => frameOf(id).contentWindow.sent.map((s: any) => s.msg);
const lastTold = (id: string, t: string) => told(id).filter((m: any) => m.t === t).at(-1);
const snap = () => JSON.stringify([S().current, S().scope, S().machine, S().approvals.map((a) => a.id), S().threads.map((t) => t.status)]);
for (const id of ['needs', 'machines', 'map', 'notepad', 'terminal', 'mods']) {
  const n = told(id).length;
  from(id, { t: 'hello' });
  assert.equal(told(id).length, n + 1, `${id}: hello is answered`);
  assert.equal(lastTold(id, 'state').state.current, S().current);
}
// links
store.stopSim();   // the demo feed rests while the messages are checked
from('needs', { t: 'nav', kind: 'thread', id: 'hub-core' }); run(1); assert.equal(S().current, 'hub-core');
assert.equal(lastTold('needs', 'state').state.current, 'hub-core', 'the pages heard of it');
assert.ok(isOut() && panelWin()!.querySelector('.apane')!.attrs['data-thread'] === 'hub-core', 'a thread link opens its space with its tab in front');
from('machines', { t: 'nav', kind: 'project', id: 'shop-site' }); assert.equal(S().scope.project, 'shop-site'); run(2);
assert.ok(isOut(), 'a project link changes the scope and leaves the panel be');
from('machines', { t: 'nav', kind: 'space', id: 'hub' }); run(1); assert.deepEqual([S().scope.project, S().scope.space], ['bakery-hq', 'hub']); assert.ok(isOut());
{ const was = snap(); from('machines', { t: 'nav', kind: 'status', id: 'working' }); assert.equal(snap(), was, 'a page from before that still asks for a state gets nothing'); }
from('machines', { t: 'nav', kind: 'project', id: 'all' }); assert.equal(S().scope.project, 'all');
from('needs', { t: 'nav', kind: 'machine', id: 'mini' }); assert.equal(S().machine, 'mini'); assert.ok(!winOf('map')!.hidden, 'a machine link shows the Estate'); run(2);
from('map', { t: 'nav', kind: 'machine', id: '' }); assert.equal(S().machine, '');
from('machines', { t: 'nav', kind: 'window', id: 'notepad' }); assert.ok(!winOf('notepad')!.hidden);
for (const id of ['ghost', 'checks']) from('machines', { t: 'nav', kind: 'window', id }); // a window that is not there: nothing happens
from('needs', { t: 'nav', kind: 'project', id: 'bakery-hq' });
const links = snap();
for (const bad of [{ kind: 'bogus', id: 'x' }, { kind: 'thread', id: 'nope' }, { kind: 5, id: 'x' }, { kind: 'thread', id: {} }, { kind: 'machine' }, { kind: 'space', id: '__proto__' }, {}]) from('machines', { t: 'nav', ...bad });
assert.equal(snap(), links, 'a bad link changes nothing');
// who may say what
from('notepad', { t: 'approve', id: 'a1', decision: 'allow' }); from('notepad', { t: 'nav', kind: 'project', id: 'all' }); from('mods', { t: 'nav', kind: 'project', id: 'all' });
from('machines', { t: 'baker', text: 'calm' }); from('machines', { t: 'wm', line: 'run notepad' }); from('needs', { t: 'wm', line: 'close needs' }); from('machines', { t: 'mod.set', id: 'spider', on: true });
assert.equal(snap(), links, 'a page cannot send what it was not given'); assert.ok(winOf('needs') && !told('machines').some((m: any) => m.t === 'baker.out' || m.t === 'wm.out'));
for (const [data, src, org] of [[{ t: 'approve', id: 'a1', decision: 'allow' }, frameOf('needs').contentWindow, 'http://elsewhere.test'], [{ t: 'approve', id: 'a1', decision: 'allow' }, {}, dom.origin], [{ t: 'approve', id: 'a1', decision: 'allow' }, null, dom.origin],
  ['approve', frameOf('needs').contentWindow, dom.origin], [null, frameOf('needs').contentWindow, dom.origin], [{ id: 'a1' }, frameOf('needs').contentWindow, dom.origin], [{ t: 7 }, frameOf('needs').contentWindow, dom.origin]] as [unknown, unknown, string][]) dom.message(data, src, org);
assert.equal(snap(), links, 'a forged or malformed message changes nothing');
// the sea's words, now one action of the list (the demo Baker window is retired): the same words, the same sea, and every call is logged
const actionsMod = await import('../actions.ts');
const ask = async (text: string) => { const e = await actionsMod.run('sea.say', { words: text }); assert.equal(typeof e.text, 'string', `reply to "${text.slice(0, 20)}"`); return [e.text]; };
const made = settings().made.length;
assert.match((await ask('background: atlantis')).join(' '), /atlantis/i); assert.equal(settings().made.length, made + 1); assert.ok(settings().scene !== 'reef'); run(1);
await ask('change my background to the titanic underwater'); await ask('background: atlantis'); assert.equal(settings().made.length, made + 2, 'the same words make one scene');
assert.match((await ask('creature: glow worm')).join(' '), /glow worm/); await ask('spawn 12 fish'); await ask('spawn 3 turtles'); await ask('add 2 glow worm'); await ask('spawn 400 fish'); run(1);
assert.equal((await actionsMod.run('sea.say', { words: '   ' })).ok, false, 'no words, no scene');
assert.match((await ask('open urchins')).join(' '), /Urchins/); assert.ok(winOf('urchins') && !winOf('urchins')!.hidden, 'the sea opens a tile');
await ask('open status'); await ask('open nothing here'); await ask('<b>x</b> "quotes" & more'); await ask('x'.repeat(500)); await ask('open ' + 'y'.repeat(100));
await ask('calm'); assert.equal(settings().calm, true); run(1);
assert.equal(actionsMod.log().filter((e) => e.id === 'sea.say').length >= 12, true, 'every run is in the log');
// approvals (the demo feed may have asked for more before it was paused: those go first)
for (const a of S().approvals.filter((q) => q.id !== 'a1' && q.id !== 'a2')) store.resolveApproval(a.id, 'deny');
run(0.5);
const n0 = S().approvals.length;
from('needs', { t: 'approve', id: 'a1', decision: 'maybe' }); from('needs', { t: 'approve', id: 'zz', decision: 'allow' }); from('needs', { t: 'approve', id: 7, decision: 'allow' }); assert.equal(S().approvals.length, n0);
row(() => agentRow('review-inbox')); assert.ok(guards().includes('space'), 'the panel shows the decision too');
from('needs', { t: 'approve', id: 'a1', decision: 'allow' }); assert.equal(S().approvals.length, n0 - 1); run(0.5);
assert.deepEqual(guards(), ['needs'], 'one decision is still waiting, for an agent whose pane is not open');
assert.ok(!panelWin()!.querySelector('[data-decide]'), 'the panel drew its card away');
from('needs', { t: 'approve', id: 'a2', decision: 'deny' }); for (const a of [...S().approvals]) from('needs', { t: 'approve', id: a.id, decision: 'deny' }); run(0.6); assert.equal(S().approvals.length, 0);
assert.deepEqual(guards(), [], 'nothing shows a decision button now'); assert.ok($('#needs').hidden);
press(panelWin()!.querySelector('[data-away]')!); run(1); assert.ok(!isOut());
// the tickets are a rock at all times: closed, the sea is whole
assert.ok(!winOf('today')!.hidden); for (const id of ['sea1', 'sea2', 'mods']) assert.match($('#' + id).style.clipPath, /Z M/, `${id} passes behind the tickets while nobody works`);
press(winOf('today')!.querySelector('[aria-label="Close Today"]')!); for (const [id, name] of [['docs', 'Docs'], ['sheets', 'Sheets'], ['data', 'Data'], ['boards', 'Whiteboard'], ['slides', 'Slides'], ['solids', '3D'], ['designs', 'Design']]) if (!winOf(id!)!.hidden) press(winOf(id!)!.querySelector(`[aria-label="Close ${name}"]`)!); run(1);   // Docs, Sheets, Data, Whiteboard, Slides, 3D and Design are rocks too
// manners: while the owner types, every open window is a rock for the creatures; after the fall time over open water only the guarded ones are again
if (!phone && !reduced) {
  const open = () => $$('.win').filter((w) => !w.hidden).map((w) => w.getBoundingClientRect());
  const holes = (id: string) => ($('#' + id).style.clipPath.match(/Z M/g) ?? []).length;
  const at = [[cfg.width - 8, 52], [cfg.width - 8, cfg.height - 60], [8, cfg.height - 60], [cfg.width / 2, 52]].map(([x, y]) => A(x!, y!)).find((q) => open().every((r) => q.clientX < r.left || q.clientX > r.right || q.clientY < r.top || q.clientY > r.bottom));
  assert.ok(at && open().length, 'a point of open water, and a window open');
  fire(doc, 'pointermove', at); run(25);   // whatever was clicked before has been forgotten
  for (const id of ['sea1', 'sea2', 'mods']) assert.equal(holes(id), 0, `${id}: nothing is cut while nobody works`);
  fire(frameOf('machines').contentWindow, 'keydown', { key: 'Shift' }); run(0.6);
  const seen = open().filter((r, i, all) => !all.some((o, n) => n !== i && o.left <= r.left && o.top <= r.top && o.right >= r.right && o.bottom >= r.bottom));   // one that lies wholly behind another needs no hole of its own
  for (const id of ['sea1', 'sea2', 'mods']) assert.ok(seen.length && holes(id) >= seen.length, `${id}: typing in a window cuts it round every open window`);
  run(8); assert.ok(holes('sea1') >= seen.length, 'it holds while the work is fresh');
  run(25); for (const id of ['sea1', 'sea2', 'mods']) assert.equal(holes(id), 0, `${id}: after the fall time over open water only the guarded windows are cut`);
  fire(doc, 'pointermove', A(open()[0]!.left + 20, open()[0]!.top + 50)); run(0.6); assert.ok(holes('sea1') >= seen.length, 'the pointer resting on a window is work');
  fire(doc, 'pointermove', at); run(25); assert.equal(holes('sea1'), 0);
}
for (const id of ['sea1', 'sea2']) assert.doesNotMatch($('#' + id).style.clipPath, /Z M/, `${id} is whole again`);
// the terminal
const wm = (line: string) => { from('terminal', { t: 'wm', line }); const o = lastTold('terminal', 'wm.out'); assert.ok(Array.isArray(o.lines)); return o.lines.join(' '); };
assert.match(wm('help'), /apps/); assert.match(wm('apps'), /sonar/); wm('ps'); assert.match(wm('run notepad'), /started/); assert.match(wm('close notepad'), /closed/); assert.match(wm('close ghost'), /not running/);
assert.match(wm('run ghost'), /unknown app/); wm('what'); wm(''); wm('x'.repeat(400)); wm('run baker'); wm('run sonar');
assert.ok(winOf('baker')!.classList.contains('docked'), 'the Baker came up docked'); wm('close baker'); run(0.4); assert.ok(!winOf('baker'), 'and goes away with the terminal command');
// mods
from('mods', { t: 'mod.set', id: 'creature', on: true }); await dom.idle(); run(0.5);
const overlay = () => doc.querySelector('#mods iframe.mod');
assert.ok(S().mods.find((m) => m.id === 'creature')!.on); assert.ok(overlay(), 'the overlay frame came into the layer');
assert.ok(winOf('w:creature'), 'a mod with a widget gets a window');
const mf = overlay()!.contentWindow;
dom.message({ t: 'ready' }, mf, '*'); assert.ok(mf.sent.some((s: any) => s.msg.t === 'init'), 'the overlay is initialised once it says ready');
dom.message({ t: 'at', x: 300, y: 200, r: 30 }, mf, '*'); dom.message({ t: 'at', x: 'a' }, mf, '*'); dom.message({ t: 'store.set', key: 'k', value: 1 }, mf, '*'); dom.message({ t: 'blip', f: 440, ms: 50 }, mf, '*');
assert.equal(JSON.parse(dom.store.get('bakery.modstore.v1.creature') ?? '{}').k, 1, 'a mod with the storage grant keeps its object');
dom.message({ t: 'at', x: 1, y: 1, r: 5 }, {}, '*'); dom.message({ t: 'at', x: 1, y: 1, r: 5 }, null, '*'); // not a frame of the layer
dom.message({ t: 'dead' }, mf, '*'); run(0.2); assert.ok(S().mods.find((m) => m.id === 'creature')!.stopped, 'a mod that says it is dead is stopped');
from('mods', { t: 'mod.grant', id: 'creature', grant: 'sound', on: true }); from('mods', { t: 'mod.grant', id: 'creature', grant: 'bogus', on: true });
from('mods', { t: 'mod.set', id: 'spider', on: true }); from('mods', { t: 'mod.set', id: 'ghost', on: true }); await dom.idle(); run(0.3);
from('mods', { t: 'mod.add', title: 'mine', kind: 'overlay', source: '// nothing' }); const mine = S().mods.find((m) => m.title === 'mine'); assert.ok(mine, 'a mod was added'); await dom.idle();
from('mods', { t: 'mod.add', title: '', kind: 'overlay', source: 'x' }); assert.equal(lastTold('mods', 'mod.rejected')?.t, 'mod.rejected');
from('mods', { t: 'mod.remove', id: mine!.id }); assert.ok(!S().mods.some((m) => m.id === mine!.id));
from('mods', { t: 'mod.set', id: 'spider', on: false }); from('mods', { t: 'mod.set', id: 'creature', on: false }); run(0.5);
assert.equal(S().approvals.length, 0);
store.startSim();
mark('messages ok');

// ---- the settings, and the bar
{ // the launcher's Creatures rows: one more, one fewer, and the count beside them follows
  if (!menuOpen()) press($('#launch'));
  const n = () => Number($('#menu [data-key="add-crab"]').parentElement.children[1].textContent);
  const was = n();
  press($('#menu [data-key="add-crab"]')); assert.equal(n(), was + 1, 'a crab was added');
  press($('#menu [data-key="del-crab"]')); assert.equal(n(), was, 'a crab was removed');
  for (let i = 0; i < was; i++) press($('#menu [data-key="del-crab"]'));
  run(6); press($('#launch')); press($('#launch')); assert.equal(n(), 0, 'none comes back by itself'); assert.deepEqual(settings().stock, { sea: { crab: 0 } });
  press($('#menu [data-key="stock-usual"]')); assert.deepEqual(settings().stock, {}); assert.equal($$('#menu [data-key="stock-usual"]').length, 0);
  assert.ok(n() > 3, 'with the usual numbers they return');
}
const look = (key: string) => { if (!menuOpen()) press($('#launch')); press($(`#menu [data-key="${key}"]`)); run(0.5); };
const cc = (id: string) => { if ($('#center').hidden) press($('#tray')); press($(`#center [data-k="${id}"]`)); run(0.5); };
cc('glass'); assert.equal(settings().win, 'paper'); assert.equal(doc.documentElement.dataset.win, 'paper');
for (const r of pages()) assert.equal(frameOf(r.id).contentWindow.document.documentElement.dataset.win, 'paper', `${r.id} follows the look`);
cc('glass'); assert.equal(settings().win, 'glass');
cc('rate'); assert.equal(settings().rate, 30); run(1); cc('rate'); assert.equal(settings().rate, 60);
cc('sound'); assert.equal(settings().sound, false); cc('sound'); assert.equal(settings().sound, true);
cc('calm'); assert.equal(settings().calm, false);
assert.equal(settings().fish, false); cc('fish'); assert.equal(settings().fish, true); run(1); cc('fish'); assert.equal(settings().fish, false); run(1);   // the projects swim, and the wild ones come back
for (const t of ['day', 'dusk', 'night', 'now']) { look(`sky-${t}`); assert.equal(settings().time, t); assert.equal($(`#menu [data-key="sky-${t}"]`).attrs['aria-checked'], 'true'); run(1); }
// the tray and the control center
{
  const tray = $('#tray'), center = $('#center'), shut = () => center.hidden, mod = (id: string) => $(`#center [data-mod="${id}"]`), sw = (id: string) => $(`#center [data-k="${id}"]`);
  assert.deepEqual(settings().tray, ['sound', 'clock']);
  assert.ok($('#tray [data-tray="sound"]'), 'sound is in the tray by default');
  assert.match($('#tray [data-tray="clock"]').textContent, /^\d\d:\d\d$/, 'and the clock ends it');
  assert.equal(tray.lastElementChild, $('#tray [data-tray="clock"]'));
  press(tray); assert.ok(!shut(), 'the tray opens the control center'); assert.equal(tray.attrs['aria-expanded'], 'true');
  assert.ok(center.contains(doc.activeElement), 'the keyboard is in it');
  key(doc.activeElement, 'Escape'); assert.ok(shut(), 'Escape shuts it'); assert.equal(doc.activeElement, tray);
  press(tray); press(tray); assert.ok(shut(), 'the tray shuts it');
  press(tray); fire(desk, 'pointerdown', { ...A(cfg.width / 2, 300), buttons: 1 }); fire(desk, 'pointerup', A(cfg.width / 2, 300)); assert.ok(shut(), 'a press outside shuts it');
  press(tray);
  press(sw('sound')); assert.equal(settings().sound, false); press(sw('sound')); assert.equal(settings().sound, true);
  press(sw('calm')); assert.equal(settings().calm, true); press(sw('calm')); assert.equal(settings().calm, false);
  press(sw('glass')); assert.equal(settings().win, 'paper'); press(sw('glass')); assert.equal(settings().win, 'glass');
  press(sw('rate')); assert.equal(settings().rate, 30); press(sw('rate')); assert.equal(settings().rate, 60);
  press(sw('marks')); assert.equal(settings().marks, 'christmas'); assert.equal(doc.documentElement.dataset.marks, 'christmas'); run(1);
  press(sw('marks')); assert.equal(settings().marks, 'bakery'); assert.equal(doc.documentElement.dataset.marks, 'bakery');
  press(sw('demo')); assert.equal(mod('demo').textContent, 'demo feed'); assert.equal(sw('demo').attrs['aria-checked'], 'false'); run(2); press(sw('demo')); assert.equal(mod('demo').textContent, 'demo feed'); assert.equal(sw('demo').attrs['aria-checked'], 'true');
  assert.match(mod('clock').textContent, /\d\d:\d\d/);
  press($('#center [data-k="m-mini"]')); assert.equal(S().machine, 'mini'); store.selectMachine('');
  key(doc.activeElement, 'Escape'); assert.ok(shut());
}
mark('settings ok');

// ---- the tiles
const tile = (id: string) => { if (!winOf(id)) open(id); return winOf(id)!; };
{ // status: the counts are words
  const t = tile('status'); assert.match(t.querySelector('.t-counts')!.textContent, /^\d+ working · \d+ needs you · \d+ idle$/); assert.equal(t.querySelectorAll('.t-counts button').length, 0);
  store.navigate('project', 'all'); run(0.2); press(t.querySelector('.t-load')!); assert.ok(!winOf('machines')!.hidden, 'the load bars link to Machines');
}
// on a phone a window covers the whole sea, which rests while a decision waits there or the owner works: then the sonar shows nothing new
const seaRuns = () => { if (phone) { run(25); for (const q of [...S().approvals]) store.resolveApproval(q.id, 'deny'); run(0.3); } };
store.stopSim();   // the demo feed would ask again, whenever its dice say
seaRuns();
{ // sonar
  const cv = sonar(), v = () => Number(cv.attrs['aria-valuenow']), x0 = cv.getBoundingClientRect().left;   // the tile sits right of the sidebar
  fire(cv, 'pointerdown', { clientX: x0 + 12, clientY: 90, buttons: 1 }); run(0.3); const a = v();
  fire(cv, 'pointermove', { clientX: x0 + 82, clientY: 90, buttons: 1 }); run(0.3); fire(cv, 'pointermove', { clientX: x0 + 2, clientY: 90, buttons: 0 });
  key(cv, 'ArrowRight'); run(0.3); key(cv, 'ArrowLeft'); key(cv, 'Tab'); run(0.3);
  assert.ok(Number.isFinite(a) && v() >= 0 && v() <= 100);
  fire(cv, 'pointerdown', { clientX: x0, clientY: 90, buttons: 1 }); run(0.3); const left = v(); fire(cv, 'pointerdown', { clientX: x0 + 72, clientY: 90, buttons: 1 }); run(0.3);
  assert.ok(v() > left, `the sonar moves the desk: ${left} then ${v()}`);
}
{ // scenes
  const t = tile('scenes'), rows = t.querySelectorAll('[data-k^="sc-"]'); assert.ok(rows.length >= 5 + 2, `built-in and made scenes: ${rows.length}`);
  for (const b of rows) { press(b); run(0.3); assert.equal(settings().scene, b.dataset.k!.slice(3)); assert.equal(t.querySelector(`[data-k="${b.dataset.k}"]`)!.attrs['aria-checked'], 'true'); }
  for (const b of t.querySelectorAll('[data-k^="ov-"]')) { const was = b.attrs['aria-pressed']; press(b); assert.notEqual(t.querySelector(`[data-k="${b.dataset.k}"]`)!.attrs['aria-pressed'], was); run(0.3); }
  press(t.querySelector('[data-k="sc-reef"]')!);
}
{ // urchins: play it through with a plain solver, so the win path runs too
  const t = tile('urchins'), cells = () => t.querySelectorAll('.ucell'), fresh = t.querySelectorAll('button').find((b) => b.textContent === 'new')!;
  const state = () => cells().map((c) => (c.classList.contains('o') ? Number((c.className.match(/n(\d)/) ?? [0, 0])[1]) : c.classList.contains('f') ? 'f' : c.classList.contains('m') ? 'm' : '.'));
  const over = () => cells()[0]!.attrs['aria-disabled'] === 'true', status = () => t.querySelector('.row')!.children[1]!.textContent;
  press(cells()[40]!); assert.ok(state().some((c) => typeof c === 'number'), 'a press opens cells');
  const hid = () => state().flatMap((c, i) => (c === '.' ? [i] : []));
  if (!over()) {
    const [h0, h1, h2] = hid() as [number, number, number];
    fire(cells()[h0]!, 'contextmenu'); assert.equal(state()[h0], 'f', 'a right click flags'); key(cells()[h1]!, 'f'); assert.equal(state()[h1], 'f', 'F flags');
    fire(cells()[h2]!, 'pointerdown', { pointerType: 'touch' }); run(0.6); fire(cells()[h2]!, 'pointerup', { pointerType: 'touch' }); press(cells()[h2]!);   // a long press flags, and the click that follows is spent
    assert.equal(state()[h2], 'f', 'a long press flags'); key(cells()[h0]!, 'f'); assert.equal(state()[h0], '.', 'a flag comes down');
  }
  let won = false;
  for (let game = 0; game < 80 && !won; game++) {
    press(fresh); press(cells()[40]!);
    for (let pass = 0; pass < 90 && !over(); pass++) {
      const s = state(); let acted = false;
      for (let i = 0; i < 81 && !over(); i++) {
        const n = s[i]; if (typeof n !== 'number' || !n) continue;
        const near = [-10, -9, -8, -1, 1, 8, 9, 10].map((d) => i + d).filter((j) => j >= 0 && j < 81 && Math.abs((j % 9) - (i % 9)) <= 1);
        const hid = near.filter((j) => s[j] === '.' || s[j] === 'f'), flags = near.filter((j) => s[j] === 'f');
        if (hid.length === n && hid.length > flags.length) { for (const j of hid) if (s[j] === '.') { key(cells()[j]!, 'f'); acted = true; } }
        else if (flags.length === n && hid.length > n) { for (const j of hid) if (s[j] === '.') { press(cells()[j]!); acted = true; } }
      }
      if (!acted && !over()) { const j = s.findIndex((c) => c === '.'); if (j < 0) break; press(cells()[j]!); }
    }
    won = over() && status() === 'clear';
  }
  assert.ok(won, 'the urchin field can be cleared'); run(0.5); assert.ok(dom.beeps.includes(880), 'a clear sounds a beep');
  press(fresh); assert.ok(!over());
}
{ // crawler: the card follows the chosen creature; twin and remove change what is in the water
  const t = tile('crawler'), btn = (label: string) => t.querySelectorAll('button').find((b) => b.textContent === label)!;
  run(0.3); assert.ok(t.querySelector('b'), 'the card names a creature');
  press(btn('twin')); run(0.3); assert.ok(t.querySelector('b'));
  press(btn('remove')); run(0.3); assert.ok(t.querySelector('b'), 'the card shows the next creature');
  const tag = t.querySelector('[data-k="tag"]'); if (tag) { press(tag); assert.ok(S().machine); store.selectMachine(''); }
  // a fish has a card too: the sonar counts what the sea holds
  const { SPECIES, GEAR, BRAIN } = await import('../world/core.ts'), gull = BRAIN.gull, fed = Object.values(SPECIES).map((s: any) => [s, s.eats] as const), idle = Object.values(GEAR).map((g: any) => [g, g.takes] as const);
  for (const [s] of fed) s.eats = [];
  for (const [g] of idle) g.takes = () => false;
  BRAIN.gull = () => {};
  seaRuns(); run(0.5);   // nobody eats or fishes, and no gull dives, while the count is taken
  const wet = () => view.creatures().filter((c) => c.S.space !== 'glass').length, rest = dots() - wet(), n0 = wet(); ask('spawn 3 fish'); assert.equal(wet(), n0 + 3); assert.equal(dots() - wet(), rest, 'the sonar shows the fish');   // the rest is the ground and the marks: what is born or goes meanwhile is counted too
  BRAIN.gull = gull;
  for (const [s, eats] of fed) s.eats = eats;
  for (const [g, takes] of idle) g.takes = takes;
}
store.startSim();
mark('tiles ok');

// ---- the bomb
store.stopSim(); for (const a of [...S().approvals]) store.resolveApproval(a.id, 'deny'); run(0.5);   // a window with a decision button would clear what the bomb draws
{
  const b = tile('bomb').querySelector('.bomb')!, ring = $('#desk .ring');
  const countdown = () => { run(0.1); return ['#sea0', '#sea2'].flatMap((id) => $(id).ctx.stat.texts).filter(([s]: [string]) => /^\d+:\d\d$/.test(s)); };   // on the glass behind the windows, or in front of them on a phone
  const boom = () => dom.beeps.filter((f) => f === 160).length;
  b.focus(); key(b, 'ArrowRight'); key(b, 'ArrowRight'); key(b, 'ArrowLeft'); key(b, 'ArrowDown'); key(b, 'ArrowUp'); assert.match(b.attrs['aria-label']!, /minutes/); assert.ok(!ring.hidden, 'the ring is shown while the bomb has the keys');
  key(b, 'Home');
  // a real clock bomb: thrown, stuck, then defused by a press on it
  fire(b, 'keydown', { key: 'ArrowLeft' }); fire(b, 'keydown', { key: 'Enter' }); run(reduced ? 0.3 : 3);
  let tick = countdown(); assert.equal(tick.length, 1, 'a ticking bomb shows its time'); assert.match(tick[0][0], /^(4:5\d|5:00)$/);
  const [, bx, by] = tick[0]; fire($('#desk'), 'pointerdown', { ...A(bx, by - 16), buttons: 1 }); fire($('#desk'), 'pointerup', A(bx, by - 16));
  assert.equal(countdown().length, 0, 'a press on a ticking bomb defuses it');
  // a minute is a second with Shift: by the pull of a drag
  const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  fire(b, 'pointerdown', { clientX: cx, clientY: cy, buttons: 1 }); fire(b, 'pointermove', { clientX: cx + 100, clientY: cy + 20, buttons: 1 }); run(0.1);
  fire(b, 'pointerup', { clientX: cx + 100, clientY: cy + 20, shiftKey: true }); run(reduced ? 0.3 : 3);
  assert.equal(countdown().length, 1);
  const [m, sec] = countdown()[0][0].split(':').map(Number), thumps = boom(); run(m * 60 + sec + 2); assert.equal(countdown().length, 0, 'the bomb went off'); assert.ok(boom() >= thumps + 3, 'a blast thumps three times'); run(3);
  // a short pull throws nothing; the ring throws too; the bomb cap
  fire(b, 'pointerdown', { clientX: cx, clientY: cy, buttons: 1 }); fire(b, 'pointerup', { clientX: cx + 3, clientY: cy }); run(0.2); assert.equal(countdown().length, 0);
  for (let i = 0; i < 14; i++) press(ring.querySelector('.rt')!, { shiftKey: true }); run(reduced ? 0.3 : 3); assert.ok(countdown().length <= 12, 'twelve bombs at most');
  run(95); assert.equal(countdown().length, 0, 'they all went off'); run(2);
  b.blur(); fire(doc, 'pointermove', A(cfg.width - 5, cfg.height - 5)); run(0.2); assert.ok(ring.hidden, 'the ring goes away with the pointer and the keys');
  const q = b.getBoundingClientRect(), mid = { clientX: q.left + q.width / 2, clientY: q.top + q.height / 2 };
  fire(doc, 'pointermove', mid); run(0.2); assert.ok(ring.hidden, 'a bomb behind a window shows no ring');
  fire(b, 'pointermove', mid); run(0.2); assert.ok(!ring.hidden, 'the pointer on the bomb shows it');
  fire(doc, 'pointermove', A(cfg.width - 5, cfg.height - 5)); run(0.2); assert.ok(ring.hidden);
}
store.startSim();
mark('bomb ok');

// ---- the cursor and the bare desk
{
  for (let i = 0; i < 90; i++) { fire(doc, 'pointermove', A(200 + i * 10, 300 + Math.sin(i / 5) * 90)); run(1 / 60); }
  fire(doc.documentElement, 'pointerleave'); fire(doc, 'pointermove', A(-50, -50)); run(0.2);
  for (const id of ['needs', 'machines']) { const cw = frameOf(id).contentWindow; fire(cw, 'pointermove', { clientX: 40, clientY: 40 }); fire(cw, 'pointerdown', { buttons: 1 }); fire(cw.document.documentElement, 'pointerleave'); }
  const v0 = Number(sonar().attrs['aria-valuenow']);
  if (!phone) {
    sea(900, 700); fire(desk, 'pointerdown', { ...A(900, 700), buttons: 1 }); for (let x = 880; x > 500; x -= 40) fire(desk, 'pointermove', { ...A(x, 700), buttons: 1 }); fire(desk, 'pointerup', A(500, 700)); run(0.3);
    assert.notEqual(Number(sonar().attrs['aria-valuenow']), v0, 'a drag on the bare desk moves the view');
  }
  fire(desk, 'wheel', { deltaX: 160, deltaY: 2 }); fire(desk, 'wheel', { deltaX: 1, deltaY: 90 }); run(0.3);
  // a press that does not move feeds; a sweep of presses meets creatures, boats, pennants and the buoy (a press may choose a creature, and that opens its card)
  for (let y = 60; y < cfg.height - 40; y += 60) for (let x = 20; x < cfg.width - 20; x += 90) { fire(desk, 'pointerdown', { ...A(x, y), buttons: 1 }); fire(desk, 'pointerup', A(x, y)); run(0.05); }
  run(2);
  // a press on a project's pennant is a link to that project; the link is sailed to first, as a page's link is
  const { G, SPECIES } = await import('../world/core.ts'), afloat = [SPECIES.boat, SPECIES.fisher], sizes = afloat.map((s) => s.r);
  store.stopSim(); seaRuns();   // a question from the demo feed would stop a phone's sea, and it would sail to no pennant
  for (const s of afloat) s.r = -99;   // boats drift where they like, and one over a pennant takes its press: here none does
  for (const p of S().projects) {
    from('machines', { t: 'nav', kind: 'project', id: p.id }); run(6);
    const flag = $('#sea0').ctx.stat.texts.find(([t]: [string]) => t === p.id); assert.ok(flag, `the pennant of ${p.id} is in view after sailing there`);
    store.navigate('project', 'all'); run(0.1);
    const x = flag[1] - G - 3 - view.camera() + 10, y = flag[2] + 12 * G + 2 - 18;
    let linked = false;
    for (const [dx, dy] of [[0, 0], [-14, 0], [14, 0], [0, 14], [0, -14], [22, 0], [-22, 0]]) {   // a creature may pass
      sea(x + dx!, y + dy!); fire(desk, 'pointerdown', { ...A(x + dx!, y + dy!), buttons: 1 }); fire(desk, 'pointerup', A(x + dx!, y + dy!));
      linked = S().scope.project === p.id;
      if (linked) break;
    }
    assert.ok(linked, `a press on the pennant of ${p.id} is a link`);
  }
  afloat.forEach((s, i) => { s.r = sizes[i]; });
  store.startSim(); store.navigate('project', 'bakery-hq'); run(0.2);
}
mark('pointer ok');

// ---- window moves: drag, snap, fill, keys, resize; then the screen changes size
if (!phone) {
  const w = winOf('machines')!, bar = w.querySelector('.bar')!, L = () => parseFloat(w.style.left), W0 = () => parseFloat(w.style.width);
  const x0 = L();
  fire(bar, 'pointerdown', { clientX: 1200, clientY: 300, buttons: 1, button: 0 }); fire(bar, 'pointermove', { clientX: 1100, clientY: 330, buttons: 1 }); assert.equal(L(), x0 - 100, 'the bar drags the window');
  fire(bar, 'pointerup', { clientX: 1100, clientY: 330 }); assert.equal(Math.round(layout().wins.machines.x), x0 - 100, 'the move is saved');
  fire(bar, 'pointerdown', { clientX: 600, clientY: 300, buttons: 1, button: 0 }); fire(bar, 'pointermove', { clientX: 2, clientY: 300, buttons: 1 }); assert.ok(!$('#snap').hidden, 'the edge shows where it snaps'); fire(bar, 'pointerup', { clientX: 2, clientY: 300 }); assert.ok($('#snap').hidden);
  fire(bar, 'dblclick', {}); assert.equal(W0(), cfg.width - lft(), 'a double click fills the desk beside the sidebar'); fire(bar, 'dblclick', {}); assert.ok(W0() < cfg.width - lft());
  const l1 = L(); fire(w, 'keydown', { key: 'ArrowRight', altKey: true }); assert.equal(L(), l1 + 20, 'Alt+Arrow moves 20 px'); const w1 = W0(); fire(w, 'keydown', { key: 'ArrowRight', altKey: true, shiftKey: true }); assert.equal(W0(), w1 + 20);
  fire(w, 'keydown', { key: 'ArrowRight' }); assert.equal(L(), l1 + 20);
  const grip = w.querySelector('.grip')!, wb = W0(); fire(grip, 'pointerdown', { clientX: 900, clientY: 500, buttons: 1, button: 0 }); fire(grip, 'pointermove', { clientX: 960, clientY: 540, buttons: 1 }); fire(grip, 'pointerup', {}); assert.equal(W0(), wb + 60);
  press(chip('machines')); press(chip('machines')); run(0.5);
  dom.resize(390, 640); run(0.5); assert.ok(desk.classList.contains('phone'), 'a narrow screen is phone mode'); fire(w, 'keydown', { key: 'ArrowRight', altKey: true });
  dom.resize(cfg.width, cfg.height); run(0.5); assert.ok(!desk.classList.contains('phone'));
}
// the frame loop rests while the tab is hidden
{
  const f0 = dom.frames(); dom.hide(true); run(1); const f1 = dom.frames(); assert.ok(f1 - f0 <= 3, `the loop stopped: ${f1 - f0} frames while hidden`);
  dom.hide(false); run(1); assert.ok(reduced || dom.frames() - f1 >= 30, 'and runs again');
}
dom.setReduced(!reduced); run(0.5); dom.setReduced(reduced); run(0.5);   // the sea follows the preference at once
// low power: the desk stands still and the bar shows it; Auto follows this Mac (no desk server here, so as on AC)
{
  const html = doc.documentElement, mark = () => $$('#tray [data-k="power-mark"]').length;
  assert.equal(settings().power, 'auto'); assert.equal(mark(), 0);
  cc('power-on'); assert.equal(settings().power, 'on'); assert.ok(html.classList.contains('low-power') && html.classList.contains('still'), 'low power stills the desk');
  assert.equal(mark(), 1, 'the bar shows it'); assert.equal($('#center [data-k="power-on"]').attrs['aria-checked'], 'true');
  for (const r of pages()) assert.ok(frameOf(r.id).contentWindow.document.documentElement.classList.contains('low-power'), `${r.id} follows it`);
  store.stopSim(); run(1); const f0 = dom.frames(); run(3); store.startSim(); assert.ok(dom.frames() - f0 <= 1, `the sea stands still while nothing is said: ${dom.frames() - f0} frames`);
  cc('power-auto'); assert.equal(settings().power, 'auto'); assert.ok(!html.classList.contains('low-power')); assert.equal(html.classList.contains('still'), reduced); assert.equal(mark(), 0);
  const f1 = dom.frames(); run(1); assert.ok(reduced || dom.frames() - f1 >= 30, 'and moves again');
  if (!($('#center') as unknown as { hidden: boolean }).hidden) press($('#tray'));
}

if (!$('#needs').hidden) { press($('#needs')); run(0.4); assert.ok(!winOf('needs')!.hidden, 'Needs You in the bar opens its window'); }

// ---- a long run: the demo feed keeps going, then everything must still be whole
run(25); assert.ok(reduced || dom.frames() >= 600, `frames drawn: ${dom.frames()}`);
dom.setLayout(() => null);
for (const id of ['sea0', 'sea1', 'sea2']) assert.ok($('#' + id).ctx.stat.draws > 0 || id !== 'sea0', `${id} drew`);
assert.ok($('#sea0').ctx.stat.draws > 300, 'the sea is not empty');
assert.deepEqual(dom.misses(), [], 'an element id the code asked for is missing');
assert.deepEqual(dom.noise, [], 'the app warned or logged an error');
for (const el of $$('iframe')) {
  const cw = el.contentWindow;
  if (!cw) continue;
  const page = !!el.attrs.src;
  assert.ok(cw.sent.every((s: any) => (page ? s.origin === dom.origin : s.origin === '*') && typeof s.msg.t === 'string'), 'a frame was told with the wrong origin');
  if (page) assert.ok(cw.sent.every((s: any) => ['state', 'event', 'baker.out', 'wm.out', 'mod.rejected', 'ripple', 'world'].includes(s.msg.t)), `${el.attrs.src} got a message it should not`);
}
run(2); assert.equal(dom.animating(), 0);
console.log(`${name}: ok, ${dom.frames()} frames, ${$$('.win').length} windows, ${S().threads.length} threads, ${dom.beeps.length} beeps`);
process.exit(0);
