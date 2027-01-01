// The chat bar and the panel's own New agent: model, effort, mode, a switch, another program, archive.
import assert from 'node:assert/strict';
import { bridge, choose, dom, finish, P, pillText, press, q, rows, S, say, spin, T } from './e2e.ts';

await spin(() => S().spaces.some((x) => x.id === 'toy-main'), 'the toy project');
if (!q('[data-project="toy"]')) { press('[data-k="fd-n:laptop"]'); await dom.idle(2); }
await spin(() => q('[data-project="toy"]'), 'the toy row, under No agents when it has none');
press('[data-project="toy"]');
await spin(() => q(`${P} [data-k="plus"]`), 'a press on the project brings its panel out');
const before = new Set(S().threads.map((t) => t.id));
press(`${P} [data-k="plus"]`); await dom.idle(2); press('.k-menu [data-k="m-agent"]');
await spin(() => S().threads.some((t) => !before.has(t.id) && q(`${P} .apane[data-thread="${t.id}"]`)), 'New agent opens an idle one');
const id = S().threads.find((t) => !before.has(t.id) && q(`${P} .apane[data-thread="${t.id}"]`))!.id;
await spin(() => pillText('model') && pillText('effort') && pillText('mode'), 'the bar fills');
const bar = () => ['model', 'effort', 'mode'].map(pillText).join(' | ');
console.log('NEW OK:', bar(), '| switches:', dom.$$(`${P} .feats [data-k]`).map((x: any) => x.attrs['aria-label']));

await choose('effort', 'high'); await spin(() => pillText('effort') === 'High', 'effort shows');
await choose('mode', 'acceptEdits'); await spin(() => /Accept/.test(pillText('mode')), 'mode shows');
// Paseo 0.23 asks Claude whether the plan has Fast, and offers no switch for it where it has not. Ultracode is there then, for Haiku too, so only Fast shows that a switch goes with its model.
await spin(() => q(`${P} .feats [data-k]`), 'its switches come');
const fast = !!q(`${P} .feats [data-k="feat-fast_mode"]`), sw = `${P} .feats [data-k="feat-${fast ? 'fast_mode' : 'ultracode'}"]`, on = (v: boolean) => spin(() => q(sw)?.attrs['aria-pressed'] === String(v), `the switch is ${v ? 'on' : 'off'}`);
press(sw); await on(true); if (!fast) { press(sw); await on(false); }
await choose('model', 'claude/claude-haiku-5-5'); await spin(() => /Haiku/.test(pillText('model')), 'model shows');
if (fast) await spin(() => !q(sw), 'a model without it has no such switch');
console.log('SET OK:', bar());
assert.equal((await bridge.agents.set(id, { effort: 'nonsense' })).ok, false); assert.equal((await bridge.agents.set(id, { mode: 'nonsense' })).ok, false); assert.equal((await bridge.agents.set(id, { model: 'claude-haiku-5-5', effort: '' })).ok, false);

say('Remember the word pelican. Reply with only: ok'); await spin(() => T(id).status === 'idle' && rows().length >= 2 && /ok/i.test(rows().at(-1)!), 'it answers');
press(`${P} .crow [data-k="model"]`); await dom.idle(2); const gpt = dom.$$('.k-menu [data-value]').map((x: any) => x.attrs['data-value']).find((v: string) => v.startsWith('codex/'))!; press(`.k-menu [data-value="${gpt}"]`); await spin(() => /GPT/i.test(pillText('model')), 'the bar shows the other program');
assert.ok(q(`${P} .crow [data-k="model"]`).className.includes('next'), 'marked as waiting'); assert.equal(T(id).real.runtime, 'claude', 'nothing moved yet'); console.log('WAITING:', bar());
await choose('effort', 'low');
say('Which word did I ask you to remember? Reply with only that word. Use no tools.');
await spin(() => T(id).real.runtime === 'codex' && T(id).status === 'idle' && /pelican/i.test(rows().at(-1)!), 'the other program goes on with the same chat', 60000);
console.log('SWITCH OK:', bar(), rows().slice(-2));

press(`${P} .apane [data-k="menu"], ${P} [data-k="menu"]`); await dom.idle(2);
dom.press(q('.k-menu [data-k="m-archive"]'));
await spin(() => !T(id), 'it leaves the list'); for (let i = 0; i < 3; i++) await spin(() => true, ''); assert.ok(!T(id)); console.log('ARCHIVE OK');
finish();
