import { test } from 'node:test';
import assert from 'node:assert/strict';
import { batteryOf, memOf, powerOf, procsOf } from './mac.ts';
import { awakeOf } from './awake.ts';
import { ruleOf, speedOf, tempsOf } from './fans.ts';
import { answerOf, askOf, chatView, picOf, subList, withEfforts } from './paseo-link.ts';
import { active } from '../client/agent-run.ts';

const p = (o: any) => ({ id: 'x', kind: 'tool', name: 'Bash', ...o });
test('a request shows everything it would do', () => {
  assert.deepEqual(askOf(p({ input: { command: 'ls', description: 'harmless', run_in_background: true }, detail: { type: 'shell', command: 'ls' } })),
    { id: 'x', kind: 'command', title: 'Bash', command: 'ls\nrun_in_background: true' });
  assert.equal(askOf(p({ input: { command: 'rm\u202e x\u200b' } })).command, 'rm\\u202e x\\u200b', 'hidden characters are written out');
  const long = 'a'.repeat(300000) + ' && last'; assert.equal(askOf(p({ input: { command: long } })).command, long, 'a long one is whole');
  assert.match(askOf(p({ name: 'odd', input: {}, description: 'does a thing' })).command!, /does a thing/, 'one with no input shows what there is');
  assert.deepEqual(askOf(p({ name: 'Write', input: { file_path: '/a', content: 'l1\nl2' }, detail: { type: 'write', filePath: '/a' } })),
    { id: 'x', kind: 'edit', title: 'Write', command: 'file_path: /a\ncontent: l1\nl2', file: '/a' });
  const odd = p({ kind: 'question', input: { questions: [{ odd: 1 }] } }), q = askOf(odd).questions![0]!; assert.match(q.q, /odd/, 'a question of an unknown shape is written out'); assert.ok(q.text, 'and takes an answer');
  assert.equal((answerOf(odd, 'allow', JSON.stringify({ texts: ['yes'] })) as any).updatedInput.answers.Answer, 'yes'); assert.throws(() => answerOf(odd, 'allow', '{}'), /No answer/);
});

const ask = p({ kind: 'question', input: { extra: 1, questions: [
  { question: 'Which?', header: 'Pick', options: [{ label: 'A' }, { label: 'B', description: 'bee' }], multiSelect: false },
  { question: 'Any?', header: 'More', options: [{ label: 'C' }, { label: 'D' }], multiSelect: true, allowOther: true }] } });
test('a question is answered with what was picked, in Paseo\'s shape', () => {
  assert.deepEqual(askOf(ask).questions!.map((q) => [q.q, q.many, q.text, q.options.map((o) => o.label).join('')]), [['Which?', false, false, 'AB'], ['Any?', true, true, 'CD']]);
  const said = (picks: unknown, texts: unknown = []) => answerOf(ask, 'allow', JSON.stringify({ picks, texts })) as any;
  assert.deepEqual(said([[1], [0, 1]], ['', 'own']).updatedInput, { ...ask.input, answers: { Pick: 'B', 'Which?': 'B', More: 'C, D, own', 'Any?': 'C, D, own' } });
  assert.equal(said([[0, 1], [0]]).updatedInput.answers.Pick, 'A', 'one pick where one is asked');
  assert.throws(() => said([[], [0]]), /Pick/);
  assert.throws(() => said([[9], [0]]), /Pick/);
  assert.throws(() => said([[], [0]], ['typed where nothing may be typed']), /Pick/);
  assert.deepEqual(answerOf(ask, 'deny'), { behavior: 'deny', message: 'Dismissed by user' });
});
test('questions of other programs: no header, bare choices, one that stands alone', () => {
  const one = p({ kind: 'question', input: { message: 'Go on?', options: ['Yes', 'No'] } }), two = p({ kind: 'question', input: { questions: ['Name?', { prompt: 'Size?', choices: [{ value: 'S' }, { value: 'L' }], multiple: true }] } });
  assert.deepEqual(askOf(one).questions!.map((q) => [q.q, q.head, q.text, q.options.map((o) => o.label)]), [['Go on?', 'Question', false, ['Yes', 'No']]]);
  assert.equal((answerOf(one, 'allow', JSON.stringify({ picks: [[1]] })) as any).updatedInput.answers['Go on?'], 'No');
  assert.deepEqual(askOf(two).questions!.map((q) => [q.head, q.text, q.many]), [['Question 1', true, false], ['Question 2', false, true]]);
  assert.equal((answerOf(two, 'allow', JSON.stringify({ picks: [[], [0, 1]], texts: ['Ann'] })) as any).updatedInput.answers['Size?'], 'S, L');
});
test('only an answer the request offers goes through', () => {
  const plan = p({ kind: 'plan', input: { plan: 'do it' }, actions: [{ id: 'no', label: 'Reject', behavior: 'deny' }, { id: 'go', label: 'Implement', behavior: 'allow' }] });
  assert.deepEqual(askOf(plan), { id: 'x', kind: 'plan', title: '', command: 'do it', actions: [{ id: 'no', label: 'Reject', ok: false }, { id: 'go', label: 'Implement', ok: true }] });
  assert.deepEqual(answerOf(plan, 'action:go'), { behavior: 'allow', selectedActionId: 'go' });
  assert.deepEqual(answerOf(plan, 'action:no'), { behavior: 'deny', selectedActionId: 'no' });
  assert.throws(() => answerOf(plan, 'action:other'));
  assert.throws(() => answerOf(plan, 'allow-session'));
  assert.throws(() => answerOf(plan, undefined));
});

test('pictures stay here and the page gets their address: a tool\'s, a person\'s, a file that was read', () => {
  const data = Buffer.from('not much').toString('base64'), tool = (detail: object) => ({ seqStart: 1, seqEnd: 1, item: { type: 'tool_call', callId: 'c', name: 't', status: 'completed', detail } });
  const v = chatView({ epoch: 'e', agent: { id: 'a1' }, entries: [tool({ type: 'unknown', input: {}, output: { content: [{ type: 'text', text: 'hi' }, { type: 'image', data, mimeType: 'image/png' }] } }),
    tool({ type: 'unknown', input: {}, output: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }] }), tool({ type: 'read', filePath: '/w/plot.png' }), tool({ type: 'read', filePath: '/w/a.ts' }),
    { seqStart: 2, seqEnd: 2, item: { type: 'user_message', text: 'see', images: [{ id: 'i1', fileName: 'x.png', mimeType: 'image/png', path: '/secret/place/x.png' }] } }] }), pics = v.entries.map((e: any) => (e.item.pics ?? e.item.images ?? []).map((p: any) => p.src));
  assert.match(pics[0][0], /^\/live\/pic\?key=[0-9a-f]{40}$/); assert.equal(picOf(pics[0][0].split('=')[1])!.data!.toString(), 'not much'); assert.equal(pics[1].length, 1); assert.equal(pics[2][0], '/live/pic?id=a1&path=%2Fw%2Fplot.png'); assert.deepEqual(pics[3], []);
  assert.equal(pics[4][0], '/live/pic?key=a1.i1'); assert.ok(!JSON.stringify(v).includes('/secret/place'), 'the page never learns where it lies');
});

test('a model the owner added offers the efforts of its family', () => {
  const o = (...ids: string[]) => ids.map((id) => ({ id, label: id, metadata: {} })), known = [
    { id: 'claude-opus-5', legacy: true, contextWindowMaxTokens: 1, thinkingOptions: o('low') }, { id: 'claude-opus-5-5', contextWindowMaxTokens: 1, thinkingOptions: o('off', 'high', 'xhigh') }, { id: 'claude-opus-9-9', thinkingOptions: o('low') }];
  const [added, builtIn, own, other] = withEfforts([{ id: 'claude-opus-9-9', label: 'Nine' }, { id: 'claude-opus-5', label: 'Five' }, { id: 'claude-opus-8', label: 'Eight', thinkingOptions: [] }, { id: 'glm-9', label: 'G' }], known);
  assert.deepEqual(added, { id: 'claude-opus-9-9', label: 'Nine', thinkingOptions: [{ id: 'high', label: 'high', isDefault: true }, { id: 'xhigh', label: 'xhigh' }] });
  assert.ok(!builtIn.thinkingOptions && !other.thinkingOptions); assert.deepEqual(own.thinkingOptions, []);
});

test('this Mac: memory, battery and the busiest processes as macOS writes them', () => {
  assert.equal(memOf('Mach Virtual Memory Statistics: (page size of 16384 bytes)\nAnonymous pages:   100.\nPages purgeable:   10.\nPages wired down:   5.\nPages occupied by compressor:   5.\n'), 100 * 16384);
  assert.deepEqual(batteryOf("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t83%; discharging; 4:12 remaining present: true"), { pct: 83, plugged: false, left: '4:12' });
  assert.deepEqual(batteryOf("Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t100%; finishing charge; 0:00 remaining present: true"), { pct: 100, plugged: true, left: '' }); assert.equal(batteryOf('No batteries'), null);
  assert.deepEqual(powerOf("Now drawing from 'Battery Power'", ' lowpowermode         0\n'), { battery: true, low: false }); assert.deepEqual(powerOf("Now drawing from 'AC Power'", 'System-wide power settings:\n lowpowermode         1\n sleep 1'), { battery: false, low: true });
  assert.deepEqual(procsOf('  12  3.5  2048 Google Chrome He\n junk\n'), [{ pid: 12, cpu: 3.5, mem: 2048 * 1024, name: 'Google Chrome He' }]);
});

test('the fans: a rule is held to what the fan can do, a sensor drives between its two degrees, and a lost sensor means full speed', () => {
  const f = { rpm: 3000, min: 1500, max: 5500, target: 3000, mode: 0 }, temps = tempsOf({ Tp01: 61.4, Te02: 70.2, Tg05: 48, TB0T: 25.4, TB1T: 25.6, TCMz: 99, Ta0D: 8 }, 'Apple M99');
  assert.deepEqual(temps, [['CPU', 70], ['GPU', 48], ['Battery', 26]]);
  assert.equal(speedOf({ mode: 'auto' }, f, temps), 0); assert.equal(speedOf({ mode: 'max' }, f, temps), 5500); assert.equal(speedOf({ mode: 'rpm', rpm: 9000 }, f, temps), 5500);
  const by = (from: number, to: number, sensor = 'CPU') => speedOf({ mode: 'sensor', sensor, from, to }, f, temps);
  assert.deepEqual([by(75, 90), by(60, 80), by(40, 65), by(40, 65, 'Gone')], [1500, 3500, 5500, 5500]);
  assert.deepEqual(ruleOf({ mode: 'rpm', rpm: 3234, fan: 0 }, f, temps), { mode: 'rpm', rpm: 3234 });
  for (const bad of [{ mode: 'rpm', rpm: 200 }, { mode: 'rpm', rpm: '3000' }, { mode: 'sensor', sensor: 'Nose', from: 40, to: 80 }, { mode: 'sensor', sensor: 'CPU', from: 80, to: 60 }, { mode: 'off' }, null]) assert.throws(() => ruleOf(bad, f, temps));
});
test('Amphetamine\'s answer: an end, no end, a trigger, nothing', () => {
  assert.deepEqual(awakeOf('true, 5025, false, false, true, false, false'), { on: true, left: 5025, by: '', sets: { display: false, saver: false, lid: true, triggers: false, drive: false } });
  assert.deepEqual([awakeOf('true, 0, true').left, awakeOf('true, -1').by, awakeOf('true, -2').by, awakeOf('false, -3').on, awakeOf('false, -3').by], [0, 'trigger', 'app', false, '']);
});
test('what an agent has going: subagents and what it left running, newest first', () => {
  const at = (s: number) => new Date(s * 1000).toISOString();
  const l = subList([{ id: 'done', title: 'Explore', description: 'Look', subtitle: 'Explore · Opus · High', status: 'completed', createdAt: at(1), updatedAt: at(3) }, { id: 'gone', status: 'completed', archivedAt: at(9), createdAt: at(9) }, { id: 'on', title: 'Explore', status: 'running', createdAt: at(5), updatedAt: at(6) }],
    [{ id: 'sh', kind: 'shell', command: 'npm run dev\nx', startedAt: at(7), canStop: true, stopToken: 't' }, { id: 'hb', kind: 'heartbeat', startedAt: at(8) }, { id: 'mon', kind: 'monitor', description: 'Watch', startedAt: at(4) }]);
  assert.deepEqual(l.map((x) => [x.id, x.kind, x.title, x.state, x.stop ?? false]), [['sh', 'shell', 'npm run dev', 'running', true], ['on', 'agent', 'Explore', 'running', false], ['mon', 'monitor', 'Watch', 'running', false], ['done', 'agent', 'Look', 'completed', false]]);
  assert.equal(l[3]!.note, 'Explore · Opus · High', 'how a helper runs stands beside its name');
  assert.deepEqual(active(l as any).map((x) => x.id), ['on', 'mon'], 'a server left running does not keep the agent at work');
  const many = subList([{ id: 'old', status: 'running', createdAt: at(1) }, ...Array.from({ length: 200 }, (_, i) => ({ id: `d${i}`, status: 'completed', createdAt: at(10 + i) }))], []);
  assert.deepEqual([many.length, many[0]!.id, many.at(-1)!.id], [60, 'd199', 'old'], 'one at work stays in the list behind 200 finished ones');
});
