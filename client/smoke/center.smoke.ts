// The tray and the control center, driven like a person would, against the real desktop (index.html + desktop.ts) in the stand-in DOM.
// Three runs, each in its own process: a wide screen, a phone, and reduced motion. Every control of the center is pressed.
// It cannot tell how anything looks: the glass, where the popover lands and how the bar wraps at 390 px are not checked.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { installDom, ROOT } from './dom.ts';
import type { Dom } from './dom.ts';

const SCENES = { wide: { width: 1440, height: 800 }, phone: { width: 390, height: 640 }, reduced: { width: 1440, height: 800, reduced: true } } as const;
type Name = keyof typeof SCENES;

if (!process.argv[2]) {
  const self = fileURLToPath(import.meta.url);
  const runs: boolean[] = [];   // one after another: checks.sh says how many programs run at once
  for (const n of (Object.keys(SCENES) as Name[])) runs.push(await new Promise<boolean>((done) => {
    execFile(process.execPath, [self, n], { timeout: 280000, env: { ...process.env, NODE_NO_WARNINGS: '1' } }, (err, out, errOut) => { process.stdout.write(out + errOut); done(!err); });
  }));
  const ok = runs.every(Boolean);
  console.log(ok ? 'CENTER OK' : 'CENTER FAILED');
  process.exit(ok ? 0 : 1);
}

const name = process.argv[2] as Name;
const cfg = SCENES[name];
const reduced = name === 'reduced';
const dom: Dom = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 20261130, ...cfg });
const { $, $$, run, press, fire, key, doc } = dom;
const ok = (s: string) => console.log(`${name}: ${s}`);

const store = await import('../store.ts');
const { TRAY, mergeSettings } = await import('../settings.ts');
const { createCenter } = await import('../control-center.ts');
await import('../desktop.ts');
dom.settle(); await dom.idle(); run(3);

const settings = () => JSON.parse(dom.store.get('bakery.settings.v1') ?? 'null');
const S = () => store.getState();
const tray = $('#tray'), center = $('#center');
const shut = () => center.hidden;
const mod = (id: string) => $(`#center [data-mod="${id}"]`);
const k = (id: string) => $(`#center [data-k="${id}"]`);
const item = (id: string) => doc.querySelector(`#tray [data-tray="${id}"]`);
const inTray = () => $$('#tray [data-tray]').map((e) => e.attrs['data-tray']);
const nodes = () => S().machines.filter((m) => m.kind === 'node' && typeof m.load === 'number');
const clean = (el: any, what: string) => assert.ok(!/undefined|NaN|\[object/.test(el.textContent), `${what} shows undefined or NaN: ${el.textContent}`);
const focusIn = () => center.contains(doc.activeElement);
// the tray's speaker: a pixel drawing with a name; the same speaker body, then two waves (on) or a small x (off)
const speaker = () => item('sound')!.querySelector('svg')!;
const drawn = () => speaker().querySelectorAll('rect').map((r) => [r.attrs.x, r.attrs.y, r.attrs.width, r.attrs.height].join(','));
const SPK_ON = ['0,3,2,2', '2,2,1,4', '3,1,1,6', '4,0,1,8', '6,2,1,1', '6,5,1,1', '7,3,1,2', '8,1,1,1', '8,6,1,1'];
const isOn = () => { assert.equal(speaker().attrs['aria-label'], 'Sound on'); assert.deepEqual(drawn(), SPK_ON, 'the speaker with two waves'); assert.equal(item('sound')!.textContent, ''); };
const isOff = () => { assert.equal(speaker().attrs['aria-label'], 'Sound off'); assert.deepEqual(drawn().slice(0, 4), SPK_ON.slice(0, 4), 'the same speaker'); assert.equal(drawn().length, 9); assert.notDeepEqual(drawn(), SPK_ON, 'with an x for the waves'); assert.equal(item('sound')!.textContent, ''); };

// ---- the tray, shut
assert.equal(tray.tag, 'button');
assert.equal(tray.attrs['aria-haspopup'], 'dialog'); assert.equal(tray.attrs['aria-controls'], 'center'); assert.equal(tray.attrs['aria-expanded'], 'false');
assert.equal(center.attrs.role, 'dialog'); assert.ok(shut(), 'the center starts shut');
assert.deepEqual(settings().tray, ['sound', 'clock']);
assert.deepEqual(inTray(), ['sound', 'clock'], 'the tray shows sound and the clock, in their saved order');
assert.match(item('clock')!.textContent, /^\d\d:\d\d$/);
clean(tray, 'the tray');
isOn();
for (const [k, v] of Object.entries({ viewBox: '0 0 9 8', width: '18', height: '16', 'shape-rendering': 'crispEdges', fill: '#FFFFFF', role: 'img' })) assert.equal(speaker().attrs[k], v, `the speaker's ${k}`);
fire(item('sound')!, 'click', { detail: 1 }); assert.equal(settings().sound, false, 'a press on the speaker switches sound off'); isOff(); assert.ok(shut(), 'and does not open the center');
fire(item('sound')!, 'click', { detail: 1 }); assert.equal(settings().sound, true, 'a second press switches it on'); isOn(); assert.ok(shut());
ok('tray ok');

// ---- opening, and every way of shutting it
press(tray); assert.ok(!shut()); assert.equal(tray.attrs['aria-expanded'], 'true'); assert.ok(focusIn(), 'the keyboard moves into the center');
for (const id of TRAY) assert.ok(mod(id), `the ${id} module is there`);
assert.equal($$('#center .cc-cell').length, TRAY.length);
for (const b of $$('#center button')) assert.ok((b.textContent || b.attrs['aria-label'] || '').trim(), 'every control has a name');
clean(center, 'the center');
key(doc.activeElement, 'Escape'); assert.ok(shut(), 'Escape shuts it'); assert.ok(doc.activeElement === tray, 'and the keyboard returns to the tray'); assert.equal(tray.attrs['aria-expanded'], 'false');
press(tray); press(tray); assert.ok(shut(), 'the tray shuts it');
press(tray); fire($('#desk'), 'pointerdown', { clientX: 700, clientY: 300, buttons: 1 }); fire($('#desk'), 'pointerup', { clientX: 700, clientY: 300 }); assert.ok(shut(), 'a press outside shuts it');
press(tray); press($('#launch')); assert.ok(shut(), 'opening the home menu shuts it'); press($('#launch'));
press(tray); fire(tray, 'keydown', { key: 'Escape' }); assert.ok(shut(), 'Escape on the tray shuts it');
press(tray); press(center); assert.ok(!shut(), 'a press inside does not shut it');
ok('open and shut ok');

// ---- the switches: each one changes its setting, shows it, and keeps the keyboard where it was
const keepsFocus = (id: string) => { k(id).focus(); const was = doc.activeElement; press(k(id)); assert.equal(doc.activeElement?.attrs['data-k'], was.attrs['data-k'], `${id} keeps the keyboard`); };
{
  assert.equal(k('sound').attrs['aria-checked'], 'true');
  keepsFocus('sound'); assert.equal(settings().sound, false); assert.equal(k('sound').attrs['aria-checked'], 'false'); isOff();
  keepsFocus('sound'); assert.equal(settings().sound, true); assert.equal(k('sound').attrs['aria-checked'], 'true'); isOn();
  keepsFocus('calm'); assert.equal(settings().calm, true); assert.equal(k('calm').attrs['aria-checked'], 'true'); keepsFocus('calm'); assert.equal(settings().calm, false);
  keepsFocus('glass'); assert.equal(settings().win, 'paper'); assert.equal(doc.documentElement.dataset.win, 'paper'); assert.equal(mod('glass').textContent, 'glass'); assert.equal(k('glass').attrs['aria-checked'], 'false');
  keepsFocus('glass'); assert.equal(settings().win, 'glass'); assert.equal(mod('glass').textContent, 'glass'); assert.equal(k('glass').attrs['aria-checked'], 'true');
  keepsFocus('rate'); assert.equal(settings().rate, 30); assert.equal(k('rate').attrs['aria-checked'], 'true'); run(1); keepsFocus('rate'); assert.equal(settings().rate, 60); assert.equal(mod('rate').textContent, '30 fps');
  keepsFocus('marks'); assert.equal(settings().marks, 'christmas'); assert.equal(doc.documentElement.dataset.marks, 'christmas'); assert.equal(mod('marks').textContent, 'christmas'); assert.equal(k('marks').attrs['aria-checked'], 'true');
  const pv = mod('marks').querySelector('canvas')!; assert.match(pv.attrs['aria-label'], /christmas/); assert.equal(pv.attrs.role, 'img'); run(1);
  keepsFocus('marks'); assert.equal(settings().marks, 'bakery'); assert.equal(doc.documentElement.dataset.marks, 'bakery'); assert.equal(mod('marks').textContent, 'christmas'); assert.equal(k('marks').attrs['aria-checked'], 'false');
  // the demo feed: paused it stops moving the store, resumed it moves again
  const snap = () => JSON.stringify([S().threads, S().approvals, S().machines.map((m) => m.load)]);
  keepsFocus('demo'); assert.equal(mod('demo').textContent, 'demo feed'); assert.equal(k('demo').attrs['aria-checked'], 'false');
  const before = snap(); run(40); assert.equal(snap(), before, 'a paused feed changes nothing');
  keepsFocus('demo'); assert.equal(mod('demo').textContent, 'demo feed'); assert.equal(k('demo').attrs['aria-checked'], 'true');
  run(60); assert.notEqual(snap(), before, 'a running feed moves the store');
}
// a switch flips with Space, from the keyboard: the key is ours, so the click the browser would make on key up never doubles it
{
  const sound = settings().sound, b = k('sound');
  assert.equal(b.attrs.role, 'switch'); b.focus();
  const down = fire(b, 'keydown', { key: ' ' }); assert.ok(down.defaultPrevented, 'Space is taken on a switch'); assert.equal(settings().sound, !sound, 'Space flips the switch'); assert.equal(k('sound').attrs['aria-checked'], String(!sound));
  key(k('sound'), ' '); assert.equal(settings().sound, sound, 'and back');
  assert.ok(!fire(k('sound'), 'keydown', { key: ' ', ctrlKey: true }).defaultPrevented && settings().sound === sound, 'a chord is not ours');
}
ok('switches ok');

// ---- the clock and date module
assert.match(mod('clock').querySelector('.time')!.textContent, /^\d\d:\d\d$/);
assert.match(mod('clock').querySelector('.day')!.textContent, /^[A-Z]{3} [A-Z]{3} \d{1,2}$/);
const now = Date.now, at = now() + 60_000; Date.now = () => at;   // the next minute has come, and stands still
const agree = (what: string) => assert.equal(item('clock')!.textContent, mod('clock').querySelector('.time')!.textContent, what);
for (let i = 0; i < 31; i++) { run(1); agree('the tray and the module agree, whichever is drawn first'); }
assert.match(item('clock')!.textContent, /^\d\d:\d\d$/);
Date.now = now;
ok('clock ok');

// ---- counts: a mark and a number each, nothing to press
{
  const say = () => mod('counts').querySelectorAll('[data-count]').map((e) => [e.dataset.count, e.querySelector('.n')!.textContent, !!e.querySelector('canvas.mark')]);
  const is = () => ['working', 'needs', 'idle'].map((st) => [st, String(S().threads.filter((t) => t.status === st).length), true]);
  assert.deepEqual(say(), is()); assert.equal(mod('counts').querySelectorAll('.cc-counts button').length, 0);
  const t = S().threads.find((x) => x.status === 'idle')!; t.status = 'working'; store.selectMachine('mini'); run(0.1); assert.deepEqual(say(), is(), 'they follow the store'); t.status = 'idle'; store.selectMachine(''); run(0.1);
}
ok('counts ok');

// ---- the load module: each machine is a link
for (const m of nodes()) {
  const b = k(`m-${m.id}`);
  assert.match(b.attrs['aria-label'], new RegExp(`^${m.id} \\d+%$`)); assert.match(b.querySelector('i')!.attrs.style, /^width:\d+%$/);
  press(b); assert.equal(S().machine, m.id, `${m.id} opens`); store.selectMachine('');
}
assert.equal($$('#center .cc-m').length, nodes().length);
ok('load ok');

// ---- a redraw leaves a pressed control alone: the demo feed changes counts and loads under an open center
{
  const sw = k('sound'), row = k(`m-${nodes()[0]!.id}`), label = row.attrs['aria-label'];
  fire(sw, 'pointerdown', { buttons: 1 });
  run(60);
  assert.ok(k('sound') === sw, 'the switches are the same elements after the store moved');
  assert.ok(k(`m-${nodes()[0]!.id}`) === row, 'and so are the rows');
  fire(sw, 'pointerup', {}); fire(sw, 'click', { detail: 1 }); assert.equal(settings().sound, false); press(k('sound')); assert.equal(settings().sound, true);
  assert.ok(row.attrs['aria-label'] !== label || nodes()[0]!.load === Number(label.match(/\d+/)![0]), 'the load is patched in place');
  const m0 = nodes()[0]!; assert.equal(row.attrs['aria-label'], `${m0.id} ${Math.round(m0.load!)}%`, 'and shows the load now');
}
ok('redraw ok');

// ---- edit: each module has a switch for "show in the bar", in the order they were turned on
{
  assert.equal(k('edit').attrs.role, 'switch'); assert.equal(k('edit').attrs['aria-checked'], 'false'); press(k('edit')); assert.equal(k('edit').attrs['aria-checked'], 'true', 'Edit is a switch, on');
  const shows = $$('#center [data-show]');
  assert.equal(shows.length, TRAY.length, 'every module has a switch');
  for (const id of TRAY) assert.equal($(`#center [data-show="${id}"]`).attrs['aria-checked'], String(settings().tray.includes(id)), `${id} switch shows what the tray has`);
  for (const b of shows) assert.match(b.attrs['aria-label'], /^Show .+ in the bar$/);
  // everything off: the tray keeps a stub, never empty
  for (const id of [...settings().tray]) { k(`show-${id}`).focus(); press(k(`show-${id}`)); assert.equal(doc.activeElement?.attrs['data-k'], `show-${id}`, 'the switch keeps the keyboard'); }
  assert.deepEqual(settings().tray, []); assert.deepEqual(inTray(), []); assert.ok(tray.textContent.trim(), 'the tray is never empty');
  assert.equal(k('edit').attrs['aria-checked'], 'true', 'edit stays on while switches change');
  // on again, clock first in the order and first in the bar
  for (const id of ['clock', 'load', 'counts', 'marks', 'solid', 'pixel', 'power', 'demo', 'rate', 'glass', 'calm', 'fish', 'sound']) press(k(`show-${id}`));
  assert.deepEqual(settings().tray, ['clock', 'load', 'counts', 'marks', 'solid', 'pixel', 'power', 'demo', 'rate', 'glass', 'calm', 'fish', 'sound'], 'the order is saved');
  assert.deepEqual(inTray(), ['clock', 'load', 'counts', 'marks', 'solid', 'pixel', 'power', 'demo', 'rate', 'glass', 'calm', 'fish', 'sound'], 'the bar follows the saved order, the clock too');
  for (const id of TRAY) clean(item(id)!, `the ${id} item`);
  assert.equal(item('rate')!.textContent, '60 fps'); assert.equal(item('demo')!.textContent, 'demo'); assert.equal(item('glass')!.textContent, 'glass');
  assert.match(item('counts')!.textContent, /^\d+\/\d+\/\d+$/); assert.equal(item('load')!.querySelectorAll('i').length, nodes().length);
  assert.match(item('marks')!.querySelector('canvas')!.attrs['aria-label'], /bakery/);
  // the bar follows a switch while it is on
  press(k('sound')); isOff(); press(k('sound')); isOn();
  assert.equal(settings().fish, false, 'fishy chats is off at the start'); press(k('fish')); assert.equal(settings().fish, true); press(k('fish')); assert.equal(settings().fish, false);
  press(k('rate')); assert.equal(item('rate')!.textContent, '30 fps'); press(k('rate'));
  press(k('demo')); assert.equal(item('demo')!.textContent, 'paused'); press(k('demo'));
  press(k('marks')); assert.match(item('marks')!.querySelector('canvas')!.attrs['aria-label'], /christmas/); press(k('marks'));
  // and what is saved is what comes back
  assert.deepEqual(mergeSettings(settings()).tray, settings().tray);
  // switch off one in the middle
  press(k('show-demo')); assert.ok(!item('demo')); assert.deepEqual(settings().tray, ['clock', 'load', 'counts', 'marks', 'solid', 'pixel', 'power', 'rate', 'glass', 'calm', 'fish', 'sound']);
  // every control of the open edit state, once
  for (let i = 0; i < $$('#center button').length; i++) { press($$('#center button')[i]!); if (shut()) break; }   // asked again each time: a press may redraw the list
  assert.ok(!shut(), 'pressing every control does not shut it');
  if (k('edit').attrs['aria-checked'] === 'true') press(k('edit'));
  assert.equal(k('edit').attrs['aria-checked'], 'false'); assert.equal($$('#center [data-show]').length, 0, 'switching Edit off ends the edit state');
  press(k('edit')); k('edit').focus(); key(doc.activeElement, 'Escape'); assert.ok(shut());
  press(tray); assert.equal(k('edit').attrs['aria-checked'], 'false', 'the edit state does not outlast the center'); assert.equal($$('#center [data-show]').length, 0);
  // back to the defaults for what follows
  press(k('edit'));
  for (const id of [...settings().tray]) if (!['sound', 'clock'].includes(id)) press(k(`show-${id}`));
  if (!settings().tray.includes('sound')) press(k('show-sound'));
  if (!settings().tray.includes('clock')) press(k('show-clock'));
  press(k('edit'));
}
ok('edit ok');

// ---- the tray reorders: by drag on the bar itself, and by the move buttons in the edit state
{
  if (!shut()) key(doc.activeElement ?? tray, 'Escape');
  assert.ok(shut());
  dom.setLayout((el) => { const i = el.attrs['data-tray'] !== undefined && tray.contains(el) ? $$('#tray [data-tray]').indexOf(el) : -1; return i < 0 ? null : { left: 1000 + i * 60 + (Number(/translateX\((-?\d+)px\)/.exec(el.style.transform ?? '')?.[1]) || 0), top: 0, width: 50, height: 20 }; });   // the lift's transform moves the rect, as in a browser
  const order = () => settings().tray;
  assert.deepEqual(order(), ['sound', 'clock']); assert.deepEqual(inTray(), ['sound', 'clock']);
  const drag = (x0: number, x1: number, mid = x1) => {
    fire(tray, 'pointerdown', { buttons: 1, button: 0, clientX: x0 }); fire(tray, 'pointermove', { buttons: 1, clientX: mid }); fire(tray, 'pointermove', { buttons: 1, clientX: x1 });
    fire(tray, 'pointerup', { clientX: x1 }); fire(tray, 'click', { detail: 1, clientX: x1 });
  };
  // a small wobble is a plain press: it opens
  drag(1010, 1014); assert.ok(!shut(), 'a press that moves under 6 px opens the center'); assert.deepEqual(order(), ['sound', 'clock']); press(tray); assert.ok(shut());
  // a drag across the next item reorders, saves, and does not open
  drag(1010, 1080, 1030); assert.ok(shut(), 'a drag does not open the center');
  assert.deepEqual(order(), ['clock', 'sound'], 'the drag is saved'); assert.deepEqual(inTray(), ['clock', 'sound'], 'and the bar follows: the clock can be first');
  assert.ok(!tray.classList.contains('drag') && !$$('#tray .lift').length && !$$('#tray [data-tray]').some((e) => e.style.transform), 'the lift ends with the drag');
  // a drag that ends on itself or on nothing changes nothing and still does not open
  drag(1010, 1030); assert.ok(shut()); assert.deepEqual(order(), ['clock', 'sound']); drag(1010, 5000); assert.ok(shut()); assert.deepEqual(order(), ['clock', 'sound']);
  // the next plain press opens again
  press(tray, { clientX: 1010 }); assert.ok(!shut(), 'a plain press after a drag opens'); press(tray); assert.ok(shut());
  drag(1070, 1005); assert.deepEqual(order(), ['sound', 'clock'], 'and back the other way: the clock can be last');
  // a cancelled drag changes nothing
  fire(tray, 'pointerdown', { buttons: 1, button: 0, clientX: 1010 }); fire(tray, 'pointermove', { buttons: 1, clientX: 1090 }); fire(tray, 'pointercancel', { clientX: 1090 }); fire(tray, 'click', { detail: 1 });
  assert.deepEqual(order(), ['sound', 'clock']); assert.ok(shut());
  // a drag whose click never comes (released outside the tray) does not eat the next keyboard press
  fire(tray, 'pointerdown', { buttons: 1, button: 0, clientX: 1010 }); fire(tray, 'pointermove', { buttons: 1, clientX: 1090 }); fire(tray, 'pointerup', { clientX: 5000 });
  run(0.1); fire(tray, 'click', { detail: 0 }); assert.ok(!shut(), 'Enter after a drag opens'); press(tray); assert.ok(shut());
  // the move buttons
  press(tray); press(k('edit'));
  press(k('show-calm')); assert.deepEqual(order(), ['sound', 'clock', 'calm']);
  assert.equal($$('#center [data-move]').length, 2 * order().length, 'every shown module has two move buttons, a hidden one has none');
  assert.equal(k('mv-r-sound').attrs['aria-label'], 'Move sound right'); assert.equal(k('mv-l-calm').attrs['aria-label'], 'Move calm left');
  assert.equal(k('mv-l-sound').attrs['aria-disabled'], 'true'); assert.equal(k('mv-r-calm').attrs['aria-disabled'], 'true'); assert.equal(k('mv-r-sound').attrs['aria-disabled'], 'false');
  k('mv-r-sound').focus(); press(k('mv-r-sound')); assert.deepEqual(order(), ['clock', 'sound', 'calm']); assert.deepEqual(inTray(), ['clock', 'sound', 'calm']); assert.equal(doc.activeElement?.attrs['data-k'], 'mv-r-sound', 'the keyboard stays on the button');
  press(k('mv-l-calm')); assert.deepEqual(order(), ['clock', 'calm', 'sound']);
  press(k('mv-r-sound')); assert.deepEqual(order(), ['clock', 'calm', 'sound'], 'the last one cannot go right');
  press(k('mv-l-clock')); assert.deepEqual(order(), ['clock', 'calm', 'sound'], 'the first one cannot go left');
  press(k('show-calm')); assert.deepEqual(order(), ['clock', 'sound']); assert.equal($$('#center [data-move]').length, 4);
  press(k('edit')); press(tray); assert.ok(shut());
}
ok('reorder ok');

// ---- the bar's own press does not disturb a settled state: shut, and everything is as the person left it
k('edit').focus(); key(doc.activeElement, 'Escape'); assert.ok(shut());
assert.ok(settings().tray.includes('clock') && settings().tray.includes('sound'));

// ---- edge cases, with a made-up shell: no machines, a load that is not a number, an empty tray, no threads
{
  const t = doc.createElement('button') as HTMLButtonElement, p = doc.createElement('div') as HTMLElement;
  p.hidden = true; doc.body.append(t, p);
  const s0 = S();
  let st = { ...mergeSettings({}), tray: ['load', 'counts', 'marks', 'clock', 'bogus'] };
  let demoOn = true, pressed = '';
  let fake: any = { ...s0, machines: [{ id: 'solo', kind: 'node', load: NaN }, { id: 'far', kind: 'client' }], threads: [] };
  const c = createCenter(t, p, { state: () => fake, settings: () => st, set: (patch) => { st = { ...st, ...patch } as typeof st; c.look(); }, nav: (a, b) => { pressed = `${a}:${b}`; }, demo: (on) => { if (typeof on === 'boolean') demoOn = on; return demoOn; } });
  assert.ok(!item('bogus') && !t.querySelector('[data-tray="bogus"]'), 'an unknown id is not shown');
  assert.deepEqual($$('[data-tray]').filter((e) => t.contains(e)).map((e) => e.attrs['data-tray']), ['load', 'counts', 'marks', 'clock']);
  press(t); assert.ok(c.isOpen()); clean(p, 'a center with no machines'); assert.equal(p.querySelectorAll('.cc-m').length, 1, 'only the node is a row');
  press(p.querySelector('.cc-m')!); assert.equal(pressed, 'machine:solo');
  assert.match(p.querySelector('.cc-m')!.attrs['aria-label'], /^solo 0%$/);
  fake = { ...fake, machines: [] }; c.state(fake); assert.ok(p.textContent.includes('no machines')); clean(p, 'a center with no machines at all');
  st = { ...st, tray: [] }; c.look(); assert.ok(t.textContent.trim(), 'an empty tray keeps a stub');
  c.tick(); c.close(); assert.ok(!c.isOpen());
}
ok('edge cases ok');

// ---- the long run
run(25);
assert.deepEqual(dom.misses(), [], 'an element id the code asked for is missing');
assert.deepEqual(dom.noise, [], 'the app warned or logged an error');
dom.setReduced(!reduced); run(0.5); dom.setReduced(reduced); run(0.5);
press(tray); clean(center, 'the center after a long run'); press(tray);
console.log(`${name}: ok, ${dom.frames()} frames`);
process.exit(0);
