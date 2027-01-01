// Drives the agent pane inside the real desktop (index.html + desktop.ts) against the stand-in DOM, like a person would:
// the one header row (mark, title, runtime, machine away from home, review), the timeline transcript, the approval dock (buttons, Y and N), what it does, the agents it
// manages, the jump-to-latest button, the composer (Enter, Shift+Enter, Send, runtime, Stop with its second press) and the header
// menu (Delete session with its second press, Escape, a press outside).
// Three runs, each in its own process: a wide screen, a phone, and reduced motion. It cannot tell how anything looks, or whether a
// button click submits a form (the pane has no form for that reason). The stand-in has no scroll geometry, so the scroll test gives
// the transcript one by hand.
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
  console.log(ok ? 'AGENT OK' : 'AGENT FAILED');
  process.exit(ok ? 0 : 1);
}

const name = process.argv[2] as Name;
const cfg = SCENES[name];
const phone = name === 'phone';
const dom: Dom = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 20261130, ...cfg });
const { $, $$, run, press, fire, key, doc } = dom;
const store = await import('../store.ts');
const { guardOf } = await import('../agent-pane.ts');
const S = () => store.getState();
const mark = (s: string) => console.log(`${name}: ${s}`);

await import('../desktop.ts');
dom.settle(); await dom.idle(); run(3);
store.stopSim();   // the demo feed rests: only what this file does changes the store

const side = $('#side');
const agentRow = (id: string) => side.querySelectorAll('[data-thread]').find((b) => b.dataset.thread === id)!;
const panelWin = () => doc.querySelector('.win[data-id="space"]');
const isOut = () => !!panelWin() && !panelWin()!.hidden;
const open = (id: string) => {   // an agent row: its space comes out with its tab in front
  if (phone && side.hidden) press($('#spaces'));
  press(agentRow(id)); run(1);
  assert.ok(isOut(), `${id}: the panel is out`);
  return pane(id);
};
const pane = (id: string) => {
  const p = panelWin()!.querySelectorAll('.apane').find((x) => x.attrs['data-thread'] === id);
  assert.ok(p, `${id}: its pane is on screen`);
  return p!;
};
const q = (p: any, sel: string) => { const e = p.querySelector(sel); assert.ok(e, `no ${sel} in the pane`); return e; };
const head = (p: any) => p.closest('.pane')!;
const hdr = (id: string) => q(head(pane(id)), '.phd');   // the pane's one header row
const rows = (p: any) => p.querySelectorAll('.alog > div');
const menuBtn = (id: string) => q(head(pane(id)), '[data-k="menu"]');
const guards = () => $$('.win.guard').map((w) => w.attrs['data-id']);
const lines = (id: string) => S().threads.find((t) => t.id === id)!.lines;
const typeIn = (ta: any, text: string) => { ta.value = text; fire(ta, 'input'); };
const rowText = (p: any) => rows(p).map((r: any) => r.textContent);

// ---- the transcript: one row per line, the person's, the agent's and the tools', with the approval card last
{
  const p = open('review-inbox');
  assert.deepEqual(rowText(p), lines('review-inbox').map((l) => (l.kind === 'you' || l.kind === 'agent' ? l.text : `${l.label ?? ''} ${l.text}${l.good ? ' ' + l.good : ''}${l.bad ? ' ' + l.bad : ''}`)), 'a row for each line');
  assert.equal(p.querySelectorAll('.alog .acard').length, 0, 'no decision card in the transcript');
  assert.equal(p.querySelectorAll('.adock .acard').length, 1, 'one decision card, in the dock');
  assert.ok(p.querySelector('.adock').nextElementSibling.classList.contains('comp'), 'right above the composer');
  assert.match(q(p, '.adock .acard').textContent, /git reset --hard origin\/main/);
  assert.equal(q(p, '[data-decide="allow"]').attrs.title, 'Y'); assert.equal(q(p, '[data-decide="deny"]').attrs.title, 'N');
  assert.ok(!rows(p).some((r: any) => /^You>/.test(r.textContent)), 'no You> prefix');
  assert.deepEqual(rows(p).map((r: any) => r.classList.contains('you')), lines('review-inbox').map((l) => l.kind === 'you'), 'the person\'s lines are the boxed ones');
  assert.ok(guards().includes('space'), 'the panel is guarded while the card shows');
  for (const t of S().threads) {
    const pn = panelWin()!.querySelectorAll('.apane').find((x) => x.attrs['data-thread'] === t.id);
    if (pn) assert.equal(pn.querySelectorAll('[data-decide]').length > 0, guardOf(S(), t.id), `${t.id}: guardOf matches what is drawn`);
  }
  assert.ok(!$$('.apane img, .apane script').length, 'nothing but text nodes');
  mark('transcript ok');

  // the one header: the mark, the title, the runtime as a small word, the machine only away from home, the review at the right; no status word, no project, no space
  assert.equal(head(p).querySelectorAll('.phd').length, 1, 'one header row'); assert.ok(!p.querySelector('.idn'), 'no identity strip in the body');
  const idn = q(hdr('review-inbox'), '.idn'), t0 = S().threads.find((t) => t.id === 'review-inbox')!;
  assert.equal(q(idn, 'canvas.mark').attrs['data-state'], 'needs'); assert.match(q(idn, '.amark').attrs.title, /needs you/, 'the mark names its state'); assert.equal(q(idn, '.amark').tagName, 'SPAN', 'and is no button');
  assert.match(q(idn, '.atitle').textContent, /\S/); assert.ok(!/needs you|working|idle/.test(idn.textContent), 'no status word in the header');
  assert.ok(!idn.querySelector('.art'), 'the program mark is not in the bar');
  assert.deepEqual(idn.querySelectorAll('.k-chip').map((c: any) => c.attrs['data-k']), ['link-machine'], 'only the machine, because it is not this one'); assert.equal(q(idn, '.k-chip').textContent, t0.machine);
  assert.ok(!idn.querySelector('[data-k="link-project"], [data-k="link-space"]'), 'the window says project and space');
  assert.equal(idn.lastElementChild.attrs['data-k'], 'review', 'the review numbers close the identity');
  assert.deepEqual(hdr('review-inbox').querySelectorAll('.ptl .cb-i').map((b: any) => b.attrs['data-pact']), ['close'], 'after the identity: ⋯, then ✕'); assert.ok(q(hdr('review-inbox'), '.amenu-btn'), 'and the menu');
  press(q(hdr('review-inbox'), '[data-k="link-machine"]')); run(1); assert.equal(S().machine, 'mini');
  assert.ok(!doc.querySelector('.win[data-id="map"]')!.hidden, 'the machine link shows the Estate');
  store.selectMachine(''); run(1);
  assert.equal(q(hdr('review-inbox'), '[data-k="review"]').textContent, '+49−12', 'the review chip');
  assert.equal(q(hdr('review-inbox'), '[data-k="review"] .good').textContent, '+49'); assert.equal(q(hdr('review-inbox'), '[data-k="review"] .bad').textContent, '−12');
  mark('links ok');

  // the agents it manages and the one that manages it
  const up = q(pane('review-inbox'), '[data-k="crew-up"]');
  assert.equal(up.textContent, '↑'); assert.match(up.attrs.title, /hub core/);
  assert.ok(!pane('review-inbox').querySelector('.astrip'), 'no strip of chips');
  press(up); run(1);
  const lp = pane('hub-core');
  assert.equal(rows(pane('hub-core')).length, lines('hub-core').length);
  assert.match(q(lp, '[data-k="crew-needs"]').textContent, /1 needs you/);
  assert.match(q(lp, '[data-k="crew-working"]').textContent, /1 working/);
  press(q(lp, '[data-k="crew-working"]')); run(1);
  const under = lp.querySelectorAll('.acrew-open [data-k^="under-"]').map((b: any) => b.attrs['data-k']);
  assert.deepEqual(under, ['under-hub-docs'], 'the lead lists what it manages that is working');
  press(q(lp, '[data-k="under-hub-docs"]')); run(1); pane('hub-docs');
  assert.equal(q(pane('hub-docs'), '[data-k="crew-up"]').textContent, '↑');
  press(q(lp, '[data-k="crew-needs"]')); run(1); pane('review-inbox');
  assert.ok(q(open('fix-lock'), '.acrew').hidden, 'an agent in no team has no line');
  mark('strip ok');
}

// ---- what it does while it works
{
  const last = lines('hub-core').findLast((l) => l.kind === 'tool') as { label: string; text: string };   // the demo feed ran a little before it was paused
  assert.equal(q(open('hub-core'), '.doing .dt').textContent, `${{ Run: 'Running', Edit: 'Editing', Read: 'Reading' }[last.label]} ${last.text}`);
  assert.match(q(open('hub-docs'), '.doing .dt').textContent, /^\S/, 'it says something while it works');
  assert.equal(q(pane('hub-docs'), '.doing .spin').textContent, '◐');
  assert.equal(q(open('review-inbox'), '.doing').textContent, '', 'while it needs you the card speaks, not the doing line');
  assert.equal(q(open('fix-lock'), '.doing').textContent, '', 'an idle agent does nothing');
  mark('doing ok');
}

// ---- the composer
{
  let p = open('hub-docs');
  const ta = () => q(pane('hub-docs'), 'textarea');
  const n0 = lines('hub-docs').length;
  assert.equal(ta().attrs.maxlength, '4000');
  // Enter sends, Shift+Enter does not, an empty line does not, a draft stays through the tab, the pane and the panel
  typeIn(ta(), '   '); const e0 = fire(ta(), 'keydown', { key: 'Enter' }); assert.ok(e0.defaultPrevented); assert.equal(lines('hub-docs').length, n0, 'a blank line is not sent');
  typeIn(ta(), 'first line'); const e1 = fire(ta(), 'keydown', { key: 'Enter', shiftKey: true }); assert.ok(!e1.defaultPrevented, 'Shift+Enter is a new line'); assert.equal(lines('hub-docs').length, n0);
  open('hub-core'); open('hub-docs');
  assert.equal(ta().value, 'first line', 'the draft survives another tab');
  press(q(panelWin()!, '[data-away]')); run(1); assert.ok(!isOut());
  open('hub-docs'); assert.equal(ta().value, 'first line', 'and the panel going away');
  fire(ta(), 'keydown', { key: 'Enter', isComposing: true }); assert.equal(lines('hub-docs').length, n0, 'Enter in the middle of a composition is not a send');
  key(ta(), 'Enter'); run(0.3);
  assert.equal(lines('hub-docs').length, n0 + 1); assert.deepEqual(lines('hub-docs').at(-1), { kind: 'you', text: 'first line' });
  assert.equal(ta().value, '', 'the box is empty after a send');
  assert.equal(rows(pane('hub-docs')).at(-1).textContent, 'first line', 'the row is there at once');
  assert.equal(rows(pane('hub-docs')).length, lines('hub-docs').length);
  // Send; a draft too long for the store stays; markup stays text
  typeIn(ta(), '<img src=x onerror=alert(1)> & <b>bold</b>'); press(q(pane('hub-docs'), '[data-k="send"]')); run(0.3);
  assert.equal(rows(pane('hub-docs')).at(-1).textContent, '<img src=x onerror=alert(1)> & <b>bold</b>');
  assert.ok(!$$('.apane img, .apane b').length, 'what is sent is text, never markup');
  typeIn(ta(), 'x'.repeat(4001)); press(q(pane('hub-docs'), '[data-k="send"]')); assert.equal(ta().value.length, 4001, 'a line the store refuses stays in the box');
  typeIn(ta(), '');
  // a line from somewhere else shows up without a redraw; the rows are capped
  const log = q(pane('hub-docs'), '.alog');
  store.sendLine('hub-docs', 'from outside'); assert.equal(rows(pane('hub-docs')).at(-1).textContent, 'from outside'); assert.equal(q(pane('hub-docs'), 'textarea'), ta());
  store.sendLine('hub-core', 'for another agent'); assert.ok(!rowText(pane('hub-docs')).some((t: string) => /another agent/.test(t)), 'a line for another agent stays out');
  for (let i = 0; i < 230; i++) store.sendLine('hub-docs', `line ${i}`);
  assert.ok(log.childElementCount <= 200 && rows(pane('hub-docs')).at(-1).textContent === 'line 229', `the transcript is capped: ${log.childElementCount}`);
  mark('composer ok');

  // runtime
  const sel = (k: string) => q(pane('hub-docs'), `[data-k="${k}"]`);
  assert.equal(pane('hub-docs').querySelector('[data-k="mode"]'), null, 'no mode select until agents act on a mode');
  assert.equal(q(pane('hub-docs'), '[data-k="send"]').textContent, 'Send ⏎');
  // the runtime is a select pill: a button that opens a glass menu with a check on the current row (the menu sits on the page, not in the pane)
  const rtPill = () => sel('runtime'), shown = () => q(rtPill(), '.k-t').textContent, menu = () => doc.querySelector('.k-menu'), mrows = () => $$('.k-menu .k-mi');
  const menuText = (r: any) => r.textContent.replace('✓', '');
  const runtime = () => S().threads.find((t) => t.id === 'hub-docs')!.runtime;
  assert.ok(rtPill().classList.contains('k-sel') && rtPill().attrs['aria-haspopup'] === 'menu' && rtPill().attrs['aria-expanded'] === 'false'); assert.equal(shown(), 'Claude Code'); assert.equal(menu(), null, 'shut');
  press(rtPill()); assert.ok(menu() && menu()!.parentElement === doc.body, 'the menu opens on the page'); assert.equal(menu()!.attrs.role, 'menu'); assert.equal(rtPill().attrs['aria-expanded'], 'true');
  assert.deepEqual(mrows().map(menuText), [...(await import('../types.ts')).RUNTIMES]); assert.ok(mrows().every((r) => r.attrs.role === 'menuitemradio'));
  assert.deepEqual(mrows().map((r) => r.attrs['aria-checked']), mrows().map((r) => String(menuText(r) === 'Claude Code'))); assert.equal(mrows()[0]!.querySelector('.k-ck')!.textContent, '✓', 'the check is on the current row');
  assert.equal(doc.activeElement, mrows()[0], 'the keyboard is on the current row');
  key(doc.activeElement, 'Escape'); assert.equal(menu(), null, 'Escape closes it'); assert.equal(doc.activeElement, rtPill(), 'and the keyboard goes back'); assert.equal(runtime(), 'Claude Code'); assert.equal(rtPill().attrs['aria-expanded'], 'false');
  press(rtPill()); fire(doc.body, 'pointerdown', {}); assert.equal(menu(), null, 'a press outside closes it');
  press(rtPill()); press(rtPill()); assert.equal(menu(), null, 'the pill again closes it');
  rtPill().focus(); key(rtPill(), 'ArrowDown'); assert.ok(menu(), 'Down opens it from the keyboard');
  key(doc.activeElement, 'ArrowDown'); assert.equal(doc.activeElement, mrows()[1], 'Down moves to the next row'); key(doc.activeElement, 'ArrowUp'); key(doc.activeElement, 'ArrowUp'); assert.equal(doc.activeElement, mrows().at(-1), 'Up wraps to the last');
  key(doc.activeElement, 'Home'); assert.equal(doc.activeElement, mrows()[0]); key(doc.activeElement, 'ArrowDown');
  key(doc.activeElement, 'Enter'); assert.equal(menu(), null, 'Enter picks the row and closes'); assert.equal(runtime(), 'Codex', 'the pick reaches the store, as the select did'); assert.equal(shown(), 'Codex'); assert.equal(doc.activeElement, rtPill());
  for (const r of ['Gemini', 'Local', 'Claude Code']) { press(rtPill()); press(mrows().find((x) => menuText(x) === r)!); assert.equal(runtime(), r); assert.equal(shown(), r); assert.equal(menu(), null); }
  press(rtPill()); press(mrows().find((x) => menuText(x) === 'Claude Code')!); assert.equal(runtime(), 'Claude Code', 'the current row changes nothing');
  store.setRuntime('hub-docs', 'Grok'); assert.equal(shown(), 'Grok', 'a change from elsewhere shows');
  store.setRuntime('hub-docs', 'Claude Code'); assert.equal(shown(), 'Claude Code');
  mark('runtime ok');
}

// ---- Stop: only while it works, a second press, it goes idle and stays
{
  let p = open('fix-lock');
  assert.ok(q(p, '[data-k="stop"]').hidden, 'no Stop for an idle agent');
  typeIn(q(p, 'textarea'), 'please start'); key(q(p, 'textarea'), 'Enter'); run(0.3);
  assert.equal(S().threads.find((t) => t.id === 'fix-lock')!.status, 'working');
  const stop = () => q(pane('fix-lock'), '[data-k="stop"]');
  assert.ok(!stop().hidden, 'a working agent can be stopped');
  assert.match(q(pane('fix-lock'), '.doing .dt').textContent, /\S/, 'and says what it does');
  assert.equal(stop().textContent, '■ Stop'); press(stop()); assert.equal(stop().textContent, 'Stop it?'); assert.equal(S().threads.find((t) => t.id === 'fix-lock')!.status, 'working', 'one press stops nothing');
  run(5); assert.equal(stop().textContent, '■ Stop', 'an unanswered question goes back');
  press(stop()); press(stop()); run(0.3);
  assert.equal(S().threads.find((t) => t.id === 'fix-lock')!.status, 'idle', 'the second press stops it');
  assert.ok(S().threads.some((t) => t.id === 'fix-lock'), 'it is not removed');
  assert.ok(agentRow('fix-lock'), 'it stays in the sidebar');
  assert.ok(stop().hidden && q(pane('fix-lock'), '.doing').textContent === '');
  assert.equal(rows(pane('fix-lock')).at(-1).textContent, 'Stopped by you');
  const dot = () => q(agentRow('fix-lock'), '.mark');
  assert.equal(dot().dataset.state, 'stopped', 'a stopped agent gets its own mark in the sidebar');
  assert.match(dot().getAttribute('aria-label')!, /stopped/);
  // sent to again it works, and the stop is not what it does
  typeIn(q(pane('fix-lock'), 'textarea'), 'go on'); key(q(pane('fix-lock'), 'textarea'), 'Enter'); run(0.3);
  assert.equal(dot().dataset.state, 'working', 'sending clears the stopped mark');
  assert.equal(q(pane('fix-lock'), '.doing .dt').textContent, 'Thinking');
  store.stopAgent('fix-lock'); run(0.3);
  // putting the panel away or closing its tab never ends it
  press(q(panelWin()!, '[data-away]')); run(1);
  assert.ok(S().threads.some((t) => t.id === 'fix-lock') && agentRow('fix-lock'));
  mark('stop ok');
}

// ---- the decision dock: Y and N in an empty composer, the buttons, and the panel letting go of the guard
{
  const a = S().approvals.map((x) => ({ ...x }));
  assert.equal(a.length, 2);
  const ta = (id: string) => q(pane(id), 'textarea');
  open('review-inbox'); assert.ok(guards().includes('space'));
  // Y and N are letters unless a card shows and the composer is empty
  typeIn(ta('review-inbox'), 'y'); assert.ok(!fire(ta('review-inbox'), 'keydown', { key: 'y' }).defaultPrevented, 'in a draft, Y is a letter'); typeIn(ta('review-inbox'), '');
  assert.equal(S().approvals.length, 2);
  assert.ok(!fire(ta('review-inbox'), 'keydown', { key: 'y', metaKey: true }).defaultPrevented, 'a command key is not a pick');
  open('fix-lock'); assert.ok(!fire(ta('fix-lock'), 'keydown', { key: 'Y' }).defaultPrevented, 'with no card, Y types'); assert.equal(S().approvals.length, 2);
  open('review-inbox');
  const nKey = fire(ta('review-inbox'), 'keydown', { key: 'n' }); run(1);
  assert.ok(nKey.defaultPrevented, 'N in the empty composer is taken');
  assert.ok(!S().approvals.some((x) => x.id === 'a1'), 'N denies the approval');
  assert.ok(!pane('review-inbox').querySelector('.acard'), 'the card is gone');
  assert.equal(rows(pane('review-inbox')).at(-1).textContent.startsWith('Denied'), true);
  assert.ok(!guards().includes('space'), 'the panel is not guarded when it shows no decision');
  assert.ok(!fire(ta('review-inbox'), 'keydown', { key: 'n' }).defaultPrevented, 'and with no card N types again');
  open('invite-flow'); assert.ok(guards().includes('space'));
  assert.ok(q(pane('invite-flow'), '.adock [data-decide="allow"]'), 'its card is in the dock');
  press(q(pane('invite-flow'), '[data-decide="allow"]')); run(1);
  assert.equal(S().approvals.length, 0);
  assert.match(rows(pane('invite-flow')).at(-1).textContent, /^Allowed once/);
  assert.ok(!pane('invite-flow').querySelector('[data-decide]'));
  for (const t of S().threads) assert.equal(guardOf(S(), t.id), false);
  assert.match(q(pane('invite-flow'), '.doing .dt').textContent, /^\S/, 'it goes on working');
  // Y allows the first card; a line sent to the agent redraws the dock
  open('fix-lock'); S().approvals.push({ id: 'ay', thread: 'fix-lock', question: 'Allow a thing?', command: 'ls', where: 'laptop' }); store.sendLine('fix-lock', 'ask me'); run(0.3);
  assert.ok(q(pane('fix-lock'), '.adock [data-approval="ay"]'), 'the dock shows a new card');
  assert.ok(fire(ta('fix-lock'), 'keydown', { key: 'y', repeat: true }).defaultPrevented, 'a held Y types nothing'); assert.equal(S().approvals.length, 1, 'and decides nothing');
  assert.ok(fire(ta('fix-lock'), 'keydown', { key: 'Y' }).defaultPrevented, 'Y in the empty composer is taken'); run(0.3);
  assert.equal(S().approvals.length, 0, 'Y allows'); assert.ok(!pane('fix-lock').querySelector('.acard'));
  assert.match(rows(pane('fix-lock')).at(-1).textContent, /^Allowed once/);
  // a strip drawn again keeps the keyboard on the same chip
  open('invite-flow'); assert.equal(S().threads.find((t) => t.id === 'invite-flow')!.machine, 'laptop'); assert.ok(!hdr('invite-flow').querySelector('.k-chip'), 'an agent on this machine shows no machine'); open('fix-lock');
  const chip = () => q(hdr('fix-lock'), '[data-k="link-machine"]'), was = chip();
  was.focus(); store.stopAgent('fix-lock'); run(0.3);
  assert.notEqual(chip(), was, 'the header was drawn again'); assert.equal(doc.activeElement, chip(), 'and the keyboard stayed on it');
  mark('decisions ok');
}

// ---- the jump to latest: only while the reader is scrolled up
{
  open('hub-core');
  const log = q(pane('hub-core'), '.alog'), btn = () => q(pane('hub-core'), '[data-k="latest"]');
  let tall = 1000;
  Object.defineProperty(log, 'scrollHeight', { get: () => tall }); Object.defineProperty(log, 'clientHeight', { value: 200 });
  assert.equal(btn().attrs.title, 'Latest'); assert.equal(btn().textContent, '↓'); assert.ok(!log.contains(btn()), 'it floats over the transcript, not in it');
  log.scrollTop = 800; fire(log, 'scroll'); assert.ok(btn().hidden, 'at the end it is hidden');
  log.scrollTop = 100; fire(log, 'scroll'); assert.ok(!btn().hidden, 'scrolled up it shows');
  store.sendLine('hub-core', 'while you read'); assert.ok(!btn().hidden, 'a new line does not pull the reader down');
  assert.equal(log.scrollTop, 100);
  press(btn()); assert.equal(log.scrollTop, 1000, 'it scrolls to the end'); assert.ok(btn().hidden, 'and hides');
  store.sendLine('hub-core', 'stuck again'); assert.equal(log.scrollTop, 1000); assert.ok(btn().hidden, 'stick is back on');
  fire(log, 'scroll'); tall = 1500; fire(log, 'scroll'); assert.ok(btn().hidden, 'a row that grows late does not let go of the end');
  log.scrollTop = 0; press(q(doc.body, '.k-tab[aria-selected="true"]')); assert.equal(log.scrollTop, 1500, 'a pane put into the page again, which a browser sends to its top, is at its newest line');
  mark('latest ok');
}

// ---- the header menu and Delete session
{
  open('hub-docs');
  const btn = () => menuBtn('hub-docs'), menu = () => q(pane('hub-docs'), '.amenu'), del = () => q(menu(), '[data-k="delete-session"]');
  assert.ok(menu().hidden && btn().attrs['aria-expanded'] === 'false', 'the menu starts shut');
  press(btn()); assert.ok(!menu().hidden && btn().attrs['aria-expanded'] === 'true', 'the button opens it'); assert.equal(doc.activeElement, del(), 'and the keyboard goes into it');
  assert.deepEqual(menu().querySelectorAll('button').map((b: any) => b.attrs['data-k']).slice(0, 4), ['delete-session', 'm-pane-row', 'm-pane-col', 'm-pane-zoom'], 'its own first, then where the pane lies');
  const esc = fire(del(), 'keydown', { key: 'Escape' }); run(1);
  assert.ok(esc.defaultPrevented, 'Escape in the menu takes the key'); assert.ok(menu().hidden && isOut(), 'it shuts the menu and leaves the panel be'); assert.equal(doc.activeElement, btn(), 'the keyboard goes back to the button');
  press(btn()); press(btn()); assert.ok(menu().hidden, 'the button also closes it');
  press(btn()); press(del()); assert.equal(del().textContent, 'Delete it?'); assert.ok(S().threads.some((t) => t.id === 'hub-docs'), 'one press deletes nothing');
  fire(q(pane('hub-docs'), '.alog'), 'pointerdown', { buttons: 1 }); assert.ok(menu().hidden, 'a press outside shuts it');
  press(btn()); assert.equal(del().textContent, 'Delete session', 'and the question is forgotten');
  press(del()); run(5); assert.equal(del().textContent, 'Delete session', 'an unanswered question goes back');
  const tabs = panelWin()!.querySelectorAll('[data-tab]').length;
  press(del()); press(del()); run(1);
  assert.ok(!S().threads.some((t) => t.id === 'hub-docs'), 'the second press deletes the session');
  assert.ok(!side.querySelectorAll('[data-thread]').some((b) => b.dataset.thread === 'hub-docs'), 'it leaves the sidebar');
  assert.ok(!panelWin()!.querySelectorAll('.apane').some((x) => x.attrs['data-thread'] === 'hub-docs'), 'and the panel');
  assert.equal(panelWin()!.querySelectorAll('[data-tab]').length, tabs - 1);
  assert.ok(isOut(), 'the panel stays');
  assert.ok(!pane('hub-core').querySelector('[data-k="under-hub-docs"]'), 'the lead no longer lists it');
  mark('menu ok');
}

// ---- everything it drew was text, every mark names its state, and nothing was said to the console
for (const c of $$('.apane canvas.mark')) assert.match(c.attrs['aria-label']!, /working|needs you|done|idle/);
assert.deepEqual(dom.noise, [], 'no warning or error');
assert.deepEqual(dom.misses(), [], 'no missing id');
assert.equal(dom.animating(), 0, 'every animation ended');
console.log(`${name}: AGENT OK`);
process.exit(0);
