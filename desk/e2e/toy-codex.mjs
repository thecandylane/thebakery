// A stand-in for `codex app-server`, for answered.e2e.ts where Codex has no sign-in: the first turn asks a question that holds nothing up and ends; each later turn says what it heard.
// TOY_LOG: a file with every turn/start and turn/steer it got, a line each.
import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

if (process.argv.includes('--version')) { console.log('codex-cli 0.179.0'); process.exit(); }
const out = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n'), tell = (method, params) => out({ method, params });
const effort = [{ reasoningEffort: 'low', description: 'Low' }], model = { id: 'toy', model: 'toy', displayName: 'Toy', description: 'Toy', hidden: false, isDefault: true, supportedReasoningEfforts: effort, defaultReasoningEffort: 'low', inputModalities: ['text'] };
let threads = 0, turns = 0;
const asked = new Set(), thread = (id, cwd) => ({ id, sessionId: id, preview: '', ephemeral: false, modelProvider: 'openai', createdAt: 0, updatedAt: 0, status: { type: 'idle' }, path: null, cwd, cliVersion: '0.179.0', source: 'appServer', turns: [] });
const turn = (threadId, input) => {
  const id = `turn-${++turns}`, text = input.map((x) => x.text ?? '').join('\n');
  setTimeout(() => {
    tell('turn/started', { threadId, turn: { id, items: [], status: 'inProgress', error: null } });
    tell('item/completed', { threadId, turnId: id, item: { type: 'userMessage', id: `u-${id}`, content: input } });
    const say = (item) => { tell('item/started', { threadId, turnId: id, item }); tell('item/completed', { threadId, turnId: id, item }); };
    if (!asked.has(threadId)) {
      asked.add(threadId);
      say({ type: 'agentMessage', id: `q-${id}`, text: '', delivery: 'async', questions: [{ title: 'Which ship should I take?', options: ['The updated ship-8', 'The old one'] }] });
    }
    say({ type: 'agentMessage', id: `a-${id}`, text: turns === 1 ? 'WAITING' : `HEARD ${text.split('\n')[0]}` });
    tell('turn/completed', { threadId, turn: { id, items: [], status: 'completed', error: null } });
  }, 100);
  return { turn: { id, items: [], status: 'inProgress', error: null } };
};
createInterface({ input: process.stdin }).on('line', (l) => {
  const m = JSON.parse(l), p = m.params ?? {};
  if (m.id === undefined || !m.method) return;
  if (/^turn\/(start|steer)$/.test(m.method) && process.env.TOY_LOG) appendFileSync(process.env.TOY_LOG, `${m.method} ${JSON.stringify(p.input)}\n`);
  const result = {
    initialize: () => ({ userAgent: 'toy', codexHome: process.env.CODEX_HOME ?? '', platformFamily: 'unix', platformOs: 'macos' }),
    'model/list': () => ({ data: [model], nextCursor: null }),
    'config/read': () => ({ config: {}, origins: {} }),
    'thread/start': () => { const t = thread(`toy-${++threads}`, p.cwd); return { thread: t, model: 'toy', modelProvider: 'openai', cwd: p.cwd, approvalPolicy: 'never', sandbox: { type: 'dangerFullAccess' }, reasoningEffort: 'low' }; },
    'thread/loaded/list': () => ({ data: [`toy-${threads}`], nextCursor: null }),
    'thread/read': () => ({ thread: thread(p.threadId, '') }),
    'turn/start': () => turn(p.threadId, p.input),
    'turn/steer': () => ({ turnId: p.expectedTurnId }),
  }[m.method]?.() ?? { data: [], nextCursor: null };
  out({ id: m.id, result });
});
