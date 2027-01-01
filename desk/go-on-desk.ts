// The desk's side of going on fresh: what Paseo is asked, and the price beside the ring. The rules are in go-on.ts and cost.ts.
import { randomUUID } from 'node:crypto';
import { onOwnKey } from './fence.ts';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { git } from '../node/git.ts';
import { DATA } from './host-link.ts';
import { heldHelpers, helpersSnapshot, planPays, priceOf, remember, restoreHelpers, toldCost } from './cost.ts';
import type { Price } from './cost.ts';
import { real, paseoHome, projectOf } from './engine/server/fence.ts';
import { compactOwn, setCompactOwn } from './fence.ts';
import { NOT_OWN, ownSlot } from './engine/server/model-door.ts';
import { addressOf, bring, loadOf, PROBE, PROBE_NAME } from './engine/server/spread.ts';
import { bareTitle, goOn, labelsOf, OWN } from './go-on.ts';
import type { Book, Chat, Spot, To } from './go-on.ts';
import { pack, workOf } from './move-work.ts';
import type { Item } from './move-work.ts';
import { holds, rightsNow } from './never-stop.ts';
import { inAuto } from './limits.ts';
import { agentOf, agentsOf, archive, ask, changesAt, chatOf, chatSoFar, dropTree, homeOf, hosts, live, programs, projectHit, projectsOf, queueOf, shellSays, withdraw } from './paseo-link.ts';
import { turnsOf } from './turns.ts';

const FILE = 'go-on.json';
const readBook = (): Promise<Book> => readFile(join(DATA, FILE), 'utf8').then(JSON.parse, () => ({}));
// One writer at a time for a file: two at once would take each other's new file away, or mix their words in it.
const writing = new Map<string, Promise<void>>();
export function keepFile(file: string, text: string): Promise<void> {
  const next = (writing.get(file) ?? Promise.resolve()).catch(() => {}).then(async () => {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file + '.new', text, { mode: 0o600 });
    await rename(file + '.new', file);
  });
  writing.set(file, next);
  return next;
}
const NO_FILES = !!process.env.DESK_TEST && !process.env.DESK_FILES;
const writeBook = async (book: Book) => { if (!NO_FILES) await keepFile(join(DATA, FILE), JSON.stringify(book)); };

const filesOf = async (cwd: string, host: string): Promise<string[]> => {
  if (host) return (await changesAt(cwd, host).catch(() => [])).map((f) => f.path);
  const r = await git(cwd, ['status', '--porcelain', '-z'], { ok: [0] }).catch(() => null);
  if (!r) return [];
  const parts = r.out.toString('utf8').split('\0').filter(Boolean), out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const s = parts[i]!;
    if (s.length < 4) continue;
    out.push(s.slice(3));
    if (s[0] === 'R' || s[0] === 'C') out.push(parts[++i] ?? '');
  }
  return out.filter(Boolean);
};

const bakerId = async (): Promise<string> => { try { return String(JSON.parse(await readFile(join(DATA, 'baker.json'), 'utf8')).id ?? ''); } catch { return ''; } };

const asChat = async (id: string): Promise<Chat | null> => {
  const a = await agentOf(id);
  if (!a || a.archivedAt) return null;
  const features: Record<string, unknown> = {};
  for (const f of a.features ?? []) if (f?.id) features[String(f.id)] = f.value;
  const cwd = String(a.cwd ?? ''), host = homeOf(id);
  const hit = projectHit(cwd, await projectsOf(host), String(a.projectId ?? ''), String(a.projectName ?? ''));
  return {
    id, title: String(a.title || 'New agent'), project: hit?.name || basename(cwd) || 'elsewhere', cwd, host,
    runtime: String(a.provider ?? ''), model: String(a.model ?? ''), effort: String(a.effectiveThinkingOptionId ?? a.thinkingOptionId ?? ''), mode: String(a.currentModeId ?? ''),
    read: rightsNow(a) === 0, workspace: typeof a.workspaceId === 'string' ? a.workspaceId : '', features,
    working: a.status === 'running' || a.status === 'initializing', asks: !!(a.pendingPermissions ?? []).length,
    failed: a.status === 'error', planOut: await holds(a).catch(() => false), baker: id === await bakerId() || (!host && !!baker?.inside(cwd)),
    lead: String(a.labels?.['paseo.parent-agent-id'] ?? ''), leadServer: String(a.labels?.['paseo.parent-server-id'] ?? ''),
    run: String(a.labels?.['bakery.run'] ?? ''),
    helper: String(a.labels?.['bakery.helper'] ?? a.metadata?.['bakery.helper'] ?? ''),
    closed: String(a.labels?.['bakery.closed'] ?? a.metadata?.['bakery.closed'] ?? ''), auto: inAuto(a),
  };
};

// The owner's rules of the old chat, for the new one (compact-desk.ts); server.ts hands it in.
let carried: (from: string, to: string) => Promise<string> = async () => '';
export const carryRules = (f: typeof carried): void => { carried = f; };

// The Baker goes with its folder, not with a work tree; server.ts hands in how (baker-desk.ts).
let baker: { inside(cwd: string): boolean; arrive(host: string, from: string): Promise<string>; arrived(id: string, host: string, from: string): Promise<void> } | null = null;
export const bakerGoes = (b: NonNullable<typeof baker>): void => { baker = b; };

// ---- Go on at <machine>. Only the owner's page asks for it (server.ts), only from a chat of this Mac, only to a machine bring.json has an address for, and only for a project the owner turned it on for.
const ON = 'go-on-at.json';
const allowed = async (): Promise<string[]> => { try { const v = JSON.parse(await readFile(join(DATA, ON), 'utf8')); return Array.isArray(v.on) ? v.on : []; } catch { return []; } };
export async function letGo(cwd: string, on: boolean): Promise<void> {
  const { main } = await workOf(cwd), at = real(main), rest = (await allowed()).filter((p) => p !== at);
  await keepFile(join(DATA, ON), JSON.stringify({ on: on ? [...rest, at] : rest }));
}
export const mayTake = (h: { id: string; label: string }): boolean => !!addressOf(paseoHome(), h, '/');
const raw = async (host: string): Promise<{ id: string; path: string; key: string }[]> => ((await ask({ type: 'project.list.request' }, 15000, host)).projects ?? []).map((p: any) => ({ id: String(p.projectId), path: String(p.projectRootPath), key: String(p.projectKey ?? '') }));
// The fence there is tried, not only asked for (index.server.ts there does it for a terminal of this name): Paseo runs the setup commands of a new work tree at once.
const fenceIn = async (host: string, cwd: string): Promise<string> => (await shellSays(host, cwd, PROBE_NAME, ['-c', PROBE + '; sleep 20'], (l) => loadOf(l.join('\n'))))?.fence ?? '';
async function bakerReady(a: Chat, to: To): Promise<void> {
  if (to.host && !(await hosts()).list.find((x) => x.id === to.host)?.online) throw new Error(`${to.label} is away`);
  if (!(await programs(to.host)).some((p) => p.runtime === a.runtime)) throw new Error(`${a.runtime} does not work on ${to.label}. Look at its sign-in there`);
}
async function target(a: Chat, to: To): Promise<{ to: string; root: string; projectId: string; label: string }> {
  if (a.host) throw new Error('only a chat of this machine can go');
  const h = (await hosts()).list.find((x) => x.id === to.host); if (!h || !mayTake(h)) throw new Error('no address of that machine is set');
  if (!h.online) throw new Error(`${h.label} is away`);
  const { main } = await workOf(a.cwd), at = real(main); if (!(await allowed()).includes(at)) throw new Error('it is off for this project');
  const own = (await raw('')).find((p) => real(p.path) === at)?.key ?? '', all = await raw(h.id), there = (own.startsWith('remote:') ? all.find((p) => p.key === own) : undefined) ?? all.find((p) => basename(p.path) === basename(at));
  if (!there) throw new Error(`the project is not on ${h.label}`);
  if (!(await programs(h.id)).some((p) => p.runtime === a.runtime)) throw new Error(`${a.runtime} does not work on ${h.label}. Look at its sign-in there`);
  if (!['fenced', 'works'].includes(await fenceIn(h.id, there.path))) throw new Error(`the fence on ${h.label} does not answer`);
  return { to: addressOf(paseoHome(), h, there.path), root: there.path, projectId: there.id, label: h.label };
}
async function place(a: Chat, to: To): Promise<Spot> {
  if (a.baker) return { cwd: await baker!.arrive(to.host, a.id), tree: '', root: '', workspace: '', commit: '', unfinished: false, branch: '', stayed: [], baker: true };
  const t = await target(a, to), p = await pack(a.cwd, to.take, DATA);
  try { const no = await bring(p.dir, t.to, p.commit); if (no) throw new Error(no); } finally { await rm(p.dir, { recursive: true, force: true }); }
  const w = (await ask({ type: 'workspace.create.request', background: false, source: { kind: 'worktree', cwd: t.root, projectId: t.projectId, action: 'branch-off', refName: p.commit, worktreeSlug: `go-on-${randomUUID().slice(0, 8)}` } }, 120000, to.host)).workspace;
  const tree = String(w?.workspaceDirectory ?? ''); if (!tree) throw new Error(`no work tree came on ${t.label}`);
  const spot: Spot = { cwd: join(tree, p.work.prefix).replace(/\/$/, ''), tree, root: t.root, workspace: String(w.id), commit: p.commit, unfinished: p.unfinished, branch: p.work.branch, stayed: p.stayed };
  if (await fenceIn(to.host, tree).catch(() => '') !== 'fenced') { await dropTree(tree, t.root, true, to.host).catch(() => { /* an empty work tree stays there */ }); throw new Error(`the new space on ${t.label} has no fence`); }
  return spot;
}
// What the page shows before the press.
export async function goLook(id: string): Promise<{ on: boolean; project: string; changed: Item[]; loose: Item[] }> {
  const a = await asChat(id); if (!a) throw new Error('That chat is gone');
  const { main, changed, loose } = await workOf(a.cwd);
  return { on: (await allowed()).includes(real(main)), project: basename(main), changed, loose };
}

let runner: Promise<ReturnType<typeof goOn>> | null = null;
const on = () => runner ??= readBook().then(async (book) => {
  if (!NO_FILES) for (const f of await readdir(DATA).catch(() => [])) if (/^move-[0-9a-f-]{36}$/.test(f)) await rm(join(DATA, f), { recursive: true, force: true });   // a desk that stopped in the middle of a move
  for (const r of Object.values(book)) if (r.to) live(r.newId, r.to.host);   // else it is looked for on this machine after a restart, and taken for gone
  return goOn({
  now: () => Date.now(), nid: () => randomUUID(),
  stays: (cwd) => { try { return ownSlot(paseoHome(), projectOf(cwd)) ? NOT_OWN.machine : ''; } catch (e) { return (e as Error).message; } },
  chat: asChat,
  items: async (id) => ((await chatOf(id, 400)).entries ?? []).map((e) => e.item),
  queue: async (id) => (await queueOf(id)).list,
  helpers: async (id) => (await agentsOf(homeOf(id))).filter((a) => a.labels?.['paseo.parent-agent-id'] === id && !a.archivedAt).map((a) => ({
    id: String(a.id), title: String(a.title || 'Helper'), state: a.status === 'running' ? 'working' : (a.pendingPermissions ?? []).length ? 'needs you' : a.status === 'error' ? 'failed' : 'idle',
    helper: String(a.labels?.['bakery.helper'] ?? a.metadata?.['bakery.helper'] ?? ''), closed: String(a.labels?.['bakery.closed'] ?? a.metadata?.['bakery.closed'] ?? ''),
  })),
  files: filesOf,
  commits: async (id) => (await turnsOf(id)).flatMap((t) => t.commits).filter((c, i, all) => all.findIndex((x) => x.sha === c.sha) === i).map((c) => ({ short: c.short, subject: c.subject })),
  send: (id, text, host) => ask({ type: 'send_agent_message_request', agentId: id, text, messageId: randomUUID(), activeTurnBehavior: 'queue' }, 60000, host).then(() => undefined),
  soFar: (id) => chatSoFar(id, ''),
  async begin(a, newId, key, text, file) {
    const title = bareTitle(a.title);
    const messageId = `${key}:handover`;
    // the chat's own number for compacting goes along, told before the new program starts. a.host: where the new one runs
    const { level } = await compactOwn(homeOf(a.id), a.id);
    if (level) await setCompactOwn(a.host, newId, level).catch((e) => console.error('compact:', e.message));
    await ask({
      type: 'agent.create.request', idempotencyKey: key, agentId: newId, clientMessageId: key, ...(a.workspace ? { workspaceId: a.workspace } : {}),
      ...(!file ? { initialPrompt: text } : {}),
      labels: { 'bakery.fresh': a.id, ...labelsOf(a), ...(a.read ? { 'bakery.read': '1' } : {}) },
      config: { provider: a.runtime, cwd: a.cwd, title, ...(a.model ? { model: a.model } : {}), ...(a.mode ? { modeId: a.mode } : {}), ...(a.effort ? { thinkingOptionId: a.effort } : {}), ...(a.features && Object.keys(a.features).length ? { featureValues: a.features } : {}) },
    }, 60000, a.host);
    live(newId, a.host);
    if (!file) return;
    const got = await chatOf(newId, 80);
    const arrived = (got.entries ?? []).some((e) => { const it = e.item ?? {}; const said = String(it.text ?? ''); return said.includes(OWN) || it.messageId === messageId || it.clientMessageId === messageId; });
    if (arrived) return;
    await ask({ type: 'send_agent_message_request', agentId: newId, text, attachments: [file], messageId }, 60000, a.host);
  },
  rename: (id, name, host) => ask({ type: 'update_agent_request', agentId: id, name }, 20000, host).then(() => undefined),
  lead: (id, to, host, labels) => ask({ type: 'update_agent_request', agentId: id, labels: { 'paseo.parent-agent-id': to, ...labels } }, 20000, host).then(() => undefined),
  enqueue: (id, text, host, messageId) => ask({ type: 'send_agent_message_request', agentId: id, text, messageId, activeTurnBehavior: 'queue' }, 60000, host).then(() => undefined),
  drop: (id, msg, host) => withdraw(id, msg).catch(() => ask({ type: 'agent.queue.withdraw.request', agentId: id, messageId: msg }, 20000, host)),
  exists: async (id) => { const a = await agentOf(id); return !!a && !a.archivedAt; },
  save: writeBook,
  rules: (from, to) => carried(from, to),
  moved: async (a, newId, host) => { if (a.baker) await baker!.arrived(newId, host, a.id); },
  ready: (a, to) => (a.baker ? bakerReady(a, to) : target(a, to)).then(() => '', (e: Error) => e.message),
  place,
  async leave(id, spot, host) {
    live(id, host);
    const was = await agentOf(id); if (was && !was.archivedAt) await archive(id);
    if (spot?.tree) await dropTree(spot.tree, spot.root, false, host);   // one with changes in it stays
  },
}, book); });

export const goPress = async (id: string, to?: To) => (await on()).press(id, to);
export const goOnce = async () => { await (await on()).once(); };
export const goView = async (id: string) => (await on()).view(id);

const planCache = new Map<string, { at: number; v: Promise<Map<string, string>> }>();
const plansOf = (host: string): Promise<Map<string, string>> => {
  const had = planCache.get(host);
  if (had && Date.now() - had.at < 300000) return had.v;
  const v = ask({ type: 'provider.usage.list.request' }, 8000, host).then((p) => {
    const m = new Map<string, string>();
    for (const x of p.providers ?? []) if (typeof x?.planLabel === 'string' && x.planLabel) m.set(String(x.providerId), x.planLabel);
    return m;
  }).catch(() => new Map<string, string>());
  planCache.set(host, { at: Date.now(), v });
  return v;
};
// a chat on the owner's own key is never on the plan, whatever the program's plan is (id: the chat, when one is asked of)
export const paidByPlan = async (host: string, program: string, id = ''): Promise<boolean> => !(id && onOwnKey(host, id)) && planPays((await plansOf(host)).get(program));

// The line beside the ring, and its tip. Helpers are chats by lead, each once. A program's own sub-agents are not in this list.
const MEM = join(DATA, 'helper-cost.json');
let memory: Promise<void> | null = null, kept = '';
const helperMem = () => memory ??= readFile(MEM, 'utf8').then((t) => restoreHelpers(JSON.parse(t))).catch(() => { /* none yet */ });
const keepMem = () => {
  const now = JSON.stringify(helpersSnapshot()); if (NO_FILES || now === kept) return;
  kept = now; void keepFile(MEM, now).catch(() => { kept = ''; });   // a price is told also when its memory could not be written
};
export async function priced(id: string, runtime: string, host: string, agents: { id?: unknown; archivedAt?: unknown; labels?: Record<string, string>; lastUsage?: { totalCostUsd?: unknown } }[]): Promise<Price | null> {
  const mine = agents.find((a) => a.id === id), cost = remember(id, mine?.lastUsage?.totalCostUsd), told = toldCost(id, mine?.lastUsage?.totalCostUsd);
  await helperMem();
  const moved = agents.filter((a) => a.labels?.['paseo.parent-agent-id'] && a.labels['paseo.parent-agent-id'] !== id).map((a) => String(a.id));
  const helpers = heldHelpers(id, agents.filter((a) => a.labels?.['paseo.parent-agent-id'] === id).map((a) => ({ id: String(a.id), cost: remember(String(a.id), a.lastUsage?.totalCostUsd), told: toldCost(String(a.id), a.lastUsage?.totalCostUsd) })), moved);
  keepMem();
  const plan = await paidByPlan(host, runtime, id);
  const p = priceOf({ cost, told }, helpers, plan);
  return p.line || p.tip ? p : null;
}
