// The Baker's side of the tools: its chats stand in a folder of their own and work for every project. The desk's gate (app/baker-tools.mjs) has let a call pass; it comes here by one rpc, with the project it is about,
// and runs as the tools of every chat do (tools.ts), as if the Baker's chat stood in that project. A chat outside the Baker's folder never gets here, and no field of a tool's own arguments can make it look so.
// Each of its chats has a key for the desk's tools: its id and a signature by a secret of the desk's (a file only the owner can read). The plugin gives it at a start, so no key is written into a chat's settings.
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deskOf, readBook, real } from './fence.ts';
import { isOutside } from './room.ts';
import { HELPER, SMALL } from './helpers.ts';
import { launch } from './launch.ts';
import { SAY_DONE, KEEP, TREE } from './done.ts';
import { addAway, dropPlace, ELSEWHERE, hostClient, leadHost, type Place } from './spread.ts';
import { askOwner, dropAsk } from './cards.ts';
import { clean, modeOfHelper, runTool, spacesOf, type Lead, type ToolAgent, type ToolsPaseo } from './tools.ts';

export const folderOf = (data: string) => join(data, 'Baker');
export const inBaker = (home: string, cwd: string): boolean => { try { return real(cwd) === real(folderOf(deskOf(readBook(home)).data)); } catch { return false; } };

// ---- the place where the Baker lives
// One machine is its home. There it has its folder, and the desk's data beside it says so (baker-home.json: '' is this machine, else the id of the one it is on; null: it went from here) and names the first of its chats (baker.json).
// files: put down only where there is none of that name, so what the owner wrote stays. main: the first chat, taken only while `was` is still the one that is named; who comes second gets the one there is.
// A move: take gives the .md files of the folder; over puts them down in the place of those of an earlier stay, which are kept as <name>.before.
export interface Placed { folder: string; main: string; home: string | null; files?: Record<string, string> }
const NAMES = /^[A-Za-z0-9][\w -]{0,80}\.md$/;
function mdOf(folder: string): Record<string, string> {
  const files: Record<string, string> = {}; let size = 0;
  for (const f of existsSync(folder) ? readdirSync(folder) : []) { const at = join(folder, f), s = NAMES.test(f) ? statSync(at, { throwIfNoEntry: false }) : undefined; if (!s?.isFile() || s.size > 500_000 || (size += s.size) > 2_000_000) continue; files[f] = readFileSync(at, 'utf8'); }
  return files;
}
export function placeBaker(data: string, o: { files?: Record<string, string>; main?: string; was?: string; home?: boolean; take?: boolean; over?: boolean }): Placed {
  const folder = folderOf(data), get = (f: string): any => { try { return JSON.parse(readFileSync(join(data, f), 'utf8')) ?? {}; } catch { return {}; } };
  const put = (f: string, v: object) => { const at = join(data, f); writeFileSync(at + '.new', JSON.stringify(v), { mode: 0o600 }); renameSync(at + '.new', at); };
  if (o.files || o.main || o.home !== undefined) mkdirSync(folder, { recursive: true, mode: 0o700 });
  for (const [name, text] of Object.entries(o.files ?? {})) {
    const at = join(folder, name); if (!NAMES.test(name) || text.length > 500_000) continue;
    if (existsSync(at)) { if (!o.over || readFileSync(at, 'utf8') === text) continue; renameSync(at, `${at}.before`); }
    writeFileSync(at, text, { flag: 'wx', mode: 0o600 });
  }
  const had = get('baker.json'); if (o.main && String(had.id ?? '') === (o.was ?? '')) put('baker.json', { ...had, id: o.main });
  if (o.home !== undefined) put('baker-home.json', { home: o.home ? '' : null });
  const home = get('baker-home.json').home; return { folder, main: String(get('baker.json').id ?? ''), home: typeof home === 'string' ? home : null, ...(o.take ? { files: mdOf(folder) } : {}) };
}

// ---- the key of a chat
const FILE = 'baker-key.json';
// made: also when there is none yet. Two that make it at once keep the first.
function secretOf(data: string, made: boolean): string {
  const read = () => { try { const s = JSON.parse(readFileSync(join(data, FILE), 'utf8')).secret; return typeof s === 'string' && /^[0-9a-f]{64}$/.test(s) ? s : ''; } catch { return ''; } }, had = read();
  if (had || !made) return had;
  mkdirSync(data, { recursive: true, mode: 0o700 }); const tmp = join(data, `${FILE}.${randomBytes(6).toString('hex')}`);
  writeFileSync(tmp, JSON.stringify({ secret: randomBytes(32).toString('hex') }), { mode: 0o600, flag: 'wx' });
  try { linkSync(tmp, join(data, FILE)); } catch { /* another was first, or one that does not open is there */ } finally { rmSync(tmp, { force: true }); }
  return read();
}
const sign = (secret: string, chat: string) => createHmac('sha256', secret).update('baker\0' + chat).digest('hex');
export function keyFor(data: string, chat: string): string { const s = secretOf(data, true); if (!s) throw new Error('No key for the Baker'); return `${chat}.${sign(s, chat)}`; }
// The chat a key was made for, or ''. Whether that chat is still the Baker's is asked elsewhere, at each call.
export function chatOfKey(data: string, key: string): string {
  const m = /^([A-Za-z0-9_-]{1,200})\.([0-9a-f]{64})$/.exec(key), s = m && secretOf(data, false); if (!m || !s) return '';
  return timingSafeEqual(Buffer.from(m[2]!, 'hex'), Buffer.from(sign(s, m[1]!), 'hex')) ? m[1]! : '';
}

// What the desk here says with each call it puts on the line to the owner's desk (hands.ts). Every open chat and command of this machine can reach this engine, so the call shows that it comes from the desk, for a chat of the Baker's.
// It is not the chat's own key: with that one it could go round the desk's gate.
export const lineKey = (data: string, chat: string): string => sign(secretOf(data, true), 'line\0' + chat);
export async function mayAsk(home: string, paseo: ToolsPaseo | undefined, chat: string, key: string): Promise<boolean> {
  const s = secretOf(deskOf(readBook(home)).data, false), want = Buffer.from(s ? sign(s, 'line\0' + chat) : ''), got = Buffer.from(key); if (!s || !paseo || got.length !== want.length || !timingSafeEqual(got, want)) return false;
  const h = paseo.agents.ref(chat); await h.refresh().catch(() => null); const a = h.current(); return !!a && !a.archivedAt && inBaker(home, a.cwd);
}

// A desk refuses the key when it is older than this plugin, is not up, or is not yet told that the Baker lives here; and a program that was refused once has no tools until it is opened again. So each key is tried
// the moment it is given, as the program does. One that was refused is tried once with each desk that says it is the Baker's home (hands-list, with a name of its own at every start), and when that desk takes it,
// the chat's program is opened again, while it rests.
const refused = new Map<string, string>();   // chat -> the last of those desks that said no
async function lets(home: string, chat: string): Promise<boolean> {
  const { port, data } = deskOf(readBook(home));
  try { return (await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST', headers: { Authorization: 'Bearer ' + keyFor(data, chat), 'Content-Type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"ping"}', signal: AbortSignal.timeout(10_000) })).status === 200; } catch { return false; }
}
export function gaveKey(home: string, chat: string): void { refused.delete(chat); void lets(home, chat).then((ok) => { if (!ok) refused.set(chat, ''); }); }
export async function deskIs(home: string, paseo: ToolsPaseo | undefined, desk: string): Promise<void> {
  if (!paseo) return;
  for (const [chat, at] of refused) {
    if (at === desk) continue; if (!await lets(home, chat)) { refused.set(chat, desk); continue; }
    const h = paseo.agents.ref(chat); await h.refresh().catch(() => null); const a = h.current(); if (a?.status === 'running' || a?.status === 'initializing') continue;
    refused.delete(chat); if (!a || a.archivedAt) continue; await h.reload?.().catch((e: Error) => console.error('baker:', e.message));
  }
}

// A program's question before it calls a tool of the desk's: the desk's own gate asks, so the program does not.
// The name of its tool server. Not `bakery`: a Baker from before has one of that name saved in the engine, and beside it the engine opens no chat that a plugin gives another.
export const HANDS = 'baker';
export const isOwn = (r: any): boolean => r?.kind === 'tool' && (r.mcp ? r.mcp.server === HANDS : /^mcp__baker__bakery_[a-z0-9_]+$/.test(String(r.name ?? '')));

// The space of a project's folder on this machine. A helper must be started in it by name: without one Paseo puts it into the Baker's own space and its folder, and there it would have the Baker's tools.
async function spaceAt(paseo: ToolsPaseo, root: string): Promise<string> {
  const at = real(root), had = (await spacesOf(paseo)).find((s) => { const d = s.directory ?? s.cwd; return !!s.id && !!d && real(d) === at; });
  const id = had?.id || String((await paseo.workspaces.create({ source: { kind: 'directory', path: root }, background: false }))?.id ?? ''); if (!id) throw new Error('The project did not open');
  return id;
}

// ---- a call
// root, title: the project, as the desk knows it: its folder on this machine, or on the machine `far`, whose space is fenced or not. '' is no project: the Baker's own folder.
export interface BakerCall { chat: string; by: string; provider: string; name: string; args: Record<string, unknown>; root: string; title: string; far?: { host: string; fenced: boolean }; from?: string }   // from: the machine the Baker's chat is on, when it is not this one (addLead)

export async function bakerTool(home: string, paseo: ToolsPaseo, q: BakerCall, here: ToolAgent | null, lead: Lead, signal?: AbortSignal): Promise<{ text: string; isError?: boolean }> {
  if (here && !inBaker(home, here.cwd)) return { text: 'Only the Baker has these', isError: true };
  if (q.name === 'drop-ask') { dropAsk(q.chat); return { text: '' }; }
  const own: ToolAgent = here ?? { id: q.chat, cwd: '/', title: q.by, provider: q.provider, parentAgentId: null };
  try {
    if (q.name === 'gate-ask') return { text: await askOwner(q.chat, String(q.args.title ?? 'The Baker'), String(q.args.question ?? ''), ['Yes', 'No'], false, 25_000, signal, true) };
    if (q.name === 'bakery_start' && q.far) return { text: await startThere(home, paseo, own, q, lead) };
    let cwd = q.root || own.cwd;
    // what names a chat goes by the project that chat is in
    if (q.name === 'bakery_tell' || q.name === 'bakery_close' || (q.name === 'bakery_look' && q.args.id)) { const h = paseo.agents.ref(String(q.args.id ?? '')); await h.refresh().catch(() => null); cwd = h.current()?.cwd ?? cwd; }
    if (cwd === '/') throw new Error('Which project?');
    return await runTool(q.name, q.args, home, paseo, { ...own, cwd, parentAgentId: null, workspaceId: q.name === 'bakery_start' && q.root ? await spaceAt(paseo, q.root) : q.root ? null : own.workspaceId, baker: { project: q.title } }, lead, signal);
  } catch (e) { return { text: e instanceof Error ? e.message : String(e), isError: true }; }
}

// A helper in a project that is only on another machine. This engine starts it there and keeps it in its book, so its report comes back as any helper's.
async function startThere(home: string, paseo: ToolsPaseo, me: ToolAgent, q: BakerCall, lead: Lead): Promise<string> {
  const text = String(q.args.text ?? '').trim(), title = typeof q.args.title === 'string' ? q.args.title : undefined, small = q.args.small === true, tree = q.args.tree === true; if (!text) throw new Error('A first message');
  const raw = String(q.args.program ?? '').trim() || me.provider, mine = raw.split('/')[0] === me.provider.split('/')[0], model = lead.model || me.model, program = !raw.includes('/') && mine && model ? `${raw}/${model}` : raw;
  if (isOutside(home, program)) throw new Error('An outside model runs only a small job on this machine');
  const { self, host, api } = await hostClient(paseo, q.far!.host), key = 'bakery-start-' + randomUUID();
  const space = tree ? await api.workspaces.create({ source: { kind: 'worktree', cwd: q.root, action: 'branch-off' }, background: false }) : null, cwd = space ? String(space.directory ?? space.cwd ?? '') : q.root; if (!cwd) throw new Error('The work tree did not start');
  const kid = await (async () => {
    const { config, mark } = await modeOfHelper(home, api, program, cwd, me, lead, q.far!.fenced);
    return launch(api, key, {
      config: { provider: program, cwd, ...config, ...(title ? { title } : {}) }, cwd, parent: { agentId: me.id, serverId: leadHost(me.id) || self }, title, ...(space ? { workspaceId: space.id } : {}),
      metadata: { [HELPER]: me.id, ...(space ? { [TREE]: { id: space.id, path: cwd } } : {}), ...(q.args.keep === true ? { [KEEP]: true } : {}), ...mark, ...(small ? { [SMALL]: { fallback: '', note: '' } } : {}) },
      prompt: text + (small ? '\n\nSmall job: look, find or test only. Do not edit files. Report in 150 words at most.' : '') + SAY_DONE + ELSEWHERE,
    });
  })().catch(async (e: Error) => { if (space && !/^It may have started/.test(e.message)) await dropPlace(api, space.id); throw e; });
  if (!kid.agent) { kid.settle(false); if (space) await dropPlace(api, space.id); throw new Error(clean(kid.error ?? 'It did not start')); }
  const place: Place = { host, self, api, cwd, workspaceId: space?.id ?? '', commit: '', loose: [] };
  addAway(kid.agent.id, place, me, title, program); kid.settle(true);
  return `${kid.agent.id}\nIt runs on ${host.label}, in ${cwd}.`;
}
