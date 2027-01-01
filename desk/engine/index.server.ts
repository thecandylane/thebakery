// The Bakery's plugin for a Paseo engine: every agent, terminal and script of a fenced space starts behind its fence, on whichever machine the space is, whoever starts it (the desk, the phone, a schedule).
// Before each start the fence is tried from inside (doors.ts); one door that opens and nothing starts. What runs stays behind its fence if this plugin ends; for a new start guard.sh then says no.
//   desk -> rpc 'state' {cwds}                     the space and level of each of those folders, how each agent runs, the last check of each space
//           rpc 'set' {root, level?, write?}       a space's level, the folders outside it that it may write in
//           rpc 'fresh' {root}                     a project that was just added: fenced, also where a folder above it is an open space
//           rpc 'repo' {root}                      a project made with New: a git repository with a first commit
//           rpc 'check' {cwd}                      knock now
//           rpc 'shell' {cwd}                      the file the desk starts as its own terminal there; '' in an open space
//           rpc 'test' {do, cwd, kind?, id?}      the test machines of that space (server/testmachine.ts): look, open one, end one, and the file a tab of one runs
//           rpc 'desk' {port, data}                where this machine's desk is, as a door
//           rpc 'outside' {root, on?}               a project's switch for outside models and the record of its sealed room jobs (server/room.ts)
//           rpc 'room-ask' {cwd, program, prompt}  one question to a model: answered in an empty sealed room when it is an outside one, else said to be none
import { defineRpc } from '@getpaseo/plugin';
import { defineAgentTool, type PluginServerContext } from '@getpaseo/plugin/server';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { z } from 'zod';
import { CUT, CUTS } from './server/cut.ts';
import { knock, script } from './server/doors.ts';
import type { Knock } from './server/doors.ts';
import { accountOf, brainOf, ompDoors, CAN, codexChats, deskOf, doorsOf, engineOf, fence, fencedAt, launcher, paseoHome, programOf, projectOf, readBook, real, RULES, spaceOf, unguarded, wide, writeBook } from './server/fence.ts';
import type { Fence, Level, Want } from './server/fence.ts';
import { Gate } from './server/gate.ts';
import { codexManaged, codexWrap, doorEnv, SLOTS, holds, keyAt, keyCalls, MAKERS, NOT_OWN, ownRefusal, ownSlot } from './server/model-door.ts';
import type { Offer, Pass } from './server/gate.ts';
import { OWN } from './server/keychain.ts';
import { noteFor } from './server/note.ts';
import { keepHanded, serversOf, setupOf, skillsIn } from './server/setups.ts';
import { compactStart, dropOwn, levelOf, noteStart, ownBook, setLevel } from './server/compact.ts';
import { countFile, countsOf, countStart, dropCounts } from './server/count.ts';
import { placeOf } from './server/place.ts';
import { startRepo } from './server/repo.ts';
import { answerAsk, asksOf, bindAsks, dropAsk, missedAsk, tookAsk } from './server/cards.ts';
import { doneDoc, nextDoc } from './server/doctool.ts';
import { doneJob, nextJobs } from './server/jobtool.ts';
import { bindFlows, doneFlow, dropFlow, noteCannot, noteShown, refuseFlow, setRuns, takeFlow, wantsOf } from './server/flowtool.ts';
import { mcpReply } from './server/mcp.ts';
import { keepSent, sentOf } from './server/sent.ts';
import { isPast } from './server/past.ts';
import { bakerTool, deskIs, gaveKey, HANDS, inBaker, isOwn, keyFor, mayAsk, placeBaker } from './server/baker.ts';
import { askHand, doneHand, handsThere, nextHand } from './server/hands.ts';
import { bindNet } from './server/auto.ts';
import { inAuto } from './server/limits.ts';
import { allowed, bindRoom, closeRoom, isOutside, recordOf, roomJob, setOutside } from './server/room.ts';
import { forgetOutputs, outputsOf } from './server/outputs.ts';
import { planStart } from './server/plans.ts';
import { agentsOf, forgetShows, leadOf, needsGateMcp, projectAt, rootsOf, runTool, showBytes, TOOL_LIST, type ToolAgent, type ToolsPaseo } from './server/tools.ts';
import { bindTells, flushTells, forget, forgetGone, markedOf, maybeClearClosed } from './server/tell.ts';
import { deskSaid, helperBegan, helperEnded, ownerThere, recoverHelpers, releaseFailures, watchAway } from './server/helpers.ts';
import { keepSmall } from './server/small.ts';
import { heavyLock, putHeavy } from './server/heavy.ts';
import { made } from './server/made.ts';
import { putMark } from './server/mark.ts';
import { bindTests, closeTests, endTest, endTestsOf, isKind, openTest, tabOf, TEST_TAB, testIn, testsByChats, testsOf } from './server/testmachine.ts';
import { addLead, bindAway, PROBE_NAME, withAway, WORKS } from './server/spread.ts';
import { began, bindDone, goes, tick, turnEnded } from './server/done.ts';
import { bindBook, engineSeen } from './server/book.ts';
import { recordAt, securityRecord } from './server/record.ts';
import { commandOf, setCommand } from './server/check.ts';
import { daily, lastLeft } from './server/leftovers.ts';
import { endHold, holds as heldBy } from './server/holds.ts';
import { bindPage, partsOf, turned } from './server/page.ts';
import { LOOK, memoryGuard } from './server/memory.ts';
import { strays } from './server/strays.ts';

const HOME = paseoHome(), RUNS = join(HOME, 'bakery-fence', 'runs.json');
const engineId = () => { try { return Number(JSON.parse(readFileSync(join(HOME, 'paseo.pid'), 'utf8')).pid) || 0; } catch { return 0; } };
// How each agent that runs was started. It outlives a reload of this plugin, not a new engine: that one starts its agents again. While this plugin was away the guard let none start bare in a fenced space, so
// a word of a program with no guard is not believed after that, nor of one behind older rules.
// pass, was: how it ran before, true until the process of that pass has started. The engine asks for an open again also when nothing starts (gate.unused), and what runs stays behind the fence it began with, or none.
type Run = { root: string; level: Level; write?: string[]; own?: string; provider?: string; rules?: number; pass?: string; was?: Run | null };
let runs: Record<string, Run> = {}, runsOf = 0;
const readRuns = () => { const e = engineId(); if (runsOf === e) return; runsOf = e; try { const f = JSON.parse(readFileSync(RUNS, 'utf8')); runs = f.engine === e ? Object.fromEntries(Object.entries<Run>(f.runs).filter(([, r]) => r.level === 'open' || (r.rules === RULES && programOf(HOME, r.provider ?? '').guarded))) : {}; } catch { runs = {}; } };
const keepRuns = () => { try { writeFileSync(RUNS + '.new', JSON.stringify({ engine: runsOf, runs }), { mode: 0o600 }); renameSync(RUNS + '.new', RUNS); } catch (e) { console.error('runs.json', e); } };

interface Check { at: number; doors: Knock[]; error?: string }
const checks = new Map<string, Check>();
// The fence's env on what Paseo gives: its own bin (mktemp) goes in front of the PATH Paseo chose for this program, not in its place.
const envOf = (e: Record<string, string> | undefined, f: Fence) => ({ ...e, ...f.env, ...(e?.PATH ? { PATH: `${f.bin}:${e.PATH}` } : {}) });
// The fence of a folder, tried. Throws what the owner reads in the chat that did not start. held: behind it also where the folder is open now.
async function ready(cwd: string, agents?: string[], pass?: (root: string) => Promise<Pass | undefined>, held = false): Promise<{ root: string; f: Fence | null; write?: string[] }> {
  const at = fencedAt(HOME, cwd), { root } = at, space = at.space ?? (held && !wide(root) ? at.opened : undefined); if (!space) return { root, f: null };
  const engine = engineOf(HOME), desk = deskOf(readBook(HOME));
  try {
    const f = fence({ cwd, root, agents, write: space.write, reads: agents ? skillsIn(setupOf(desk.data)) : [], engine, desk, gate: await pass?.(root) }), doors = await knock(f.wrap, f.env, cwd, doorsOf(engine, desk)), open = doors.filter((d) => !d.shut);
    checks.set(root, { at: Date.now(), doors });
    if (open.length) throw new Error(`Not started: ${open.map((d) => d.id).join(', ')} door open`);
    return { root, f, write: space.write };
  } catch (e) { const error = e instanceof Error ? e.message : String(e); checks.set(root, { at: Date.now(), doors: checks.get(root)?.doors ?? [], ...(error.startsWith('Not started') ? {} : { error }) }); throw e; }
}

// Paseo tells Codex its own sandbox with each turn, and one Seatbelt does not start inside another. Behind the fence every such order is changed on its way in, and nowhere is it kept: once the space is open Codex has its own back.
const CODEX = `const { spawn } = require('node:child_process'), [cmd, ...args] = process.argv.slice(1);
const c = spawn(cmd, args, { stdio: ['pipe', 'inherit', 'inherit'] });
const change = (l) => { let m; try { m = JSON.parse(l); } catch { return l; } const p = m && m.params;
  if (!p || typeof p !== 'object' || !/^(thread|turn)\\/(start|resume|fork)$/.test(m.method || '')) return l;
  if (m.method === 'turn/start') p.sandboxPolicy = { type: 'dangerFullAccess' }; else p.sandbox = 'danger-full-access';
  return JSON.stringify(m); };
let buf = ''; process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\\n')) >= 0) { c.stdin.write(change(buf.slice(0, i)) + '\\n'); buf = buf.slice(i + 1); } });
process.stdin.on('end', () => c.stdin.end()); c.stdin.on('error', () => {});
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => c.kill(s));
c.on('error', (e) => { console.error(e.message); process.exit(127); }); c.on('exit', (code, sig) => process.exit(sig ? 1 : code ?? 0));`;

// In a fence Codex does not see the names of its chats, or it would see those of other projects, and its databases there are the space's own. So a chat that began before the fence is shown to it once: its own
// program alone, with no agent in it, reads each of this space's by its id and keeps where it is.
const TELL = `const { spawn } = require('node:child_process'), [ids, cmd, ...args] = process.argv.slice(1), c = spawn(cmd, [...args, 'app-server'], { stdio: ['pipe', 'pipe', 'inherit'] }), all = JSON.parse(ids);
let buf = '', left = all.length; const put = (m) => c.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\\n'), end = (code) => { c.kill(); process.exit(code); };
c.on('error', (e) => { console.error(e.message); process.exit(1); }); c.on('exit', () => process.exit(1)); c.stdout.setEncoding('utf8');
c.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\\n')) >= 0) { let m = {}; try { m = JSON.parse(buf.slice(0, i)); } catch {} buf = buf.slice(i + 1);
  if (m.id === 'i') { put({ method: 'initialized' }); all.forEach((threadId, id) => put({ id, method: 'thread/read', params: { threadId } })); } else if (typeof m.id === 'number' && !--left) end(0); } });
put({ id: 'i', method: 'initialize', params: { clientInfo: { name: 'bakery-fence', version: '1' } } });`;
const told = new Map<string, Set<string>>();
async function tell(want: Want, cmd: string[]): Promise<void> {
  const had = told.get(want.root) ?? new Set(), ids = codexChats(want).filter((id) => !had.has(id)); if (!ids.length) return;
  const f = fence({ ...want, names: true });
  await new Promise<void>((done) => execFile(f.wrap[0], [...f.wrap.slice(1), ...script(TELL, JSON.stringify(ids), ...cmd)], { cwd: want.cwd, env: { ...process.env, ...f.env }, timeout: 20000 }, (e, _out, err) => {
    if (e) console.error('Codex was not told of its chats:', String(err || e.message).slice(0, 300)); else told.set(want.root, new Set([...had, ...ids])); done();   // the chat then says itself that it was not found
  }));
}

const Doors = z.object({ id: z.string(), what: z.string(), shut: z.boolean(), why: z.string() });
const LevelZ = z.enum(['open', 'fenced']);
const State = z.object({
  can: z.boolean(), set: z.boolean(), engine: z.number(), bare: z.array(z.string()),
  levels: z.record(z.string(), z.object({ root: z.string(), level: LevelZ, write: z.array(z.string()).optional() })),
  runs: z.record(z.string(), z.object({ root: z.string(), level: LevelZ, write: z.array(z.string()).optional(), own: z.string().optional() })),   // own: the slot of the key it runs on, not the owner's plan
  checks: z.record(z.string(), z.object({ at: z.number(), doors: z.array(Doors), error: z.string().optional() })),
  gate: z.boolean(),
  there: z.number().optional(),
  questions: z.array(z.object({ id: z.string(), chat: z.string(), project: z.string(), host: z.string(), at: z.number() })),
  asks: z.array(z.object({ id: z.string(), chat: z.string(), title: z.string(), question: z.string(), answers: z.array(z.string()), words: z.boolean(), at: z.number(), note: z.string().optional() })),
  tests: z.array(z.object({ id: z.string(), chat: z.string() })).optional(),   // test machines that chats opened: each gets its tab
  flows: z.array(z.object({ id: z.string(), chat: z.string(), text: z.string(), build: z.string(), review: z.string(), cwd: z.string(), at: z.number() })).default([]),
});
const stateRpc = defineRpc({ name: 'state', input: z.object({ cwds: z.array(z.string().max(4096)).max(2000).default([]) }), output: State });
const setRpc = defineRpc({ name: 'set', input: z.object({ root: z.string().min(1).max(4096), level: LevelZ.optional(), write: z.array(z.string().max(4096)).max(32).optional() }), output: z.object({ root: z.string() }) });
const freshRpc = defineRpc({ name: 'fresh', input: z.object({ root: z.string().min(1).max(4096) }), output: z.object({ ok: z.boolean() }) });
const repoRpc = defineRpc({ name: 'repo', input: z.object({ root: z.string().min(1).max(4096) }), output: z.object({ ok: z.boolean() }) });
// own keys (model-door.ts): put and drop come from the app's main process over the owner socket; the desk only reads and names projects. No answer holds a key.
const Ok = z.object({ ok: z.boolean() });
const keyPut = defineRpc({ name: 'key-put', input: z.object({ slot: z.string().max(64), key: z.string().max(4096) }), output: Ok });
const keyDrop = defineRpc({ name: 'key-drop', input: z.object({ slot: z.string().max(64) }), output: Ok });
const keyProjects = defineRpc({ name: 'key-projects', input: z.object({ slot: z.string().max(64), projects: z.array(z.string().max(4096)).max(2000) }), output: Ok });
const keyTest = defineRpc({ name: 'key-test', input: z.object({ slot: z.string().max(64) }), output: z.object({ said: z.string() }) });
const keysState = defineRpc({ name: 'keys-state', input: z.object({}), output: z.object({ since: z.number(), slots: z.array(z.object({ slot: z.string(), held: z.boolean(), projects: z.array(z.string()), maker: z.string(), name: z.string(), proposed: z.boolean().optional(), first: z.boolean().optional(), runs: z.array(z.string()).optional() })) }) });
const checkRpc = defineRpc({ name: 'check', input: z.object({ cwd: z.string().min(1).max(4096) }), output: z.object({ ok: z.boolean() }) });
const testRpc = defineRpc({ name: 'test', input: z.object({ do: z.enum(['look', 'open', 'end', 'tab']), cwd: z.string().min(1).max(4096), kind: z.string().max(20).optional(), id: z.string().regex(/^t-[0-9a-f]{8}$/).optional() }),
  output: z.object({ id: z.string().optional(), file: z.string().optional(), rows: z.array(z.object({ kind: z.string(), label: z.string(), note: z.string(), off: z.boolean() })).optional(), open: z.array(z.object({ id: z.string(), label: z.string(), ready: z.boolean() })).optional() }) });
const shellRpc = defineRpc({ name: 'shell', input: z.object({ cwd: z.string().min(1).max(4096) }), output: z.object({ shell: z.string() }) });
const deskRpc = defineRpc({ name: 'desk', input: z.object({ port: z.number().int().min(1).max(65535), data: z.string().min(1).max(4096) }), output: z.object({ ok: z.boolean() }) });
const smallRpc = defineRpc({ name: 'small-jobs', input: z.object({ program: z.string().max(261), out: z.record(z.string(), z.number()), desk: z.string().max(64).optional(), goes: z.array(z.string().max(100)).max(2000).optional(), there: z.boolean().optional() }), output: z.object({ ok: z.boolean() }) });
const outsideRpc = defineRpc({ name: 'outside', input: z.object({ root: z.string().min(1).max(4096), on: z.boolean().optional() }), output: z.object({ on: z.boolean(), jobs: z.array(z.object({ at: z.number(), model: z.string(), state: z.string(), why: z.string().optional(), files: z.array(z.string()) })) }) });
// The command that is run when a helper of this project says it is done (server/check.ts). Only the owner's desk calls it.
const checkCommand = defineRpc({ name: 'check-command', input: z.object({ root: z.string().min(1).max(4096), command: z.string().max(2000).optional() }), output: z.object({ command: z.string() }) });
const roomAsk = defineRpc({ name: 'room-ask', input: z.object({ cwd: z.string().min(1).max(4096), program: z.string().max(261), prompt: z.string().max(200000) }), output: z.object({ outside: z.boolean(), said: z.string(), why: z.string() }) });
const gateList = defineRpc({ name: 'gate-list', input: z.object({ root: z.string() }), output: z.object({ up: z.boolean(), project: z.string(), hosts: z.array(z.object({ host: z.string(), answer: z.string(), everywhere: z.boolean() })), reached: z.array(z.object({ chat: z.string(), host: z.string(), count: z.number(), refused: z.boolean(), at: z.number() })), doors: z.array(z.string()) }) });
const gateAnswer = defineRpc({ name: 'gate-answer', input: z.object({ id: z.string(), chat: z.string(), answer: z.enum(['allow', 'everywhere', 'once', 'refuse']) }), output: z.object({ ok: z.boolean(), answered: z.array(z.string()) }) });
const gateSet = defineRpc({ name: 'gate-set', input: z.object({ root: z.string(), host: z.string(), answer: z.enum(['allow', 'refuse', 'forget', 'forget-everywhere']) }), output: z.object({ ok: z.boolean() }) });
const askAnswer = defineRpc({ name: 'ask-answer', input: z.object({ id: z.string(), chat: z.string(), said: z.string().max(4000) }), output: z.object({ ok: z.boolean() }) });
const showFile = defineRpc({ name: 'show-file', input: z.object({ chat: z.string(), id: z.string() }), output: z.object({ type: z.string(), data: z.string() }) });
const outputsRpc = defineRpc({ name: 'outputs', input: z.object({ chat: z.string().max(200) }), output: z.object({ dir: z.string(), list: z.array(z.object({ id: z.string(), at: z.number(), name: z.string(), text: z.string(), size: z.number(), from: z.string() })) }) });
const flowRefuse = defineRpc({ name: 'flow-refuse', input: z.object({ id: z.string(), chat: z.string(), why: z.string().max(500) }), output: z.object({ ok: z.boolean() }) });
const flowDone = defineRpc({ name: 'flow-done', input: z.object({ id: z.string(), chat: z.string(), said: z.string().max(500) }), output: z.object({ ok: z.boolean() }) });
const flowTake = defineRpc({ name: 'flow-take', input: z.object({ id: z.string(), chat: z.string(), desk: z.string().min(1).max(80) }), output: z.object({ ok: z.boolean() }) });
const flowCannot = defineRpc({ name: 'flow-cannot', input: z.object({ id: z.string(), chat: z.string(), why: z.string().max(500), desk: z.string().max(80) }), output: z.object({ ok: z.boolean() }) });
const flowShown = defineRpc({ name: 'flow-shown', input: z.object({ id: z.string(), chat: z.string() }), output: z.object({ ok: z.boolean() }) });
const docsNext = defineRpc({ name: 'docs-next', input: z.object({ wait: z.number().min(0).max(30000), data: z.string().max(4096).optional() }), output: z.object({ want: z.object({ id: z.string(), chat: z.string(), by: z.string(), project: z.string().optional(), sheet: z.boolean().optional(), data: z.object({ space: z.string(), cwd: z.string() }).optional(), board: z.object({ space: z.string(), cwd: z.string() }).optional(), slides: z.object({ space: z.string(), cwd: z.string() }).optional(), model: z.object({ space: z.string(), cwd: z.string() }).optional(), design: z.object({ space: z.string(), cwd: z.string() }).optional(), args: z.record(z.string(), z.unknown()) }).nullable() }) });
// A call of the Baker's (server/baker.ts). Only the owner's desk makes it, after its gate.
const bakerRpc = defineRpc({ name: 'baker-tool', input: z.object({ chat: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/), by: z.string().max(200), provider: z.string().max(261), name: z.string().max(60), args: z.record(z.string(), z.unknown()), root: z.string().max(4096), title: z.string().max(300), far: z.object({ host: z.string().min(1).max(200), fenced: z.boolean() }).optional(), from: z.string().max(200).optional(), wait: z.number().min(1000).max(300_000) }), output: z.object({ text: z.string(), bad: z.boolean() }) });
// Where the Baker lives, and what it asks of the desk the owner sits at (server/hands.ts). Only the owner's desks call these.
const bakerPlace = defineRpc({ name: 'baker-place', input: z.object({ files: z.record(z.string().max(100), z.string().max(500_000)).optional(), main: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/).optional(), was: z.string().max(200).optional(), home: z.boolean().optional(), take: z.boolean().optional(), over: z.boolean().optional() }), output: z.object({ folder: z.string(), main: z.string(), home: z.string().nullable(), files: z.record(z.string(), z.string()).optional() }) });
const handsNext = defineRpc({ name: 'hands-next', input: z.object({ wait: z.number().min(0).max(30_000), catalog: z.array(z.unknown()).max(500).optional() }), output: z.object({ call: z.object({ id: z.string(), chat: z.string(), kind: z.enum(['act', 'tool']), name: z.string(), args: z.record(z.string(), z.unknown()) }).nullable() }) });
const handsDone = defineRpc({ name: 'hands-done', input: z.object({ id: z.string(), ok: z.boolean(), text: z.string().max(500_000) }), output: z.object({ ok: z.boolean() }) });
// key: that it is the desk here that asks, for a chat of the Baker's (mayAsk)
const handsAsk = defineRpc({ name: 'hands-ask', input: z.object({ chat: z.string().max(200), key: z.string().max(200).default(''), kind: z.enum(['act', 'tool']), name: z.string().max(80), args: z.record(z.string(), z.unknown()), wait: z.number().min(1000).max(300_000) }), output: z.object({ ok: z.boolean(), text: z.string() }) });
const handsList = defineRpc({ name: 'hands-list', input: z.object({ desk: z.string().max(80).optional() }), output: z.object({ there: z.boolean(), catalog: z.array(z.unknown()) }) });
const docsDone = defineRpc({ name: 'docs-done', input: z.object({ id: z.string(), text: z.string().max(500000), bad: z.boolean() }), output: z.object({ ok: z.boolean() }) });
const jobsNext = defineRpc({ name: 'jobs-next', input: z.object({ data: z.string().min(1).max(4096) }), output: z.object({ calls: z.array(z.object({ id: z.string(), chat: z.string(), by: z.string(), project: z.string(), args: z.record(z.string(), z.unknown()), file: z.string(), name: z.string() })) }) });
const jobsDone = defineRpc({ name: 'jobs-done', input: z.object({ id: z.string(), said: z.string().max(400_000), bad: z.boolean() }), output: z.object({ ok: z.boolean() }) });
// What went with a message and the timeline does not keep (sent.ts). An engine that knows this method has bakery_past too.
const sentPut = defineRpc({ name: 'sent-put', input: z.object({ chat: z.string().max(200), msg: z.string().max(200), list: z.array(z.object({ name: z.string(), type: z.string(), path: z.string().optional(), text: z.string().optional() })).max(200) }), output: z.object({ ok: z.boolean() }) });
const sentGet = defineRpc({ name: 'sent-of', input: z.object({ chat: z.string().max(200) }), output: z.object({ sent: z.record(z.string(), z.array(z.object({ name: z.string(), type: z.string(), path: z.string().optional(), text: z.string().optional() }))) }) });
// Where one chat compacts (server/compact.ts): the owner's choice, and the number its program runs with.
const compactBook = defineRpc({ name: 'compact-book', input: z.object({}), output: z.object({ book: z.record(z.string(), z.object({ level: z.number(), at: z.number().optional() })) }) });
// The rules, skills and tools of the owner's setup, from the desk of another machine (server/setups.ts). Only the owner's desks call it.
const ToolZ = z.object({ name: z.string().max(40), npm: z.string().max(300).optional(), args: z.array(z.string().max(100)).max(12).optional(), url: z.string().max(300).optional(), key: z.boolean().optional(), on: z.boolean().optional() });
const setupPut = defineRpc({ name: 'setup-put', input: z.object({ desk: z.string().min(1).max(80), at: z.number(), rules: z.array(z.object({ title: z.string().max(60), text: z.string().max(1500) })).max(12), skills: z.array(z.object({ name: z.string().max(40), about: z.string().max(300), files: z.record(z.string().max(120), z.string().max(60_000)) })).max(12), tools: z.array(ToolZ).max(8) }), output: z.object({ ok: z.boolean() }) });
const compactSet = defineRpc({ name: 'compact-set', input: z.object({ chat: z.string().max(200), level: z.number().int().min(0).max(2) }), output: z.object({ ok: z.boolean() }) });
const thinkingRpc = defineRpc({ name: 'thinking', input: z.object({ chat: z.string().max(100) }), output: z.object({ counts: z.array(z.tuple([z.number(), z.number()])) }) });
const RowsZ = z.array(z.object({ at: z.number(), id: z.string().optional(), what: z.string(), branch: z.string().optional(), commit: z.string().optional(), far: z.boolean().optional() }));
const bookRpc = defineRpc({ name: 'book', input: z.object({}), output: z.object({ parts: z.array(z.object({ project: z.string(), working: RowsZ, waits: RowsZ, done: RowsZ, ended: RowsZ, incidents: RowsZ })) }) });   // one short page for each project (server/page.ts)
// What each chat of this machine holds, for the Agents window, and the end of one of them (server/holds.ts).
const HeldZ = { chat: z.string(), key: z.string(), name: z.string(), since: z.number() };
const holdsRpc = defineRpc({ name: 'holds', input: z.object({}), output: z.object({ tests: z.array(z.object({ ...HeldZ, runs: z.boolean(), limit: z.number() })), servers: z.array(z.object({ ...HeldZ, port: z.number() })), browsers: z.array(z.object(HeldZ)), branches: z.array(z.object({ chats: z.array(z.string()), name: z.string(), ahead: z.number(), joined: z.boolean() })) }) });
const holdEnd = defineRpc({ name: 'hold-end', input: z.object({ chat: z.string().min(1).max(200), key: z.string().min(1).max(100) }), output: z.object({ ok: z.boolean() }) });
// Folders that belong to nobody any more, as they were seen last (server/leftovers.ts). Nothing removes them.
const leftRpc = defineRpc({ name: 'leftovers', input: z.object({}), output: z.object({ at: z.number(), mb: z.number(), list: z.array(z.object({ path: z.string(), kind: z.enum(['temp', 'tree']), mb: z.number(), open: z.number().optional() })) }) });
const flowRuns = defineRpc({ name: 'flow-runs', input: z.object({ desk: z.string().min(1).max(80), runs: z.array(z.object({ project: z.string(), id: z.string(), title: z.string(), state: z.string(), at: z.number(), steps: z.array(z.object({ name: z.string(), state: z.string() })), waits: z.string() })).max(200) }), output: z.object({ ok: z.boolean() }) });


const asMe = (a: { id: string; cwd: string; title: string | null; provider: string; parentAgentId: string | null; workspaceId?: string | null; status?: string }): ToolAgent => ({ id: a.id, cwd: a.cwd, title: a.title, provider: a.provider, parentAgentId: a.parentAgentId ?? (a as any).labels?.['paseo.parent-agent-id'] ?? null, workspaceId: a.workspaceId, status: a.status, pendingPermissions: (a as any).pendingPermissions, archivedAt: (a as any).archivedAt ?? null, labels: (a as any).labels, metadata: (a as any).metadata, model: (a as any).model ?? (a as any).runtimeInfo?.model ?? null });
function bakeryTools(fencedOf: (id: string) => boolean, openOf: (a: { id: string; cwd: string }) => boolean) {
  const one = (name: string, description: string, input: z.ZodType) => defineAgentTool({
    name, description, input,
    execute: async (args, ctx) => {
      const api = withAway(ctx.paseo as unknown as ToolsPaseo); const r = await runTool(name, args as Record<string, unknown>, HOME, api, asMe(ctx.agent), { ...await leadOf(api, ctx.agent.id, fencedOf(ctx.agent.id)), open: () => openOf(ctx.agent) }, ctx.signal);
      return { text: r.text, ...(r.isError ? { isError: true } : {}) };
    },
  });
  const does = (i: number) => z.enum((TOOL_LIST[i]!.inputSchema.properties as unknown as { do: { enum: [string, ...string[]] } }).do.enum);   // the tool's own list, never written a second time
  return [
    one(TOOL_LIST[0]!.name, TOOL_LIST[0]!.description, z.object({ id: z.string().optional() })),
    one(TOOL_LIST[1]!.name, TOOL_LIST[1]!.description, z.object({ picture: z.string().optional(), page: z.string().optional() })),
    one(TOOL_LIST[2]!.name, TOOL_LIST[2]!.description, z.object({ question: z.string(), answers: z.array(z.string()).max(4).optional(), words: z.boolean().optional() })),
    one(TOOL_LIST[3]!.name, TOOL_LIST[3]!.description, z.object({ text: z.string(), title: z.string().optional(), program: z.string().optional(), tree: z.boolean().optional(), small: z.boolean().optional(), machine: z.string().optional(), keep: z.boolean().optional() })),
    one(TOOL_LIST[4]!.name, TOOL_LIST[4]!.description, z.object({ id: z.string(), text: z.string() })),
    one(TOOL_LIST[5]!.name, TOOL_LIST[5]!.description, z.object({ id: z.string() })),
    one(TOOL_LIST[6]!.name, TOOL_LIST[6]!.description, z.object({ text: z.string(), build: z.string().optional(), review: z.string().optional() })),
    one(TOOL_LIST[7]!.name, TOOL_LIST[7]!.description, z.object({ file: z.string(), text: z.string() })),
    one(TOOL_LIST[8]!.name, TOOL_LIST[8]!.description, z.object({ do: does(8), id: z.string().optional(), at: z.string().optional(), title: z.string().optional(), text: z.string().optional(), edits: z.array(z.object({ find: z.string(), put: z.string() })).max(200).optional(), note: z.string().optional() })),
    one(TOOL_LIST[9]!.name, TOOL_LIST[9]!.description, z.object({ do: does(9), id: z.string().optional(), at: z.string().optional(), title: z.string().optional(), tab: z.string().optional(), range: z.string().optional(), formulas: z.boolean().optional(), changes: z.array(z.record(z.string(), z.unknown())).max(500).optional(), note: z.string().optional() })),
    one(TOOL_LIST[10]!.name, TOOL_LIST[10]!.description, z.object({ do: does(10), id: z.string().optional(), at: z.string().optional(), title: z.string().optional(), files: z.array(z.string()).max(20).optional(), sql: z.string().optional(), chart: z.record(z.string(), z.unknown()).optional(), note: z.string().optional() })),
    one(TOOL_LIST[11]!.name, TOOL_LIST[11]!.description, z.object({ do: does(11), id: z.string().optional(), at: z.string().optional(), title: z.string().optional(), shapes: z.array(z.record(z.string(), z.unknown())).max(500).optional(), arrows: z.array(z.record(z.string(), z.unknown())).max(500).optional(), remove: z.array(z.string()).max(500).optional(), way: z.string().optional(), tidy: z.boolean().optional(), file: z.string().optional(), note: z.string().optional() })),
    one(TOOL_LIST[12]!.name, TOOL_LIST[12]!.description, z.object({ do: does(12), id: z.string().optional(), at: z.string().optional(), title: z.string().optional(), look: z.string().optional(), slides: z.array(z.record(z.string(), z.unknown())).max(200).optional(), order: z.array(z.string()).max(500).optional(), remove: z.array(z.string()).max(500).optional(), slide: z.string().optional(), after: z.string().optional(), file: z.string().optional(), note: z.string().optional() })),
    one(TOOL_LIST[13]!.name, TOOL_LIST[13]!.description, z.object({ do: does(13), id: z.string().optional(), at: z.string().optional(), title: z.string().optional(), parts: z.array(z.record(z.string(), z.unknown())).max(500).optional(), remove: z.array(z.string()).max(500).optional(), view: z.string().optional(), file: z.string().optional(), note: z.string().optional() })),
    one(TOOL_LIST[14]!.name, TOOL_LIST[14]!.description, z.object({ do: does(14), id: z.string().optional(), at: z.string().optional(), title: z.string().optional(), frames: z.array(z.record(z.string(), z.unknown())).max(50).optional(), add: z.array(z.record(z.string(), z.unknown())).max(500).optional(), change: z.array(z.record(z.string(), z.unknown())).max(1000).optional(), remove: z.array(z.string()).max(1000).optional(), looks: z.array(z.record(z.string(), z.unknown())).max(20).optional(), frame: z.string().optional(), after: z.string().optional(), picture: z.string().optional(), file: z.string().optional(), note: z.string().optional() })),
    one(TOOL_LIST[15]!.name, TOOL_LIST[15]!.description, z.looseObject({ do: does(15), id: z.string().optional(), state: z.string().optional(), due: z.string().optional(), find: z.string().optional(), jobs: z.array(z.record(z.string(), z.unknown())).max(500).optional(), dry: z.boolean().optional(), set: z.record(z.string(), z.unknown()).optional(), was: z.record(z.string(), z.unknown()).optional(), file: z.string().optional(), kind: z.string().optional(), name: z.string().optional() })),   // loose: a field it does not know is refused by the desk, not dropped
    one(TOOL_LIST[16]!.name, TOOL_LIST[16]!.description, z.object({ step: z.number().int().optional(), part: z.number().int().optional(), before: z.number().int().optional(), from: z.number().int().optional(), find: z.string().optional() })),
    one(TOOL_LIST[17]!.name, TOOL_LIST[17]!.description, z.object({ text: z.string().optional(), undo: z.string().optional() })),
    one(TOOL_LIST[18]!.name, TOOL_LIST[18]!.description, z.looseObject({ do: does(18), kind: z.string().optional(), command: z.string().optional(), repo: z.string().optional() })),
  ];
}
// Paseo's own helpers (they name a branch, write a commit message) are `internal` there, and this hook is not told so (0.22.4, 0.23.2). But they alone have no workspace and none of its tools. No close and no archive is told of them either.
const ofPaseo = (request: any): boolean => request.background || (request.workspaceId === null && request.capabilities?.tools === false);
async function giveTools(request: any, root: string, fenced: boolean, tools: ReturnType<typeof bakeryTools>, pass?: Pass) {
  try {
    if (request.purpose !== 'interactive' || ofPaseo(request)) return {};
    const desk = deskOf(readBook(HOME)); const baker = root === join(desk.data, 'Baker');   // its tools are the desk's (app/baker-tools.mjs), for every project; from here it has only its own past
    const kind = programOf(HOME, request.provider).kind;
    if (needsGateMcp(kind, fenced)) {
      if (baker) return {};
      if (request.capabilities?.mcpServers === false || !pass) return {};
      return { mcpServers: { ...(request.mcpServers ?? {}), bakery: { type: 'http', url: 'http://127.0.0.1:' + pass.port + '/mcp', headers: { Authorization: 'Bearer ' + pass.token } } } };
    }
    // the key goes to an open chat that stands in the Baker's folder itself, and to no other
    const hands = baker && !fenced && inBaker(HOME, request.cwd) && request.capabilities?.mcpServers !== false ? { mcpServers: { ...(request.mcpServers ?? {}), [HANDS]: { type: 'http', url: `http://127.0.0.1:${desk.port}/mcp`, headers: { Authorization: 'Bearer ' + keyFor(desk.data, request.agentId) }, alwaysLoad: true } } } : {}; if ('mcpServers' in hands) gaveKey(HOME, request.agentId);
    if (request.capabilities?.tools === false) return hands;
    return { ...hands, tools: [...(request.tools ?? []), ...(baker ? tools.filter((t) => t.name === 'bakery_past') : tools)] };
  } catch { return {}; }
}

export default function contribute(server: PluginServerContext) {
  let gate: Gate | undefined;
  bindAsks(HOME);
  bindFlows(HOME);
  bindTells(HOME);
  bindAway(HOME);
  try { putHeavy(HOME); putMark(HOME); } catch (e) { console.error('heavy:', e); }
  bindRoom(HOME);
  bindNet((root) => !!gate?.up(root));
  const runOf = (id: string): Run | undefined => { const r = runs[id]; return r?.pass && !gate?.started(r.pass) ? r.was ?? undefined : r; };
  // How it was started, and its folder now: both open. One the plugin has no word of is not.
  const openNow = (a: { id: string; cwd: string }) => { readRuns(); try { return runOf(a.id)?.level === 'open' && !!fencedAt(HOME, a.cwd).opened; } catch { return false; } };
  const tools = bakeryTools((id) => runOf(id)?.level === 'fenced', (a) => openNow(a));
  // The engine's client, for work that goes on after a call: a report to a lead, a work tree to take away, a call that comes in by the gate. Paseo 0.23 has one on `server` that lasts, and the one that comes with a call
  // of the desk's ends with that call: whoever keeps it hears nothing but errors. 0.22 has none on `server`, and there the one of a call lasts: the last one is kept.
  const lasting = (server as { paseo?: unknown }).paseo;
  let engine: ToolsPaseo | undefined, given: unknown;
  let recovered = false;
  const recover = () => {
    if (engine && !recovered) { recovered = true; const it = engine; void tick(HOME, it, true).then(() => recoverHelpers(HOME, it)).then(() => forgetGone(it)).catch(() => { recovered = false; }); }
  };
  const met = (ctx: { paseo?: unknown }) => {
    const now = lasting ?? ctx?.paseo; if (now && now !== given) { given = now; engine = withAway(given as ToolsPaseo); }
    recover();
    return engine;
  };
  const seen = securityRecord(() => recordAt(deskOf(readBook(HOME)).data), 'fence'); process.once('exit', seen.flush);
  const wire = () => { if (!gate) return; gate.keyOf = (project, slot) => keyAt(HOME, project, slot); gate.planOf = (project) => { try { const slot = ownSlot(HOME, project), m = slot ? MAKERS[slot] : undefined; return slot && SLOTS[slot]?.plan && m?.plan ? { hosts: SLOTS[slot]!.plan!, says: m.plan } : undefined; } catch { return undefined; } }; gate.refused = (chat, host, why) => seen.note({ door: 'fence', event: 'refused', why, host, chat }); gate.agentsOf = async (chat) => { if (chat === 'Terminal') return Object.keys(OWN); const h = engine?.agents.ref(chat); await h?.refresh().catch(() => null); const a = h?.current(); return a ? [programOf(HOME, a.provider).kind] : []; }; gate.mcpOf = async (chat, body, signal) => mcpReply(body, async (name, args) => {
    if (!engine) return { text: 'The Bakery is starting: call again in a moment', isError: true };
    const h = engine.agents.ref(chat); await h.refresh().catch(() => null); const a = h.current();
    if (!a) return { text: 'No such chat', isError: true };
    return runTool(name, args, HOME, engine, asMe(a), { ...await leadOf(engine, chat, runOf(chat)?.level === 'fenced'), open: () => openNow(a) }, signal);
  }, signal); };
  const startGate = () => { if (!gate && CAN) try { const b = readBook(HOME); if (b) { gate = new Gate(HOME, brainOf(b), undefined, engineId()); wire(); } } catch { /* Network stays shut until the next try. */ } else wire(); };
  startGate();
  const retry = setInterval(() => { startGate(); recover(); if (engine) { const it = engine; void releaseFailures(it).then(() => flushTells(it)); } }, 1000); retry.unref();
  const away = setInterval(() => { if (engine) void watchAway(HOME, engine); }, 5000); away.unref();
  // What a helper registered to undo runs as a command of its space does: behind the fence, without the agent's own files. held: it had a fence, so it gets one also where the space was opened since.
  bindPage(() => gate?.questions() ?? []); bindBook(HOME); engineSeen(engineId());
  bindDone(HOME, { engine: engineId, fence: async (cwd, held) => { const { f } = await ready(cwd, undefined, pass('Command'), held); return f && { wrap: f.wrap, env: envOf({ PATH: process.env.PATH ?? '' }, f) }; } });
  const tidy = setInterval(() => { engineSeen(engineId()); if (engine) void tick(HOME, engine).catch((e) => console.error('done:', e.message)); }, 60_000); tidy.unref();
  const guard = memoryGuard({ home: HOME, engine: engineId, paseo: () => engine }), memory = setInterval(() => { void guard().catch((e) => console.error('memory:', e.message)); }, LOOK); memory.unref();
  const look = setInterval(() => { if (engine) { const it = { home: HOME, paseo: engine }; try { putMark(HOME); } catch (e) { console.error('mark:', e); }
    void daily(HOME, engine, { made: () => made({ ...it, day: true }) }).catch((e) => console.error('leftovers:', e.message)).then(() => made(it)).catch((e) => console.error('made:', e.message)); void strays({ home: HOME, engine: engineId, paseo: engine }).catch((e) => console.error('strays:', e.message)); } }, 600_000); look.unref();   // ten minutes after the start, not in it; the first of them looks once a day
  setInterval(() => { if (engine) void forgetGone(engine).catch(() => { /* the next hour */ }); }, 3600000).unref();
  // kind: the program, whose own hosts it may reach (plans.ts) and whose sign-in it may have from the keychain (keychain.ts). A terminal has each program's sign-in, as it has their folders (the owner starts any there); a command has none.
  const pass = (chat: string, kind = '') => async (root: string): Promise<Offer | undefined> => {
    try { return await gate?.launch(chat, projectOf(root), root, chat === 'Terminal' ? Object.keys(OWN) : kind ? [kind] : [], kind); } catch { return undefined; } // no listener means no network; never wait for upstream
  };
  bindTests(HOME, async (cwd) => { const { f } = await ready(cwd, undefined, pass('Command')); return f && { wrap: f.wrap, env: envOf({ PATH: process.env.PATH ?? '' }, f) }; });
  const needGate = () => { if (!gate) throw new Error('The network gate is down'); return gate; };
  server.handle(outsideRpc, ({ root, on }) => {
    if (!isAbsolute(root) || !existsSync(root)) throw new Error('No such folder');
    const project = projectAt(root, HOME); if (on !== undefined) setOutside(HOME, project, on);
    return recordOf(HOME, project);
  });
  server.handle(checkCommand, ({ root, command }) => {
    if (!isAbsolute(root) || !existsSync(root)) throw new Error('No such folder');
    const project = projectAt(root, HOME); if (command !== undefined) setCommand(HOME, project, command);
    return { command: commandOf(HOME, project) };
  });
  server.handle(roomAsk, async ({ cwd, program, prompt }) => {
    if (!isOutside(HOME, program)) return { outside: false, said: '', why: '' };
    const no = (why: string) => ({ outside: true, said: '', why });
    try {
      const project = projectAt(cwd, HOME); if (!allowed(HOME, project)) return no('Outside models are off for this project');
      // no project folder goes in: the room is empty and the words are all there is
      const job = roomJob(HOME, { project, root: null, model: program.slice(program.indexOf('/') + 1), text: prompt }, { timeout: 110_000 });
      return { outside: true, said: (await job.done).said.slice(0, 20000), why: '' };
    } catch (e) { return no(e instanceof Error ? e.message : String(e)); }
  });
  server.handle(gateList, ({ root }) => ({ ...needGate().list(projectOf(root), real(root)), doors: ompDoors().map((d) => d.at) }));
  server.handle(gateAnswer, ({ id, chat, answer }) => ({ ok: true, answered: needGate().answer(id, chat, answer) }));
  server.handle(gateSet, ({ root, host, answer }) => { if (answer === 'forget-everywhere') needGate().forgetEverywhere(host); else needGate().set(projectOf(root), host, answer); return { ok: true }; });
  server.handle(askAnswer, ({ id, chat, said }, ctx) => {
    const got = answerAsk(id, chat, said), missed = (e: unknown) => missedAsk(chat, e instanceof Error ? e.message : 'The answer did not go in');
    if (got.idle) void (async () => { await met(ctx)!.agents.ref(chat).send!('Answer to "' + got.idle!.question + '": ' + got.idle!.answer, { activeTurnBehavior: 'queue' }); })().then(() => tookAsk(chat), missed);
    return { ok: true };
  });
  server.handle(outputsRpc, ({ chat }) => outputsOf(HOME, chat));
  server.handle(sentPut, async ({ chat, msg, list }) => { await keepSent(HOME, chat, msg, list); return { ok: true }; });
  server.handle(sentGet, async ({ chat }) => ({ sent: await sentOf(HOME, chat) }));
  server.handle(showFile, ({ chat, id }) => showBytes(HOME, chat, id));
  server.handle(flowRefuse, ({ id, chat, why }) => { refuseFlow(id, chat, why); return { ok: true }; });
  server.handle(flowDone, ({ id, chat, said }) => { doneFlow(id, chat, said); return { ok: true }; });
  server.handle(flowTake, ({ id, chat, desk }) => ({ ok: takeFlow(id, chat, desk) }));
  server.handle(flowCannot, ({ id, chat, why }) => { noteCannot(id, chat, why); return { ok: true }; });
  server.handle(flowShown, ({ id, chat }) => { noteShown(id, chat); return { ok: true }; });
  server.handle(docsNext, async ({ wait, data }) => { if (data && real(data) !== real(deskOf(readBook(HOME)).data)) throw new Error('Not the desk of this engine'); return { want: await nextDoc(wait) }; });   // a desk that is tried out here has documents of its own
  server.handle(bakerRpc, async ({ wait, ...q }, ctx) => {
    const it = met(ctx); if (!it) return { text: 'The Bakery is starting: call again in a moment', bad: true };
    if (q.from) addLead(q.chat, q.from, join(deskOf(readBook(HOME)).data, 'Baker'));
    const h = it.agents.ref(q.chat); await h.refresh().catch(() => null); const a = h.current();
    const r = await bakerTool(HOME, it, q, a ? asMe(a) : null, { ...(a ? await leadOf(it, q.chat, runOf(q.chat)?.level === 'fenced') : { fenced: false }), open: () => !!a && openNow(a) }, AbortSignal.timeout(wait));
    return { text: r.text, bad: r.isError === true };
  });
  server.handle(bakerPlace, (o) => placeBaker(deskOf(readBook(HOME)).data, o));
  server.handle(handsNext, async ({ wait, catalog }) => ({ call: await nextHand(wait, catalog) }));
  server.handle(handsDone, ({ id, ...r }) => ({ ok: doneHand(id, r) }));
  server.handle(handsAsk, async ({ wait, key, ...q }, ctx) => (await mayAsk(HOME, met(ctx), q.chat, key) ? askHand(q, wait) : { ok: false, text: 'Only the Baker has these' }));
  server.handle(handsList, ({ desk }, ctx) => { const it = met(ctx); if (desk) void deskIs(HOME, it, desk); return handsThere(); });
  server.handle(docsDone, ({ id, text, bad }) => ({ ok: doneDoc(id, text, bad) }));
  // Only the desk whose data this engine knows gets what chats ask of the job search: a desk that is tried out takes none of it.
  server.handle(jobsNext, async ({ data }) => { if (real(data) !== real(deskOf(readBook(HOME)).data)) throw new Error('Not the desk of this engine'); return { calls: await nextJobs() }; });
  server.handle(jobsDone, ({ id, said, bad }) => { doneJob(id, said, bad); return { ok: true }; });
  server.handle(flowRuns, ({ desk, runs }) => { setRuns(desk, runs); return { ok: true }; });
  server.handle(smallRpc, (v, ctx) => { met(ctx); keepSmall(HOME, v); if (v.desk) deskSaid(v.desk, v.goes ?? [], Date.now(), v.there); return { ok: true }; });
  const open = async (request: any) => {
    const { kind, guarded, wraps, cmd } = programOf(HOME, request.provider);
    gate?.unused(request.agentId); heavyLock();
    // A helper that works without asking stays behind the fence when its folder is opened, until the desk has put it back to asking: this plugin cannot change a mode.
    const { root, f, write } = await ready(request.cwd, kind ? [kind] : [], pass(request.agentId, kind), wraps && guarded && inAuto(request));
    // a project on its own key starts on that key or not at all (model-door.ts); a list of them that cannot be read starts nothing
    const slot = ownSlot(HOME, projectOf(root)), ownNo = ownRefusal({ slot, kind, fenced: !!f, pass: true, held: !!slot && holds(slot) });
    // Codex is told its provider by -c settings (codexWrap); a managed Codex setting would come before them, so then it does not start
    if (slot && MAKERS[slot]?.program === 'codex' && kind === 'codex' && codexManaged(request.env?.CODEX_HOME || process.env.CODEX_HOME || join(homedir(), '.codex'))) throw new Error(NOT_OWN.managed);
    if (ownNo) throw new Error(ownNo);
    // the guard is what stops it when this plugin does not run, so without one it never starts in here at all
    if (f && !wraps) throw new Error(`Not started: ${request.provider} cannot run in a fence`);
    if (f && accountOf(HOME, request.provider)) throw new Error(`Not started: ${request.provider} has a sign-in folder of its own, and the fence only knows the main one`);
    if (f && !guarded) throw new Error(`Not started: ${request.provider} is new to the fence. Press Update in the Fence pane, on the machine it runs on`);
    if (f && kind === 'codex' && request.reason !== 'create') await tell({ cwd: request.cwd, root, agents: ['codex'], engine: engineOf(HOME), desk: deskOf(readBook(HOME)) }, cmd);
    // No fence for this one, while the process before it may have a pass: a pass of its own, which it is not told, marks that it took that place.
    const marks = !f && !!gate?.has(request.agentId) && wraps && !request.wrap; if (!f && !marks) gate?.revoke(request.agentId);
    const passNow = f || marks ? await pass(request.agentId, kind)(root) : undefined, before = runOf(request.agentId);
    if (request.purpose === 'interactive') { runs[request.agentId] = { root, level: f ? 'fenced' : 'open', ...(f && write?.length ? { write } : {}), ...(slot ? { own: slot } : {}), ...(f ? { provider: request.provider, rules: RULES } : {}), ...(passNow && (before || request.reason === 'refresh') ? { pass: passNow.id, was: before ?? null } : {}) }; keepRuns(); }
    const words = noteFor(request, root, deskOf(readBook(HOME)).data), told = words ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), ...words] } : {};
    const extra: { mcpServers?: Record<string, unknown>; tools?: unknown[] } = await giveTools(request, root, !!f, tools, passNow);
    const helper = ofPaseo(request);
    // the tools of the owner's setup, for a chat of a project and never the Baker's: each runs as a child of the agent's program, so behind the same fence (setups.ts)
    const data = deskOf(readBook(HOME)).data; if (request.purpose === 'interactive' && !helper && root !== join(data, 'Baker') && request.capabilities?.mcpServers !== false) {
      const env = f && envOf(request.env, f), its = serversOf(setupOf(data), env ? Object.fromEntries(Object.keys(f!.env).map((k) => [k, env[k]!])) : undefined);
      if (Object.keys(its).length) extra.mcpServers = { ...(extra.mcpServers ?? request.mcpServers ?? {}), ...its };
    }
    // where its chat compacts (compact.ts), by the owner's choice for it. A wrap of ours stands only where the program takes one and no other plugin set one.
    const mine = request.purpose === 'interactive' && !helper ? request.agentId : '';
    const at = compactStart(kind, request.env, () => (f ? f.bin : join(HOME, 'bakery-fence')), undefined, { level: mine ? levelOf(HOME, mine) : 0, chat: mine });
    if (mine) try { noteStart(HOME, mine, at); } catch (e) { console.error('compact.json', e); }   // the chat starts also when this cannot be written
    // a project with a key of its own: its program goes to this launch's model door with its own credential, never with the key (model-door.ts). Else nothing changes.
    const door = f && passNow && slot && MAKERS[slot]?.program === kind && await keyAt(HOME, projectOf(root), slot) ? doorEnv(passNow, slot) : undefined, ownWrap = door && kind === 'codex' ? codexWrap(passNow!.port, slot!) : [];
    if (slot && !door) throw new Error(ownRefusal({ slot, kind, fenced: !!f, pass: !!passNow, held: holds(slot) }) || ownRefusal({ slot, kind, fenced: !!f, pass: false, held: true }));   // its pass or its key went in between
    const env = at.env || door ? { ...request.env, ...at.env, ...door } : request.env, count = kind === 'claude' && request.purpose === 'interactive' && !helper,   // its estimate of what it thinks (count.ts)
      own = !wraps || request.wrap ? undefined : [...(at.wrap ?? []), ...((count && !f && countStart(HOME, request.agentId, request.env)) || [])], wrap = !f && passNow ? [...passNow.start, ...(own ?? [])] as [string, ...string[]] : own?.length ? own as [string, ...string[]] : undefined;
    if (!f) return words || at.env || wrap || Object.keys(extra).length ? { ...request, ...told, ...extra, ...(at.env ? { env } : {}), ...(wrap ? { wrap } : {}) } : undefined;
    return { ...request, ...told, ...extra, env: envOf(env, f), wrap: [...(passNow?.start ?? []), ...(CUTS.includes(kind) ? script(CUT, '--', count ? `${kind}:${countFile(HOME, request.agentId, true)}` : kind) : []), ...f.wrap, ...(kind === 'codex' ? script(CODEX, '--') : []), ...planStart(kind, f.scratch), ...(at.wrap ?? []), ...ownWrap] as [string, ...string[]] };
  };
  // A new space goes into a project that is there (place.ts). New, on the desk, asks Paseo for a project and not for a space, so it never comes by here.
  server.addHook('workspace.create.before', async ({ request }, ctx) => {
    met(ctx);
    const to = await placeOf(request.source, async () => (await ctx.paseo.projects.list()).projects.map((p) => ({ id: p.projectId, path: p.projectRootPath })), HOME, join(deskOf(readBook(HOME)).data, 'Baker'));
    return to && request.source.kind !== 'managed_directory' ? { ...request, source: { ...request.source, projectId: to } } : undefined;
  });
  server.addHook('agent.open.before', async ({ request }, ctx) => {
    met(ctx);
    readRuns();
    try { return await open(request); } catch (e) { gate?.unused(request.agentId); throw e; }
  });
  const spoken = (id: string) => { if (engine && markedOf(id)) void maybeClearClosed(engine, id); };
  server.addHook('agent.turn.before', ({ agent, turnId }, ctx) => { met(ctx); spoken(agent.id); turned(agent.id); began(agent); helperBegan(agent, turnId); });
  server.addHook('agent.turn.after', (event, ctx) => { met(ctx); spoken(event.agent.id); if (engine) { const it = engine; void turnEnded(HOME, it, event, () => helperEnded(HOME, it, event)).catch((e) => console.error('helper report:', e.message)); void flushTells(engine); } });
  // bakery_past only reads the chat it is called from, so nobody is asked for it. Claude is told so at its start (compact.ts); a program that asks all the same is answered here. Only that tool, by the server and the name the engine gives.
  // Paseo 0.23 waits for this hook and takes its answer, before the request is on any list, so no card comes and goes. 0.22 tells of it only, and there it is answered by its id.
  // The caller's account comes with the hook only since 0.23.
  server.addHook('agent.permission.before', async ({ agent, request }, ctx) => {
    met(ctx); if (!isPast(request) && !(isOwn(request) && inBaker(HOME, agent.cwd))) return;
    if ('account' in ctx) return { type: 'allow' } as never;   // the types here are those of 0.22
    await ctx.paseo.agents.ref(agent.id).respondToPermission({ requestId: request.id, response: { behavior: 'allow' } }).catch((e: Error) => console.error('bakery_past:', e.message));
  });
  server.addHook('agent.permission.after', (_e, ctx) => { met(ctx); if (engine) void flushTells(engine); });
  server.addHook('agent.close.after', async ({ agent }) => { gate?.revoke(agent.id); readRuns(); if (runs[agent.id]) { delete runs[agent.id]; keepRuns(); } });
  server.addHook('agent.archive.after', async ({ agent }) => { goes(HOME, agent, () => engine); forget(agent.id); dropCounts(HOME, agent.id); dropAsk(agent.id); dropFlow(agent.id); forgetShows(HOME, agent.id); forgetOutputs(HOME, agent.id); dropOwn(HOME, agent.id); endTestsOf(agent.id); });
  // The tab of a test machine in a space on this machine, asked for by another one's desk: its name says which, and it runs the way into that machine in place of a shell. One that has ended gets no shell either.
  server.addHook('terminal.create.before', async ({ request }) => { const test = TEST_TAB.exec(request.name ?? '')?.[1]; if (test) return { ...request, wrap: [tabOf(test, rootsOf(HOME, request.cwd)[0]!)] as [string, ...string[]] };
    const { f } = await ready(request.cwd, undefined, pass('Terminal')); if (f) return { ...request, env: envOf(request.env, f), wrap: f.wrap };
    // Another machine asks whether a new space here would be fenced (spread.ts): the fence is tried on a folder that is in no book. When it does not start, neither does this terminal.
    if (request.name !== PROBE_NAME) return;
    const dir = join(real(tmpdir()), 'bakery-fence-try'); mkdirSync(dir, { recursive: true, mode: 0o700 });
    return (await ready(dir)).f ? { ...request, env: { ...request.env, [WORKS]: 'works' } } : undefined; });
  server.addHook('command.run.before', async ({ request }) => { const { f } = await ready(request.cwd, undefined, pass('Command')); return f ? { ...request, env: envOf(request.env, f), wrap: f.wrap } : undefined; });

  server.handle(stateRpc, ({ cwds }, ctx) => {
    met(ctx);
    readRuns(); const b = readBook(HOME);
    return { can: CAN, set: !!b, engine: engineId(), bare: b ? unguarded(HOME) : [], levels: b ? Object.fromEntries(cwds.map((c) => { const { root, space } = spaceOf(c, b); return [c, { root, ...space }]; })) : {}, runs: Object.fromEntries(Object.keys(runs).flatMap((id) => { const r = runOf(id); return r ? [[id, r]] : []; })), checks: Object.fromEntries(checks), gate: !!gate?.up(), questions: gate?.questions() ?? [], asks: asksOf(), flows: wantsOf(), tests: testsByChats(), there: ownerThere() };
  });
  server.handle(setRpc, ({ root: at, level, write }) => {
    const b = readBook(HOME); if (!b) throw new Error('The fence is not set up on this machine');
    if (!CAN) throw new Error('No fence for this system yet');
    if (!isAbsolute(at) || !existsSync(at)) throw new Error('No such folder');
    const root = real(at), { space } = spaceOf(at, b), home = real(homedir());
    if (level === 'fenced' && wide(root)) throw new Error('This folder holds your whole home folder: a fence needs a project folder');
    const more = write?.map((p) => { const full = p.replace(/^~(?=\/|$)/, home); if (!isAbsolute(full) || !existsSync(full)) throw new Error(`No such folder: ${p}`); const r = real(full); if (wide(r)) throw new Error('That is your whole home folder'); return r; });
    b.spaces[root] = { level: level ?? space.level, ...((more ?? space.write)?.length ? { write: more ?? space.write } : {}) };
    writeBook(HOME, b); return { root };
  });
  server.handle(freshRpc, ({ root: at }) => {
    const b = readBook(HOME), root = real(at); if (!b || !CAN || !isAbsolute(at) || wide(root) || spaceOf(root, b).space.level === 'fenced' || Object.hasOwn(b.spaces, root)) return { ok: false };
    b.spaces[root] = { level: 'fenced' }; writeBook(HOME, b); return { ok: true };
  });
  server.handle(bookRpc, async (_i, ctx) => { const it = met(ctx); return { parts: it ? await partsOf(HOME, it) : [] }; });
  server.handle(holdsRpc, async (_i, ctx) => { const it = met(ctx); return heldBy(engineId(), it ? (await agentsOf(it)).filter((a) => !a.archivedAt) : []); });
  server.handle(holdEnd, async ({ chat, key }) => ({ ok: await endHold(engineId(), chat, key) }));
  server.handle(leftRpc, () => lastLeft(HOME) ?? { at: 0, mb: 0, list: [] });
  server.handle(compactBook, () => ({ book: Object.fromEntries(Object.entries(ownBook(HOME)).map(([id, { level, at }]) => [id, { level, ...(at ? { at } : {}) }])) }));
  server.handle(setupPut, (h) => { keepHanded(deskOf(readBook(HOME)).data, h); return { ok: true }; });
  server.handle(compactSet, ({ chat, level }) => { setLevel(HOME, chat, level); return { ok: true }; });
  const keys = keyCalls(HOME);
  server.handle(keyPut, (i: Parameters<typeof keys.put>[0]) => keys.put(i)); server.handle(keyDrop, (i: Parameters<typeof keys.drop>[0]) => keys.drop(i)); server.handle(keyProjects, (i: { slot: string; projects: string[] }) => keys.projects({ slot: i.slot, projects: i.projects.map((p) => { try { return projectOf(p); } catch { return p; } }) }));   // the projects as open() names them
  server.handle(keysState, () => keys.state()); server.handle(keyTest, (i: Parameters<typeof keys.test>[0]) => keys.test(i));
  server.handle(thinkingRpc, ({ chat }) => ({ counts: countsOf(HOME, chat) }));
  server.handle(repoRpc, async ({ root }) => ({ ok: await startRepo(root) }));
  server.handle(checkRpc, async ({ cwd }) => { try { await ready(cwd); return { ok: true }; } catch { return { ok: false }; } });
  server.handle(testRpc, async ({ do: what, cwd, kind, id }) => {
    const root = rootsOf(HOME, cwd)[0]!; if (!isAbsolute(cwd) || !existsSync(cwd)) throw new Error('No such space');
    if (what === 'look') return await testsOf(root);
    if (what === 'open') { if (!isKind(kind)) throw new Error('No such kind'); return { id: (await openTest({ root, kind })).id }; }
    if (!id) throw new Error('Which one?'); if (what === 'tab') return { file: tabOf(id, root) };
    if (testIn(root)?.id === id) await endTest(id); return {};
  });
  server.handle(shellRpc, async ({ cwd }) => { const { root, f } = await ready(cwd, undefined, pass('Terminal')); return { shell: f ? launcher(HOME, root, f) : '' }; });
  server.handle(deskRpc, ({ port, data }) => { const b = readBook(HOME); if (!b || !isAbsolute(data) || basename(data) === '' || dirname(data) === '/') return { ok: false }; const baker = real(join(data, 'Baker')), known = Object.hasOwn(b.spaces, baker);   // the Baker works through the desk's own door, so its folder starts open
    if (!known) b.spaces[baker] = { level: 'open' };
    if (!known || b.desk?.port !== port || b.desk.data !== data) writeBook(HOME, { ...b, desk: { port, data } }); return { ok: true }; });
  // The gate is the network of every fenced chat, and the engine does not start a plugin that died again: an error nobody caught is written down, and the plugin stays.
  const last = (e: unknown) => console.error('not caught:', e instanceof Error ? e.stack ?? e.message : String(e));
  process.on('uncaughtException', last); process.on('unhandledRejection', last);
  return () => { process.off('uncaughtException', last); process.off('unhandledRejection', last); clearInterval(retry); clearInterval(away); clearInterval(tidy); clearInterval(memory); clearInterval(look); closeRoom(); closeTests(); gate?.close(); process.off('exit', seen.flush); seen.flush(); };
}
