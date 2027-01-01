// Starts the real desk (boot.ts) in the stand-in DOM on a made-up /live/state. Fails on any throw, missing id, or demo leftover.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { installDom, ROOT } from '../client/smoke/dom.ts';
import { live as d } from './state.fixture.ts';
let opened = '';
const dom: any = installDom({ html: readFileSync(ROOT + '/index.html', 'utf8'), seed: 7, width: 1440, height: 860 });
(globalThis as any).fetch = async (u: string, o?: any) => { if (u.startsWith('/live/chat?')) { opened = new URLSearchParams(u.split('?')[1]).get('id')!; return { ok: true, status: 200, json: async () => ({ v: '1', epoch: 'e', cwd: '', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], usage: null, entries: [...Array.from({ length: 400 }, (_, i) => ({ at: i + 1, item: { type: 'assistant_message', text: `line ${i}` } })), { at: 999, item: { type: 'user_message', text: 'stand-in' } }] }) }; }
  if (u === '/live/kinds') return { ok: true, json: async () => [] }; if (u === '/live/archive' || u === '/live/attention') return { ok: true, json: async () => ({ ok: true }) }; if (u === '/live/git') return { ok: true, json: async () => ({ ok: false, error: 'stand-in' }) }; assert.equal(u, '/live/state'); return { ok: true, json: async () => structuredClone(d) }; };
await import('../client/boot.ts');
for (let i = 0; i < 10; i++) { dom.settle(); await dom.idle(); dom.run(0.5); }
const { getState } = await import('../client/store.ts'), s = getState();
assert.equal(s.projects.length, d.projects.length); assert.equal(s.threads.length, d.agents.length); assert.ok(s.threads.every((t) => t.real), 'no demo agent is left');
assert.deepEqual([s.machines.map((m) => [m.title, m.online !== false]), s.threads.at(-1)!.machine, s.spaces.find((x) => x.project === 'opera@Server')!.machine], [[['MacBook', true], ['Server', true], ['Mini', false]], 'srv_1', 'srv_1'], 'each thing is on its own machine');
assert.equal(s.approvals.length, d.agents.reduce((n: number, a: any) => n + a.asks.length, 0), 'every waiting permission shows');
const wins = [...dom.doc.querySelectorAll('.win')].map((w: any) => [w.attrs['data-id'], w.hidden ? 'min' : 'open', w.style.left, w.style.top, w.style.width, w.style.height].join(' '));
console.log(wins.join('\n'));
{ const t: any = dom.doc.querySelector('.win[data-id="today"]'); assert.ok(t && !t.hidden, 'the tickets are out'); const n = (v: string) => parseFloat(v);
  for (const id of ['sea1', 'sea2', 'mods']) assert.ok(dom.$('#' + id).style.clipPath.includes(`M${n(t.style.left)} ${n(t.style.top)}H${n(t.style.left) + n(t.style.width)}V`), `${id} passes behind them`); }
let draws = 0; (await import('../client/store.ts')).onRun(() => { draws++; });
const row: any = dom.doc.querySelector(`[data-thread="${s.threads[0]!.id}"]`); assert.ok(row, 'the sidebar lists the agent'); dom.press(row); await dom.idle();
dom.settle(); await dom.idle();
assert.equal(opened, s.threads[0]!.id, 'a press on an agent reads its chat');
assert.equal(dom.doc.querySelector(`.arow.live[data-thread="${s.threads[0]!.id}"]`)?.attrs['aria-current'], 'true', 'the chat in front is the one marked');
assert.ok([...dom.doc.querySelectorAll('[data-project]')].every((p: any) => p.attrs['aria-pressed'] === undefined), 'the project line is not the one marked');
const aw: any = dom.doc.querySelector('.win[data-id="space"]'); assert.ok(aw && !aw.hidden && aw.textContent.includes('stand-in'), 'and v2\'s panel shows it');
assert.ok(draws > 0 && draws < 6, `a chat of 400 lines is drawn in one go, not line by line: ${draws} times`);
{ const id = s.threads[2]!.id, on = () => getState().threads.some((t) => t.id === id); await (globalThis as any).bakery.agents.kill(id);   // the made-up server goes on listing it, as an answer that was on its way does
  d.agents[0]!.title = 'Another name'; let told = 0; (await import('../client/store.ts')).subscribe(() => { told++; });
  for (let i = 0; i < 30; i++) d.agents.push({ ...structuredClone(d.agents[0]!), id: `more${i}`, working: true });
  for (let i = 0; i < 10; i++) { dom.run(0.5); await dom.idle(); } assert.ok(getState().threads.some((t) => t.title === 'Another name'), 'the list was read again'); assert.ok(!on(), 'an archived agent does not blink back');
  assert.ok(told > 0 && told < 12, `30 agents that change are one change of the desk, not 30: ${told}`); }
{ d.projects.push({ id: 'Baker', path: '/work/Baker', color: 'white' }); d.agents.push({ ...structuredClone(d.agents[0]!), id: 'first', project: 'Baker', cwd: '/work/Baker', title: 'Baker' });
  await (globalThis as any).bakery.find('first'); assert.ok(getState().threads.some((t) => t.id === 'first'), 'a chat whose folder was no project yet is on the page at once: the first Baker of a new machine'); }
assert.deepEqual(dom.misses(), []); assert.deepEqual(dom.noise, []);
console.log('needs:', dom.$('#needs-n').textContent, '| statuses:', s.threads.map((t) => t.status).join(','), '| LIVE OK'); process.exit(0);
