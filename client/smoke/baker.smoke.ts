// The ⌘K bar and the Baker widget, driven like a person would, against the real desktop (index.html + desktop.ts) in the stand-in DOM.
// Two runs, each in its own process: a browser (no app: no pop-out) and the app (a stand-in `window.bakery.baker` bridge and registry).
// It finds a throw, a control that does nothing, a placement that does not stick, and a log card that is missing or lies.
// It cannot tell how anything looks: the glass, the cards and where the dock sits are not checked.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { installDom, ROOT } from './dom.ts';
import type { Dom } from './dom.ts';

const SCENES = { browser: { width: 1440, height: 800 }, app: { width: 1440, height: 800 } } as const;
type Name = keyof typeof SCENES;

if (!process.argv[2]) {
  const self = fileURLToPath(import.meta.url);
  const runs: boolean[] = [];   // one after another: checks.sh says how many programs run at once
  for (const n of (Object.keys(SCENES) as Name[])) runs.push(await new Promise<boolean>((done) => {
    execFile(process.execPath, [self, n], { timeout: 280000, env: { ...process.env, NODE_NO_WARNINGS: '1' } }, (err, out, errOut) => { process.stdout.write(out + errOut); done(!err); });
  }));
  const ok = runs.every(Boolean);
  console.log(ok ? 'BAKER OK' : 'BAKER FAILED');
  process.exit(ok ? 0 : 1);
}

const name = process.argv[2] as Name;
const dom: Dom = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 20261202, ...SCENES[name] });
const { $, $$, run, press, fire, key, doc } = dom;
const ok = (s: string) => console.log(`${name}: ${s}`);
const g = globalThis as any;

// the app's side: the bridge (what the window sends, what it can hear) and a registry with one add that picks nothing
const sent: [string, any][] = [];
let hear: (t: string, v: unknown) => void = () => {};
const added: string[] = [];
let feed: (e: unknown) => void = () => {}, said: [string, unknown][] = [], sayReply: { ok: boolean; error?: string } = { ok: true };
const calls: unknown[][] = [];
const T0 = Date.now() - 60000;
const past = [{ t: 'agent.you', id: 'baker', seq: 1, ts: T0, text: 'open the map' }, { t: 'agent.text', id: 'baker', seq: 2, ts: T0 + 1, msg: 'm1', text: 'On it. **Done.**', done: true }, { t: 'agent.turn', id: 'baker', seq: 3, ts: T0 + 2, state: 'idle' }];
if (name === 'app') {
  g.bakery = {
    app: true, openProject: () => {}, closeProject: () => {}, home: () => {},
    baker: { send: (t: string, v: unknown) => { sent.push([t, v]); }, on: (cb: typeof hear) => { const old = hear; hear = (t, v) => { old(t, v); cb(t, v); }; }, history: async () => [], pending: async () => [], say: async (text: string, o: unknown) => { said.push([text, o]); return sayReply; } },
    agents: {   // the Baker's run (agent id 'baker'): its runtimes, the log it replays, the live events (feed), and what the widget asks of it (calls)
      runtimes: async () => ({ ok: true, data: [{ runtime: 'claude', ok: true, modes: ['ask', 'plan', 'auto', 'full'] }, { runtime: 'codex', ok: true, modes: ['ask', 'auto', 'full'] }] }),
      onEvent: (cb: (e: unknown) => void) => { feed = cb; }, replay: async () => ({ ok: true, data: past }),
      stop: async () => { calls.push(['stop']); return { ok: true }; }, set: async (_i: string, o: unknown) => { calls.push(['set', o]); return { ok: true }; },
      answer: async (_i: string, ask: string, d: string) => { calls.push(['answer', ask, d]); return { ok: true }; },
    },
    repos: { list: async () => ({ ok: true, data: [] }), add: async () => { added.push('add'); return { ok: true, data: { id: 'acme', name: 'acme', path: '/x/acme', color: 'lcyan' } }; }, remove: async (id: string) => { added.push('remove ' + id); return { ok: true }; }, onChange: () => {} },
  };
}

const store = await import('../store.ts');
const actions = await import('../actions.ts');
await import('../desktop.ts');
dom.settle(); await dom.idle(); run(3);
const catalogSent = sent.filter(([t]) => t === 'catalog');
store.stopSim();   // the demo feed rests: the approvals and the log are the ones the checks make

const S = () => store.getState();
const winOf = (id: string) => doc.querySelector(`.win[data-id="${id}"]`);
const chip = (id: string) => $(`#shelf [data-id="${id}"]`);
const prefs = () => JSON.parse(dom.store.get('bakery.baker.v1') ?? 'null');
const cards = () => $$('.win[data-id="baker"] .bkp-card');
const barEl = () => $('.cb');
const shown = () => !barEl().hidden;
const rows = () => $$('.cb-row');
const rowKeys = () => rows().map((r) => r.attrs['data-key']);
const picked = () => rows().find((r) => r.attrs['aria-selected'] === 'true')?.attrs['data-key'];
const cmdK = () => fire(doc, 'keydown', { key: 'k', metaKey: true });
const type = (text: string) => { const i = $('.cb-input'); i.value = text; fire(i, 'input'); };
const pill = (k: string) => $(`.cb-form [data-k="${k}"]`);
const choose = (k: string, value: string) => { press(pill(k)); press($(`.k-menu [data-value="${value}"]`)); };
const clean = (el: any, what: string) => assert.ok(!/undefined|NaN|\[object/.test(el.textContent), `${what} shows undefined or NaN: ${el.textContent}`);
const left = (id: string) => parseFloat(winOf(id)!.style.left);

// ---- the widget starts hidden, and the chip in the task bar is its way in
assert.ok(winOf('baker') && winOf('baker')!.hidden, 'the Baker starts away');
assert.equal(chip('baker').attrs['data-state'], 'min');
assert.equal($$('.win[data-id="baker"] .bar').length, 0, 'no title bar: its head is the bar');
assert.equal($$('.win[data-id="baker"] input, .win[data-id="baker"] textarea').length, name === 'app' ? 1 : 0, 'a composer only where the Baker can answer: the app');
assert.equal(prefs()?.place ?? 'dock', 'dock');

// ---- the ⌘K bar: open, filter, move, Esc
assert.ok(!shown(), 'the bar starts shut');
cmdK(); assert.ok(shown(), '⌘K opens it'); assert.equal(doc.activeElement, $('.cb-input'), 'the keyboard is in its field');
const listed = actions.actions();
assert.deepEqual(rowKeys().slice(0, -1), listed.map((a) => a.id), 'every action that can run now, in order');
assert.equal(rowKeys().at(-1), 'ask', 'the last row is Ask Baker');
assert.match(rows().at(-1)!.textContent, /Ask Baker/);
assert.equal(picked(), listed[0]!.id, 'the first row is chosen');
for (const r of rows()) assert.ok(r.querySelector('svg'), `${r.attrs['data-key']} has its glyph`);
const caps = Object.fromEntries(rows().map((r) => [r.attrs['data-key'], r.querySelector('.cb-kbd')!.textContent]));
assert.equal(caps['agent.add'], '⇧⌘A', 'an action with a key shows its keycap'); assert.equal(caps['space.add'], '');
assert.equal(caps['project.add'], name === 'app' ? '⇧⌘N' : undefined);
clean(barEl(), 'the bar');
type('space');
assert.deepEqual(rowKeys(), ['space.add', 'space.delete', 'nav.space', 'ask'], 'typing narrows the list by title words');
type('new sp'); assert.deepEqual(rowKeys(), ['space.add', 'ask']);
key($('.cb-box'), 'ArrowDown'); assert.equal(picked(), 'ask'); key($('.cb-box'), 'ArrowDown'); assert.equal(picked(), 'space.add', 'it wraps');
key($('.cb-box'), 'ArrowUp'); assert.equal(picked(), 'ask');
key($('.cb-box'), 'Escape'); assert.ok(!shown(), 'Esc closes it'); assert.ok(doc.activeElement !== $('.cb-input'));
cmdK(); assert.equal($('.cb-input').value, '', 'it opens clean'); cmdK(); assert.ok(!shown(), '⌘K shuts it too');
// a desk window's page keeps its keys from the desk: its ⌘K still reaches the bar
{
  const cw = (winOf('machines')!.querySelector('iframe') as any).contentWindow;
  fire(cw, 'keydown', { key: 'k', metaKey: true }); assert.ok(shown(), '⌘K from inside a window page');
  key($('.cb-box'), 'Escape'); assert.ok(!shown());
}
// the active row is told to assistive tech
cmdK(); assert.equal($('.cb-input').attrs['aria-activedescendant'], rows()[0]!.attrs.id); key($('.cb-box'), 'ArrowDown');
assert.equal($('.cb-input').attrs['aria-activedescendant'], rows()[1]!.attrs.id); key($('.cb-box'), 'Escape');
ok('bar ok');

// ---- an action with arguments: its form is in the bar; a pick is a kit pill; Run logs one card
cmdK(); type('new space'); key($('.cb-box'), 'Enter'); await dom.idle();
assert.ok(shown() && !$('.cb-form').hidden && $('.cb-rows').hidden, 'Enter opens its arguments in the bar');
assert.equal($('.cb-title').textContent, 'New space');
assert.equal($$('.cb-form .cb-f').filter((l) => !l.hidden).flatMap((l) => l.querySelectorAll('.k-sel')).length, 1, 'a pick is the kit pill (a made-up project asks for no name and no branch: those lines are hidden)');
assert.equal($('.cb-form [data-k="cb-project"]').attrs['aria-label'], 'Project: Choose');
assert.equal($('.cb-form [data-key="run"]').disabled, true, 'Run waits for the required pick');
press($('.cb-form [data-key="run"]')); assert.ok(shown(), 'a press on a waiting Run does nothing');
const spaces0 = S().spaces.length, log0 = actions.log().length;
choose('cb-project', 'shop-site');
assert.equal($('.cb-form [data-k="cb-project"]').attrs['aria-label'], 'Project: shop-site');
assert.equal($('.cb-form [data-key="run"]').disabled, false);
press($('.cb-form [data-key="run"]')); await dom.idle(); run(0.3);
assert.ok(!shown(), 'running closes the bar');
assert.equal(S().spaces.length, spaces0 + 1, 'the space was made');
assert.equal(actions.log().length, log0 + 1);
const made = actions.log().at(-1)!;
assert.deepEqual([made.id, made.by, made.ok, made.args], ['space.add', 'you', true, { project: 'shop-site' }]);
ok('args form ok');

// ---- the widget: open from the chip, docked, with the card
press(chip('baker')); run(0.4);
const w = winOf('baker')!;
assert.ok(!w.hidden, 'the chip opens the widget'); assert.ok(w.classList.contains('docked'), 'docked by default');
assert.equal(chip('baker').attrs['data-state'], 'open');
assert.deepEqual([parseFloat(w.style.width), parseFloat(w.style.height), left('baker'), parseFloat(w.style.top)], [420, $('#desk').clientHeight, 1440 - 420, 0], 'the right edge of the desk, 420 px wide');
assert.equal(cards().length, 1); const card = cards()[0]!;
assert.equal(card.attrs['data-id'], 'space.add');
assert.match(card.querySelector('b')!.textContent, /New space/); assert.match(card.querySelector('.bkp-tg')!.textContent, /shop-site/, 'the exact target is in the black box');
assert.match(card.querySelector('.mono')!.textContent, /^\d\d:\d\d$/, 'its time');
assert.ok(card.querySelector('.g-ok'), 'its state glyph is done');
assert.ok(card.querySelector('.bkp-go'), 'it has a go-to'); assert.equal(card.querySelector('.bkp-go')!.attrs.title, `Go to ${made.go![1]}`);
clean(w, 'the widget');
// the desk shrinks: a window at its default right-edge gap sits clear of the dock
assert.ok(left('machines') + parseFloat(winOf('machines')!.style.width) <= 1440 - 420, 'windows do not hide under the dock');
// the head: the Baker, what waits, the placement buttons, the menu
const head = w.querySelector('.bkp-head')!;
assert.match(head.textContent, /Baker/);
const waiting = () => w.querySelector('.bkp-wait')!;
assert.equal(waiting().hidden, S().approvals.length === 0); assert.match(waiting().textContent, new RegExp(`Waiting ${S().approvals.length}`));
const places = () => $$('.win[data-id="baker"] .k-seg [role="radio"]').map((b) => `${b.attrs['data-k']}:${b.attrs['aria-checked']}`);
assert.deepEqual(places(), name === 'app' ? ['dock:true', 'float:false', 'pop:false'] : ['dock:true', 'float:false'], 'a browser has no window to pop out into');
// a store tick leaves the cards and the keyboard where they are
{
  const u = card.querySelector('.k-btn')!; u.focus();
  const sid = store.addSpace('shop-site')!; run(0.2);
  assert.equal(doc.activeElement, u, 'focus stays on Undo while the store changes'); assert.equal(cards()[0], card);
  store.deleteSpace(sid); run(0.2);
}
// the Undo on the card takes the space back
press(card.querySelector('.k-btn')!); await dom.idle(); run(0.2);
assert.equal(S().spaces.length, spaces0, 'Undo took the space back');
assert.ok(cards()[0]!.querySelector('.g-stop') && !cards()[0]!.querySelector('.k-btn'), 'the card shows it was undone and keeps no Undo');
// the go-to opens the thing: an agent card
{
  const e = await actions.run('agent.add', { space: 'hub' }); run(0.2);
  const c = cards().at(-1)!; assert.equal(c.attrs['data-id'], 'agent.add');
  press(c.querySelector('.bkp-go')!); run(1);
  assert.equal(S().current, e.go![1], '↗ goes to the agent');
  await actions.undo(e.n);
}
// a failing action is a card with ✗ and its reason
{
  await actions.run('space.add', { project: 'nope' }); run(0.2);
  const c = cards().at(-1)!; assert.ok(c.classList.contains('bad') && c.querySelector('.g-bad'), 'a failure is shown as one'); assert.match(c.querySelector('.bkp-tg')!.textContent, /no room|nope/);
  assert.ok(!c.querySelector('.bkp-go'), 'and has nowhere to go');
}
// Baker's own runs say so; yours do not
{
  await actions.run('space.add', { project: 'shop-site' }, 'baker'); run(0.2);
  const c = cards().at(-1)!; assert.ok(c.classList.contains('baker'), "a card of Baker's is marked"); assert.equal(c.querySelector('.bkp-by')!.textContent, 'Baker');
  assert.ok(!cards()[0]!.querySelector('.bkp-by'), 'yours are not');
}
ok('widget ok');

// ---- Waiting follows the approvals, and its chip jumps to the oldest
{
  const n = S().approvals.length; assert.ok(n >= 1);
  const first = S().approvals[0]!;
  press(waiting()); run(1);
  assert.equal(S().current, first.thread, 'the chip goes to the oldest request');
  store.resolveApproval(first.id, 'deny'); run(0.3);
  assert.equal(S().approvals.length, n - 1);
  assert.match(waiting().textContent, new RegExp(`Waiting ${n - 1}`));
  for (const a of [...S().approvals]) store.resolveApproval(a.id, 'deny'); run(0.3);
  assert.ok(waiting().hidden, 'nothing waits: the chip goes');
}
ok('waiting ok');

// ---- the ask row, and ⇧⌘ keys
cmdK(); type('make me a coffee'); assert.deepEqual(rowKeys(), ['ask'], 'nothing matches: only Ask Baker'); assert.equal(picked(), 'ask');
key($('.cb-box'), 'Enter'); await dom.idle(); run(0.2);
assert.ok(!shown(), 'Ask Baker closes the bar'); assert.equal($('.win[data-id="baker"] .bkp').attrs['data-draft'], 'make me a coffee', 'and hands the words to the widget');
cmdK(); type('space'); key($('.cb-box'), 'Enter', { metaKey: true }); assert.ok(!shown(), '⌘Enter asks whatever is chosen'); assert.equal($('.win[data-id="baker"] .bkp').attrs['data-draft'], 'space');
fire(doc, 'keydown', { key: 'A', metaKey: true, shiftKey: true }); assert.ok(shown() && $('.cb-title').textContent === 'New agent', '⇧⌘A opens New agent');
key($('.cb-box'), 'Escape');
fire(doc, 'keydown', { key: 'N', metaKey: true }); assert.ok(!shown(), 'a key needs ⇧');
ok('keys ok');

if (name === 'app') {
  // ---- the Baker's run: the composer, its words among the cards, the gate's cards, its own asks, and the desk running its calls
  const w = winOf('baker')!;
  const ta = () => w.querySelector('.bkp-comp .ta')!, errBox = () => w.querySelector('.bkp-comp .cerr')!;
  const items = () => $$('.win[data-id="baker"] .bkp-log > *');
  assert.equal(w.querySelectorAll('.bkp-comp').length, 1, 'one composer');
  assert.equal(w.querySelector('.bkp-comp [data-k="runtime"]')!.attrs['aria-label'], 'Runtime: Claude Code', 'the runtime pill, Claude Code to begin with');
  assert.equal(w.querySelector('.bkp-comp [data-k="mode"]')!.attrs['aria-label'], 'Mode: Ask', 'and Ask');
  assert.ok(w.querySelector('.bkp-comp [data-k="stop"]')!.hidden, 'Stop only while it works');
  // what the log replayed: your line and the Baker's text, in the timeline
  assert.ok(items().some((x) => x.classList.contains('you') && /open the map/.test(x.textContent)), 'your words are in the timeline');
  assert.ok(items().some((x) => x.classList.contains('md') && /On it\. Done\./.test(x.textContent)), "the Baker's words too");
  assert.ok(items().findIndex((x) => x.classList.contains('you')) < items().findIndex((x) => x.classList.contains('bkp-card')), 'an older line comes before the newer cards');
  clean(w, 'the widget with the run');
  // sending: the words and the pills go to the app, the field empties; a refusal gives the words back and says why
  ta().value = 'make a space'; press(w.querySelector('.bkp-comp [data-k="send"]')!); await dom.idle();
  assert.deepEqual(said, [['make a space', { runtime: 'claude', mode: 'ask' }]]); assert.equal(ta().value, '');
  sayReply = { ok: false, error: 'Bun not found' };
  ta().value = 'again'; fire(ta(), 'keydown', { key: 'Enter' }); await dom.idle();
  assert.equal(ta().value, 'again', 'the words are back'); assert.equal(errBox().textContent, 'Bun not found'); assert.ok(!errBox().hidden);
  sayReply = { ok: true }; ta().value = ''; fire(ta(), 'input'); assert.ok(errBox().hidden);
  // the pills: a mode the runtime has, and a runtime that has not the mode falls back to Ask
  calls.length = 0;
  press(w.querySelector('.bkp-comp [data-k="mode"]')!); press($('.k-menu [data-value="plan"]'));
  assert.deepEqual(calls, [['set', { mode: 'plan' }]], 'a run that is going takes the mode at once');
  press(w.querySelector('.bkp-comp [data-k="runtime"]')!); press($('.k-menu [data-value="codex"]'));
  assert.equal(w.querySelector('.bkp-comp [data-k="mode"]')!.attrs['aria-label'], 'Mode: Ask', 'Codex has no Plan: back to Ask');
  assert.deepEqual(JSON.parse(dom.store.get('bakery.baker.pills.v1')!), { runtime: 'codex', mode: 'ask' }, 'the pills are remembered');
  ta().value = 'hi'; press(w.querySelector('.bkp-comp [data-k="send"]')!); await dom.idle();
  assert.deepEqual(said.at(-1), ['hi', { runtime: 'codex', mode: 'ask' }]);
  // live events: its text appears, a tool of its own is not a tool line (it is the action card), another tool is; Stop shows while it works
  feed({ t: 'agent.turn', id: 'baker', seq: 4, ts: Date.now(), state: 'working' });
  feed({ t: 'agent.text', id: 'baker', seq: 5, ts: Date.now(), msg: 'm2', text: 'Looking.', done: true });
  feed({ t: 'agent.tool', id: 'baker', seq: 6, ts: Date.now(), call: 'c1', name: 'mcp__bakery__bakery_call', kind: 'other', title: 'bakery_call', input: { id: 'x' } });
  feed({ t: 'agent.tool', id: 'baker', seq: 7, ts: Date.now(), call: 'c2', name: 'Bash', kind: 'run', title: 'ls', input: { command: 'ls' } });
  feed({ t: 'agent.text', id: 'baker', seq: 8, ts: Date.now(), msg: 'x', text: 'ignored: another agent', done: true, ...{ id: 'someone-else' } });
  run(0.2);
  assert.ok(items().some((x) => /Looking\./.test(x.textContent)));
  assert.equal(w.querySelectorAll('.tcard').length, 1, 'one tool line: Bash, not its own call'); assert.match(w.querySelector('.tcard')!.textContent, /ls/);
  assert.ok(!items().some((x) => /another agent/.test(x.textContent)), 'only its own events');
  assert.ok(!w.querySelector('.bkp-comp [data-k="stop"]')!.hidden, 'Stop while it works'); assert.ok(w.querySelector('.bkp-now'), 'what it does now');
  calls.length = 0; press(w.querySelector('.bkp-comp [data-k="stop"]')!); assert.deepEqual(calls, [['stop']]);
  feed({ t: 'agent.tool', id: 'baker', seq: 9, ts: Date.now(), call: 'c2', name: 'Bash', kind: 'run', title: 'ls', input: { command: 'ls' } });
  feed({ t: 'agent.result', id: 'baker', seq: 10, ts: Date.now(), call: 'c2', ok: true, output: 'a' }); feed({ t: 'agent.turn', id: 'baker', seq: 11, ts: Date.now(), state: 'idle' }); run(0.2);
  assert.ok(w.querySelector('.bkp-comp [data-k="stop"]')!.hidden && !w.querySelector('.bkp-now'));
  // its own ask (a command it wants to run): the agent pane's card, and Waiting counts it
  const waiting0 = S().approvals.length;
  feed({ t: 'agent.ask', id: 'baker', seq: 12, ts: Date.now(), ask: 'k1', kind: 'command', title: 'Run ls', command: 'ls -la' }); run(0.2);
  assert.equal(w.querySelectorAll('.acard[data-ask="k1"]').length, 1); assert.match(w.querySelector('.acard[data-ask="k1"] .cmd')!.textContent, /ls -la/);
  assert.match(waiting().textContent, new RegExp(`Waiting ${waiting0 + 1}`), 'Waiting counts its asks');
  calls.length = 0; press(w.querySelector('.acard[data-ask="k1"] [data-decide="allow"]')!); await dom.idle();
  assert.deepEqual(calls, [['answer', 'k1', 'allow']]);
  feed({ t: 'agent.asked', id: 'baker', seq: 13, ts: Date.now(), ask: 'k1', decision: 'allow' }); run(0.2);
  assert.equal(w.querySelectorAll('.acard[data-ask]').length, 0);
  // the gate's card: it is an approval of the store too, Allow and Deny send the owner's answer, and the server's word takes it away
  sent.length = 0;
  hear('need', { card: 'bk1', id: 'settings.set', title: 'Change setting', risk: 'write', args: { setting: 'calm', value: 'on' }, at: Date.now() }); run(0.2);
  const need = w.querySelector('.acard[data-card="bk1"]')!;
  assert.ok(need, 'a card'); assert.match(need.textContent, /Change setting/); assert.match(need.querySelector('.cmd')!.textContent, /calm/); assert.match(need.textContent, /write/);
  assert.ok(S().approvals.some((a) => a.id === 'bk:bk1' && a.thread === 'baker'), 'the store has it as an approval');
  assert.match(waiting().textContent, new RegExp(`Waiting ${waiting0 + 1}`));
  press(need.querySelector('[data-decide="allow"]')!); assert.deepEqual(sent.at(-1), ['answer', { card: 'bk1', allow: true }]);
  assert.ok(w.querySelector('.acard[data-card="bk1"]'), 'the card stays until the app says it was answered');
  hear('done', { card: 'bk1', allow: true }); run(0.2);
  assert.ok(!w.querySelector('.acard[data-card="bk1"]') && !S().approvals.some((a) => a.id === 'bk:bk1'), 'then it goes');
  hear('need', { card: 'bk2', id: 'git.push', title: 'Push', risk: 'run', args: { project: 'bakery-hq' }, at: Date.now() }); run(0.2);
  sent.length = 0; store.resolveApproval('bk:bk2', 'deny'); assert.deepEqual(sent.at(-1), ['answer', { card: 'bk2', allow: false }], 'Y and N and the Needs You window answer it too');
  const log1 = actions.log().length;
  hear('done', { card: 'bk2', allow: false }); run(0.2);
  assert.equal(actions.log().length, log1 + 1); assert.deepEqual([actions.log().at(-1)!.id, actions.log().at(-1)!.by, actions.log().at(-1)!.ok, actions.log().at(-1)!.text], ['git.push', 'baker', false, 'denied by the owner'], 'a denied call is in the log, as the Baker\'s');
  hear('done', { card: 'nope', allow: false }); hear('need', { card: 5 }); hear('need', null); run(0.1);
  // the desk runs what the tool server forwards, as Baker's, and tells the app what came of it
  sent.length = 0;
  hear('call', { rid: 'r1', id: 'nav.project', args: { project: 'shop-site', stray: 'x' } }); await dom.idle(); run(0.2);
  assert.deepEqual(sent.filter(([t]) => t === 'result'), [['result', { rid: 'r1', ok: true, text: 'shop-site' }]]);
  assert.deepEqual([actions.log().at(-1)!.id, actions.log().at(-1)!.by, actions.log().at(-1)!.args], ['nav.project', 'baker', { project: 'shop-site' }]);
  sent.length = 0; hear('call', { rid: 'r2', id: 'nope.nothing', args: {} }); await dom.idle();
  assert.deepEqual(sent.filter(([t]) => t === 'result'), [['result', { rid: 'r2', ok: false, text: 'unknown action nope.nothing' }]]);
  hear('call', { rid: 3 }); hear('call', 'x'); await dom.idle();
  // the catalog it gave the app at boot: every action that could run, with risk and arguments, and the options that need no waiting
  const cat = (catalogSent.at(-1)![1] as any[]);
  assert.ok(cat.every((c) => actions.find(c.id)), 'only actions the registry has');
  assert.ok(['nav.project', 'window.open', 'settings.set', 'space.add'].every((id) => cat.some((c) => c.id === id)), 'the desk\'s own and the store\'s');
  assert.ok(cat.every((a) => ['read', 'write', 'run', 'destructive'].includes(a.risk) && Array.isArray(a.args)), 'every action has a risk');
  assert.deepEqual(cat.find((a) => a.id === 'nav.project').args[0].options.map((o: any) => o.value), S().projects.map((p) => p.id), 'a pick brings its options');
  assert.equal(cat.find((a) => a.id === 'approval.resolve')?.ask ?? true, true);
  ok('baker run ok');
}

// ---- the three places
{
  const seg = (k: string) => $(`.win[data-id="baker"] .k-seg [data-k="${k}"]`);
  // float: a desk window, with its own frame, dragged by its head
  press(seg('float')); run(0.4);
  assert.ok(!winOf('baker')!.classList.contains('docked') && !winOf('baker')!.hidden, 'float: a desk window');
  assert.equal(prefs().place, 'float', 'remembered');
  assert.deepEqual([left('baker'), parseFloat(winOf('baker')!.style.width), parseFloat(winOf('baker')!.style.height)], [600, 420, 560]);
  assert.ok(left('machines') > 1440 - 420 - 10, 'and the desk has its width back');
  const hd = winOf('baker')!.querySelector('.bkp-head')!;
  fire(hd, 'pointerdown', { clientX: 700, clientY: 70, buttons: 1, button: 0 }); fire(hd, 'pointermove', { clientX: 640, clientY: 100, buttons: 1 }); fire(hd, 'pointerup', { clientX: 640, clientY: 100 });
  assert.equal(left('baker'), 540, 'its head drags it'); assert.equal(Math.round(JSON.parse(dom.store.get('bakery.layout.v1')!).wins.baker.x), 540);
  fire(winOf('baker')!, 'keydown', { key: 'ArrowRight', altKey: true }); assert.equal(left('baker'), 560, 'Alt+Arrow moves a floating one');
  assert.deepEqual(places().slice(0, 2), ['dock:false', 'float:true']);
  // back to the dock: the same widget, the same log
  const n = cards().length;
  press(seg('dock')); run(0.4);
  assert.ok(winOf('baker')!.classList.contains('docked')); assert.equal(prefs().place, 'dock'); assert.equal(left('baker'), 1440 - 420); assert.equal(cards().length, n, 'the log is the same');
  fire(winOf('baker')!, 'keydown', { key: 'ArrowRight', altKey: true }); assert.equal(left('baker'), 1440 - 420, 'a docked one stays on its edge');
  // the width: the left edge drags it
  const grab = winOf('baker')!.querySelector('.bkp-resize')!;
  fire(grab, 'pointerdown', { clientX: 1020, buttons: 1, button: 0 }); fire(grab, 'pointermove', { clientX: 960, buttons: 1 }); fire(grab, 'pointerup', { clientX: 960 });
  assert.equal(parseFloat(winOf('baker')!.style.width), 480, 'the edge drags the width'); assert.equal(left('baker'), 1440 - 480); assert.equal(prefs().w, 480);
  fire(grab, 'pointerdown', { clientX: 960, buttons: 1, button: 0 }); fire(grab, 'pointermove', { clientX: -2000, buttons: 1 }); fire(grab, 'pointerup', {});
  assert.equal(prefs().w, 640, 'and stops at 640'); fire(grab, 'pointerdown', { clientX: 0, buttons: 1, button: 0 }); fire(grab, 'pointermove', { clientX: 4000, buttons: 1 }); fire(grab, 'pointerup', {}); assert.equal(prefs().w, 320, 'and at 320');
  fire(grab, 'pointerdown', { clientX: 1120, buttons: 1, button: 0 }); fire(grab, 'pointermove', { clientX: 1020, buttons: 1 }); fire(grab, 'pointerup', {}); assert.equal(prefs().w, 420);
  // the chip shuts and opens it where it sits
  press(chip('baker')); run(0.4); assert.ok(winOf('baker')!.hidden, 'the chip shuts it'); assert.ok(left('machines') > 0);
  press(chip('baker')); run(0.4); assert.ok(!winOf('baker')!.hidden && winOf('baker')!.classList.contains('docked'));
  // ⋯: Clear log, Close
  press($('.win[data-id="baker"] .bkp-more')); assert.deepEqual($$('.bkp-menu .k-mi').map((m) => m.attrs['data-key']), ['clear', 'close']);
  sent.length = 0;
  press($('.bkp-menu [data-key="clear"]')); assert.equal(cards().length, 0, 'Clear log empties the view');
  if (name === 'app') assert.deepEqual(sent, [['clear', undefined]], 'and every window, the app\'s copy too');
  press($('.win[data-id="baker"] .bkp-more')); key($('.bkp-menu'), 'Escape'); assert.equal($$('.bkp-menu').length, 0, 'Esc shuts the menu');
}
ok('places ok');

if (name === 'app') {
  // ---- the pop-out: the bridge carries it; the widget is hidden here while it is its own window
  sent.length = 0;
  const seg = (k: string) => $(`.win[data-id="baker"] .k-seg [data-k="${k}"]`);
  assert.deepEqual(places(), ['dock:true', 'float:false', 'pop:false']);
  press(seg('pop')); run(0.4);
  assert.deepEqual(sent.filter(([t]) => t === 'pop'), [['pop', { on: true, focus: true }]], 'a click asks the app for the window, with focus');
  assert.ok(winOf('baker')!.hidden, 'it leaves the desk'); assert.equal(prefs().place, 'pop');
  assert.equal(chip('baker').attrs['data-state'], 'closed', 'until the app says the window is up, the chip is an outline');
  hear('popped', true); run(0.2);
  assert.equal(chip('baker').attrs['data-state'], 'open', 'the chip stands for the window'); assert.equal(prefs().up, true, 'up: it comes back at launch');
  sent.length = 0;
  press(chip('baker')); assert.deepEqual(sent, [['pop', { on: false, focus: false }]], 'the chip shuts the window');
  hear('popped', false); run(0.2);
  assert.deepEqual([prefs().place, prefs().up], ['pop', false], 'a shut window keeps its place and is not reopened at launch'); assert.ok(winOf('baker')!.hidden, 'the desk shows none');
  assert.equal(chip('baker').attrs['data-state'], 'closed');
  sent.length = 0;
  press(chip('baker')); assert.deepEqual(sent, [['pop', { on: true, focus: true }]], 'the chip opens it where it was: its own window');
  hear('popped', true); run(0.2);
  sent.length = 0;
  // what the popped window asks of home
  hear('place', 'float'); run(0.4); assert.ok(!winOf('baker')!.hidden && !winOf('baker')!.classList.contains('docked'), 'the popped window can move it back to the desk'); assert.equal(prefs().place, 'float');
  assert.deepEqual(sent.at(-1), ['pop', { on: false, focus: false }], 'and the window is shut');
  hear('place', 'pop'); assert.equal(prefs().place, 'float', 'only dock and float are asked for');
  hear('go', ['thread', 'hub-core']); run(1); assert.equal(S().current, 'hub-core', 'a go from the popped window goes');
  hear('go', ['thread']); hear('go', 5); hear('nonsense', 1); assert.equal(S().current, 'hub-core');
  hear('ask', 'from a project'); run(0.2); assert.equal($('.win[data-id="baker"] .bkp').attrs['data-draft'], 'from a project', 'words asked from another window reach the widget');
  // an entry from another window shows here with its own Undo, which is asked of that window
  sent.length = 0;
  hear('entry', { n: 'p:1', id: 'window.open', title: 'Open window', args: { window: 'map' }, by: 'you', at: Date.now(), ok: true, text: 'Estate open', canUndo: true }); run(0.2);
  const c = cards().find((x) => x.attrs['data-n'] === 'p:1')!; assert.ok(c, 'it is a card');
  press(c.querySelector('.k-btn')!); assert.deepEqual(sent, [['undo', 'p:1']]);
  // the bar's new project: an add, then its undo
  sent.length = 0;
  cmdK(); type('new project'); assert.equal(picked(), 'project.add'); key($('.cb-box'), 'Enter'); await dom.idle(); run(0.2);
  assert.ok(!shown() && added.join() === 'add', 'a picker action runs straight away');
  const e = actions.log().at(-1)!; assert.deepEqual([e.id, e.ok, e.canUndo], ['project.add', true, true]);
  assert.ok(sent.some(([t, v]) => t === 'entry' && v.n === e.n && !('undo' in v)), 'and it was shared with the other windows');
  await actions.undo(e.n); assert.deepEqual(added, ['add', 'remove acme'], 'undo forgets the project');
  ok('pop-out ok');
}

assert.equal(dom.animating(), 0, 'every animation ended');
assert.deepEqual(dom.noise, [], 'no warning or error');
ok('ok');
