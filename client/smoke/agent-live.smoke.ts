// The agent pane on a bridge with no git (Paseo's agents): quiet steps fold into one row, an edit card only shows, and a question, a plan and a command are answered in the pane.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { installDom, ROOT } from './dom.ts';
const dom: any = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 7, width: 1440, height: 800 }), g = globalThis as any, did: string[] = [], went: string[] = [];
let live: (e: any) => void = () => {};
const op = (n: string) => async (...a: any[]) => { did.push([n, ...a].join(' ').trim()); return { ok: true, data: null }; };
g.bakery = { agents: {
  list: async () => ({ ok: true, data: [{ id: 'a', project: 'rp', space: 'rp-main', title: 'Demo', runtime: 'claude', mode: 'default' }] }),
  replay: async () => ({ ok: true, data: [] }), onEvent: (f: any) => { live = f; }, runtimes: async () => ({ ok: true, data: [] }),
  follow: op('follow'), switch: op('switch'), answer: op('answer'), send: op('send'), stop: op('stop'),
} };
const store = await import('../store.ts'), { agentPane } = await import('../agent-pane.ts');
store.stopSim();
store.setRealProjects([{ id: 'rp', name: 'rp', path: '/tmp/rp', color: 'white' }]);
await dom.idle(4);
const p = agentPane('a', { state: store.getState, nav: (k: string, id: string) => { went.push(`${k} ${id}`); } }).el as any;
dom.doc.body.append(p);
let seq = 0;
const E = (e: any) => live({ id: 'a', seq: ++seq, ...e });
const tool = (c: string, kind: string, ok: boolean | null, edit?: boolean) => {
  E({ t: 'agent.tool', call: c, name: kind, kind, title: c });
  if (edit) E({ t: 'agent.edit', call: c, file: 'x.ts', diff: '-a\n+b' });
  if (ok !== null) E({ t: 'agent.result', call: c, ok, output: 'o' });
};
const rows = () => p.querySelectorAll('.alog > *').map((x: any) => (x.classList.contains('grp') ? `[${x.children[0].textContent}]` : x.textContent.slice(0, 30)));

E({ t: 'agent.turn', state: 'working' }); E({ t: 'agent.you', text: 'go' });
tool('r1', 'read', true); tool('r2', 'read', true);
assert.equal(rows().length, 3, 'two steps stay two rows');
tool('c1', 'run', true); tool('c2', 'run', null);
assert.deepEqual([rows().length, rows()[1]], [3, '[Read 2 · Run 1]'], 'three quiet steps are one row; the one that runs stays out');
const fold = p.querySelector('.grp');
fold.open = true;
E({ t: 'agent.result', call: 'c2', ok: true, output: 'o' });
assert.equal(rows()[1], '[Read 2 · Run 2]');
assert.ok(p.querySelector('.grp') === fold && fold.open, 'an open fold stays open while it grows');
tool('bad', 'run', false); tool('ed', 'edit', true, true);
assert.equal(rows().length, 4, 'a failure stays out');
{
  const ed = () => p.querySelector('[data-call="ed"]'), hd = () => ed().querySelector('[data-k="toggle"]');
  assert.ok(!p.querySelector('.ebody') && !p.querySelector('.ecard'), 'an edit is one line until it is opened'); assert.match(hd().textContent, /\+\d+−\d+$/, 'with what it added and took');
  dom.press(hd()); assert.ok(ed().querySelector('.ebody .gl'), 'opened it shows its diff'); dom.press(hd()); assert.ok(!ed().querySelector('.ebody'), 'and shuts again');
  tool('ed2', 'edit', true, true); tool('ed3', 'edit', true, true);
  assert.match(rows().at(-1), /^\[Edit 3 \+\d+ −\d+\]$/, 'three edits fold as other steps do');
}
assert.equal(p.querySelectorAll('.ecard button').length, 0, 'no Keep or Undo without git');
{ // a helper's report: one shut line; a turn that ends in Noted is inside it once it is over, and the last answer stays the last thing
  E({ t: 'agent.text', msg: 'ans', text: 'All is built', done: true }); const before = rows().length, last = () => p.querySelectorAll('.alog > *').at(-1);
  E({ t: 'agent.told', turn: true, parts: [{ id: 'kid', title: 'Look at the logs', ended: 'Done', text: 'Nothing **odd**' }] }); E({ t: 'agent.turn', state: 'working' });
  E({ t: 'agent.think', msg: 't1', text: 'hm', done: true }); tool('n1', 'read', true); tool('n2', 'read', false); E({ t: 'agent.text', msg: 'n', text: 'Noted', done: true });
  assert.equal(rows().length, before + 5, 'while it runs it shows as any turn does');
  E({ t: 'agent.turn', state: 'idle' }); assert.equal(rows().length, before + 1); const line = last(), d = line.querySelector('details');
  assert.ok(line.classList.contains('told') && !d.open); assert.equal(d.children[0].textContent, '✓ Look at the logs · Done');
  d.open = true; assert.equal(d.querySelector('.md strong').textContent, 'odd'); assert.deepEqual(d.querySelectorAll('.told-steps > *').map((x: any) => x.className.split(' ').includes('tool') ? x.querySelector('[data-call]').dataset.call : x.textContent.slice(0, 5)).slice(1), ['n1', 'n2', 'Noted']);
  E({ t: 'agent.changes', turn: 'x', shared: false, files: [{ path: 'a', plus: 1, minus: 0 }], commits: [] }); assert.equal(rows().length, before + 6, 'one that changed a file stands open in the chat'); assert.equal(d.querySelector('.told-steps'), null); assert.ok(d.open, 'and the line stays as it was');
  dom.press(d.querySelector('[data-k="told-by"]')); assert.deepEqual(went, ['thread kid'], 'the name inside opens that chat');
}

assert.deepEqual(did.splice(0), ['follow a true'], 'a pane on screen has its chat read');
const Q = (q: string, many: boolean, text = false) => ({ q, head: q, many, text, empty: false, options: [{ label: 'A' }, { label: 'B' }] }), ta = p.querySelector('textarea'), card = () => p.querySelector('.acard');
E({ t: 'agent.ask', ask: 'q1', kind: 'question', title: '', questions: [Q('one', false)] });
ta.focus(); dom.key(ta, 'y'); assert.deepEqual(did, [], 'Y never answers a question');
dom.press(card().querySelector('[data-option="0-1"]')); await dom.idle(2);
assert.deepEqual(did.splice(0), ['answer a q1 allow {"picks":[[1]],"texts":[""]}'], 'one pick answers at once');
E({ t: 'agent.asked', ask: 'q1' }); E({ t: 'agent.ask', ask: 'q2', kind: 'question', title: '', questions: [Q('one', false), Q('two', true, true)] });
const go = card().querySelector('[data-k="answer"]'), opt = (k: string) => dom.press(card().querySelector(`[data-option="${k}"]`));
opt('0-0'); opt('0-1'); assert.ok(go.hasAttribute('disabled'), 'not all is answered'); opt('1-0'); opt('1-1'); opt('1-0'); assert.ok(!go.hasAttribute('disabled'));
dom.press(go); await dom.idle(2); assert.deepEqual(did.splice(0), ['answer a q2 allow {"picks":[[1],[1]],"texts":["",""]}']);
E({ t: 'agent.asked', ask: 'q2' }); E({ t: 'agent.ask', ask: 'q3', kind: 'plan', title: '', command: '**Do** it', actions: [{ id: 'no', label: 'Reject', ok: false }, { id: 'go', label: 'Implement', ok: true }] });
ta.focus(); dom.key(ta, 'y'); assert.deepEqual(did, [], 'nor a plan'); assert.equal(card().querySelector('.plan strong').textContent, 'Do');
dom.press(card().querySelector('[data-decide="action:go"]')); await dom.idle(2); assert.deepEqual(did.splice(0), ['answer a q3 action:go']);
E({ t: 'agent.asked', ask: 'q3' }); E({ t: 'agent.ask', ask: 'q4', kind: 'command', title: 'Bash', command: 'one\ntwo' });
assert.equal(card().querySelector('.cmd').textContent, 'one\ntwo'); ta.focus(); dom.key(ta, 'y'); await dom.idle(2);
assert.deepEqual(did.splice(0), ['answer a q4 allow'], 'Y allows a command that shows whole');
E({ t: 'agent.asked', ask: 'q4' }); E({ t: 'agent.ask', ask: 'gate-1', kind: 'network', title: 'Reach example.org?', actions: [{ id: 'allow', label: 'Allow', ok: true }, { id: 'everywhere', label: 'Everywhere', ok: true }, { id: 'once', label: 'Once', ok: true }, { id: 'refuse', label: 'Refuse', ok: false }] });
assert.deepEqual([...card().querySelectorAll('[data-decide]')].map((b) => b.textContent), ['Allow', 'Everywhere', 'Once', 'Refuse']);
const every = card().querySelector('[data-decide="action:everywhere"]');
assert.equal(every.getAttribute('title'), 'Allow in every project on this machine'); dom.press(every); await dom.idle(2);
assert.deepEqual(did.splice(0), ['answer a gate-1 action:everywhere']);
E({ t: 'agent.asked', ask: 'gate-1' });

// find in the chat: ⌘F from the composer, hits in the words, in a fold and across a bold word, Enter and Shift+Enter, new rows, Escape
E({ t: 'agent.asked', ask: 'q4' }); E({ t: 'agent.you', text: 'Fix the Cart page' }); E({ t: 'agent.text', msg: 'm1', text: 'The **ca**rt is fixed in cart.ts', done: true });
const bar = p.querySelector('.cfind'), fi = bar.querySelector('input'), num = () => bar.querySelector('[data-k="find-count"]').textContent, find = (q: string) => { fi.value = q; dom.fire(fi, 'input'); };
assert.ok(bar.hidden, 'no find row until it is asked for');
ta.focus(); const f0 = dom.fire(ta, 'keydown', { key: 'f', metaKey: true });
assert.ok(f0.defaultPrevented && !bar.hidden && dom.doc.activeElement === fi, '⌘F opens it with the keyboard in it');
find('cart'); assert.equal(num(), '3/3', 'three hits, one of them across a bold word; it starts on the last'); assert.equal(fold.open, true, 'the fold was open already');
fold.open = false; find('r2'); assert.deepEqual([num(), fold.open], ['1/1', true], 'what a fold holds is found, and the fold opens to show it');
find('CART'); dom.key(fi, 'Enter'); assert.equal(num(), '1/3', 'Enter goes on, round to the first'); dom.key(fi, 'Enter', { shiftKey: true }); assert.equal(num(), '3/3', 'Shift+Enter goes back');
dom.key(fi, 'Enter'); E({ t: 'agent.text', msg: 'm2', text: 'one more cart', done: true }); dom.run(0.3);
assert.equal(num(), '1/4', 'a new row is looked through, and it stays on its hit');
find('nowhere'); assert.equal(num(), '0/0'); find(''); assert.equal(num(), '', 'nothing to find, no count');
find('cart'); const esc = dom.fire(fi, 'keydown', { key: 'Escape' });
assert.ok(esc.defaultPrevented && bar.hidden && dom.doc.activeElement === ta, 'Escape puts it away, and the keyboard goes back to the message');
dom.fire(ta, 'keydown', { key: 'f', metaKey: true }); assert.equal(num(), '4/4', 'open again, it looks again with the same words');
dom.press(bar.querySelector('[data-k="find-close"]')); assert.ok(bar.hidden);

// a file dragged from the Files or Changes list onto the chat: `@path` at the caret, as the @ list puts it
const MIME = 'application/x-bakery-file', dt = (o: object) => { const d = JSON.stringify({ space: 'rp-main', machine: 'laptop', root: '/tmp/rp', path: 'src/cart.ts', ...o }); return { types: [MIME, 'text/plain'], files: [], getData: (t: string) => (t === MIME ? d : t === 'text/plain' ? 'src/cart.ts' : ''), dropEffect: '' }; };
const over = dom.fire(p, 'dragover', { dataTransfer: dt({}) });
assert.ok(over.defaultPrevented && p.classList.contains('over'), 'the chat takes it');
ta.value = 'look at'; ta.selectionStart = 7; const dr = dom.fire(ta, 'drop', { dataTransfer: dt({}) });
assert.ok(dr.defaultPrevented && !p.classList.contains('over')); assert.equal(ta.value, 'look at @src/cart.ts ', 'its path in the space');
ta.value = ''; ta.selectionStart = 0; dom.fire(p, 'drop', { dataTransfer: dt({ space: 'rp-fix', root: '/tmp/rp-fix' }) });
assert.equal(ta.value, '@/tmp/rp-fix/src/cart.ts ', 'a file of another space: the whole path');
ta.value = ''; dom.fire(p, 'drop', { dataTransfer: dt({ space: 'x@Server-main', machine: 'srv_1' }) });
assert.deepEqual([ta.value, p.querySelector('.cerr').textContent], ['', 'Not on this machine'], 'a file of another machine does not go');
ta.value = ''; dom.fire(ta, 'input');
assert.deepEqual(dom.noise, []);
console.log('agent-live ok');
process.exit(0);
