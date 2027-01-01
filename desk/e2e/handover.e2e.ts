// A chat that goes on in another program has its whole earlier work, on a throwaway engine with two toy programs: after a used-up plan (never-stop.ts), after a switch by hand and a second one (/live/switch),
// and what bakery_past gives the new program. What a program is sent is written down by the program itself, so this looks at what arrives and not at what was sent.
// Engine on 48591, desk on 48592. node desk/e2e/handover.e2e.ts
// Also: an engine that is away between the read and the switch, a picture and a file the owner attached, a program that asks before bakery_past and before something else, a program that cannot call it, a message that waits.
// REAL=1: instead, Claude (Haiku, on the plan of this machine) takes the made-up chat over and is asked for what stands only in an early thought and only in the middle of an early output. It may look at no file.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-handover-'))), WS = 48591, PORT = 48592, B = `http://127.0.0.1:${PORT}`, HOME = join(DIR, 'engine'), FILES = join(DIR, 'files');
for (const p of [PORT, WS]) if (await fetch(`http://127.0.0.1:${p}`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error(`Port in use ${p}`);
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
const env = { ...process.env, PASEO_HOME: HOME }, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T> | T, what: string, s = 60): Promise<NonNullable<T>> { for (const end = Date.now() + s * 1000; Date.now() < end; await nap(250)) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v as NonNullable<T>; } throw new Error(`Timed out waiting for ${what}`); }
const paseo = (cwd: string, ...a: string[]) => execFileSync('paseo', a, { cwd, env, timeout: 120000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const get = async (p: string): Promise<any> => (await fetch(B + p)).json(), post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
// 'work': 60 thoughts and 60 commands. 'past {…}': it calls bakery_past. With <name>.out there, its plan is out.
const TOY = `import { createInterface } from 'node:readline';
import { appendFileSync, existsSync } from 'node:fs';
const [name, dir] = process.argv.slice(2), at = new Map(), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
const waiting = new Map(), stops = new Map(); let asked = 0;
const ask = (sessionId, what, args) => new Promise((done) => { const id = 'q' + ++asked; waiting.set(id, done); send({ id, method: 'session/request_permission', params: { sessionId, toolCall: { toolCallId: id, name: what, title: 'Call ' + what, kind: 'other', status: 'pending', rawInput: args ? JSON.parse(args) : {} }, options: [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }, { optionId: 'always', name: 'Always', kind: 'allow_always' }, { optionId: 'no', name: 'No', kind: 'reject_once' }] } }); });
async function call(servers, tool, args) {
  for (const s of servers) { if (!s.url) continue;
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...Object.fromEntries((s.headers ?? []).map((h) => [h.name, h.value])) };
    const rpc = async (method, params, id) => { const r = await fetch(s.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(id ? { id } : {}) }) }), sid = r.headers.get('mcp-session-id'); if (sid) headers['mcp-session-id'] = sid;
      const t = await r.text(); if (!id) return null; const line = t.trimStart().startsWith('{') ? t : t.split('\\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).find((l) => l.includes('"id"')); return JSON.parse(line).result; };
    await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'toy', version: '1' } }, 1); await rpc('notifications/initialized', {});
    const t = (await rpc('tools/list', {}, 2)).tools.find((x) => x.name.endsWith(tool)); if (t) return (await rpc('tools/call', { name: t.name, arguments: args }, 3)).content.map((c) => c.text ?? '').join(''); }
  return 'NO TOOL';
}
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l); if (!m.method) { waiting.get(m.id)?.(m.result?.outcome?.optionId ?? 'none'); return; } const sessionId = m.params?.sessionId, up = (update) => send({ method: 'session/update', params: { sessionId, update } }), say = (text) => up({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } });
  if (m.method === 'session/cancel') { stops.get(sessionId)?.(); return; }
  let result = { stopReason: 'end_turn' };
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: { loadSession: true, mcpCapabilities: { http: true } } };
  else if (m.method === 'session/new' || m.method === 'session/load') { result = { sessionId: sessionId ?? name + Date.now() }; at.set(result.sessionId, m.params); }
  else if (m.method === 'session/prompt') { const parts = m.params.prompt.map((p) => p.text ?? ''), text = parts.join('\\n');
    if (text.includes('Generate a title')) return send({ id: m.id, result });
    appendFileSync(dir + '/prompts.log', JSON.stringify({ name, parts }) + '\\n');
    if (existsSync(dir + '/' + name + '.out')) return send({ id: m.id, error: { code: -32003, message: "You've hit your usage limit. Try again at Dec 23rd, 2099 1:37 AM" } });
    const own = parts.at(-1).trim();
    if (own === 'work') for (let i = 0; i < 60; i++) {
      up({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: i === 3 ? 'The spare key hangs behind the flour, on hook 4471.' : 'Thought ' + i + ' of ' + name } });
      const toolCallId = name + i, out = 'begin ' + i + '\\n' + 'crumbs '.repeat(700) + (i === 2 ? '\\nThe serial of the oven is QX-9034.\\n' : '') + 'crumbs '.repeat(700) + '\\nend ' + i;
      up({ sessionUpdate: 'tool_call', toolCallId, title: 'look ' + i, kind: 'execute', status: 'in_progress', rawInput: { command: 'look ' + i } });
      up({ sessionUpdate: 'tool_call_update', toolCallId, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: out } }], rawOutput: { output: out } }); }
    if (own === 'slow') await new Promise((r) => { stops.set(sessionId, r); setTimeout(r, 6000); });   // told to stop it stops, as the real ones do: what is sent into this turn then gets here every time
    if (own.startsWith('asks ')) { const [, what, args] = /^asks (\\S+) ?(.*)$/.exec(own); const r = await ask(sessionId, what, args); return say('ASKED ' + what + ' ' + r), send({ id: m.id, result }); }
    if (own.startsWith('past ')) say('PAST ' + await call(at.get(sessionId).mcpServers, 'bakery_past', JSON.parse(own.slice(5))).catch((e) => 'FAILED ' + e.message)); else say('Done by ' + name); }
  if (m.id != null) send({ id: m.id, result }); });`;
const prompts = (): { name: string; parts: string[] }[] => (existsSync(join(DIR, 'prompts.log')) ? readFileSync(join(DIR, 'prompts.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
const work = (p: { parts: string[] }) => p.parts.filter((x) => x.startsWith('<earlier-work>')), theirs = (p: { parts: string[] }) => p.parts.filter((x) => x.startsWith('<chat-history-summary>'));
let desk: ChildProcess | undefined;
try {
  mkdirSync(HOME); mkdirSync(FILES); mkdirSync(join(DIR, 'desk')); writeFileSync(join(DIR, 'toy.mjs'), TOY); writeFileSync(join(FILES, 'a.txt'), 'a');
  const off = Object.fromEntries(['claude', 'codex', 'copilot', 'opencode', 'pi', 'omp', 'antigravity', 'grok', 'mistral-vibe', 'muse'].filter((p) => !(process.env.REAL && p === 'claude')).map((p) => [p, { enabled: false }]));
  const toy = (name: string) => ({ extends: 'acp', label: name, command: [process.execPath, join(DIR, 'toy.mjs'), name, DIR] });
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${WS}`, relay: { enabled: false } }, agents: { providers: { ...off, toy: toy('toy'), toy2: toy('toy2'), toy3: toy('toy3') } } }));
  execFileSync('sh', ['-c', 'git init -q -b main && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: FILES });
  paseo(DIR, 'daemon', 'start', '--home', HOME, '--timeout', '90'); paseo(FILES, 'project', 'create', '.');
  process.env.PASEO_HOME = HOME; await setup({ home: HOME, desk: { port: PORT, data: join(DIR, 'desk') } }); delete process.env.PASEO_HOME;   // the folder was there before the setup, so it is an open space: a fence cannot start inside another one
  const log = openSync(join(DIR, 'desk.log'), 'a');
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: ['ignore', log, log], env: { ...env, DESK_TEST: '1', PORT: String(PORT), PASEO_WS: String(WS), DESK_FILES: join(DIR, 'desk'), DESK_TEST_CALLS: 'toy,toy2', DESK_TEST_GAP: join(DIR, 'gap') } });
  const project = await until(async () => (await get('/live/state')).projects.find((p: any) => /files/.test(p.path)), 'the desk');
  await until(async () => ((await get('/live/kinds')) as any[]).filter((k) => /^toy/.test(k.runtime)).length === 3, 'the toy programs');
  assert.ok((await post('never', { order: [{ runtime: 'toy', on: true }, { runtime: 'toy2', on: true }, { runtime: 'toy3', on: false }, { runtime: 'claude', on: false }] })).ok);
  const made = await post('start', { project: project.id, space: `${project.id}-main`, runtime: 'toy', title: 'Oven', text: 'work' }); assert.ok(made.ok, JSON.stringify(made)); const id = made.data.id as string;
  const chat = () => get(`/live/chat?id=${id}`), rest = (words: string) => until(async () => { const c = await chat(); return !c.working && JSON.stringify(c.entries).includes(words) ? c : null; }, `"${words}" and rest`);
  await rest('Done by toy');

  if (process.env.REAL) {
    // a chat of its own, in which nobody has asked for either: the thought is in the hand-over, the serial only in the timeline
    await until(async () => ((await get('/live/kinds')) as any[]).some((k) => k.runtime === 'claude'), 'Claude');
    const one = async (text: string, runtime = 'toy') => { const r = await post('start', { project: project.id, space: `${project.id}-main`, runtime, ...(runtime === 'claude' ? { model: 'claude-haiku-5-5', mode: 'default' } : {}), title: 'Oven', text }); assert.ok(r.ok, JSON.stringify(r)); return r.data.id as string; };
    const done = (who: string, from: number) => until(async () => { const v = await get(`/live/chat?id=${who}`), q = v.asks?.[0];
      return q || (!v.working && v.entries.slice(from).some((e: any) => e.item.type === 'assistant_message')) ? v : null; }, 'Claude to answer', 80);
    const more = await Promise.all([one('work'), one('work')]); await Promise.all(more.map((x) => until(async () => JSON.stringify((await get(`/live/chat?id=${x}`)).entries).includes('Done by toy'), 'the made-up work')));
    const own = done(await one('Say ok.', 'claude'), 0);
    const all = await Promise.all([id, ...more].map(async (who) => { const n = (await get(`/live/chat?id=${who}`)).entries.length, at = Date.now();
      const r = await post('switch', { id: who, runtime: 'claude', model: 'claude-haiku-5-5', mode: 'default', text: 'Two questions about the earlier work in this chat. On which hook does the spare key hang? And what is the serial of the oven? One line.' }); assert.ok(r.ok, JSON.stringify(r));
      const c = await done(who, n), l = c.entries.slice(n).map((e: any) => e.item), tools = l.filter((x: any) => x.type === 'tool_call').map((x: any) => `${x.name} ${JSON.stringify(x.detail?.input ?? '')}`), said = l.filter((x: any) => x.type === 'assistant_message').map((x: any) => x.text).join(' ');
      console.log(`CLAUDE after ${Math.round((Date.now() - at) / 1000)} s, tools: ${JSON.stringify(tools)}\n  usage ${JSON.stringify(c.usage)}\n  said: ${said}`);
      return /4471/.test(said) && /QX-9034/.test(said) && tools.some((t: string) => /bakery_past/.test(t)) && tools.every((t: string) => /bakery_past|ToolSearch/.test(t)); }));
    console.log(`a new chat alone: ${JSON.stringify((await own).usage)}`); assert.deepEqual(all, [true, true, true], 'each knew both, by the hand-over and bakery_past, and looked at no file');
  } else {
  // its plan runs out: the next message goes to the other program, with the work
  writeFileSync(join(DIR, 'toy.out'), ''); assert.ok((await post('send', { id, text: 'Now bake' })).ok); await rest('Done by toy2');
  const first = prompts().at(-1)!; assert.equal(first.name, 'toy2');
  const [one] = work(first); assert.equal(work(first).length, 1); assert.match(one!, /hook 4471/); assert.match(one!, /the owner: work/); assert.match(one!, /the owner: Now bake/); for (let i = 0; i < 60; i++) assert.ok(one!.includes(`look ${i} ->`), `look ${i}`); assert.match(one!, /characters left out, all of it: step \d+/); assert.doesNotMatch(one!, /QX-9034/, 'the middle of an old output is left to the tool');
  console.log(`PLAN OUT: ok. The hand-over: ${one!.length} characters. Paseo's own: ${theirs(first).join('').length}, with the thought: ${/4471/.test(theirs(first).join(''))}`);

  // it reads the rest by the tool
  await post('send', { id, text: 'past {"find":"serial of the oven"}' }); const found = await rest('PAST The newest first'); const step = /#(\d+) tool/.exec(JSON.stringify(found.entries.at(-1)))![1]; assert.match(JSON.stringify(found.entries.at(-1)), /QX-9034/);
  await post('send', { id, text: `past {"step":${step}}` }); const whole = await rest('begin 2'); assert.match(JSON.stringify(whole.entries.at(-1)), /begin 2.*QX-9034.*end 2/);
  await post('send', { id, text: 'past {"from":1}' }); await rest('PAST #1 the owner: work'); console.log('BAKERY_PAST: ok');

  // back by hand: the whole chat again, both programs, and no hand-over inside it
  rmSync(join(DIR, 'toy.out')); const before = prompts().length; const back = await post('switch', { id, runtime: 'toy', text: 'And clean up' }); assert.ok(back.ok, JSON.stringify(back)); await until(() => prompts().length > before, 'the switch back');
  const second = prompts().at(-1)!, [two] = work(second); assert.equal(second.name, 'toy'); assert.equal(work(second).length, 1); assert.equal(second.parts.at(-1)!.trim(), 'And clean up');
  assert.equal(two!.split('<earlier-work>').length, 2); assert.equal(two!.split('hook 4471').length, 2); assert.match(two!, /Who did what: toy steps \d+ to \d+; toy2 steps \d+ to \d+\./); console.log(`SECOND SWITCH: ok, ${two!.length} characters`);
  assert.ok(!JSON.stringify((await chat()).entries).includes('earlier-work'), 'the owner does not see it in the chat');
  assert.equal((await chat()).entries.filter((e: any) => e.item.type === 'provider_switch').length, 2, 'the chat shows where it changed programs');

  // asked for while a turn runs: it waits, shows nothing the owner did not attach, and says that more came after it
  // toy's plan is back, or the desk would send 'slow' to toy2 and there would be no order to see
  await until(async () => !(await chat()).working, 'rest'); assert.ok((await post('never', { back: 'toy' })).ok); await post('send', { id, text: 'slow' }); const slow = await until(() => prompts().find((p) => p.parts.at(-1)!.trim() === 'slow'), 'the slow turn'); assert.equal(slow.name, 'toy'); await until(async () => (await chat()).working, 'the slow turn at work');
  const later = await post('switch', { id, runtime: 'toy2', text: 'After that' }); assert.ok(later.ok, JSON.stringify(later)); const waits = await until(async () => (await chat()).queue.list[0], 'the message that waits'); assert.equal(waits.files, 0);
  const box = await post('queued', { id, msg: waits.id }); assert.deepEqual((box.data ?? box).chips, [], 'none in the message box'); assert.ok((await post('send', { id, text: 'And then this' })).ok);
  const third = await until(() => prompts().find((p) => p.parts.at(-1)!.trim() === 'After that'), 'the switch after the turn'); assert.equal(third.name, 'toy2'); assert.match(work(third)[0]!, /A turn was still running when this was written/); const behind = await until(() => prompts().find((p) => p.parts.at(-1)!.trim() === 'And then this'), 'the message that waited behind the switch'); assert.equal(behind.name, 'toy2'); assert.ok(prompts().findIndex((p) => p.parts.at(-1)!.trim() === 'And then this') > prompts().findIndex((p) => p.parts.at(-1)!.trim() === 'After that')); console.log('WHILE A TURN RUNS: ok');

  // nobody is asked for bakery_past; for anything else the owner is
  await rest('Done by toy2'); await until(async () => !(await chat()).working, 'rest');
  await post('send', { id, text: 'asks mcp__paseo__bakery_past {"step":1}' }); await rest('ASKED mcp__paseo__bakery_past yes');
  for (const what of ['mcp__paseo__bakery_start', 'mcp__other__bakery_past', 'bakery_past']) { await post('send', { id, text: `asks ${what}` }); const q = await until(async () => (await chat()).asks?.[0], `the card for ${what}`); await nap(800); assert.equal((await chat()).asks[0]?.id, q.id, what); await post('answer', { id, ask: q.id, decision: 'deny' }); await rest(`ASKED ${what} no`); }
  console.log('NO CARD FOR BAKERY_PAST: ok');

  // a picture and a file of the owner: named in the hand-over, and there to open
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'), up = async (name: string, type: string, data: Buffer) => { const r = await post('upload', { name, type, data: data.toString('base64') }); assert.ok(r.ok, JSON.stringify(r)); return (r.data.id ?? r.data) as string; };
  const files = [await up('oven.png', 'image/png', png), await up('plan.txt', 'text/plain', Buffer.from('bake at 230'))]; assert.ok((await post('send', { id, text: 'See these', files })).ok); await until(() => prompts().some((p) => p.parts.some((x) => /See these/.test(x))), 'the files to go'); await nap(500); await until(async () => !(await chat()).working, 'rest');
  // a program that cannot call the tool is refused, and the chat stays
  const no = await post('switch', { id, runtime: 'toy3', text: 'Go on' }); assert.equal(no.ok, false); assert.match(JSON.stringify(no), /toy3 cannot read the earlier steps/);
  assert.ok((await post('never', { back: 'toy' })).ok); const n4 = prompts().length; assert.ok((await post('switch', { id, runtime: 'toy', text: 'Look at them' })).ok); const fourth = await until(() => prompts().slice(n4).find((p) => p.name === 'toy'), 'the switch with files');
  const [four] = work(fourth); const pic = /#(\d+) the owner: See these\n\[attached: oven\.png, ([^\]]+)\]\n\[attached: plan\.txt, ([^\]]+)\]/.exec(four!); assert.ok(pic, four!.slice(-3000)); assert.equal(readFileSync(pic[3]!, 'utf8'), 'bake at 230');
  await until(async () => !(await chat()).working, 'rest'); await post('send', { id, text: `past {"step":${pic[1]}}` }); const seen = JSON.stringify((await rest(`PAST #${pic[1]} the owner: See these`)).entries.at(-1)), open = [...seen.matchAll(/open [^:]+: ([^"\\]+)/g)].map((m) => m[1]!);
  assert.equal(open.length, 2); assert.deepEqual(readFileSync(open[0]!), png); assert.equal(readFileSync(open[1]!, 'utf8'), 'bake at 230'); console.log('PICTURE AND FILE: ok');

  // the engine restarts while a chat waits to be read: nobody ends in the new program without the work, and it goes on by itself
  const count = async () => (await chat()).entries.filter((e: any) => e.item.type === 'provider_switch').length, had = await count(), n5 = prompts().length;
  writeFileSync(join(DIR, 'toy.out'), '');
  writeFileSync(join(DIR, 'gap'), '');
  await post('send', { id, text: 'Third bake' }); await until(() => prompts().length > n5, 'the plan to run out'); assert.equal(prompts()[n5]!.name, 'toy'); await nap(2500);   // it is read now, and the switch is not made
 
  paseo(DIR, 'daemon', 'stop', '--home', HOME, '--force'); const down = prompts().length; assert.equal(down - n5, 1, 'the engine went before the switch'); rmSync(join(DIR, 'gap')); await nap(4000); paseo(DIR, 'daemon', 'start', '--home', HOME, '--timeout', '90');
  const fifth = await until(() => prompts().slice(n5).find((p) => p.name === 'toy2'), 'the switch after the restart', 90); assert.equal(work(fifth).length, 1, JSON.stringify([prompts().slice(n5).map((p) => [p.name, p.parts.map((x) => x.slice(0, 160))]), (await chat()).entries.slice(-6).map((e: any) => [e.seqStart, e.item.type, String(e.item.text ?? '').slice(0, 80)])], null, 1)); assert.match(work(fifth)[0]!, /hook 4471/); assert.match(work(fifth)[0]!, /the owner: Third bake/); assert.match(work(fifth)[0]!, /See these/);
  await until(async () => !(await chat()).working, 'rest'); assert.equal(await count(), had + 1, 'one switch only'); console.log(`ENGINE RESTART: ok, ${down - n5} prompts before it`);

  // by hand with the engine away: an error in words, the chat stays, and the second press works
  rmSync(join(DIR, 'toy.out')); await post('never', { back: 'toy' }); paseo(DIR, 'daemon', 'stop', '--home', HOME, '--force'); const n6 = prompts().length, off1 = post('switch', { id, runtime: 'toy', text: 'By hand' }); const r1 = await off1; assert.equal(r1.ok, false); console.log(`  away: ${JSON.stringify(r1).slice(0, 200)}`); assert.equal(prompts().length, n6);
  paseo(DIR, 'daemon', 'start', '--home', HOME, '--timeout', '90'); await until(async () => (await chat()).entries, 'the engine'); const r2 = await until(async () => { const r = await post('switch', { id, runtime: 'toy', text: 'By hand' }); return r.ok ? r : null; }, 'the second press'); assert.ok(r2.ok);
  const sixth = await until(() => prompts().slice(n6).find((p) => p.name === 'toy'), 'the switch by hand'); assert.match(work(sixth)[0]!, /hook 4471/); console.log('BY HAND, PRESSED AGAIN: ok');
  }
  console.log('HANDOVER OK');
} catch (e) { console.error(existsSync(join(DIR, 'desk.log')) ? readFileSync(join(DIR, 'desk.log'), 'utf8').slice(-1500) : ''); throw e; } finally { desk?.kill(); try { paseo(DIR, 'daemon', 'stop', '--home', HOME); } catch { /* it did not run */ } await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
