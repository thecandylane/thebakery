// Loads each window page (windows/*.html and its script) against the stand-in DOM, one page for each child process,
// with a fake parent that answers like the shell does. It hands the page the demo state and a few events, presses every
// button, fills every input, and fails on a throw, a missing id, a script or style that does not resolve, a message the
// page may not send (not `hello`, not in its `can` list in registry.ts) or sends badly, and on markup that came from text.
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { installDom, ROOT } from './dom.ts';

const pages = readdirSync(ROOT + '/windows').filter((f) => f.endsWith('.html') && !['kit.html', 'speaker.html'].includes(f)).map((f) => f.slice(0, -5)).sort();   // kit.html only shows the parts: it is no window and talks to nobody; speaker.html is opened by Slides, desk/e2e/slides.mjs tries it

if (!process.argv[2]) {
  const self = fileURLToPath(import.meta.url);
  const results: boolean[] = [];   // one after another: checks.sh says how many programs run at once
  for (const p of pages) results.push(await new Promise<boolean>((done) => {
    execFile(process.execPath, [self, p], { timeout: 120000, env: { ...process.env, NODE_NO_WARNINGS: '1' } }, (err, out, errOut) => { process.stdout.write(out + errOut); done(!err); });
  }));
  const bad = pages.filter((_, i) => !results[i]);
  console.log(bad.length ? `PAGES FAILED: ${bad.join(' ')}` : 'PAGES OK');
  process.exit(bad.length ? 1 : 0);
}

const name = process.argv[2]!;
const file = `${ROOT}/windows/${name}.html`;
const html = readFileSync(file, 'utf8');

// ---- the page's own links must resolve
const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"/g)].map((m) => m[1]!);
for (const r of refs) assert.ok(existsSync(resolve(dirname(file), r)), `${name}.html links ${r}, which is not there`);
const script = refs.find((r) => r.endsWith('.ts'));
assert.ok(script, `${name}.html has no script`);

// ---- the map page loads maplibre from vendor/: a recording stand-in takes its place (no GPU in node)
registerHooks({
  load(url, context, next) {
    if (!url.endsWith('/vendor/maplibre/maplibre-gl.js')) return next(url, context);
    const source = `
      export const setWorkerUrl = () => {};
      export class Map { constructor(o) { this.o = o; } on(e, f) { if (e === 'load') setTimeout(f, 0); return this; } addControl() {} getZoom() { return 2; } flyTo() { globalThis.__flights = (globalThis.__flights ?? 0) + 1; } setPaintProperty() {} getSource() { return { setData() {} }; } remove() {} }
      export class Marker { constructor(o) { this.el = o.element; } setLngLat() { return this; } addTo() { document.getElementById('map').append(this.el); return this; } remove() { this.el.remove(); } }
      export class NavigationControl {}`;
    return { format: 'module', source, shortCircuit: true };
  },
});

// ---- the fake parent
const sent: { t: string; [k: string]: any }[] = [];
let deliver: (m: unknown) => void = () => {};
let reply: (m: any) => void = () => {};
const parent = { postMessage(msg: any, origin: unknown) { assert.equal(origin, dom.origin, 'a page posts to the shell with its own origin'); sent.push(msg); reply(msg); } };
const dom = installDom({ html, layout: 'page', width: 400, height: 300, parent, seed: 41 });
const { $$, press, fire, doc } = dom;
const { registry } = await import('../registry.ts');
const store = await import('../store.ts');
const { GRANTS } = await import('../types.ts');
const S = () => store.getState();
const { clean, ownWin } = await import('../widgets.ts');
const entry = registry.find((r) => r.src === `windows/${name}.html`) ?? (name === 'widget' ? ownWin(clean({ id: 'own-1' })!, []) : undefined);   // the owner's widgets are windows made at run time
assert.ok(entry, `${name}.html is in the registry`);
const can = new Set(['hello', ...entry.can]);
const text = (v: unknown) => typeof v === 'string';

deliver = (m) => dom.message(m, parent);
const state = () => deliver({ t: 'state', state: S() });

// What the shell does with each message; a message it would refuse is a failure here.
reply = (m) => {
  assert.ok(can.has(m.t), `${name} sent "${m.t}", which is not in its can list (${[...can]})`);
  switch (m.t) {
    case 'hello': state(); break;
    case 'nav': {
      assert.ok(text(m.kind) && text(m.id), `${name}: nav needs a kind and an id`);
      if (m.kind === 'job') { assert.equal(m.id, 'j1'); break; }   // the shell opens the Jobs window on it
      const win = store.navigate(m.kind, m.id);
      assert.ok(win, `${name}: the link ${m.kind} ${JSON.stringify(m.id)} goes nowhere`);
      if (m.kind === 'window') assert.ok(registry.some((r) => r.id === win), `${name}: window ${win} is not in the registry`);
      break;
    }
    case 'approve': assert.ok(text(m.id) && (m.decision === 'allow' || m.decision === 'deny')); assert.ok(S().approvals.some((a) => a.id === m.id), `${name}: approval ${m.id} is not waiting`); break;   // left waiting, so every button of the card can be pressed
    case 'wm': assert.ok(text(m.line)); deliver({ t: 'wm.out', lines: [`ran ${m.line}`, '<b>bold</b>', '<img src=x onerror=alert(1)>'] }); break;
    case 'baker': assert.ok(text(m.text)); deliver({ t: 'baker.out', lines: ['Made it.', '<b>bold</b>', '<img src=x onerror=alert(1)>'] }); break;
    case 'ticket.start': assert.ok(text(m.key) && (m.project === undefined || text(m.project))); deliver({ t: 'ticket.started', key: m.key, error: '<b>no</b>' }); break;
    case 'mod.set': assert.ok(text(m.id) && typeof m.on === 'boolean'); store.setMod(m.id, m.on); break;
    case 'mod.grant': assert.ok(text(m.id) && GRANTS.includes(m.grant) && typeof m.on === 'boolean'); store.setGrant(m.id, m.grant, m.on); break;
    case 'mod.add': assert.ok(text(m.title) && (m.kind === 'overlay' || m.kind === 'widget') && text(m.source)); if (!store.addMod({ title: m.title, kind: m.kind, source: m.source })) deliver({ t: 'mod.rejected' }); break;
    case 'mod.remove': assert.ok(text(m.id)); store.removeMod(m.id); break;
    default: assert.fail(`${name} sent ${m.t}`);
  }
  if (m.t !== 'hello') queueMicrotask(state);   // the store told the shell, which tells the page
};

if (name === 'today') {   // made-up tickets from a made-up server
  const pr = (n: string, state: string, comments = 0) => ({ n, state, comments, url: `https://git.example/${n}` }), t = (key: string, group: string, prs: unknown[] = []) => ({ key, title: `<i>${key}</i>`, url: `https://jira.example/browse/${key}`, group, prs });
  let on: string[] = [];
  (globalThis as any).fetch = async (u: string, o?: any) => {
    if (u === '/live/calendar') { const b = JSON.parse(o.body); if (b.link === 'good') on = ['work']; else if (!b.link) on = []; return { ok: true, json: async () => (b.link && b.link !== 'good' ? { ok: false, error: '<b>not one</b>' } : { ok: true }) }; }
    if (u.startsWith('/live/calendar?')) { const from = Number(new URLSearchParams(u.split('?')[1]).get('from')), e = (id: string, h: number, more = {}) => ({ id, title: `<i>${id}</i>`, at: from + h * 36e5, end: from + (h + 1) * 36e5, allDay: false, join: '', which: 'work', ...more });
      return { ok: true, json: async () => ({ on, list: on.length ? [e('whole', 0, { allDay: true }), e('a', 10, { join: 'https://meet.example/a' }), e('b', 10.5), e('c', 23.5, { which: 'personal' })] : [] }) }; }
    if (u.startsWith('/live/jobs')) return { ok: true, status: 200, json: async () => ({ v: '1', jobs: [{ id: 'j1', title: '<i>Cook</i>', company: '', next: '', state: 'ready', deadlineAt: 1000 }, { id: 'j2', title: 'Baker', company: '', next: '', state: 'applied', deadlineAt: 1000 }] }) };
    assert.equal(u, '/live/tickets'); return { ok: true, json: async () => ({ project: '', list: [t('APP-1', 'doing', [pr('7', 'open', 1), pr('5', 'merged')]), t('APP-2', 'review'), t('APP-3', 'todo'), t('APP-30', 'todo', [pr('8', 'merged')])] }) };
  };
}

if (name === 'notepad' || name === 'docs' || name === 'sheets' || name === 'data' || name === 'boards' || name === 'slides' || name === 'solids' || name === 'designs') (globalThis as any).fetch = async (u: string, o?: any) => ({ ok: true, status: 200, json: async () => (o ? { ok: false, error: '<b>no</b>' } : { v: 1, list: [{ id: 'd1', title: '<i>Plan</i>', project: '', rev: 1, changed: 1e12, by: '', words: 3, cells: 3 }] }) });   // made-up documents; the editor itself does not load here

// ---- load the page
const page = pathToFileURL(resolve(dirname(file), script)).href;
await import(page);
dom.settle(); await dom.idle();
assert.equal(sent[0]?.t, 'hello', `${name} says hello first`);

// ---- states and events
const base = structuredClone(S());
const variants = [
  base,
  { ...base, approvals: [] },
  { ...base, scope: { project: 'all', space: '' }, machine: 'mini' },
  { ...base, scope: { project: 'nightly', space: 'recon' }, current: 'nightly-recon', machine: 'vps-1' },
  { ...base, current: 'ghost', threads: [], approvals: [], projects: [], spaces: [], machines: [], mods: [] },
  { ...base, machine: '' },
];
const events: any[] = [
  { type: 'thread.line', thread: base.current, line: { kind: 'agent', text: 'one more line' } },
  { type: 'thread.line', thread: base.current, line: { kind: 'tool', label: 'Run', text: 'node --test', good: '3 passed' } },
  { type: 'thread.line', thread: 'elsewhere', line: { kind: 'you', text: 'x' } },
  { type: 'machine.load', machine: 'mini', load: 70 }, { type: 'machine.load', machine: 'nowhere', load: 5 },
];
const press1 = async (backwards: boolean) => {   // every button as it is now, once, by place: a press that redraws the page replaces them all. Focused first, as a click would
  for (let k = 0, n = $$('button').length; k < n; k++) {
    const i = backwards ? n - 1 - k : k, b = $$('button')[i];
    if (!b || b.disabled || b.hidden || b.closest('[hidden]')) continue;
    b.focus(); press(b); await dom.idle(3);
  }
};
for (const v of variants) {
  deliver({ t: 'state', state: structuredClone(v) }); dom.settle(); await dom.idle(3);
  for (const e of events) { deliver({ t: 'event', event: e }); await dom.idle(1); }
  deliver({ t: 'ripple', x: 20, y: 20, r: 60 }); deliver({ t: 'ripple', x: 'a' }); deliver({ t: 'nothing' }); deliver(null as never);
  dom.run(0.3);
}
deliver({ t: 'state', state: structuredClone(base) }); dom.settle(); await dom.idle(3);
if (name === 'map') {   // every machine shows its vessel in its list row and on its marker, named by its id and kind
  const rows = $$('#list .row canvas.vessel'), pins = $$('.pin canvas.vessel');
  assert.equal(rows.length, base.machines.length, 'map: every list row has a vessel');
  assert.equal(pins.length, base.machines.filter((m) => m.at).length, 'map: every marker has a vessel');
  for (const c of [...rows, ...pins]) assert.ok(/^[\w-]+, (aircraft carrier|tugboat|island|oil rig|submarine)$/.test(c.attrs['aria-label'] ?? ''), `map: a vessel is named (${c.attrs['aria-label']})`);
}
if (name === 'map') {   // the clicks that put the map and its card out of step
  assert.ok($$('#all')[0]!.classList.contains('k-btn') && $$('#all')[0]!.classList.contains('ghost'), 'map: the all button is the kit ghost button');
  const css = readFileSync(`${ROOT}/windows/map.css`, 'utf8');
  assert.match(css, /#stage \{[^}]*overflow: clip/, 'map: #stage clips, so focus() cannot scroll it');
  assert.match(css, /\.maplibregl-map \{ *overflow: clip/, 'map: the map box clips, so focus() cannot scroll it');
  const row = (id: string) => $$('#list .row').find((r) => r.textContent.includes(id))!;
  const flights = () => (globalThis as any).__flights ?? 0;
  const closeBtn = () => $$('#card button').find((b) => b.attrs['aria-label'] === 'Close')!;
  press(row('mini'));
  let n = flights(); press(closeBtn());
  assert.equal(flights(), n + 1, 'map: closing the card flies the map back home');
  press(row('mini')); press(row('laptop')); n = flights();
  deliver({ t: 'state', state: { ...structuredClone(S()), machine: 'mini' } });   // the late echo of the first click
  assert.equal(flights(), n, 'map: a late echo does not fly the map back to an earlier machine');
  await dom.idle(3);
  press(closeBtn()); dom.settle(); await dom.idle(3);
  deliver({ t: 'state', state: { ...structuredClone(S()), machines: S().machines.map((m) => m.id === 'edge-1' ? { ...m, at: undefined } : m), machine: '' } }); dom.settle();
  press(row('edge-1'));
  assert.equal($$('#card .none')[0]?.textContent, 'no place', 'map: a machine with no place says so on its card');
}
if (name === 'mods') {   // the kit's switches: a module and each grant, flipped by Space
  const sw = () => $$('button.k-sw'), first = sw()[0]!, before = first.attrs['aria-checked'], n = sent.length;
  assert.ok(sw().length === base.mods.length * (1 + GRANTS.length) && sw().every((b) => b.attrs.role === 'switch' && b.attrs['aria-label'] && ['true', 'false'].includes(b.attrs['aria-checked']!)), 'mods: a switch for each mod and each of its grants, named');
  first.focus(); const down = fire(first, 'keydown', { key: ' ' }); await dom.idle(3);
  assert.ok(down.defaultPrevented, 'mods: Space is taken on a switch'); assert.equal(sent.length, n + 1, 'mods: one press, one message'); assert.equal(sent.at(-1)!.t, 'mod.set');
  assert.notEqual(sw()[0]!.attrs['aria-checked'], before, 'mods: Space flipped the first switch');
  const grant = sw()[1]!, gb = grant.attrs['aria-checked']; grant.focus(); fire(grant, 'keydown', { key: ' ' }); await dom.idle(3);
  assert.equal(sent.at(-1)!.t, 'mod.grant'); assert.notEqual(sw()[1]!.attrs['aria-checked'], gb, 'mods: and a grant');
  fire(sw()[1]!, 'keydown', { key: ' ' }); fire(sw()[0]!, 'keydown', { key: ' ' }); await dom.idle(3);   // back as it was
}
if (name === 'today') {   // the right side of a row: its agent, else its open pull request, else Start, which asks for a project while none is named
  const row = (key: string) => $$('.tk').find((r) => r.attrs['data-key'] === key)!, side = (key: string) => row(key).children.at(-1)!, n = sent.length;
  assert.deepEqual($$('.g').map((g) => g.textContent), ['Jobs due1', 'In progress1', 'In review1', 'To do2']);
  assert.deepEqual(['APP-1', 'APP-2', 'APP-3', 'APP-30'].map((k) => side(k).textContent), ['Open PR', 'Start', 'Start', 'Start']);
  deliver({ t: 'state', state: { ...structuredClone(base), threads: [{ ...structuredClone(base.threads[0]!), id: 'on-3', title: 'APP-3 Do it', status: 'needs' }] } }); await dom.idle(3);
  assert.match(side('APP-3').textContent, /needs you$/); assert.equal(side('APP-30').textContent, 'Start', 'today: APP-3 is not APP-30');
  press(side('APP-2')); await dom.idle(3); const pick = side('APP-2'); assert.equal(pick.tagName, 'SELECT'); assert.equal(sent.length, n, 'today: nothing starts before a project is named');   // one job is due: what was sent has no deadline any more
  assert.match($$('.jd')[0]!.textContent, /Deadline · <i>Cook<\/i>$/);
  pick.value = base.projects[0]!.id; fire(pick, 'change'); await dom.idle(3);
  assert.deepEqual(sent.at(-1), { t: 'ticket.start', key: 'APP-2', project: base.projects[0]!.id }); assert.match(row('APP-2').textContent, /<b>no<\/b>/, 'today: why it did not start');
  deliver({ t: 'state', state: structuredClone(base) }); await dom.idle(3);
  // the calendar: one button until there is one; a wrong address says so, a right one leaves nothing of itself
  const cal = () => $$('.top button').find((b) => b.textContent === 'Calendar')!, save = async (v: string) => { const i = $$('input')[0]!; i.value = v; fire(i.closest('form')!, 'submit'); await dom.idle(4); };
  assert.equal($$('.top button').length, 1); assert.equal($$('.ev').length + $$('.ag').length + $$('.hr').length, 0, 'today: no day line without a calendar');
  press(cal()); await dom.idle(3); assert.deepEqual($$('input').map((i) => i.attrs.type), ['password', 'password']);
  await save('bad'); assert.equal($$('.fd .bad')[0]!.textContent, '<b>not one</b>'); assert.equal($$('input')[0]!.value, 'bad', 'today: it can be put right');
  await save('good'); assert.equal($$('input').length, 0, 'today: the fields are gone'); assert.equal($$('.ev').length, 3); assert.equal($$('.day .k-btn').length, 1, 'today: one can be joined');
  press($$('.top button').find((b) => b.attrs['aria-label'] === 'Day after')!); await dom.idle(4); assert.equal($$('.next').length + $$('.now').length, 0, 'today: tomorrow has no now'); assert.equal($$('.soon .ag').length, 3);
  press($$('.top button').find((b) => b.textContent === 'Today')!); await dom.idle(4); assert.equal($$('.now').length, 1);
}
if (name === 'needs' && base.approvals.length) assert.equal($$('.hrow canvas.mark').length, base.approvals.length, 'needs: every approval row has its state mark');
// forged: not from the parent, or from another origin: the page does nothing
const marks = doc.body.textContent;
dom.message({ t: 'state', state: { ...base, threads: [] } }, {}); dom.message({ t: 'state', state: { ...base, threads: [] } }, parent, 'http://elsewhere.test');
assert.equal(doc.body.textContent, marks, 'a message from anywhere but the parent changes nothing');

// ---- presses and inputs, twice: the page changes between the passes
store.stopSim();
for (let pass = 0; pass < 2; pass++) {
  await press1(pass === 0);   // last first once, so a button under a card that the first presses remove is still pressed
  for (const input of $$('input, textarea')) {
    if (input.attrs.type === 'file' || input.hidden) continue;
    input.value = pass ? 'help' : 'hello <b>world</b>'; fire(input, 'input'); input.focus();
    const form = input.closest('form'); if (form) fire(form, 'submit');
    await dom.idle(2);
  }
  fire(doc, 'keydown', { key: 'Escape' }); fire(doc, 'click'); dom.run(0.5); await dom.idle(3);
}
for (const input of $$('input')) if (input.attrs.type === 'file') {   // the Mods page picks a file: good, too big, no source, wrong header
  for (const f of [{ name: 'mine.js', size: 20, text: '// @bakery {"title":"Mine","kind":"overlay"}\nconsole.log(1)' }, { name: 'big.js', size: 900000, text: 'x' }, { name: 'empty.js', size: 0, text: '' }, { name: 'odd.js', size: 9, text: '// @bakery {nope\nx' }]) {
    input.files = [{ name: f.name, size: f.size, webkitRelativePath: input.attrs.webkitdirectory === undefined ? '' : `mine/${f.name}`, text: async () => f.text }];   // a browser always gives the path, empty for a file by itself
    fire(input, 'change'); await dom.idle(4);
  }
  input.files = []; fire(input, 'change'); await dom.idle(2);
}
await press1(true);   // a mod the page just added can be removed
if (name === 'notepad') assert.equal($$('.nm')[0]?.textContent, '<i>Plan</i>', 'a title is text');
state(); dom.run(0.5); await dom.idle(3);

// ---- what the page must have said and not said, and left behind
for (const m of sent) assert.ok(can.has(m.t), `${name} sent ${m.t}`);
assert.deepEqual(dom.misses(), [], `${name}: an element id the code asked for is missing`);
assert.deepEqual(dom.noise, [], `${name}: the page warned or logged an error`);
assert.equal($$('b, img, script').filter((e) => !e.closest('head') && e.tag !== 'script').length, 0, `${name}: text from the shell became markup`);
const kinds = new Set(sent.map((m) => m.t));
console.log(`${name}: ok, sent ${[...kinds].join(' ') || 'nothing'} (${sent.length} messages)`);
process.exit(0);
