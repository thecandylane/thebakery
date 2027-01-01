// The rows and the panel of "Go on at <machine>" in the stand-in DOM: which chats have them, off until the owner turns it on, nothing ticked, and a name like a secret has no box.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installDom, ROOT } from './smoke/dom.ts';

const dom: any = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 7, width: 1440, height: 860 }), asked: any[] = [];
const files = { changed: [{ name: 'a.ts', stays: '' }], loose: [{ name: 'new.ts', stays: '' }, { name: 'shop.kdbx', stays: 'named like a secret' }] };
let on = false, answer: object = {};
Object.assign(globalThis, { fetch: async (_u: string, o: any) => { const b = JSON.parse(o.body); asked.push(b); if (b.op === 'allow') on = b.on; return { ok: true, status: 200, json: async () => ({ ok: true, data: b.op === 'go' ? answer : { on, project: 'shop', ...files } }) }; } });
const { moveRows, movePanel } = await import('./move-menu.ts'), { getState } = await import('./store.ts');
const s = getState(), t = s.threads[0]!;
Object.assign(t, { real: { runtime: 'claude' }, machine: 'laptop' }); delete (t as any).run;
s.machines.splice(0, Infinity, { id: 'laptop', kind: 'node', title: 'MacBook' }, { id: 'm', kind: 'node', title: 'Mac mini', takes: true }, { id: 'n', kind: 'node', title: 'NAS' });
const labels = (busy = false) => moveRows(t.id, busy, () => null, () => {}).map((r) => [r.label, !!r.off, r.note]);

test('a row for each machine that takes a chat, for a chat of this machine only, and not while it works or that machine is away', () => {
  assert.deepEqual(labels(), [['Go on at Mac mini', false, undefined]]); assert.deepEqual(labels(true), [['Go on at Mac mini', true, 'after this turn']]);
  s.machines[1]!.online = false; assert.deepEqual(labels(), [['Go on at Mac mini', true, 'away']]); s.machines[1]!.online = true;
  t.machine = 'm'; assert.deepEqual(labels(), []); t.machine = 'laptop'; (t as any).run = 'r'; assert.deepEqual(labels(), []); delete (t as any).run;
});
test('the panel says it is off, then what goes; only what the owner ticks is sent, and a no is told in the panel', async () => {
  let body: any, closed = 0; const went: string[] = [], menu: any = { set: (p: any) => { body = p[0].body; }, close: () => { closed++; } }, k = (n: string) => body.querySelector(`[data-k="${n}"]`);
  movePanel(menu, t.id, { id: 'm', title: 'Mac mini' }, { on: false, project: 'shop', ...files }, (id) => went.push(id));
  assert.match(k('move-files').textContent, /Off for shop\. Turn it on only if its code may go to Mac mini\./); assert.equal(!!k('move-go').disabled, true);
  dom.press(k('move-on')); await dom.idle(); assert.deepEqual(asked.at(-1), { id: t.id, op: 'allow', on: true }); assert.equal(!!k('move-go').disabled, false);
  const boxes = [...k('move-files').querySelectorAll('input')]; assert.equal(boxes.length, 1, 'only the new file that may go has a box'); assert.equal(!!boxes[0].checked, false); assert.match(k('move-files').textContent, /shop\.kdbxstays here/);
  answer = { said: 'Not moved to Mac mini: it is away' }; dom.press(k('move-go')); await dom.idle(); assert.deepEqual(asked.at(-1), { id: t.id, op: 'go', to: 'm', take: [] }); assert.match(body.textContent, /it is away/); assert.equal(closed, 0);
  boxes[0].checked = true; dom.fire(boxes[0], 'change', {}); answer = {}; dom.press(k('move-go')); await dom.idle(); assert.deepEqual(asked.at(-1).take, ['new.ts']); assert.equal(closed, 1); assert.deepEqual(went, []);
});

const { setBaker } = await import('./live.ts'), { livesMenu } = await import('./lives-on.ts');
test('the Baker\'s main chat has one row, Lives on; a machine that cannot take it is off with the reason, and what is refused is said in the menu', async () => {
  setBaker(t.id); t.machine = 'm'; const out: any[] = [], replies: any[] = []; let parts: any[] = [], closed = 0; const menu: any = { set: (p: any) => { parts = p; }, close: () => { closed++; } };
  (globalThis as any).fetch = async (_u: string, o: any) => { out.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => replies.shift() }; };
  const rows = moveRows(t.id, true, () => menu, () => {}); assert.deepEqual(rows.map((r) => [r.label, r.note]), [['Lives on', 'Mac mini']]); setBaker('other'); assert.ok(!moveRows(t.id, false, () => menu, () => {}).some((r) => r.id === 'lives'), 'not for its other chats'); setBaker(t.id);
  const data = { home: 'm', list: [{ id: 'laptop', title: 'MacBook' }, { id: 'm', title: 'Mac mini' }, { id: 'n', title: 'NAS', no: 'away' }] }, seen = () => parts.map((p) => (p.body ? p.body.textContent : [p.label, p.on, !!p.off, p.note]));
  replies.push({ ok: true, data }); assert.equal(rows[0]!.run!(null as never), false); await dom.idle(); assert.deepEqual(out, [{ homes: true }]); assert.deepEqual(seen(), [['MacBook', false, false, undefined], ['Mac mini', true, false, undefined], ['NAS', false, true, 'away']]);
  replies.push({ ok: false, error: 'It works. Press again after this turn' }); parts[0].run(); assert.deepEqual(seen()[0], ['MacBook', false, true, 'Moving']); await dom.idle(); assert.deepEqual(out.at(-1), { home: 'laptop' }); assert.equal(seen().at(-1), 'It works. Press again after this turn'); assert.equal(seen()[0][2], false);
  replies.push({ ok: true, data: { home: 'm', gone: true } }); parts[0].run(); await dom.idle(); assert.deepEqual(seen()[0], ['Start a new one here?', false, false, undefined]); assert.equal(closed, 0);
  replies.push({ ok: true, data: { home: '', id: 'x' } }); parts[0].run(); await dom.idle(); assert.deepEqual(out.at(-1), { home: 'laptop', anew: true }); assert.equal(closed, 1);
  const b = livesMenu(); document.body.append(b); dom.press(b); assert.deepEqual([...document.querySelectorAll('.k-menu .k-lb')].map((x) => x.textContent), ['Lives on']); setBaker(''); t.machine = 'laptop';
});
