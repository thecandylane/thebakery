// Real chats on a throwaway engine and desk: one asks, another answers. On the card (the line names it); by a message to a chat that waits (the card stays, with who wrote);
// by a message to a Codex chat whose question holds nothing up (the line, and the request is gone in the engine). node desk/e2e/answered.e2e.ts [card] [wrote] [codex]: all three, side by side, when none is named.
// Engine 48411, desk 48412. Claude Haiku. The last with toy-codex.mjs in the place of Codex, or with the real one: REAL_CODEX=1, where it is signed in.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DIR = mkdtempSync(join(tmpdir(), 'desk-answered-')), HOME = join(DIR, 'home'), TOY = join(DIR, 'toy'), PORT = '48412', BASE = `http://127.0.0.1:${PORT}`, HAIKU = 'claude-haiku-5-5', SHIP = 'Take the updated ship-8';
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const REAL = process.env.REAL_CODEX === '1', LOG = join(DIR, 'toy.log');
mkdirSync(HOME); mkdirSync(TOY); mkdirSync(join(DIR, 'codex')); writeFileSync(join(TOY, 'a.txt'), 'hi\n');
writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:48411', relay: { enabled: false } }, ...(REAL ? {} : { agents: { providers: { codex: { command: [process.execPath, join(import.meta.dirname, 'toy-codex.mjs')], env: { TOY_LOG: LOG, CODEX_HOME: join(DIR, 'codex') } } } } }) }));
const env = { ...process.env, PASEO_HOME: HOME }, paseo = (...a: string[]) => execFileSync('paseo', a, { cwd: TOY, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 });
for (const a of [['init', '-q'], ['add', '.'], ['commit', '-qm', 'one']]) execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: TOY });
const get = async (p: string): Promise<any> => { const r = await fetch(BASE + p); return r.ok && r.status !== 204 ? r.json() : null; };
const post = async (p: string, body: object): Promise<any> => (await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify(body) })).json();
const chat = (id: string) => get(`/live/chat?id=${id}`), state = () => get('/live/state');
const until = async <T>(what: string, id: string, f: () => Promise<T | null | undefined | false>, ms = 45000): Promise<T> => {
  for (const end = Date.now() + ms; Date.now() < end; await nap(400)) { const v = await f().catch(() => null); if (v) return v; }
  const c = id ? await chat(id).catch(() => null) : null;
  throw new Error(`waited for ${what}: ${JSON.stringify({ asks: c?.asks, wrote: c?.wrote, working: c?.working, last: c?.entries?.slice(-6).map((e: any) => [e.at, e.item?.type, String(e.item?.name ?? e.item?.text ?? e.item?.message ?? e.item?.line ?? '').slice(0, 300)]) })}`);
};
const start = async (title: string, text: string, more = {}) => { const r = await post('/live/start', { project: 'toy', space: 'toy-main', runtime: 'claude', model: HAIKU, mode: 'default', title, text, ...more }); assert.ok(r.ok, JSON.stringify(r)); return String(r.data.id); };
const RUN = (f: string) => `Run exactly this shell command and nothing else: echo hello > ${f} . Then say done.`;
const cardOf = (id: string) => until('the card', id, async () => (await chat(id))?.asks?.[0]), lineOf = async (id: string) => (await chat(id))?.entries?.find((e: any) => e.item?.type === 'answered')?.item;
const tell = (id: string) => `Call the send_agent_prompt tool of the paseo server once, with agentId ${id} and prompt "${SHIP}". Do nothing else.`;

const parts: Record<string, () => Promise<void>> = {
  async card() {
    const lead = await start('orc', `Create one child agent with create_agent: title kid, provider claude/${HAIKU}, settings modeId default, and this prompt: ${RUN('card.txt')} Then end your turn. Do not answer its permission yet.`, { mode: 'full' });
    const kid = await until('the child', lead, async () => (await state())?.agents.find((a: any) => a.lead === lead)?.id), asked = await cardOf(kid);
    await until('the lead to be idle', lead, async () => !(await chat(lead))?.working);
    assert.ok((await post('/live/send', { id: lead, text: `Call mcp__paseo__respond_to_permission with agentId ${kid}, requestId ${asked.id}, response {"behavior":"allow"}. Do nothing else.` })).ok);
    const it = await until('the line', kid, () => lineOf(kid)), s = await state();
    assert.deepEqual([it.line, it.by], ['Answered by orc: Allow', lead]);
    assert.ok(s.answered.some((a: any) => a.chat === kid) && !s.agents.find((a: any) => a.id === kid).asks.length);
    console.log('CARD OK', it.line);
  },
  async wrote() {
    const kid = await start('kid2', RUN('wrote.txt')), asked = await cardOf(kid);
    await start('orc2', tell(kid), { mode: 'full' });
    const w = await until('who wrote', kid, async () => (await chat(kid))?.wrote); assert.equal(w, `orc2 wrote: ${SHIP}`);
    await nap(6000);
    assert.equal((await chat(kid)).asks[0]?.id, asked.id, 'the card stays: this chat still waits for it');
    assert.ok((await post('/live/answer', { id: kid, ask: asked.id, decision: 'allow' })).ok, 'the owner can still answer');
    await until('it to go on', kid, async () => { const c = await chat(kid); return !c.asks.length && !c.working; });
    assert.equal(await lineOf(kid), undefined, 'the owner\'s own answer leaves no line');
    console.log('WROTE OK', w);
  },
  async codex() {
    const kinds = await until('Codex', '', async () => (await get('/live/kinds'))?.find((k: any) => k.runtime === 'codex'));
    const kid = await start('Codex', 'Call the tool request_user_input_async now, with one question: "Which ship should I take?" and the options "The updated ship-8" and "The old one". Then say WAITING and end your turn; do not wait for the answer. When you hear which ship, reply with only its name.', { runtime: 'codex', model: kinds.model, mode: kinds.mode });
    const asked = await cardOf(kid); await until('its turn to end', kid, async () => !(await chat(kid)).working);
    console.log('codex asked', JSON.stringify(asked).slice(0, 300));
    await start('orc3', tell(kid), { mode: 'full' });
    const it = await until('the line', kid, () => lineOf(kid)); assert.equal(it.line, `Answered by orc3: ${SHIP}`);
    assert.equal((await chat(kid)).asks.length, 0);
    await until('the engine to have let go', kid, async () => !/request_user_input_async/.test(JSON.stringify(JSON.parse(paseo('inspect', kid, '--json')).PendingPermissions ?? [])));
    const n = async () => (await chat(kid)).entries.filter((e: any) => ['user_message', 'assistant_message'].includes(e.item?.type)).length;
    await until('its turn to end', kid, async () => !(await chat(kid)).working); const was = await n(); await nap(6000);
    if (!REAL) { const got = readFileSync(LOG, 'utf8').trim().split('\n'); assert.equal(got.length, 2, got.join('\n')); assert.ok(got.every((l) => l.startsWith('turn/start')) && got[1]!.includes(SHIP), got.join('\n')); }
    assert.deepEqual([await n(), (await chat(kid)).working], [was, false], 'closing it told Codex nothing and started nothing');
    console.log(REAL ? 'CODEX OK' : 'TOY CODEX OK', it.line);
  },
};

let desk: ReturnType<typeof spawn> | null = null;
try {
  execFileSync('paseo', ['daemon', 'start', '--home', HOME, '--timeout', '90'], { env, stdio: 'ignore', timeout: 120000 });
  paseo('project', 'create', '.');
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, DESK_TEST: '1', PORT, PASEO_WS: '48411', DESK_FILES: join(DIR, 'desk'), NODE_NO_WARNINGS: '1' } });
  await until('the desk', '', state);
  const want = process.argv.slice(2), run = Object.keys(parts).filter((p) => !want.length || want.includes(p)), got = await Promise.allSettled(run.map((p) => parts[p]!()));
  got.forEach((r, i) => { if (r.status === 'rejected') { process.exitCode = 1; console.log(`${run[i]} FAILED`, String(r.reason?.message ?? r.reason).slice(0, 2500)); } });
  if (!process.exitCode) console.log('ANSWERED E2E OK');
} finally {
  desk?.kill(); try { paseo('daemon', 'stop', '--home', HOME); } catch { /* gone */ } rmSync(DIR, { recursive: true, force: true });
}
