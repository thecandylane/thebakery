// The labs of a project on this Mac, for the Lab pane (client/lab-pane.ts): POST /live/lab {id: space, op, ...}. What a lab is and keeps: node/lab-store.ts; its closed network: node/lab-net.ts.
//   list                         -> LabState
//   make {name}, drop {lab}, back {lab}
//   add {lab, target: {name, image | folder, port}}, cut {lab, target}
//   get | start | stop | reset {lab, target}, test {lab}, tools {}      long ones: they answer at once and `list` tells how they go; one at a time in a lab
//   exec {lab, cmd, image?}      the any-command adapter: run a command in the fence; any {title, poc, ...} line it prints is kept as a finding
//   finding {lab, finding}, unfind {lab, id}      a fault to prove, by hand
//   replay {lab, finding}        reset the target, wait until it answers, test the fence, then run the steps again; reproduced only when they end with 0 and the proof words are in what came back
//   scope {lab, scope}, unscope {lab, id}      a permission, its hosts, what is forbidden, its rate and its dates
//   report {lab} -> {text, path}   one Markdown file of the replayed findings, with what the proof does and does not show. Nothing is submitted.
//   run {lab, n} -> Run, file {lab, n, name} -> text
//   out {lab, scope, cmd, min}   the owner proves the click, then one command through the door. The page cannot send a proof.
//   close {lab, scope}           drop that scope's proof. stop {lab}, with no target, ends the run. unscope, a changed scope and drop end both.
//   outreplay                    refused. An outside run is not replayed.
// A lab belongs to a project: its folder of files is found by the project's path, so no other project can name it. Only targets of a lab are ever started or stopped here.
// Inside a practice lab an agent may run and replay. An outside run is not one of those: the page and an unfenced agent send the same call, and the door key is a file that agent can read. Each practice run tests the fence first and keeps that test beside its own evidence.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { realpathSync as realpath } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Finding, Lab, LabNow, LabState, LabTarget, Scope, Sev, Try } from '../client/lab-types.ts';
import { HTTPS_BLIND } from '../client/lab-types.ts';
import { askOwner, hashFile, makeProofs, prepareHelper, ran, reasonOf, scopeStamp, useHelper } from './owner-proof.ts';
import { BUSY, buildDoor, limitMs, outsideFiles, refusals, refuseStart, startOutside } from './lab-outside.ts';
import type { OutRun } from './lab-outside.ts';
import { levelAt } from './fence.ts';
import { cacheOf } from './engine/server/paths.ts';
import { gap, hostsOf, realDay, today } from '../node/lab-scope.ts';
import { COUNTED } from '../node/lab-door.ts';
import { answers, boxOf, boxes, clear, digestOf, dockerLines, down, engine, execCmd, fenceTest, halt, hasDockerfile, imageId, lastWords, runScript, TOOLS } from '../node/lab-net.ts';
import type { Ran } from '../node/lab-net.ts';
import { openStore, sha } from '../node/lab-store.ts';
import type { Store } from '../node/lab-store.ts';
import { getPractice, practiceAccounts, practiceTarget, reservedPracticeName, startPractice } from '../node/lab-practice.ts';
import { getPlugin, pluginEntries, pluginVersion, withPlugin } from '../node/lab-plugin.ts';
import { DATA } from './host-link.ts';

const ROOT = join(DATA, 'labs'), PULL = 30 * 60000;
const BY = process.env.USER || process.env.LOGNAME || String(process.getuid?.() ?? 'unknown');
type Doing = NonNullable<LabNow['doing']>;
const doing = new Map<string, Doing>(), wrongs = new Map<string, string>(), TOOLKEY = 'tools';   // by lab
const text = (v: unknown, max: number, what: string): string => { const s = typeof v === 'string' ? v.trim() : ''; if (!s || s.length > max || /[\u0000-\u001f\u007f]/.test(s)) throw new Error(what); return s; };
const soft = (v: unknown, max: number): string | undefined => { const s = typeof v === 'string' ? v.trim() : ''; return s ? s.slice(0, max).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '') : undefined; };
const SEV: Sev[] = ['info', 'low', 'med', 'high', 'crit'];
const short = (s: string): string => (s.length > 60 ? `${s.slice(0, 57)}…` : s);
const proofs = makeProofs();
// The one outside run of this Mac: whose lab, and what ended it before it had begun.
interface Out { lab: string; scope: string; until: number; line: string; refused: string[]; why: string; run: OutRun | null; over: Promise<void> }
let outside: Out | null = null;
type Owner = { ask: (reason: string) => Promise<number> } | { why: string };
let owner: Promise<Owner> | null = null, known: Owner | null = null;
// Another program may stand in for the owner only on a test desk: on the real one it would be a yes that nobody gave.
export const standIn = (env: NodeJS.ProcessEnv): string => (env.DESK_TEST === '1' ? env.DESK_OWNER_PROOF ?? '' : '');
async function findOwner(): Promise<Owner> {
  const script = standIn(process.env);
  const by = script ? (await ran(script, ['--can'], 10000) === 0 ? { bin: script, hash: hashFile(script) } : { why: 'This Mac cannot ask the owner. An outside run stays off.' })
    : await prepareHelper(cacheOf('bakery-owner-proof'), join(import.meta.dirname, 'owner-proof.swift'));
  if ('why' in by) return by;
  return { ask: async (reason) => { const bad = useHelper(by.bin, by.hash); if (bad) throw new Error(bad); return askOwner(by.bin, reason); } };
}
// Once for this server. A look at the pane starts it and does not wait for it: a build takes seconds.
const machine = (): Promise<Owner> => (owner ??= findOwner().catch((e): Owner => ({ why: e instanceof Error ? e.message : 'This Mac cannot ask the owner. An outside run stays off.' })).then((m) => (known = m)));
// A proof is of one scope in one lab: a page may name a scope as it likes, but not a lab.
const proofKey = (lab: string, scope: string): string => `${lab} ${scope}`;
async function endOutside(lab: string, scope: string | null, why: string, wait = false): Promise<void> {
  const o = outside; if (!o || o.lab !== lab || (scope !== null && o.scope !== scope)) return;
  o.why ||= why; void o.run?.stop(why); if (o.run || wait) await o.over;
}
const leftOf = (until: number): string => { const m = Math.max(0, Math.ceil((until - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min left` : `${m} min left`; };
// Only what belongs to these labs: another project's scopes and runs are not told.
function outsideNow(labs: Lab[]): LabState['outside'] {
  void machine();
  const m = known ?? { why: 'Looking whether this Mac can ask' }, on = 'ask' in m, name = (key: string) => key.split(' ')[1]!;
  const v = proofs.view(new Map(labs.flatMap((l) => l.scopes.map((sc) => [proofKey(l.id, sc.id), scopeStamp(sc)] as const)))), run = outside?.run && labs.some((l) => l.id === outside!.lab) ? outside : null;
  return { on, why: on ? '' : (m as { why: string }).why, ...(v.holds.length ? { holds: v.holds.map((h) => ({ id: name(h.scope), until: new Date(h.until).toISOString() })) } : {}), ...(v.asking ? { ask: { id: name(v.asking), what: 'waiting' } } : v.quiet[0] ? { ask: { id: name(v.quiet[0]), what: 'quiet' } } : {}), ...(run ? { run: { scope: run.scope, left: leftOf(run.until), line: run.line, refused: run.refused.join('\n') } } : {}) };
}
async function prove(id: string, sc: Scope, ask: (reason: string) => Promise<number>): Promise<void> {
  const stamp = scopeStamp(sc);
  if (proofs.hold(id, stamp)) return;
  proofs.begin(id);
  let code = 1;
  try { code = await ask(reasonOf(sc)); } finally { proofs.end(id, code === 0, stamp); }
  if (code !== 0) throw new Error('Not you. Ask again in 30 s');
}
const newId = (): string => randomBytes(5).toString('hex');

function begin(key: string, what: string, target: string, work: (line: (l: string) => void) => Promise<void>): void {
  if (doing.has(key)) throw new Error(`Wait: ${doing.get(key)!.what}`);
  const d: Doing = { what, target, line: '' }; doing.set(key, d); wrongs.delete(key);
  void work((l) => { d.line = l; }).catch((e) => { wrongs.set(key, e instanceof Error ? e.message : 'It did not work'); }).finally(() => doing.delete(key));
}

export function readTarget(v: any, root: string, project: string, taken: string[]): LabTarget {
  const name = text(v?.name, 31, 'A target needs a name'), port = Number(v?.port);
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error('A name is small letters, digits and -');
  if (reservedPracticeName(name)) throw new Error('That name is reserved for a practice service');
  if (taken.includes(name)) throw new Error(`There is a ${name} already`);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('A port is 1 to 65535');
  if (v.image !== undefined) {
    const image = text(v.image, 200, 'Which image?'); if (!/^[a-z0-9][\w.:/@-]*$/i.test(image)) throw new Error('That is not an image name');
    return { name, image, port, copy: '' };
  }
  const typed = text(v?.folder, 500, 'Which folder?'); let dir = '', top = '';
  try { dir = realpath(join(root, typed)); top = realpath(root); } catch { throw new Error(`No folder ${typed}`); }
  if (dir !== top && !dir.startsWith(top + sep)) throw new Error('That folder is outside this space');
  if (!hasDockerfile(dir)) throw new Error('No Dockerfile in that folder');
  // from the project's folder when it is in there, so it is the same in every worktree's list; else its full path
  const rel = relative(realpath(project), dir);
  return { name, folder: rel.startsWith('..') ? dir : rel || '.', port, copy: '' };
}
// A fault to prove: from the pane (strict) or from a line a command printed (lenient; a bad line is skipped, not an error).
// proof: the words that must be in what came back. Without them a clean run only ran.
export function readFinding(v: unknown, targets: string[], strict: boolean): Finding | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const title = strict ? text(o.title, 120, 'A finding needs a title') : soft(o.title, 120);
  const poc = soft(o.poc, 100000);   // the steps are a script: it has newlines, so not the one-line check
  const proof = strict ? text(o.proof, 500, 'A finding needs the words that prove it') : soft(o.proof, 500);
  const target = String(o.target ?? '');
  if (!title || !poc) { if (strict) throw new Error('A finding needs a title and its steps'); return null; }
  if (strict && !targets.includes(target)) throw new Error('Pick a target it is against');
  const on = targets.includes(target) ? target : targets[0]; if (!on) { if (strict) throw new Error('Add a target first'); return null; }
  const id = typeof o.id === 'string' && /^[a-z0-9][a-z0-9-]{0,30}$/i.test(o.id) ? o.id.toLowerCase() : newId();
  const sev = SEV.find((x) => x === o.sev) ?? 'info';
  const lang = o.lang === 'bash' ? 'bash' : 'node';
  return { id, made: new Date().toISOString(), title, target: on, sev, lang, poc, proof, account: soft(o.account, 40), note: soft(o.note, 500) };
}
export function readScope(v: unknown): Scope {
  if (!v || typeof v !== 'object') throw new Error('A scope needs its permission');
  const o = v as Record<string, unknown>, name = text(o.name, 40, 'A scope needs a name'), permission = text(o.permission, 500, 'A scope needs its permission');
  if (!/^(https?:\/\/\S+|\/\S+|\.\/\S+)$/.test(permission)) throw new Error('A scope needs its permission');
  const hosts = hostsOf(o.hosts); if (!hosts) throw new Error('A scope needs its hosts');
  const forbidden = text(o.forbidden, 500, 'A scope needs what is forbidden'), rate = Number(o.rate);
  if (!Number.isFinite(rate) || rate <= 0 || rate > 100) throw new Error('A scope needs its rate');
  const from = text(o.from, 10, 'A scope needs its dates'), to = text(o.to, 10, 'A scope needs its dates');
  if (!realDay(from) || !realDay(to) || from > to) throw new Error('A scope needs its dates');
  const id = typeof o.id === 'string' && /^[0-9a-f]{8,12}$/.test(o.id) ? o.id : newId();
  const ports = Array.isArray(o.ports) ? o.ports.map(Number) : undefined;
  if (ports && (ports.length === 0 || ports.some((n) => !Number.isInteger(n) || n < 1 || n > 65535))) throw new Error('A scope needs its ports');
  return { id, name, permission, hosts, forbidden, rate, from, to, ...(ports ? { ports } : {}) };
}
// The last replay still proves this finding only when the target, account, language, steps and proof words are the same.
export function keeps(prev: Finding, next: Finding): boolean {
  return prev.poc === next.poc && prev.target === next.target && prev.lang === next.lang && (prev.account ?? '') === (next.account ?? '') && (prev.proof ?? '') === (next.proof ?? '');
}
const withLast = (prev: Finding | undefined, next: Finding): Finding => (prev && keeps(prev, next) ? { ...next, last: prev.last } : next);
// A replay is reproduced only when the steps ended with 0 and the proof words are in what was kept. Anything else ran, or failed.
export function proved(r: { exit: number; over?: boolean }, out: string, proof?: string): boolean {
  return r.exit === 0 && !r.over && !!proof && out.includes(proof);
}
const folderOf = (t: LabTarget, project: string) => (t.folder!.startsWith('/') ? t.folder! : join(project, t.folder!));
const update = (s: Store, lab: string, name: string, f: (t: LabTarget) => LabTarget) => s.targets(lab, s.lab(lab).targets.map((t) => (t.name === name ? f(t) : t)));

async function list(s: Store, project: string): Promise<LabState> {
  const e = await engine();
  const labs = await Promise.all(s.labs().map(async (l): Promise<LabNow> => {
    const d = doing.get(l.id) ?? null, error = wrongs.get(l.id) ?? '';   // in the same moment as its targets were read: work that ends while Docker is asked must not look done with the old targets
    const now = e.ok ? await boxes(l.id).catch(() => ({} as Awaited<ReturnType<typeof boxes>>)) : {};
    const targets = await Promise.all(l.targets.map(async (t) => {
      const b = now[t.name], state = b?.state ?? (t.copy ? 'stopped' : 'none');
      return { ...t, state, ...(t.practice && b?.state === 'running' ? { instance: b.id } : {}), ...(b?.state === 'stopped' ? { ended: await lastWords(l.id, t.name) || `Ended with ${b.code}` } : {}) };
    }));
    return { ...l, targets, runs: s.runs(l.id), doing: d, error };
  }));
  const t = doing.get(TOOLKEY);
  return { engine: { ...e, ...(t ? { why: t.line || 'Getting' } : wrongs.has(TOOLKEY) ? { why: wrongs.get(TOOLKEY)! } : {}) }, tools: TOOLS, project, labs, today: today(), outside: outsideNow(s.labs()) };
}

// The fence test on whatever targets are running now. The caller writes what it found; a hole is the caller's to act on.
async function probeFence(s: Store, lab: string, port: number): Promise<{ on: LabTarget[]; tries: Try[]; ok: boolean; hole?: Try; files: Record<string, string>; at: string; network: unknown }> {
  const now = await boxes(lab), run = s.lab(lab).targets.filter((t) => now[t.name]?.state === 'running');
  const f = await fenceTest(lab, run, port), bad = f.tries.filter((t) => !t.ok), e = await engine();
  const files = {
    'fence.json': JSON.stringify({ tries: f.tries, network: f.network, engine: e.name, tools: { image: TOOLS, digest: await digestOf(TOOLS) }, targets: run, at: f.at }, null, 1),
    'fence.txt': f.tries.map((t) => `${t.ok ? 'ok ' : 'BAD'}  ${t.what}  ${t.at}  must be ${t.want}: ${t.got}`).join('\n') + '\n',
  };
  return { on: run, tries: f.tries, ok: !bad.length, hole: bad.find((t) => t.want === 'shut'), files, at: f.at, network: f.network };
}

async function test(s: Store, lab: string, port: number, line: (l: string) => void): Promise<void> {
  line('Trying every door');
  const l = s.lab(lab), pf = await probeFence(s, lab, port), bad = pf.tries.filter((t) => !t.ok);
  s.write(lab, { kind: 'fence', at: pf.at, ok: pf.ok, title: 'Fence test', meta: { by: BY } }, {
    ...pf.files,
    'recipe.json': JSON.stringify({ test: 'fence', lab: { id: l.id, name: l.name }, targets: pf.on, began: pf.at, ended: new Date().toISOString() }, null, 1),
    'results.json': JSON.stringify(pf.tries, null, 1),
  });
  // written first, then stopped: a target that can be reached, or can reach out, does not go on running
  if (pf.hole) await halt(lab);
  if (pf.hole) throw new Error(`The fence is open: ${pf.hole.what}. Targets stopped`);
  if (bad.length) throw new Error(`${bad[0]!.what} does not answer`);
}

// The fence must hold, or nothing runs and the targets stop. The test is kept as part of that run's own evidence.
// A replay calls this only after the target has been reset and is answering, so the fresh one is what gets tested.
async function fenceFirst(s: Store, lab: string, port: number, kind: 'run' | 'replay', title: string, meta: Record<string, unknown>, line: (l: string) => void): Promise<{ files: Record<string, string>; tries: Try[] }> {
  line('Testing the fence');
  const pf = await probeFence(s, lab, port);
  if (pf.hole) {
    s.write(lab, { kind, at: pf.at, ok: false, title, meta: { by: BY, ...meta, exit: -1, ms: 0 } }, { ...pf.files, 'out.txt': `The fence was open: ${pf.hole.what}. Nothing ran; the targets were stopped.\n` });
    await halt(lab);
    throw new Error(`The fence is open: ${pf.hole.what}. Targets stopped`);
  }
  return { files: pf.files, tries: pf.tries };
}
// Reset, wait until it answers, test that fence, and only then run the steps. A target that was not in the test is not run against.
export async function afterReset(o: { target: string; reset: () => Promise<void>; answers: () => Promise<boolean>; fence: () => Promise<{ files: Record<string, string>; tries: Try[] }>; steps: () => Promise<Ran> }): Promise<{ files: Record<string, string>; ran: Ran }> {
  await o.reset();
  if (!await o.answers()) throw new Error(`${o.target} does not answer`);
  const f = await o.fence();
  const door = f.tries.find((t) => t.what === o.target);
  if (!door) throw new Error(`${o.target} was not in the fence test`);
  if (!door.ok) throw new Error(`${o.target} does not answer`);
  return { files: f.files, ran: await o.steps() };
}
// Over time, not a cut: a run that was stopped at three minutes says so, and never that the output was cut.
export function runNote(r: { cut: boolean; over?: boolean }): string {
  if (r.over) return 'Over time\n';
  if (r.cut) return 'The output was cut at 1 MB.\n';
  return '';
}
// A fence longer than any run of backticks in the text, so steps or output cannot close the block early.
export function fencedBlock(body: string, lang = ''): string {
  let n = 2;
  for (const m of body.matchAll(/`+/g)) if (m[0].length > n) n = m[0].length;
  const fence = '`'.repeat(n + 1);
  return `${fence}${lang}\n${body}\n${fence}`;
}

// The lines a command printed that are findings: JSON objects with a title and steps. Same id twice: the last wins.
function scanned(out: string, targets: string[]): Finding[] {
  const by = new Map<string, Finding>();
  for (const raw of out.split('\n')) { const t = raw.trim(); if (t[0] !== '{') continue; let v: unknown; try { v = JSON.parse(t); } catch { continue; } const f = readFinding(v, targets, false); if (f) by.set(f.id, f); }
  return [...by.values()];
}

function brokenWord(n: number, kept: string): string {
  return `Run ${n} is broken: ${kept === 'It is gone' ? 'it is gone' : kept}`;
}
function buildReport(s: Store, id: string, project: string): { text: string; count: number; total: number } {
  const lab = s.lab(id), runs = s.runs(id), seal = s.seal(id), now = new Date().toISOString();
  const broken = runs.filter((r) => r.kept).sort((a, b) => a.n - b.n);
  const gap = (n: number) => broken.filter((r) => r.n <= n).map((r) => brokenWord(r.n, r.kept)).join('; ');
  // Look at the sealed output, not at the flag the replay left. A changed run, or a gap before it, is not reproduced.
  const grade = (f: Finding): string => {
    if (!f.last) return 'not replayed';
    const g = gap(f.last.n); if (g) return g;
    const run = s.run(id, f.last.n); if (run.kept) return brokenWord(run.n, run.kept);
    const out = run.texts['out.txt'] ?? '', note = run.texts['note.txt'] ?? '';
    if (f.last.over || note.startsWith('Over time')) return 'over time';
    if (run.meta?.exit !== 0) return 'last replay failed';
    if (!f.proof || !out.includes(f.proof)) return 'ran; the proof was not in what came back';
    return '';
  };
  const done = lab.findings.filter((f) => !grade(f)).sort((a, b) => SEV.indexOf(b.sev) - SEV.indexOf(a.sev));
  const rest = lab.findings.filter((f) => grade(f));
  const L: string[] = [];
  L.push(`# Lab report — ${lab.name}`, '');
  L.push(`- Project: \`${project}\``, `- Made: ${now} by ${BY}`, `- Findings reproduced: ${done.length} of ${lab.findings.length}`);
  L.push('- Scope: a practice lab on this machine. Every target runs on a closed Docker network with no way out, and nothing here reaches any system you were not given.', `- An outside door counts new connections a second, how many stay open, and bytes a second. ${COUNTED}`, `- ${HTTPS_BLIND}`, '- Nothing in this report was submitted anywhere.', '');
  for (const [i, f] of done.entries()) {
    const run = s.run(id, f.last!.n), full = (run.texts['out.txt'] ?? '').trim(), clip = full.slice(0, 8000), note = run.texts['note.txt'] ?? '';
    L.push(`## ${i + 1}. ${f.title} — ${f.sev.toUpperCase()}`, '');
    L.push(`- Target: \`${f.target}\`${f.account ? ` (as \`${f.account}\`)` : ''}`, `- Reproduced: ${f.last!.at}, ended cleanly in ${run.meta?.ms ?? '?'} ms${f.last!.differs ? ' — differs from the replay before' : ''}`, `- Proof: \`${f.proof}\``);
    if (f.note) L.push('', f.note);
    L.push('', '**Steps to reproduce** (run against a fresh target on the lab network):', '', fencedBlock(f.poc.trim(), f.lang), '');
    L.push('**What came back** (captured verbatim at replay):', '', fencedBlock(clip || '(nothing was printed)'), '');
    if (full.length > 8000) L.push('The rest is in the kept file.', '');
    if (note.includes('cut at 1 MB')) L.push('', 'The output was cut at 1 MB. What is above is only what was kept.', '');
    L.push(`Evidence kept as run ${f.last!.n}:`, '', ...run.files.map((x) => `- \`${x.name}\` — SHA-256 \`${x.sha256}\``), '');
    L.push('---', '');
  }
  L.push('## What this proves, and what it does not', '');
  if (broken.length) {
    L.push('The chain is not whole. Every run was checked against its seal. A finding whose run is broken, or that has a broken run before it, is not reported as reproduced.', '');
    for (const r of broken) L.push(`- ${brokenWord(r.n, r.kept)}.`);
    L.push('');
  } else if (runs.length && seal) L.push(`Every run is a folder sealed with the SHA-256 of each file and of the seal before it, one unbroken chain. The newest seal is \`${seal.seal}\` (run ${seal.n}).`, '', '- It shows the evidence has not changed since it was captured on this machine, and that no run in the chain was removed or altered.', '');
  else L.push('No runs are kept yet.', '');
  L.push('- It does **not** prove origin or third-party custody: anyone with this computer account could rewrite the whole chain from the start. To let this evidence stand on its own, publish or countersign the seal above somewhere outside this account at the time of the run.', '');
  if (rest.length) L.push('## Not yet reproduced', '', 'These are not part of the report above. A run that only ended well, without the proof words in what came back, is not reproduced:', '', ...rest.map((f) => `- ${f.title} — \`${f.target}\`${grade(f) === 'not replayed' ? '' : ` (${grade(f)})`}`), '');
  return { text: L.join('\n'), count: done.length, total: lab.findings.length };
}

export async function lab(b: any, at: { project: string; root: string }, port: number, gate?: { fenced?: boolean; ask?: (reason: string) => Promise<number>; practice?: string; start?: (o: Omit<Parameters<typeof startOutside>[0], 'image'>) => Promise<OutRun> }): Promise<unknown> {
  const s = openStore(ROOT, at.project), op = String(b?.op ?? '');
  if (op === 'outreplay') throw new Error('An outside run is not replayed.');
  if (op === 'list') return list(s, at.project);
  if (op === 'make') { const name = text(b.name, 40, 'A lab needs a name'); if (s.labs().some((l) => l.name === name)) throw new Error(`There is a ${name} already`); return { lab: s.make(name).id }; }
  if (op === 'tools') { begin(TOOLKEY, 'Getting the tools', '', (line) => dockerLines(['pull', TOOLS], line, PULL)); return {}; }
  const id = text(b?.lab, 8, 'Which lab?');
  if (op === 'back') { s.back(id); return {}; }
  const l = s.lab(id);
  if (op === 'run') return s.run(id, Number(b.n));
  if (op === 'file') return { text: s.file(id, Number(b.n), String(b.name)) };
  if (op === 'report') { const r = buildReport(s, id, at.project); const saved = s.report(id, r.text); return { text: r.text, count: r.count, total: r.total, path: saved.path, at: saved.at }; }
  if (op === 'finding') { const f = readFinding(b.finding, l.targets.map((x) => x.name), true)!; s.finding(id, withLast(l.findings.find((x) => x.id === f.id), f)); return { id: f.id }; }
  if (op === 'unfind') { s.unfind(id, text(b.id, 64, 'Which finding?')); return {}; }
  if (op === 'scope') {
    const sc = readScope(b.scope), was = l.scopes.find((x) => x.id === sc.id); s.scope(id, sc);
    if (was && scopeStamp(was) !== scopeStamp(sc)) { proofs.close(proofKey(id, sc.id)); await endOutside(id, sc.id, 'The scope was changed'); }
    return { id: sc.id };
  }
  if (op === 'unscope') { const sid = text(b.id, 64, 'Which scope?'); s.unscope(id, sid); proofs.close(proofKey(id, sid)); await endOutside(id, sid, 'The scope was taken away'); return {}; }
  if (op === 'close') { proofs.close(proofKey(id, text(b.scope, 64, 'Which scope?'))); return {}; }
  if (op === 'stop' && b.target === undefined) { if (outside?.lab !== id) throw new Error('Nothing is running'); await endOutside(id, null, 'Stopped'); return {}; }
  if (op === 'out') {
    const sid = text(b.scope, 64, 'Which scope?'), sc = l.scopes.find((x) => x.id === sid), key = proofKey(id, sid); if (!sc) throw new Error('No such scope');
    const cmd = text(b.cmd, 2000, 'A command is needed'), min = Number(b.min); limitMs(min);
    const m = gate?.ask ? { ask: gate.ask } : await machine(); if ('why' in m) throw new Error(m.why);
    const fenced = gate ? gate.fenced === true : (await levelAt('', at.root)) === 'fenced';
    // the scope as it is now, not the copy this began with
    const still = (): string => { let now: Scope | undefined; try { now = s.lab(id).scopes.find((x) => x.id === sid); } catch { /* the lab is gone */ } return !now ? 'The scope was taken away' : scopeStamp(now) !== scopeStamp(sc) ? 'The scope was changed' : gap(now, today()); };
    const free = () => { if (outside) throw new Error(BUSY); if (doing.has(id)) throw new Error(`Wait: ${doing.get(id)!.what}`); };
    const no = refuseStart({ fenced, scope: sc, day: today(), quiet: proofs.quiet(key), asking: !!proofs.asking(), proved: true }); if (no) { if (still()) proofs.close(key); throw new Error(no); }
    free(); await prove(key, sc, m.ask); free();   // asked before, so the owner is not prompted for nothing; and after, a prompt takes a while
    const gone = still(); if (gone) { proofs.close(key); throw new Error(gone); }
    const d: Doing = { what: 'Outside', target: sc.name, line: '' }, ended = Promise.withResolvers<void>();
    const o: Out = { lab: id, scope: sid, until: Date.now() + limitMs(min), line: '', refused: [], why: '', run: null, over: ended.promise };
    const leave = () => { doing.delete(id); outside = null; ended.resolve(); };
    doing.set(id, d); outside = o; wrongs.delete(id);
    const start = gate?.start ?? (async (x) => { if (!await imageId(TOOLS)) throw new Error('Get the tools first'); return startOutside({ ...x, practice: gate?.practice, image: await buildDoor(readFileSync(join(import.meta.dirname, '../node/lab-door.ts'), 'utf8')) }); });
    try {
      o.run = await start({ id, scope: sc, cmd, min, day: today(), port, still: () => o.why || still(), line: (t) => { d.line = o.line = t; }, door: (t) => { const r = refusals(t); if (r) o.refused = [...o.refused, ...r.split('\n')].slice(-4); } });
    } catch (e) { leave(); throw e; }
    o.until = Date.now() + limitMs(min); if (o.why) void o.run.stop(o.why);
    void o.run.done.then((got) => {
      s.write(id, { kind: 'outside', at: new Date().toISOString(), ok: got.exit === 0 && !got.why && !got.left, title: got.why ? `${sc.name}: ${got.why}` : sc.name, meta: { by: BY, cmd, exit: got.exit, ms: got.ms } }, outsideFiles(cmd, sc, got));
      if (got.left) wrongs.set(id, got.left);
    }).catch((e) => { wrongs.set(id, e instanceof Error ? e.message : 'The run did not end'); }).finally(leave);
    return {};
  }
  if (op === 'drop') { for (const sc of l.scopes) proofs.close(proofKey(id, sc.id)); await endOutside(id, null, 'The lab was removed', true); }   // waits: what the run printed is kept in the lab before that steps aside
  if (doing.has(id)) throw new Error(`Wait: ${doing.get(id)!.what}`);
  if (op === 'drop') { if (l.targets.length) await clear(id); s.drop(id); wrongs.delete(id); return {}; }
  if (op === 'practice') {
    const t = practiceTarget(b.kind, l.targets.map((x) => x.name));
    s.targets(id, [...l.targets, t]);
    return {};
  }
  if (op === 'add') { const t = readTarget(b.target, at.root, at.project, l.targets.map((x) => x.name)); if (t.image) t.copy = await imageId(t.image); s.targets(id, [...l.targets, t]); return {}; }
  if (op === 'test') { if (!await imageId(TOOLS)) throw new Error('Get the tools first'); begin(id, 'Testing', '', (line) => test(s, id, port, line)); return {}; }
  if (op === 'exec') {
    const cmd = ((c) => { if (!c || c.length > 20000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(c)) throw new Error('A command to run'); return c; })(String(b?.cmd ?? '').trim());   // a command has newlines; only the other control characters are refused
    const image = b.image ? text(b.image, 200, 'Which image?') : TOOLS;
    if (!await imageId(image)) throw new Error(image === TOOLS ? 'Get the tools first' : `No copy of ${image}; add it as a target and get it first`);
    begin(id, 'Running', '', async (line) => {
      const { files: fence } = await fenceFirst(s, id, port, 'run', short(cmd), { cmd }, line);
      const wp = l.targets.find((t) => t.practice === 'wordpress');
      const accounts = wp && (await boxes(id))[wp.name]?.state === 'running' ? await practiceAccounts(id, wp) : undefined;
      line('Running the command'); const r = await execCmd(id, image, cmd, line, undefined, accounts), now = new Date().toISOString(), note = runNote(r);
      const run = s.write(id, { kind: 'run', at: now, ok: r.exit === 0 && !r.over, title: short(cmd), meta: { by: BY, cmd, exit: r.exit, ms: r.ms } }, { ...fence, 'out.txt': r.out || '(nothing was printed)\n', 'err.txt': r.err || '', ...(note ? { 'note.txt': note } : {}) });
      for (const f of scanned(r.out, l.targets.map((x) => x.name))) s.finding(id, withLast(s.findings(id).find((x) => x.id === f.id), f));
      void run; if (r.over) throw new Error('Over time');
    });
    return {};
  }
  if (op === 'replay') {
    const f = l.findings.find((x) => x.id === text(b.finding, 64, 'Which finding?')); if (!f) throw new Error('No such finding');
    const t = l.targets.find((x) => x.name === f.target); if (!t) throw new Error(`Its target ${f.target} is gone`);
    if (!t.copy) throw new Error(t.image ? `Get ${f.target} first` : `Build ${f.target} first`);
    if (!await imageId(TOOLS)) throw new Error('Get the tools first');
    begin(id, 'Replaying', f.target, async (line) => {
      const { files: fence, ran: r } = await afterReset({
        target: f.target,
        reset: async () => { line(`Resetting ${f.target}`); await withPlugin(ROOT, at.project, t.plugin, (path) => startPractice(id, t, path, line)); },
        answers: async () => { if (await answers(id, t)) return true; const box = (await boxes(id))[t.name]; throw new Error(box?.state === 'running' ? `${f.target} does not answer on ${t.port}` : `${f.target} ended: ${await lastWords(id, t.name) || `code ${box?.code ?? '?'}`}`); },
        fence: () => fenceFirst(s, id, port, 'replay', f.title, { finding: f.id, account: f.account }, line),
        steps: async () => {
          const accounts = t.practice === 'wordpress' ? await practiceAccounts(id, t) : undefined;
          line('Running the steps'); return runScript(id, f.lang, f.poc, line, undefined, accounts);
        },
      });
      const now = new Date().toISOString(), ext = f.lang === 'node' ? 'mjs' : 'sh', out = r.out || '(nothing was printed)\n', note = runNote(r);
      const run = s.write(id, { kind: 'replay', at: now, ok: r.exit === 0 && !r.over, title: f.title, meta: { by: BY, finding: f.id, account: f.account, exit: r.exit, ms: r.ms } }, { ...fence, [`poc.${ext}`]: f.poc, 'out.txt': out, 'err.txt': r.err || '', ...(note ? { 'note.txt': note } : {}) });
      let differs = false; if (f.last) { try { differs = sha(s.run(id, f.last.n).texts['out.txt'] ?? '') !== sha(out); } catch { differs = true; } }
      s.finding(id, { ...f, last: { n: run.n, at: now, ok: r.exit === 0 && !r.over, proved: proved(r, out, f.proof), differs, ...(r.over ? { over: true } : {}) } });
      if (r.over) throw new Error('Over time');
    });
    return {};
  }
  const t = l.targets.find((x) => x.name === b.target); if (!t) throw new Error('No such target');
  if (op === 'accounts') return { accounts: await practiceAccounts(id, t) };
  if (op === 'plugin-entries') {
    if (!t.plugin) throw new Error('Add a plugin first');
    return { text: await pluginEntries(ROOT, at.project, t.plugin) };
  }
  if (op === 'plugin') {
    if (t.practice !== 'wordpress') throw new Error('Choose WordPress');
    const version = pluginVersion(b.slug, b.version);
    begin(id, 'Getting plugin', t.name, async (line) => {
      if (t.copy && (await boxes(id))[t.name]?.state === 'running') throw new Error('Stop WordPress before changing its plugin');
      line(`${version.slug} ${version.version}`);
      const plugin = await getPlugin(ROOT, at.project, version.slug, version.version);
      update(s, id, t.name, (x) => ({ ...x, plugin }));
    });
    return {};
  }
  if (op === 'cut') { if (t.copy) await down(id, t.name); s.targets(id, l.targets.filter((x) => x !== t)); return {}; }
  if (op === 'stop') { begin(id, 'Stopping', t.name, async () => { await down(id, t.name); }); return {}; }
  if (op === 'get') {
    if (t.practice) {
      begin(id, 'Getting', t.name, async (line) => {
        if (t.copy && (await boxes(id))[t.name]?.state === 'running') throw new Error('Stop the practice target before getting a new copy');
        const got = await getPractice(t, line); update(s, id, t.name, () => got);
      });
      return {};
    }
    begin(id, t.image ? 'Getting' : 'Building', t.name, async (line) => {
      const tag = `${boxOf(id, t.name)}:copy`;
      await dockerLines(t.image ? ['pull', t.image] : ['build', '-t', tag, folderOf(t, at.project)], line, PULL);
      const copy = await imageId(t.image ?? tag); if (!copy) throw new Error('No copy came');
      update(s, id, t.name, (x) => ({ ...x, copy }));
    });
    return {};
  }
  if (op === 'start' || op === 'reset') {
    if (!t.copy) throw new Error(t.image ? 'Get it first' : 'Build it first');
    if (!await imageId(TOOLS)) throw new Error('Get the tools first');
    begin(id, op === 'start' ? 'Starting' : 'Resetting', t.name, async (line) => {
      if (!await imageId(t.copy)) { update(s, id, t.name, (x) => ({ ...x, copy: '' })); throw new Error(`The copy of ${t.name} is gone from Docker`); }
      await withPlugin(ROOT, at.project, t.plugin, (path) => startPractice(id, t, path, line));
      if (await answers(id, t)) return;
      const b_ = (await boxes(id))[t.name];
      throw new Error(b_?.state === 'running' ? `${t.name} does not answer on ${t.port}` : `${t.name} ended: ${await lastWords(id, t.name) || `code ${b_?.code ?? '?'}`}`);
    });
    return {};
  }
  throw new Error('Unknown');
}
