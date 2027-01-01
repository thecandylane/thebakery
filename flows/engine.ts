// The engine of the workflows: a process of its own, started by the desk (desk/flows.ts) while a run is at work. Mastra keeps where each run is (flows.db) and runs the recipe;
// steps.ts does the work, through the desk. What is shown of a run is its record, a file of its own (runs/<id>.json). It may be killed at any time: the next one goes on.
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SHIP, keyOf, recipeOf } from './recipe.ts';
import { Hold, steps } from './steps.ts';
import type { Io } from './steps.ts';
import type { Answer, Ports, Run } from './types.ts';

process.env.MASTRA_TELEMETRY_DISABLED = '1';   // before Mastra is loaded: nothing leaves this Mac
const DIR = process.env.FLOWS_DIR!, RUNS = join(DIR, 'runs'), from = createRequire(join(process.env.FLOWS_DEPS!, 'package.json'));
const get = (name: string): Promise<any> => import(pathToFileURL(from.resolve(name)).href);
const [{ Mastra }, { createTool }, { LibSQLStore }, { z }] = await Promise.all(['@mastra/core/mastra', '@mastra/core/tools', '@mastra/libsql', 'zod'].map(get));
mkdirSync(RUNS, { recursive: true, mode: 0o700 });

// ---- the desk, asked over the line between the two processes
const tell = (m: object) => { if (process.connected) process.send!(m); };
let n = 0; const waits = new Map<number, { done(v: any): void; fail(e: Error): void }>();
const ports = new Proxy({}, { get: (_t, port: string) => (o: unknown) => new Promise((done, fail) => { waits.set(++n, { done, fail }); tell({ t: 'call', n, port, o }); }) }) as Ports;

const runs = new Map<string, Run>();
const save = (r: Run) => { const f = join(RUNS, `${r.id}.json`); writeFileSync(`${f}.new`, JSON.stringify(r), { mode: 0o600 }); renameSync(`${f}.new`, f); tell({ t: 'run', run: r }); };
const work = (id: string) => steps(runs.get(id)!, { ports, save, limit: Number(process.env.FLOWS_LIMIT) || undefined, ...(process.env.FLOWS_NAP ? { nap: () => new Promise<void>((r) => setTimeout(r, Number(process.env.FLOWS_NAP))) } : {}) });   // both only for a check

const IO = z.object({ run: z.string(), round: z.number(), decision: z.string(), words: z.string() }), js = z.toJSONSchema(IO);
const answers = z.object({ do: z.enum(['approve', 'back', 'again', 'stop']), words: z.string().optional(), sign: z.string().optional() });
const tools: Record<string, unknown> = {};
const tool = (id: string) => tools[id] ??= createTool({
  id, description: id, inputSchema: IO, outputSchema: IO, suspendSchema: z.object({ need: z.string() }), resumeSchema: answers,
  execute: async (i: Io, c: any) => { try { return await work(i.run)[id]!(i, c?.workflow?.resumeData as Answer | undefined); } catch (e) { if (!(e instanceof Hold)) throw e; await c.workflow.suspend({ need: e.need.id }); return i; } },
});
for (const s of SHIP) tool(s.id);
const mastra = new Mastra({ logger: false, storage: new LibSQLStore({ id: 'flows', url: `file:${join(DIR, 'flows.db')}` }), recovery: { workflows: 'off' }, tools });
const flows = new Map<string, any>();
async function flowOf(r: Run) {
  const recipe = recipeOf(r), key = keyOf(recipe), id = `ship-${key}`;
  if (flows.has(id)) return id;
  for (const s of recipe) { const t = tool(s.id); mastra.addTool(t, s.id); }
  const round = `round-${key}`;
  await mastra.addDynamicWorkflows([
    { id: round, inputSchema: js, outputSchema: js, graph: recipe.map((s) => ({ type: 'tool', id: s.id, toolId: s.id })) },
    { id, inputSchema: js, outputSchema: js, graph: [{ type: 'loop', id: 'rounds', loopType: 'dountil', step: { type: 'workflow', id: round, workflowId: round }, predicate: { op: 'in', value: { path: 'inputData.decision' }, set: ['committed', 'stopped'] } }] },
  ]);
  flows.set(id, mastra.getWorkflow(id)); return id;   // the workflow itself has then(), so it must not be the value of an await
}
const roundOf = (r: Run) => `round-${keyOf(recipeOf(r))}`;

const over = (r: Run): boolean => r.state === 'done' || r.state === 'stopped' || r.state === 'failed', busy = new Set<string>();
const finish = (r: Run, state: Run['state'], why = '') => { Object.assign(r, { state, end: Date.now(), ...(why ? { why } : {}) }); delete r.need; delete r.away; save(r); };
const settle = (r: Run, o: any) => {
  if (o.status === 'success') finish(r, o.result?.decision === 'committed' ? 'done' : 'stopped');
  else if (o.status === 'suspended') { if (r.need) r.state = 'needs'; save(r); }
  else finish(r, 'failed', o.error?.message ?? `It ended: ${o.status}`);
};
const drive = async (r: Run, go: (w: any) => Promise<any>): Promise<void> => {
  if (busy.has(r.id)) return;
  busy.add(r.id);
  try {
    const w = await flows.get(await flowOf(r)).createRun({ runId: r.id });
    for (let i = 0; ; i++) {
      try { settle(r, await go(w)); return; } catch (e: any) {   // an engine that was killed keeps its hold on a run for a moment
        if (!/RUN_OWNED/.test(`${e?.id ?? ''} ${e?.code ?? ''} ${e?.message ?? ''}`) && !/owned|another (instance|process)/i.test(String(e?.message)) || i > 90) throw e;
        await new Promise((s) => setTimeout(s, 1000));
      }
    }
  } catch (e) { finish(r, 'failed', e instanceof Error ? e.message : String(e)); } finally { busy.delete(r.id); }
};
const start = (r: Run) => drive(r, (w) => w.start({ inputData: { run: r.id, round: 0, decision: '', words: '' } }));
const answer = (r: Run, a: Answer) => { const { step } = r.need!; r.state = 'running'; if (a.do === 'stop') r.stopping = true; save(r); return drive(r, (w) => w.resume({ step: [roundOf(r), step], resumeData: a })); };

process.on('message', (m: any) => {
  if (m.t === 'back') { const w = waits.get(m.n); waits.delete(m.n); if (m.error === undefined) w?.done(m.v); else w?.fail(new Error(m.error)); return; }
  if (m.t === 'start') { runs.set(m.run.id, m.run); save(m.run); void start(m.run); return; }
  const r = runs.get(m.id); if (!r || over(r)) return;
  if (m.t === 'answer' && r.state === 'needs' && r.need?.id === m.need) void answer(r, m.a);
  if (m.t === 'stop') { if (r.state === 'needs' && r.need) void answer(r, { do: 'stop' }); else { r.stopping = true; save(r); void ports.stopCmd({ host: r.host, run: r.id }); } }   // a command at work is ended now, not when it comes back
});
process.on('disconnect', () => process.exit(0));   // the desk ended; the next one starts an engine that goes on

for (const f of readdirSync(RUNS).filter((x) => x.endsWith('.json'))) {
  let r: Run; try { r = JSON.parse(readFileSync(join(RUNS, f), 'utf8')); } catch { continue; }
  if (over(r)) continue;
  runs.set(r.id, r);
  const at = await flows.get(await flowOf(r)).getWorkflowRunById(r.id);
  if (!at) void start(r);
  else if (at.status === 'suspended') { if (r.need) { r.state = 'needs'; save(r); if (r.stopping) void answer(r, { do: 'stop' }); } else finish(r, 'failed', 'Its question was lost'); }
  else if (at.status === 'success' || at.status === 'failed') settle(r, at);
  else void drive(r, (w) => w.restart());
}
tell({ t: 'ready' });
// Nothing at work: a run that waits for the owner needs no process.
let idle = 0; setInterval(() => { idle = busy.size ? 0 : idle + 1; if (idle > 5) process.exit(0); }, 5000);
