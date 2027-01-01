// Drives the agent pane of a REAL agent against the stand-in DOM, with a stand-in window.bakery.agents (scripted events, replay, answer, send, set,
// stop) and window.bakery.git (stage, discard, restore): the timeline items, the Markdown subset, the ask dock, Keep and Undo, the composer's pills,
// Stop, Send and the context ring. The pane is mounted by itself (the panel and the sidebar are the other smokes' business). Demo names only.
// It cannot tell how anything looks. The stand-in has no layout engine and no clipboard, so the copy button is checked against a stand-in clipboard.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { installDom, ROOT } from './dom.ts';
import type { Dom } from './dom.ts';

const dom: Dom = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 20261201, width: 1440, height: 800 });
const { $$, run, press, fire, key, doc } = dom;
const g = globalThis as any;

// ---- the stand-in app
const calls: { ns: string; op: string; args: unknown[] }[] = [];
const sent = (ns: string, op: string) => calls.filter((c) => c.ns === ns && c.op === op).map((c) => c.args);
const copied: string[] = [];
Object.defineProperty(g, 'navigator', { value: { clipboard: { writeText: async (t: string) => { copied.push(t); } } }, configurable: true });
let live: ((ev: any) => void) | undefined;
const logs = new Map<string, any[]>();
const hold = new Map<string, () => void>();   // a replay that answers only when released
const fails = new Set<string>();               // 'op:arg' that answers not ok once
const fail = (k: string) => { if (fails.delete(k)) return true; return false; };
const rec = (ns: string, op: string, ret: (...a: any[]) => any) => async (...args: any[]) => { calls.push({ ns, op, args }); return ret(...args); };
g.bakery = {
  agents: {
    runtimes: rec('agents', 'runtimes', () => ({ ok: true, data: [{ runtime: 'claude', ok: true, modes: ['ask', 'plan', 'edits', 'auto', 'full'], models: ['sonnet', 'opus', 'haiku'] }, { runtime: 'grok', ok: true, modes: ['ask'], models: [] }] })),
    list: rec('agents', 'list', () => ({ ok: true, data: [{ id: 'ag1', agent: 'ag1', project: 'rp', space: 'rp-main', title: 'Demo ag1', runtime: 'claude', mode: 'ask', model: 'sonnet' },
      { id: 'ag2', agent: 'ag2', project: 'rp', space: 'rp-main', title: 'Demo ag2', runtime: 'grok', mode: 'ask' }] })),
    replay: async (id: string, after: number) => {
      calls.push({ ns: 'agents', op: 'replay', args: [id, after] });
      if (id === 'ag2') await new Promise<void>((r) => hold.set(id, r));
      return { ok: true, data: (logs.get(id) ?? []).filter((e) => e.seq > after) };
    },
    onEvent: (cb: (ev: any) => void) => { live = cb; },
    answer: rec('agents', 'answer', () => ({ ok: true, data: null })),
    send: rec('agents', 'send', () => ({ ok: true, data: { id: 'ag1' } })),
    set: rec('agents', 'set', (_id: string, o: any) => (fail(`set:${Object.values(o)[0]}`) ? { ok: false, error: 'no such mode' } : { ok: true, data: {} })),
    stop: rec('agents', 'stop', () => ({ ok: true, data: null })),
    kill: rec('agents', 'kill', () => ({ ok: true, data: null })),
  },
  git: {
    stage: rec('git', 'stage', (_p: string, f: string) => (fail(`stage:${f}`) ? { ok: false, error: 'index.lock exists' } : { ok: true, data: null })),
    discard: rec('git', 'discard', (_p: string, f: string) => ({ ok: true, data: { undo: `tok-${f}` } })),
    restore: rec('git', 'restore', () => ({ ok: true, data: null })),
  },
};

const store = await import('../store.ts');
const { agentPane, guardOf, md, parseDiff, ringOf } = await import('../agent-pane.ts');
const S = () => store.getState();
store.stopSim();

// ---- the scripted run
let seq = 0;
const E = (ev: any) => ({ id: 'ag1', seq: ++seq, ts: 0, ...ev });
const DIFF = ['diff --git a/src/lock.ts b/src/lock.ts', '--- a/src/lock.ts', '+++ b/src/lock.ts', '@@ -1,3 +1,4 @@', ' const a = 1;', '-const b = 2;', '+const b = 3;', '+const c = 4;', ' export {};'].join('\n');
const PROSE = ['# Heading', '', 'First **bold**, *em*, `code` and [a link](https://example.test/x) and ![pic](https://example.test/p.png) here.', 'Second line of the paragraph.', '',
  '- one', '- two', '', '1. first', '2. second', '', '```ts', 'const a = 1;', '```', 'After the code.'].join('\n');
const HOSTILE = '<b>not bold</b> <img src=x onerror=alert(1)> [click](javascript:alert(1)) <script>alert(2)</script>';
const script: any[] = [
  E({ t: 'agent.started', session: 's1', model: 'sonnet', mode: 'ask' }),
  E({ t: 'agent.you', text: 'Fix the lock bug' }),
  E({ t: 'agent.turn', state: 'working' }),
  E({ t: 'agent.think', msg: 't1', text: 'Looking at the lock', done: false }),
  E({ t: 'agent.think', msg: 't1', text: ' file', done: true }),
  E({ t: 'agent.text', msg: 'm1', text: PROSE.slice(0, 40), done: false }),
  E({ t: 'agent.text', msg: 'm1', text: PROSE.slice(40), done: true }),
  E({ t: 'agent.text', msg: 'm2', text: HOSTILE, done: true }),
  E({ t: 'agent.tool', call: 'c1', name: 'Bash', kind: 'run', title: 'bun test', input: { command: 'bun test' } }),
  E({ t: 'agent.result', call: 'c1', ok: true, output: 'line one\nline two' }),
  E({ t: 'agent.tool', call: 'c2', name: 'Edit', kind: 'edit', title: 'Edit lock.ts', input: { file_path: 'src/lock.ts' } }),
  E({ t: 'agent.edit', call: 'c2', file: 'src/lock.ts', diff: DIFF }),
  E({ t: 'agent.result', call: 'c2', ok: true, output: 'edited' }),
  E({ t: 'agent.edit', file: 'docs/x.md', diff: '@@ -1 +1 @@\n-old\n+new' }),
  E({ t: 'agent.plan', items: [{ text: 'Find it', done: true }, { text: 'Fix it', done: false }] }),
  E({ t: 'agent.tool', call: 'c3', name: 'WebFetch', kind: 'web', title: 'fetch page', input: { url: 'https://example.test' } }),
  E({ t: 'agent.ask', ask: 'a1', kind: 'command', title: 'Run rm?', command: 'rm -rf x', session: true }),
  E({ t: 'agent.ask', ask: 'a2', kind: 'edit', title: 'Edit a file?', file: 'src/a.ts' }),
  E({ t: 'agent.ask', ask: 'q1', kind: 'question', title: 'Which colour?', options: ['red', 'blue'] }),
  E({ t: 'agent.usage', in: 10, out: 20, ctx: 72000, max: 200000, cost: 0.5 }),
  E({ t: 'agent.error', where: 'process', message: 'boom happened' }),
];
logs.set('ag1', script.map((e) => ({ ...e })));
const emit = (ev: any) => { const e = E(ev); logs.get('ag1')!.push(e); live!(e); return e; };
const idle = async () => { await dom.idle(4); run(0.2); };
// a real project: the store asks the app for its agents and replays each (ag2's replay answers only when released, below)
assert.ok(store.setRealProjects([{ id: 'rp', name: 'rp', path: '/tmp/rp', color: 'white' }]), 'a real project, so a real space');
await idle();
assert.deepEqual(S().threads.filter((t) => t.real).map((t) => [t.id, t.runtime, t.space]), [['ag1', 'Claude Code', 'rp-main'], ['ag2', 'Grok', 'rp-main']], 'the app\'s agents are threads');

// ---- mount
const api = { state: () => S(), nav: (_k: string, _id: string) => {} };
const pane = agentPane('ag1', api);
doc.body.append(pane.el);
pane.state(S());
await idle();
const p = pane.el;
const q = (sel: string, from: any = p) => { const e = from.querySelector(sel); assert.ok(e, `no ${sel}`); return e; };
const items = () => p.querySelectorAll('.alog > div');
const ta = () => q('textarea');
const head = () => pane.head[0]!;

{
  // each item once; the same events live again change nothing
  assert.equal(items().length, 10, 'you, think, 2 texts, 2 tools, an edit, a plan, a tool and an error: ten rows');
  const before = items();
  for (const e of script) live!({ ...e });
  await idle();
  assert.equal(items().length, 10, 'replay and live events overlap: nothing doubles');
  assert.ok(items().every((el: any, i: number) => el === before[i]), 'and no row is built again');
  assert.deepEqual(sent('agents', 'replay').filter((a) => a[0] === 'ag1'), [['ag1', 0]], 'one replay for the run, the pane shares the store\'s');
  assert.deepEqual(items().map((el: any) => el.classList.contains('you')), [true, ...Array(9).fill(false)], 'the person\'s box');
  assert.equal(q('.you', p).textContent, 'Fix the lock bug');
  console.log('real: items ok');
}

{
  // thinking: shut when done, a click opens it
  const think = q('.think');
  assert.ok(!think.querySelector('.thinkbody') && think.textContent.includes('Thinking') && think.querySelector('[data-k="toggle"]'), 'done thinking is one shut row');
  press(q('[data-k="toggle"]', q('.think'))); assert.equal(q('.think .thinkbody').textContent, 'Looking at the lock file');
  press(q('.think [data-k="toggle"]')); assert.ok(!p.querySelector('.thinkbody'), 'and shuts again');
  assert.equal(p.querySelector('.think .shim'), null, 'no shimmer once done');

  // markdown: every form, built from nodes
  const m = q('.md');
  assert.equal(q('.mh', m).textContent, 'Heading'); assert.equal(q('strong', m).textContent, 'bold'); assert.equal(q('em', m).textContent, 'em'); assert.equal(q('.mic', m).textContent, 'code');
  assert.equal(q('.mlink', m).textContent, 'a link'); assert.equal(q('.mlink', m).attrs.title, 'https://example.test/x', 'the address is the tooltip');
  assert.ok(m.textContent.includes('pic'), 'an image is its alt text');
  assert.equal(m.querySelectorAll('br').length, 1, 'a line break inside a paragraph');
  assert.deepEqual(m.querySelectorAll('ul li').map((x: any) => x.textContent), ['one', 'two']); assert.deepEqual(m.querySelectorAll('ol li').map((x: any) => x.textContent), ['first', 'second']);
  assert.equal(q('.mcode pre', m).textContent, 'const a = 1;'); assert.ok(m.textContent.includes('After the code.'));
  press(q('.mcode [data-k="copy"]', m)); await idle(); assert.deepEqual(copied, ['const a = 1;'], 'copy copies the block');
  const bad = items().find((el: any) => el.textContent.includes('not bold'))!;
  assert.ok(bad.textContent.includes('<img src=x onerror=alert(1)>') && bad.textContent.includes('<script>'), 'markup stays text');
  assert.equal(bad.querySelector('b, img, script, a'), null);
  assert.match(bad.querySelector('.mlink').attrs.title, /^javascript:/, 'a link of any scheme is only a tooltip');
  assert.equal($$('.apane img, .apane script, .apane [src]').length, 0, 'no picture and no script by itself');
  assert.deepEqual($$('.apane [href]').map((x: any) => [x.attrs.href, x.attrs.target, x.attrs.rel]), [['https://example.test/x', '_blank', 'noreferrer noopener']], 'the one web address is a link, and it opens outside');
  console.log('real: markdown ok');
  // the pure pieces
  assert.deepEqual(md('a\n\n\nb').map((x: any) => x.textContent), ['a', 'b']); assert.equal(md('```\nopen fence').length, 1, 'an unclosed fence still draws');
  assert.equal(parseDiff(DIFF).length, 1); assert.deepEqual([parseDiff(DIFF)[0]!.plus, parseDiff(DIFF)[0]!.minus], [2, 1]); assert.equal(parseDiff('+a\n-b\n')[0]!.lines.length, 2, 'bare lines make a hunk');
  assert.deepEqual(parseDiff(''), []);
}

{
  // tool cards: glyph, label, title, the dot; a click shows the input and the output
  const c1 = q('[data-call="c1"]');
  assert.equal(q('.tg', c1).textContent, '▶'); assert.equal(q('.tl', c1).textContent, 'Run'); assert.equal(q('.tt', c1).textContent, 'bun test'); assert.ok(q('.tdot', c1).classList.contains('ok'));
  assert.ok(!c1.querySelector('.tbody'), 'shut by default');
  press(q('[data-k="toggle"]', c1));
  assert.equal(q('.tin.cmd', q('[data-call="c1"]')).textContent, 'bun test'); assert.equal(q('.tout', q('[data-call="c1"]')).textContent, 'line one\nline two');
  press(q('[data-k="toggle"]', q('[data-call="c1"]'))); assert.ok(!q('[data-call="c1"]').querySelector('.tbody'));
  const c3 = q('[data-call="c3"]');
  assert.ok(q('.tdot', c3).classList.contains('run'), 'a tool that has not answered spins while the agent works'); assert.equal(q('.tg', c3).textContent, '◎');
  press(q('[data-k="toggle"]', c3)); assert.equal(q('.tin.kv', q('[data-call="c3"]')).textContent, 'url: https://example.test', 'other input as key: value'); press(q('[data-k="toggle"]', q('[data-call="c3"]')));
  // an edit's cards sit under their call, always shown: the file, the counts, the lines
  const c2 = q('[data-call="c2"]'), ec = q('.ecard[data-file="src/lock.ts"]');
  assert.equal(q('.tg', c2).textContent, '✎');
  assert.equal(q('.efile', ec).textContent, 'lock.ts'); assert.equal(q('.efile', ec).attrs.title, 'src/lock.ts');
  assert.equal(q('.good', ec).textContent, '+2'); assert.equal(q('.bad', ec).textContent, '−1');
  assert.deepEqual(ec.querySelectorAll('.gl').map((l: any) => l.classList.contains('add') ? '+' : l.classList.contains('del') ? '-' : ' '), [' ', '-', '+', '+', ' ']);
  assert.ok(ec.textContent.includes('@@ -1,3 +1,4 @@'));
  assert.ok(q('.ecard[data-file="docs/x.md"]').closest('.editit'), 'an edit with no call is a row of its own');
  // plan, in place
  assert.deepEqual(p.querySelectorAll('.prow').map((r: any) => r.textContent), ['✓Find it', '·Fix it']); assert.ok(q('.prow.done').textContent.includes('Find it'));
  emit({ t: 'agent.plan', items: [{ text: 'Find it', done: true }, { text: 'Fix it', done: true }] }); await idle();
  assert.equal(p.querySelectorAll('.planit').length, 1, 'the latest plan replaces the earlier one in place'); assert.equal(p.querySelectorAll('.prow.done').length, 2);
  // the error
  const er = q('.errit'); assert.ok(er.textContent.includes('✗') && er.textContent.includes('boom happened')); assert.equal(er.attrs.title, 'process');
  assert.equal(items().length, 10, 'the plan did not add a row');
  console.log('real: tools ok');
}

{
  // the header: the context ring; the doing line
  let ctx = q('[data-k="ctx"]', head());
  assert.equal(ctx.attrs['data-pct'], '36'); assert.equal(ctx.attrs.title, '72000 / 200000 tokens · $0.50'); assert.ok(!ctx.classList.contains('warn') && !ctx.classList.contains('crit'));
  assert.equal(ctx.querySelector('.arc').style.getPropertyValue('--p'), '36%');
  emit({ t: 'agent.usage', in: 1, out: 1, ctx: 150000, max: 200000 }); await idle();
  ctx = q('[data-k="ctx"]', head()); assert.equal(ctx.attrs['data-pct'], '75'); assert.ok(ctx.classList.contains('warn')); assert.equal(ctx.attrs.title, '150000 / 200000 tokens', 'no cost, no cost shown');
  emit({ t: 'agent.usage', in: 1, out: 1, ctx: 190000, max: 200000, cost: 1.234 }); await idle();
  ctx = q('[data-k="ctx"]', head()); assert.ok(ctx.classList.contains('crit')); assert.equal(ctx.attrs.title, '190000 / 200000 tokens · $1.23');
  assert.deepEqual([ringOf(undefined), ringOf({ in: 1, out: 1 }), ringOf({ in: 1, out: 1, ctx: 5 }), ringOf({ in: 1, out: 1, ctx: 5, max: 0 })], [null, null, null, null], 'unknown draws nothing');
  assert.equal(ringOf({ in: 1, out: 1, ctx: 70, max: 100 })!.level, '', 'over 70 is yellow, not at 70'); assert.equal(ringOf({ in: 1, out: 1, ctx: 91, max: 100 })!.level, 'crit');
  assert.equal(q('.doing', p).textContent, '', 'it needs you: the card speaks, not the doing line');
  console.log('real: header ok');
}

{
  // the ask dock: the oldest ask; the buttons; Y and N; a question with options and with text
  const dock = q('.adock');
  const card = () => q('.acard', dock);
  assert.equal(dock.querySelectorAll('.acard').length, 1, 'only the oldest ask'); assert.equal(card().attrs['data-ask'], 'a1');
  assert.equal(q('.q', card()).textContent, 'Run rm?'); assert.equal(q('.cmd', card()).textContent, 'rm -rf x');
  assert.deepEqual(card().querySelectorAll('[data-decide]').map((b: any) => b.textContent), ['Allow once', 'Allow for session', 'Deny']);
  assert.equal(q('[data-decide="allow"]', card()).attrs.title, 'Y'); assert.equal(q('[data-decide="deny"]', card()).attrs.title, 'N');
  assert.ok(guardOf(S(), 'ag1'), 'the panel is guarded while an ask shows');
  assert.deepEqual(S().approvals.filter((a) => a.thread === 'ag1').map((a) => a.id), ['ra:ag1:a1', 'ra:ag1:a2', 'ra:ag1:q1'], 'every open ask is an approval: the header button and the marks see it');
  assert.equal(S().threads.find((t) => t.id === 'ag1')!.status, 'needs');
  press(q('[data-decide="allow-session"]', card())); await idle();
  assert.deepEqual(sent('agents', 'answer').at(-1), ['ag1', 'a1', 'allow-session', undefined]);
  press(q('[data-decide="deny"]', card())); store.resolveApproval('ra:ag1:a1', 'deny'); await idle();
  assert.equal(sent('agents', 'answer').length, 1, 'an ask is answered once, from whichever button');
  assert.equal(card().attrs['data-ask'], 'a1', 'the ask stays until the runtime says it was answered');
  emit({ t: 'agent.asked', ask: 'a1', decision: 'allow-session' }); await idle();
  assert.equal(card().attrs['data-ask'], 'a2'); assert.deepEqual(card().querySelectorAll('[data-decide]').map((b: any) => b.attrs['data-decide']), ['allow', 'deny'], 'no session button when the runtime offers none');
  assert.equal(q('.where', card()).textContent, 'src/a.ts'); assert.ok(!card().querySelector('.cmd'));
  // Y and N in an empty composer
  const k1 = fire(ta(), 'keydown', { key: 'y' }); assert.ok(k1.defaultPrevented); await idle();
  assert.deepEqual(sent('agents', 'answer').at(-1), ['ag1', 'a2', 'allow', undefined], 'Y allows once');
  assert.ok(fire(ta(), 'keydown', { key: 'y', repeat: true }).defaultPrevented); assert.equal(sent('agents', 'answer').length, 2, 'a held key decides once');
  ta().value = 'y'; fire(ta(), 'input'); assert.ok(!fire(ta(), 'keydown', { key: 'y' }).defaultPrevented, 'in a draft Y is a letter'); ta().value = ''; fire(ta(), 'input');
  emit({ t: 'agent.asked', ask: 'a2', decision: 'allow' }); await idle();
  // the question
  assert.equal(card().attrs['data-ask'], 'q1'); assert.equal(q('.q', card()).textContent, 'Which colour?'); assert.deepEqual(card().querySelectorAll('[data-option]').map((b: any) => b.textContent), ['red', 'blue']);
  assert.ok(!card().querySelector('[data-decide]'), 'no Allow or Deny on a question');
  const n0 = sent('agents', 'answer').length;
  assert.ok(!fire(ta(), 'keydown', { key: 'n' }).defaultPrevented, 'N is not a pick on a question'); assert.equal(sent('agents', 'answer').length, n0);
  press(q('[data-option="blue"]', card())); await idle(); assert.deepEqual(sent('agents', 'answer').at(-1), ['ag1', 'q1', 'allow', 'blue']);
  q('[data-k="answer-text"]', card()).value = 'something else'; press(q('[data-k="answer"]', card())); await idle();
  assert.equal(sent('agents', 'answer').length, n0 + 1, 'answered once');
  emit({ t: 'agent.asked', ask: 'q1', decision: 'allow' }); emit({ t: 'agent.ask', ask: 'q2', kind: 'question', title: 'Name?' }); await idle();
  assert.ok(!card().querySelector('[data-option]'), 'no options: the field only');
  press(q('[data-k="answer"]', card())); assert.equal(sent('agents', 'answer').length, n0 + 1, 'an empty answer is not sent');
  q('[data-k="answer-text"]', card()).value = 'something else'; press(q('[data-k="answer"]', card())); await idle();
  assert.deepEqual(sent('agents', 'answer').at(-1), ['ag1', 'q2', 'allow', 'something else'], 'a typed answer');
  emit({ t: 'agent.asked', ask: 'q2', decision: 'allow' }); emit({ t: 'agent.ask', ask: 'q3', kind: 'question', title: 'Why?' }); await idle();
  q('[data-k="answer-text"]', card()).value = 'by enter'; fire(q('[data-k="answer-text"]', card()), 'keydown', { key: 'Enter' }); await idle();
  assert.deepEqual(sent('agents', 'answer').at(-1), ['ag1', 'q3', 'allow', 'by enter'], 'Enter answers');
  emit({ t: 'agent.asked', ask: 'q3', decision: 'allow' }); await idle();
  assert.equal(dock.querySelectorAll('.acard').length, 0, 'no ask, no card'); assert.ok(!guardOf(S(), 'ag1'), 'and no guard');
  // Allow once, Deny and N on fresh asks
  emit({ t: 'agent.ask', ask: 'b1', kind: 'network', title: 'Reach the net?', host: 'example.test' }); await idle();
  assert.equal(q('.where', card()).textContent, 'example.test'); press(q('[data-decide="allow"]', card())); await idle(); assert.deepEqual(sent('agents', 'answer').at(-1), ['ag1', 'b1', 'allow', undefined]);
  emit({ t: 'agent.asked', ask: 'b1', decision: 'allow' }); emit({ t: 'agent.ask', ask: 'b2', kind: 'other', title: 'Fine?' }); await idle();
  press(q('[data-decide="deny"]', card())); await idle(); assert.deepEqual(sent('agents', 'answer').at(-1), ['ag1', 'b2', 'deny', undefined]);
  emit({ t: 'agent.asked', ask: 'b2', decision: 'deny' }); emit({ t: 'agent.ask', ask: 'b3', kind: 'command', title: 'Run it?', command: 'ls' }); await idle();
  assert.ok(fire(ta(), 'keydown', { key: 'N' }).defaultPrevented); await idle(); assert.deepEqual(sent('agents', 'answer').at(-1), ['ag1', 'b3', 'deny', undefined], 'N denies');
  emit({ t: 'agent.asked', ask: 'b3', decision: 'withdrawn' }); await idle();
  assert.equal(q('.doing .dt', p).textContent, 'Fetching fetch page', 'with nothing to answer it says what it does');
  console.log('real: asks ok');
}

{
  // Keep and Undo: git with the file, the answer on the card
  const proj = 'rp-main';   // git is asked by the agent's space: the app runs it in that space's folder
  const card = (f: string) => q(`.ecard[data-file="${f}"]`);
  press(q('[data-k="keep"]', card('src/lock.ts'))); await idle();
  assert.deepEqual(sent('git', 'stage').at(-1), [proj, 'src/lock.ts']); assert.equal(q('[data-k="kept"]', card('src/lock.ts')).textContent, 'Kept ✓');
  assert.ok(!card('src/lock.ts').querySelector('[data-k="keep"], [data-k="undo"]'), 'a kept edit has no buttons');
  fails.add('stage:docs/x.md'); press(q('[data-k="keep"]', card('docs/x.md'))); await idle();
  assert.ok(card('docs/x.md').querySelector('[data-k="keep"]') && card('docs/x.md').querySelector('[data-k="undo"]'), 'a failed Keep leaves the buttons'); assert.match(q('.cerr', p).textContent, /index\.lock/);
  press(q('[data-k="undo"]', card('docs/x.md'))); await idle();
  assert.deepEqual(sent('git', 'discard').at(-1), [proj, 'docs/x.md']); assert.equal(q('[data-k="undone"]', card('docs/x.md')).textContent, 'Undone');
  press(q('[data-k="restore"]', card('docs/x.md'))); await idle();
  assert.deepEqual(sent('git', 'restore').at(-1), [proj, 'tok-docs/x.md'], 'Restore gives the token back');
  assert.ok(card('docs/x.md').querySelector('[data-k="keep"]'), 'restored: the choice is open again');
  assert.equal(items().length, 10);
  console.log('real: edits ok');
}

{
  // the composer: pills, Stop, Send
  // mode and model are select pills: the pill shows the current one, its menu lists the rest, and a pick goes to agents.set as the select's change did
  const label = (k: string) => q('.k-t', q(`[data-k="${k}"]`)).textContent, menu = () => $$('.k-menu .k-mi'), mtext = (r: any) => r.textContent.replace('✓', '');
  const open = (k: string) => { press(q(`[data-k="${k}"]`)); return menu().map(mtext); };
  const choose = (k: string, text: string) => { open(k); press(menu().find((r: any) => mtext(r) === text)!); };
  assert.ok(!p.querySelector('[data-k="runtime"]'), 'no runtime select for a real agent'); assert.ok(q('[data-k="mode"]').classList.contains('k-sel') && q('[data-k="model"]').classList.contains('k-sel'));
  assert.deepEqual(open('mode'), ['Ask', 'Plan', 'Accept edits', 'Auto', 'Full access']); assert.equal(label('mode'), 'Ask'); assert.equal(menu()[0]!.attrs['aria-checked'], 'true'); key(doc.activeElement, 'Escape'); assert.equal(menu().length, 0);
  assert.deepEqual(open('model'), ['sonnet', 'opus', 'haiku'], 'the current model first'); assert.equal(label('model'), 'sonnet'); key(doc.activeElement, 'Escape');
  choose('mode', 'Accept edits'); await idle(); assert.deepEqual(sent('agents', 'set').at(-1), ['ag1', { mode: 'edits' }]); assert.equal(label('mode'), 'Accept edits'); assert.equal(S().threads.find((t) => t.id === 'ag1')!.real!.mode, 'edits', 'the store knows');
  fails.add('set:full'); choose('mode', 'Full access'); await idle(); assert.equal(label('mode'), 'Accept edits', 'a mode that was refused goes back'); assert.match(q('.cerr', p).textContent, /no such mode/);
  choose('model', 'opus'); await idle(); assert.deepEqual(sent('agents', 'set').at(-1), ['ag1', { model: 'opus' }]);
  assert.deepEqual(open('model'), ['opus', 'sonnet', 'haiku']); key(doc.activeElement, 'Escape');
  // Stop: while it works, two presses
  const stop = () => q('[data-k="stop"]');
  assert.ok(!stop().hidden, 'it works, so it can be stopped'); assert.equal(stop().textContent, '■ Stop');
  press(stop()); assert.equal(stop().textContent, 'Stop it?'); assert.equal(sent('agents', 'stop').length, 0, 'one press stops nothing');
  press(stop()); await idle(); assert.deepEqual(sent('agents', 'stop')[0], ['ag1']);
  // Send, with the turn still running
  ta().value = 'next, please'; fire(ta(), 'input'); key(ta(), 'Enter'); await idle();
  assert.deepEqual(sent('agents', 'send').at(-1), ['ag1', 'next, please', { typed: true }]); assert.equal(ta().value, '', 'the box is empty after a send');
  ta().value = '  '; key(ta(), 'Enter'); await idle(); assert.equal(sent('agents', 'send').length, 1, 'a blank line is not sent');
  ta().value = 'by button'; fire(ta(), 'input'); press(q('[data-k="send"]')); await idle(); assert.deepEqual(sent('agents', 'send').at(-1), ['ag1', 'by button', { typed: true }]);
  const way = () => items().filter((x: any) => x.classList.contains('going')).map((x: any) => x.textContent);
  assert.equal(items().length, 12, 'what the person sent shows at once'); assert.deepEqual(way(), ['next, please◐', 'by button◐'], 'marked as on its way');
  emit({ t: 'agent.you', text: 'by button' }); await idle(); assert.equal(items().length, 12, 'the real one takes its place'); assert.deepEqual(way(), ['next, please◐']); assert.equal(items().at(-2).textContent, 'by button');
  console.log('real: composer ok');
}

{
  // a second run: its replay answers late, and a live event comes first; no ring while the window is unknown; the exit
  const q2 = agentPane('ag2', api);
  doc.body.append(q2.el); q2.state(S());
  const e2 = (ev: any, n: number) => ({ id: 'ag2', seq: n, ts: 0, ...ev });
  logs.set('ag2', [e2({ t: 'agent.you', text: 'first' }, 1), e2({ t: 'agent.turn', state: 'working' }, 2), e2({ t: 'agent.think', msg: 't', text: 'hmm', done: false }, 3)]);
  live!(e2({ t: 'agent.text', msg: 'm', text: 'later', done: true }, 4));
  await idle(); assert.equal(q2.el.querySelectorAll('.alog > div').length, 0, 'the live event waits for the replay');
  hold.get('ag2')!(); await idle();
  assert.deepEqual(q2.el.querySelectorAll('.alog > div').map((x: any) => ['you', 'think', 'md'].find((c) => x.classList.contains(c))), ['you', 'think', 'md'], 'replay first, then the event that came while it ran');
  assert.ok(q2.el.querySelector('.think .thinkbody') && q2.el.querySelector('.think .shim'), 'thinking that has not finished is open and shimmers');
  assert.equal(q2.head[0]!.querySelector('[data-k="ctx"]'), null, 'no usage, no ring');
  assert.equal(q2.el.querySelector('[data-k="model"]').hidden, true, 'a runtime with no models has no model pill');
  press(q2.el.querySelector('[data-k="mode"]')); assert.deepEqual($$('.k-menu .k-mi').map((r: any) => r.textContent.replace('✓', '')), ['Ask']); key(doc.activeElement, 'Escape');
  // two reports in one message: each one shut line with its chat and how it ended, never the owner's bubble; the words and the way to that chat are inside
  live!({ ...e2({ t: 'agent.told', parts: [{ id: 'k-1', title: 'First', ended: 'Finished', text: 'Done.' }, { id: 'k-2', title: 'Second', ended: 'Failed', text: 'No plan' }, { id: 'k-3', title: 'Third', ended: '', text: 'Look at a.ts\nand b.ts' }] }, 90) }); await idle();
  const told = () => q2.el.querySelector('.told');
  assert.ok(told() && !told().classList.contains('you')); assert.deepEqual(told().querySelectorAll('summary').map((x: any) => x.textContent), ['✓ First · Finished', '✗ Second · Failed', 'Third · Look at a.ts']);
  assert.deepEqual(told().querySelectorAll('summary').map((x: any) => x.classList.contains('fail')), [false, true, false]); assert.deepEqual(told().querySelectorAll('details').map((x: any) => !!x.open), [false, false, false]);
  assert.doesNotMatch(told().textContent, /k-1|k-2|not the owner/); assert.equal(told().querySelectorAll('.md')[2].textContent.replace(/\s+/g, ' ').trim(), 'Look at a.tsand b.ts');
  q2.dispose();

  // the first run ends: the asks go, the spinner stops, Stop goes
  emit({ t: 'agent.ask', ask: 'z1', kind: 'command', title: 'Last?', command: 'true' }); await idle();
  assert.equal(p.querySelectorAll('.acard').length, 1);
  emit({ t: 'agent.exit', code: 0 }); await idle();
  assert.equal(p.querySelectorAll('.acard').length, 0, 'an exit takes the asks'); assert.ok(q('[data-k="stop"]').hidden, 'nothing to stop');
  assert.ok(!q('[data-call="c3"]').querySelector('.tdot.run'), 'and nothing spins'); assert.equal(q('.doing', p).textContent, '');
  assert.equal(guardOf(S(), 'ag1'), false);
  // a demo agent is never drawn from the bridge
  assert.equal(calls.filter((c) => c.ns === 'agents' && c.args[0] === 'demo').length, 0);
  // Delete session: the process is killed once
  press(pane.head[1]!); press(q('[data-k="delete-session"]')); press(q('[data-k="delete-session"]')); await idle();
  assert.deepEqual(sent('agents', 'kill'), [['ag1']]); assert.ok(!S().threads.some((t) => t.id === 'ag1'));
  pane.dispose();
  assert.equal(p.querySelectorAll('.alog > div').length, 12, 'the page keeps what it drew');
}

assert.deepEqual(dom.noise, [], 'no warning or error');
assert.deepEqual(dom.misses(), [], 'no missing id');
assert.equal(dom.animating(), 0, 'every animation ended');
console.log('real: AGENT-REAL OK');
process.exit(0);
