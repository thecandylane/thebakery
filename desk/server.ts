// The desk with live data: node desk/server.ts. The dev server of serve.ts plus /live/*, on loopback only.
//   GET  /live/state  the machines Paseo knows, the projects, agents and waiting permissions of each, and this Mac's load
//   GET  /live/jobs   the owner's job search (jobs.ts): their records, and job-radar's queue at MIN and up (a folder of job files: "jobs" in DATA/desk.json, or DESK_JOBS); ?v is answered 204 while nothing changed; ?id one with its history. ?projects those of this machine, and which may use it. POST /live/job {op: add | set | answer | drop | back | use | paper | unpaper | allow, ...}
//   GET  /live/tickets the owner's tickets, when DATA/desk.json names their Jira tool (tickets.ts); POST /live/ticket {key, project?}: a new agent with that ticket as its first message. A project named here is the one for the next tickets too
//   GET  /live/calendar ?from&to: the owner's events in that time, from the calendars they gave (calendar.ts); POST /live/calendar {which: work | personal, link}: its secret address, kept in DATA/calendar.json and never sent back; no link takes it out
//   GET  /live/apps  the apps and their rights; POST /live/apps {op: look | install | cancel | on | grant | address | remove | back}; POST /live/app/<id>/<call>  one call of an app (apps.ts)
//   GET  /live/notes, POST /live/notes {op, …}: the notes of the Notepad (notes.ts)
//   GET  /live/docs, POST /live/docs {op, …}: the documents of the Docs window (docs.ts)
//   GET  /live/pic   ?key: a picture of a chat; ?id&path: one in that agent's folder or a temporary folder, or Paseo's copy of one it saw (attachments.ts)
//   GET  /live/media ?id&path: a sound, video, picture or pdf by the same rule of folders, or ?space&path: one in that space; whole or by ranges (media.ts). page=n: that page of a pdf as a picture, with X-Pages; save: as a download. ?id&out: what the chat handed over, or a page of its messages
//   GET  /live/pictures ?id&seen: the pictures a chat gave the owner, newest answer first (pics-open.ts): their addresses, which are /live/pic, /live/show and /live/media. seen: they are on the owner's screen, so the mark goes
//   GET  /live/outputs ?id: those of a chat, newest first (outputs.ts); POST /live/reveal { id, out } or { id, pic }: that file in Finder. pic: the address of a picture of that chat; with say: only where its file lies, on another machine too (pic-path.ts). Only the desk's own page asks this, no phone
//   GET  /live/holds ?v&chat (the chosen one, with its last lines): what each chat holds (tests, servers, browsers, its branch) and what those at work do, for the Agents window (holds.ts); 204 when v is still the latest; POST /live/holdend {id, key}: one of them ends
//   GET  /live/turn  ?id&k&path&sha: one file's diff of what a turn of that agent changed beside its edit tools, or of one of its commits (turns.ts)
//   GET  /live/models ?runtime: the models the owner added; POST /live/models {runtime, list} or {runtime, first: id}
//   POST /live/baker  the Baker's agent: the one there is, or a new one in its own folder; POST /live/paseo opens the Paseo app
//   GET  /live/desk  the desk page's line, as an event stream: the calls and cards of the Baker's tools; POST /live/desk {t: catalog | result | answer, v}
//   GET  /live/mac   this Mac's numbers and what runs of the Bakery; POST /live/mac {do: awake | fan | unlock | screen | sleep | monitor | quit | engine | restart | deploy | rollback} (mac.ts, awake.ts, fans.ts, control.ts)
//   GET  /live/power {battery, low}: on battery, and the Mac's own low power mode (pmset); the desk's Low power Auto follows them (client/still.ts)
//   POST /mcp        the Baker's tools (app/baker-tools.mjs), for its agent alone
//   GET  /live/chat   ?id&sub&v: what one subagent of that agent says and does
//   GET  /live/chat   ?id&v: the end of that agent's chat and what waits on it; 204 when v is still the latest
//   GET  /live/chat   ?id&epoch&before: the page of that chat that ends before a row the reader has
//   GET  /live/toolkit ?machine, ?project, ?fresh: the connectors, plugins and skills its agent programs have (toolkit.ts): names and how each is, never an address or a key
//   GET  /live/kinds  ?machine: the agent programs that can work there, their modes, models and efforts
//   GET  /live/never  the order the desk goes on with when a plan is used up (never-stop.ts); POST /live/never {order | back} saves it
//   GET  /live/term   the output of the terminals, this Mac's and those of other machines' spaces (far-term.ts), as an event stream
//   POST /live/send {id, text, when: queue | steer | interrupt}, /live/now {id, msg, when}, /live/queued {id, msg} and /live/unqueue {id, msg}: a message that waits, /live/stop {id} /live/archive {id} /live/set {id, mode | model | effort | feature + value | compactAt: tokens}, GET /live/compactat ?id: where it may compact
//   POST /live/rename {id, name}, /live/rewind {id, msg, mode: conversation | files | both}, /live/fork {id, msg}, /live/gofresh {id}: the chat writes a handover and a new one goes on with it, /live/stopwork {id, item} /live/clearsubs {id}, /live/reveal {id: space}: its folder in the Finder
//   POST /live/moveto {id, op: look | allow, on | go, to: a machine, take: new files that go along}: the chat goes on at another machine (go-on.ts, move-work.ts); the owner's page only
//   POST /live/typed {id, text}: the owner typed this into that chat on the phone, at another machine's door: their rules are picked from it too
//   POST /live/compact {id}: one /compact, after the turn when one runs; POST /live/rules {id, drop: n | add: words}, GET /live/rules ?id: the owner's rules of that chat (compact-desk.ts)
//   POST /live/switch {id, runtime, model, mode, effort, text}: the agent goes on in another program, with this message
//   POST /live/addproject {path?} and /live/sidebar {id, path, machine, make}: change the desk list only
//   POST /live/start  {project, space, runtime, model?, mode?, effort?, text?}: a new agent, idle when there is no message
//   POST /live/answer {id, ask, decision, said?}: only for a request that still waits (paseo-link.ts)
//   POST /live/term {op, id, ...}, /live/git {op, id, args}: v2's node host (host-link.ts); /live/term with a space of another machine: a shell there (far-term.ts)
//   GET  /live/commands ?id, /live/archived ?project, /live/profiles, /live/can: what a chat bar and the + menu offer
//   POST /live/services {op: list | start | stop | restart | log | add | remove | db | address, id: space, kind, item, ...}: what runs in a space (services.ts, containers.ts)
//   POST /live/lab {id: space, op, ...}: the labs of its project (lab.ts)
//   POST /live/run {op: start, project, space, text, build, review: a program | answer, id, need, do, words?, sign? | drop, id | install}, and what starts them {op: trigger, id?, on: clock | ticket | agent, project, space, text?, days?, time?, build, review | turn, id, on | untrigger, id} (triggers.ts): the workflows (flows.ts); the runs are in /live/state
//   POST /live/file {op: read | write, id: space, path, ...}, /live/issues {id: space, q}, /live/upload {name, type, data} | {drop: id} | ?name&type with the file itself as the body (uploads.ts), /live/dictate {data}, /live/unarchive {id}, /live/profiles {list}
//   POST /live/fence {id: space, op: get | set | write | check | restart | setup, …}: a space's fence (fence.ts)
//   POST /live/check {id: space, op: get | set, command?}: the command that is run when a helper of its project says it is done, '' for none (engine/server/check.ts)
//   POST /live/outside {id: space, op: get | set, on?}: may outside models run small jobs in its project, and the record of those jobs (engine/server/room.ts)
//   POST /live/answered {id, mine?}: the owner took the quiet line of a question another chat answered off Needs You (answered.ts); mine: they answered it themselves, by another machine's door
//   POST /live/phone {op: list | add | shut | remove, id | seen, id | term, id, on | on | off | front, there}: the phones that may come in, by a door of their own (phone-door.ts); front: the owner is at a desk page, or left it (phone-push.ts)
//   POST /live/line {op: list | join | on | off | open | shut, | number, number | remove, id | forget}: the website this computer calls, and the browsers that are let in there (line.ts). Only where BAKERY_SITE names one
//   Every one of these but /mcp names the desk's key (door.ts), from the first start. Only a test desk is open until a key came.
// ponytail: the lists are asked for every few seconds. An open chat is asked for when its engine says it changed (held, paseo-link.ts); the lists can go the same way when it matters.
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readdir, readFile, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import { homedir, hostname, tmpdir, userInfo } from 'node:os';
import { basename, delimiter, isAbsolute, join, posix, resolve, sep } from 'node:path';
import { DATA, git, listen, named, rootOf, shellOf, term, trees, unused } from './host-link.ts';
import { greet, open as farOpen, term as farTerm } from './far-term.ts';
import type { WorkTree } from './host-link.ts';
import { answerRun, briefs, changedAt, checksIn, dropRun, engineHere, flows, install, ofRun, runChats, runWrote, startRun, tidy, waitingAt, wakeFlows } from './flows.ts';
import { holdsBook } from './holds.ts';
import { DAYS, triggers } from './triggers.ts';
import type { RecipeStep, Trigger } from '../flows/types.ts';
import { SHIP, clean, whyNot } from '../flows/recipe.ts';
import { dropRecipe, recipeOfProject, recipes, saveRecipe } from './recipes.ts';
import { FOLDER, makesIn } from './make.ts';
import type { Makes } from './make.ts';
import { MOST_TEXT } from './pack.ts';
import { presetsIn } from './presets.ts';
import type { Presets } from './presets.ts';
import { handSetup, setupIn } from './own-setup.ts';
import { AGENTS } from '../client/preset-core.ts';
import { sidebarBook } from './sidebar-book.ts';
import { brainAnswers, brainName, nowPages, toBrain } from './now.ts';
import { saidNoted } from '../client/told.ts';
import { AGE, noNews, retirer, whenOf } from './retire.ts';
import { uploadsIn } from './uploads.ts';
import { agentDo } from './docs-agent.ts';
import { docsIn } from './docs.ts';
import { notesIn } from './notes.ts';
import { dataDo } from './data-agent.ts';
import { dataIn } from './data.ts';
import { boardDo } from './board-agent.ts';
import { boardsIn } from './boards.ts';
import { designsDo } from './designs-agent.ts';
import { designsIn } from './designs.ts';
import { modelDo } from './solids-agent.ts';
import { bodiesOf, modelsIn } from './solids.ts';
import { slidesDo } from './slides-agent.ts';
import { slidesIn } from './slides.ts';
import { farShut } from './data-files.ts';
import { sheetDo } from './sheets-agent.ts';
import { sheetsIn } from './sheets.ts';
import { bakerGoes, carryRules, goLook, goOnce, goPress, goView, letGo, mayTake, paidByPlan, priced } from './go-on-desk.ts';
import { compactOn } from './compact-on.ts';
import { COMMAND } from '../client/compact.ts';
import type { Src } from '../client/data-core.ts';
import { atLevel, offers, runsAt } from './engine/server/compact.ts';
import { REMOTE } from '../node/git.ts';
import { addFolder, addTree, branchesAt, changesAt, cloneInto, commitAt, dirtyAt, dropTree, folderAt, folders, findAt, makeFolder, NoAnswer, pushAt, sendFile, statusAt, treesAt, workspaceAt } from './paseo-link.ts';
import { waysIn, addedModels, changed, held, picOf, promote, queueOf, queuedOne, queuedPic, setAdded, setFirst, withdraw, chatSoFar, rewind, clearSubs, stopWork, subChat, subsOf, workOf } from './paseo-link.ts';
import { agentOf, agentsOf, answer, archive, archived, ask, askOf, chatOf, chatView, commandsOf, dictate, dropLater, forgeOf, homeOf, hosts, issueOf, kindOf as machineKind, issues, live, mic, openPulls, portOf, programs, projectHit, projectsOf, readFile as readOne, remoteOf, stop, takeFile, unarchive, writeFile as writeOne, rooms } from './paseo-link.ts';
import type { Host, Project, Sub } from './paseo-link.ts';
import { services } from './services.ts';
import { busy, mac, macDo, power } from './mac.ts';
import { attachmentHere, isAttachmentHere, isAttachmentThere } from './attachments.ts';
import { hostsIn, trouble, usageBook } from './usage.ts';
import { inRun, resultsBook, spaceName } from './results.ts';
import { pullsBook, runHost } from './pulls.ts';
import { sawAgents, startTurn, turnDiff, turnsIn, turnsOf, turnsOver } from './turns.ts';
import { watchAgents } from './awake.ts';
import { firstWords, KEY, onTicket, ticket, ticketOf, tickets } from './tickets.ts';
import type { Ticket } from './tickets.ts';
import { between, read as readCalendar } from './calendar.ts';
import { toolkit } from './toolkit.ts';
import { answerAsk, answerGate, bookOf, endHold, holdsIn, checkCommand, compactOwn, setCompactOwn, countsOf, docWants, fenceDo, fenceRpc, flowCannot, flowDone, flowRefuse, flowRuns, flowShown, flowTake, flowWants, fresh, gateAsks, gateHost, jobCalls, keepSent, keyProjects, keysState, levelAt, marks, mayStart, outside, outputs, ownerThere, reachedIn, repo, shellFor, showBytes, testDo, testsHeard, toolAsks } from './fence.ts';
import { cardsOf, hear, isCard, placeIn, press, screenOf } from './papers-agent.ts';
import type { Msg, Stores } from './papers-agent.ts';
import { cardsFor, due, flushAnswers, keepAnswer, onPress, placeOf as treeOf, prepare, release, see, toChat, type Owed } from './flowtool.ts';
import type { Facts, Place as FlowPlace } from './flowtool.ts';
import { backKey, makeDoor } from './door.ts';
import { atEnd, pathOf, recordAt, securityRecord } from './engine/server/record.ts';
import { may, system, THE_BAKER, THE_OWNER } from './may.ts';
import type { Actor } from './may.ts';
import { eventLog, loud } from './events.ts';
import { appsIn } from './apps.ts';
import { locked, runner } from './app-run.ts';
import { netDoor } from './app-net.ts';
import { filesDoor } from './app-files.ts';
import { KEYS_SOCK } from './app-keys.ts';
import { BY, GETS, phoneDoor, POSTS } from './phone-door.ts';
import { phonePicture } from './phone-picture.ts';
import { lineOut, siteOf } from './line.ts';
import { macUse } from './at-mac.ts';
import { phonePush } from './phone-push.ts';
import { phoneTerms } from './phone-term.ts';
import { bytesMedia, giveMedia, givePage, openMedia, shut } from './media.ts';
import type { Held } from './media.ts';
import { newest, pagesIn } from './outputs.ts';
import type { Out, Page } from './outputs.ts';
import { pictureKind as kindOf, PICTURE_POLICY } from './picture-kind.ts';
import type { Item } from './calendar.ts';
import { BAKER, Changed, chatJobs, jobBook, OWNER } from './jobs.ts';
import { DESK_PORT, engineOf, paseoHome, PHONE_PORT, projectOf, real } from './engine/server/fence.ts';
import { engineStart } from './engine/server/paths.ts';
import { ownEngine, theirs, type Own } from './engine-own.ts';
import { quietHome, speech } from './speech.ts';
import { NO_BOOK } from './engine/server/wall.ts';
import { firstRun } from './first-run.ts';
import { ENTER, webDoor } from './enter.ts';
import { createDevServer } from '../serve.ts';
import { lab } from './lab.ts';
import { anew, barred, insteadOf, neverBook, sendOn, setNever, waitOf, watchNever } from './never-stop.ts';
import { rightsOf } from './limits.ts';
import { answeredBook, chatNow } from './answered.ts';
import { handed } from './handover.ts';
import { sure } from './engine/server/past.ts';
// @ts-expect-error: a plain module of the app, no types
import { bakerDesk } from './baker-desk.ts';
import { opensBook } from './docs-open.ts';
import { picsBook, picturesIn } from './pics-open.ts';
import type { Pic } from './pics-open.ts';
import { namedIn } from './pic-path.ts';

const PORT = Number(process.env.PORT) || 47911, MIN = 70, CFG = await readFile(join(DATA, 'desk.json'), 'utf8').then(JSON.parse, () => ({})), QUEUE: string = process.env.DESK_JOBS ?? (typeof CFG.jobs === 'string' ? CFG.jobs : '');
turnsIn(join(DATA, 'turns'), runWrote);
const note = eventLog(DATA);
// What an agent or the desk itself does: whether it may, then the doing, then a line in the log.
const as = async <T>(who: Actor, action: string, resource: unknown, go: () => Promise<T>): Promise<T> => {
  if (!may(who, action, String(resource ?? ''))) { note(who, action, resource, false, 'not allowed'); throw new Error('Not allowed'); }
  try { const v = await go(); note(who, action, resource, (v as { ok?: boolean } | null)?.ok !== false); return v; } catch (e) { note(who, action, resource, false, (e as Error).message); throw e; }
};
const COLORS = ['yellow', 'lgreen', 'lmagenta', 'lcyan', 'lred', 'brown', 'lblue', 'green', 'magenta', 'cyan', 'white', 'gray', 'red'];

// Opening the desk is enough: the engine starts when it does not answer. Paseo says so when it runs already, and it goes on when the desk stops.
// How, on this system: engine/server/paths.ts.
let woke = 0;
const HEADLESS = process.env.BAKERY_HEADLESS === '1';   // the mini: what stands behind the phone's front there (phone-front.ts), and nothing else; phone-back.ts sets it. No page, no door for phones, no tools for a Baker, no engine started, no work of its own on chats (the MacBook's desk does that for all machines, and twice would be wrong)
const BACK_KEY = HEADLESS ? (() => { try { return backKey(join(DATA, 'phone-back.key')); } catch (e) { console.error(`${(e as Error).message}, so nobody could be let in.`); process.exit(1); } })() : '';
const engineEnv = () => { const { PORT: _port, DESK_FILES: _files, DESK_DATA: _data, DESK_PHONE_PORT: _phone, ...env } = process.env; return env; };   // the desk's own stay out; an agent's dev server would take that port
const wake = () => {
  if (HEADLESS || Date.now() - woke < 30000 || (own && !own.theirs() && !own.mine())) return;
  woke = Date.now();
  const start = engineStart(); if (!start) return;
  if (own?.mine()) try { quietHome(paseoHome(), portOf(process.env)); } catch (e) { console.error('the engine\'s settings:', (e as Error).message); }   // its first start fetches no speech model
  const [file, args] = start;
  execFile(file, args, { timeout: 70000, env: engineEnv() }, (e) => { if (e) console.error('the engine did not start:', e.message.split('\n')[0]); });
};
// The installed Mac app brings an engine to who has none (engine-own.ts). mac/place.mjs names its folder and where apps are; without that there is none.
const APPS = (process.env.BAKERY_APPS ?? `/Applications${delimiter}${join(homedir(), 'Applications')}`).split(delimiter), PLACES = [process.env.PATH ?? '', join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin'].join(delimiter);
const own: Own | null = !HEADLESS && process.env.BAKERY_ENGINE && process.env.BAKERY_NODE && !process.env.PASEO_BIN ? ownEngine({
  dir: process.env.BAKERY_ENGINE, home: paseoHome(), lock: readFileSync(join(import.meta.dirname, 'linux/tools/package-lock.json'), 'utf8'), node: process.env.BAKERY_NODE, path: PLACES, apps: APPS, from: process.env.BAKERY_NPM, env: engineEnv,
  idle: () => state().then((s) => !s.agents.some((a) => a.machine === HERE && (a.working || a.asks.length)), () => false), begin: () => { woke = 0; wake(); },
}) : null;
// Dictation asks before it fetches anything, where the engine is the Bakery's: the app's own, a Linux server's, or a home of ours beside another Bakery (speech.ts)
const dictation = speech({ ours: () => own?.mine() || process.env.BAKERY_SERVICE === '1' || process.env.BAKERY_OWN_ENGINE === '1', home: paseoHome(), mic, ask });
const tendEngine = (): void => { void own?.tend().catch((e) => { console.error('the new engine:', e.message); return false; }).then((done) => { if (!done) setTimeout(tendEngine, 600_000).unref(); }); };
// One call at a time for each key, and its answer is good for `ms`.
const kept = new Map<string, { at: number; v: Promise<any> }>();
const keep = <T>(key: string, ms: number, make: () => Promise<T>): Promise<T> => {
  const k = kept.get(key);
  if (k && Date.now() - k.at < ms) return k.v;
  const v = make(); kept.set(key, { at: Date.now(), v }); v.catch(() => kept.delete(key));
  return v;
};

const thoughts = async (host: string, id: string, p: { agent?: any }, calm = false) => (/^claude(-|$)/.test(String(p.agent?.provider ?? '')) ? countsOf(host, id, p.agent.status === 'running', calm && p.agent.status !== 'running') : []);   // Claude alone tells what it thinks so far
const full = (p: string) => p.replace(/^~(?=\/|$)/, homedir());
const sidebar = sidebarBook(DATA), MADE = join(DATA, FOLDER);   // MADE: where chats make the owner's own apps (make.ts)
let appsNews = 0;   // goes up with each change of an app that a chat makes: the page reads the list again
const HERE = 'laptop';   // this Mac, to the page; any other machine goes by the server id Paseo gave it
// One machine as the page shows it. A project of another machine has that machine in its id: two machines may each have one of the same name.
export function shape(ps: Project[], agents: any[], m: Pick<Host, 'id' | 'label'> = { id: '', label: '' }) {
  const used = new Set<string>(), make = (name: string, path: string) => { const title = used.has(name) ? `${basename(posix.dirname(path))}/${name}` : name; used.add(title); return { id: m.id ? `${title}@${m.label}` : title, title, path, machine: m.id || HERE }; };   // two folders of one name are two projects
  const projects = ps.map((p) => make(p.name, p.path)), byId = (id: unknown) => { const i = ps.findIndex((p) => p.id === id); return i < 0 ? undefined : projects[i]; };
  const list = agents.map((a) => {
    const cwd = m.id ? String(a.cwd ?? '') : full(String(a.cwd ?? ''));
    let p = projectHit(cwd, projects, '', String(a.projectName ?? '')) ?? byId(a.projectId);   // a worktree of Paseo's own lies outside its project
    if (!p) { p = make(basename(cwd) || 'elsewhere', cwd); projects.push(p); }   // an agent outside every project still shows
    return { id: String(a.id), title: String(a.title || 'New agent'), project: p.id, machine: p.machine, cwd, runtime: String(a.provider ?? a.runtime ?? ''), model: String(a.model ?? a.runtimeInfo?.model ?? ''), working: a.status === 'running', failed: a.status === 'error' || (a.requiresAttention === true && a.attentionReason === 'error'), made: Date.parse(a.createdAt) || 0, touched: Date.parse(a.updatedAt) || Date.parse(a.createdAt) || Date.now(), lead: String(a.labels?.['paseo.parent-agent-id'] ?? ''), run: String(a.labels?.['bakery.run'] ?? ''), closed: !!a.labels?.['paseo.parent-agent-id'] && String(a.labels?.['bakery.closed'] ?? a.metadata?.['bakery.closed'] ?? '') === String(a.labels['paseo.parent-agent-id']), subs: (a.subs ?? []) as Sub[], asks: (a.pendingPermissions ?? []).map(askOf), ...(a.requiresAttention && (a.attentionReason === 'finished' || a.attentionReason === 'error' || a.attentionReason === 'permission') ? { attention: { reason: a.attentionReason, at: String(a.attentionTimestamp ?? '') } } : {}) };
  });
  return { projects, agents: list };
}
const subsNow = (id: string, ms: number): Promise<Sub[]> => keep(`subs:${id}`, ms, () => subsOf(id)).catch(() => []);
const usage = HEADLESS ? null : await usageBook({ file: join(DATA, 'usage.json'), plan: paidByPlan });
interface Board { projects: Project[]; agents: any[] }
const board = (host: string): Promise<Board> => keep(`board ${host}`, 3000, async () => {
  const [listed, agents] = await Promise.all([keep(`projects ${host}`, 60000, () => projectsOf(host)), agentsOf(host)]), ours = (p: string) => !host && full(p).startsWith(MADE + sep);
  const projects = listed.filter((p) => !ours(p.path)); if (agents.some((a) => ours(String(a.cwd ?? '')))) projects.push({ id: '', name: 'Apps', path: MADE });   // each app's folder is a project to Paseo; here all of them are one, and the page keeps it off its lists
  // one that has been still for ten minutes is asked now and then what it left running, any other each time
  const subs = await Promise.all(agents.map((a) => subsNow(a.id, a.status === 'running' || a.backgroundWork?.count || Date.now() - Date.parse(a.updatedAt) < 600000 ? 2500 : 20000)));
  return { projects, agents: agents.map((a, i) => ({ ...a, subs: subs[i] })) };
});
const last = new Map<string, Board>(), lastAt = new Map<string, number>();   // what each machine said last ('' is this one), and when it was asked: an answer to an older question never replaces a newer one
const read = (host: string): Promise<Board> => {
  const p = board(host), at = kept.get(`board ${host}`)!.at;
  return p.then((b) => {
    if (at < (lastAt.get(host) ?? 0)) return b;
    sawAgents(host, b.agents); void usage?.saw(host, b.agents);
    if (last.get(host) === b) return b;
    last.set(host, b); lastAt.set(host, at);
    // Only an actual answer can seed a machine. No state poll waits for its Git.
    const x = shape(b.projects, b.agents, { id: host, label: host });
    sidebar.observe(host || HERE, x.projects, x.agents);
    return b;
  });
};
const stale = (host = '', projects = false) => { kept.delete(`board ${host}`); if (projects) kept.delete(`projects ${host}`); };
// Something was made there: whoever asked for it finds it in the next list. Only that one request waits for that machine.
const settled = async (host: string): Promise<void> => { stale(host, true); await Promise.race([read(host).catch(() => { /* it shows when the machine answers */ }), new Promise((r) => setTimeout(r, 6000).unref())]); };
// No request waits for another machine, not even the first: what it said last is shown while it is asked again. Of one that is away the last is all there is, and nobody knows what works there now.
const boardOf = (h: Host): Board => {
  if (h.online) read(h.id).catch(() => { /* the next read asks again */ });
  const b = last.get(h.id) ?? { projects: [], agents: [] };
  return h.online ? b : { ...b, agents: b.agents.map((a) => ({ ...a, status: 'idle', pendingPermissions: [], subs: [] })) };
};
// One agent, by what the lists said last. Only one they do not know is looked for on this Mac.
const agentAt = async (id: string): Promise<{ a: any; host: string } | null> => {
  const look = () => { for (const [host, b] of last) { const a = b.agents.find((x) => x.id === id); if (a) return { a, host }; } return null; };
  return look() ?? (await read(''), look());
};
const machinesNow = () => keep('hosts', 4000, hosts).then((f) => (fleet = f), (e) => { if (fleet) return fleet; throw e; });
const hostAt = async (host: string): Promise<Host | undefined> => (host ? (await machinesNow()).list.find((h) => h.id === host) : undefined);
let fleet: Awaited<ReturnType<typeof hosts>> | null = null;   // the machines as they were told last: one read that fails takes none of them off the desk
const ones = (b: Board, host: string) => b.agents.map((a) => ({ id: String(a.id), cwd: host ? String(a.cwd ?? '') : full(String(a.cwd ?? '')), status: String(a.status ?? '') }));   // for the fence: which folder, and whether it runs
// What other chats answered (answered.ts). Each chat is read at most once a second for it, however many pages ask.
let written: Promise<unknown> = Promise.resolve();
// The security record (engine/server/record.ts): what this server refuses, and who answered which card. cards: the kind and the tool of each request that was seen, since nobody can say them once it is gone.
const seen = securityRecord(() => recordAt(DATA), 'doors'), cards = new Map<string, { card: string; tool: string }>();
const cardOf = (q: any) => ({ card: String(askOf(q).kind), tool: typeof q?.name === 'string' && /^[\w:.-]{1,100}$/.test(q.name) ? q.name : '' });
const readChat: typeof chatNow = (p, start) => { for (const q of p.agent?.pendingPermissions ?? []) { cards.delete(String(q.id)); cards.set(String(q.id), cardOf(q)); } while (cards.size > 500) cards.delete(cards.keys().next().value!); return chatNow(p, start); };
const ANSWERS = ['allow', 'deny', 'refuse', 'once', 'everywhere', 'accept', 'start', 'no'];
// A press on a card, by the owner here or by a phone (its door names it). An answer in words is only 'answered'. One that failed is 'not confirmed': it may have arrived.
async function pressed(b: any, id: string, host: string, phone: unknown): Promise<void> {
  const ask = String(b?.ask), own = /^(gate|ask|flow|paper)-/.exec(ask)?.[1], how = String(b?.decision).replace(/^action:/, ''), site = own === 'gate' ? gateHost(host, ask) : '';
  const by = phone === undefined ? { by: 'owner' as const } : { by: 'phone' as const, who: /^[\w .-]{1,69}$/.test(String(phone)) ? String(phone) : '' };
  const note = (r: any, sure: boolean) => {
    const its = own === 'gate' ? { card: 'network' } : own === 'ask' ? { card: 'question', tool: 'bakery_ask' } : own === 'flow' ? { card: 'workflow', tool: 'bakery_workflow' } : own === 'paper' ? { card: 'paper', tool: typeof r === 'string' ? r : '' } : r ? cardOf(r) : cards.get(ask);
    const decision = own === 'ask' ? (how === 'deny' ? how : 'answered') : ANSWERS.includes(how) || r?.actions?.some((a: any) => a.id === how) ? how : 'other';
    seen.note({ door: 'card', event: 'answered', ...(sure ? {} : { why: 'not confirmed' }), chat: id, host: site, ...its, decision, ...by }, sure && decision !== 'other');
  };
  let r: unknown; try { r = await acts.answer!(b, id); } catch (e) { note(null, false); throw e; }
  note(r, true);
}
const answers = answeredBook({
  rows: await readFile(join(DATA, 'answered.json'), 'utf8').then(JSON.parse).catch(() => []),
  save: (rows) => { const text = JSON.stringify(rows); written = written.then(() => save('answered.json', text)).catch(() => console.error('answered.json was not saved')); },
  other: (chat, ask, by, how) => seen.note({ door: 'card', event: 'answered', chat, ...cards.get(ask), decision: how, by: by ? 'chat' : 'unknown', who: by }, true),
  close: (chat, ask) => { dropLater(chat, ask).catch(() => { /* it stays in the engine, hidden here */ }); },
});
const soon = (work: Promise<void>) => Promise.race([work, new Promise((r) => setTimeout(r, 1500).unref())]);   // a machine that is slow to answer holds no list and no chat up: the next read tells it
const tailOf = (id: string) => keep(`tail ${id}`, 1000, () => { const start = Date.now(); return chatOf(id, 80).then((p) => readChat(p, start)); });
const held_ = holdsBook({ ask: (host) => keep(`holds ${host}`, 3000, () => holdsIn(host)), tail: (id) => keep(`does ${id}`, 4000, () => chatOf(id, 30)) });
const holdsNow = async (one: string) => {
  const { list } = await machinesNow(); await read('');
  return held_.now(['', ...list.filter((h) => h.online).map((h) => h.id)], [...last].flatMap(([host, b]) => b.agents.map((a) => ({ id: String(a.id), host, working: a.status === 'running' && !a.pendingPermissions?.length, cwd: String(a.cwd ?? ''), touched: Date.parse(a.updatedAt) || 0, subs: a.subs ?? [] }))), (h) => h || HERE, one);
};
const state = async () => {
  const [{ self, list, own }, here] = await Promise.all([machinesNow(), read('')]), far = list.map((h) => ({ h, b: boardOf(h) }));
  const fenceOf = [marks('', ones(here, ''), PORT), ...far.map(({ h, b }) => (h.online ? marks(h.id, ones(b, h.id), PORT) : () => ''))];
  const all = [shape(here.projects, here.agents), ...far.map(({ h, b }) => shape(b.projects, b.agents, h))].map((x, i) => ({ ...x, agents: x.agents.map((a) => ({ ...a, fence: fenceOf[i]!(a.id), asks: [...a.asks, ...toolAsks(i ? far[i - 1]!.h.id : '', a.id), ...gateAsks(i ? far[i - 1]!.h.id : '', a.id), ...cardsFor(a.id)] })) })), load_ = await busy();
  const projects = all.flatMap(x => x.projects), agents = all.flatMap(x => x.agents);
  if (!HEADLESS) for (const host of ['', ...far.filter(({ h }) => h.online).map(({ h }) => h.id)]) docWants(host, docsFor);
  inProject = new Map(agents.map((a) => [a.id, projects.find((p) => p.id === a.project)?.title ?? '']));
  if (!HEADLESS) { readyFlows('', projects); for (const { h } of far) if (h.online) readyFlows(h.id, projects); pushRuns(); }   // the mini's back keeps no run going, so it offers none
  await soon(answers.watch(agents, tailOf));
  if (!HEADLESS) picsAfter(agents, (m) => m === HERE || far.some(({ h }) => h.id === m && h.online));
  bakerChats = new Set([await bakerId(), ...await bakers.chats(agents)].filter(Boolean));
  const waits = cardsOf(papers, (chat) => inProject.get(chat), await bakerId(), ofBaker);
  const shown = agents.map((a) => { const asks = [...answers.shown(a.asks), ...waits.get(a.id) ?? []]; return { ...a, asks, wrote: answers.wrote(a.id, asks[0]?.id), ...(keeper.count(a.id) ? { rules: keeper.count(a.id) } : {}) }; });
  return {
    made: projects.find((p) => p.machine === HERE && p.path === MADE)?.id ?? '', apps: appsNews,
    sidebar: sidebar.view(projects, shown), retire: whenOf((await load('retire.json')).when),
    self: own, pid: process.pid, baker: await bakerId(), bakers: [...bakerChats], tickets: !!(await ticketTool()).tool, load: load_, flows: { ...flows(), triggers: auto.list() },
    machines: [{ id: HERE, title: self.label, kind: machineKind(''), online: true }, ...list.map((h) => ({ id: h.id, title: h.label, kind: machineKind(h.id), online: h.online, ...(!HEADLESS && mayTake(h) ? { takes: true } : {}), ...(h.online && !last.has(h.id) ? { silent: true } : {}) }))],
    projects: projects.map((p, i) => ({ ...p, color: COLORS[i % COLORS.length]! })), agents: shown, answered: answers.quiet(),
  };
};
type Place = { id: string; path: string; machine: string };
type Machine = { host: string; title: string };   // host: '' is this Mac
// The spaces of a project on another machine: its engine reads git there.
const farTrees = (p: Place, all: Place[]): Promise<WorkTree[]> => keep(`trees ${p.id}`, 5000, async () => named(p, await treesAt(p.path, p.machine), unused(all)));
// Where a space is: its machine ('' is this one) and its folder there.
const placeOf = async (id: string, all: Place[]): Promise<{ p: Place; root: string; host: string } | null> => {
  for (const p of all) if (p.machine !== HERE && (id === p.id || id === `${p.id}-main`)) return { p, root: p.path, host: p.machine };
  for (const p of all) {
    if (p.machine === HERE || !id.startsWith(`${p.id}-`)) continue;
    const w = (await farTrees(p, all)).find((x) => x.id === id); if (w) return { p, root: w.path, host: p.machine };
  }
  const own = all.filter((p) => p.machine === HERE), at = await rootOf(id, own); return at && { p: own.find((p) => p.id === at.p.id)!, root: at.root, host: '' };
};
const kindsNow = async (host = '') => { const key = `kinds ${host}`, k = await keep(key, 60000, () => programs(host)); if (!k.length) kept.delete(key); return k; };
const word = (v: unknown, max: number): string => (typeof v === 'string' && v.trim() && v.length <= max ? v : '');
const need = (v: unknown, max: number, what: string): string => { const w = word(v, max); if (!w) throw new Error(what); return w; };
// The settings a page may name for a program: only what Paseo lists for it, on the machine it runs on.
const pick = async (b: any, host = '') => {
  const k = (await kindsNow(host)).find((x) => x.runtime === b?.runtime);
  if (!k) throw new Error('unknown program');
  const model = k.models.includes(b.model) ? b.model : k.model, e = k.efforts[model];
  return { provider: k.runtime, model: model || null, modeId: k.modes.includes(b.mode) ? b.mode : k.mode || null, thinkingOptionId: e?.list.some(([id]: string[]) => id === b.effort) ? b.effort : e?.now || null };
};
// A message: its words, its pictures, and what is attached by the names this server gave out (a page never names a path).
// A file for an agent on another machine is carried there when it is sent, once for each machine; the message names that machine's copy.
const docs = docsIn(DATA), notes = notesIn(DATA), sheets = sheetsIn(DATA), looks = dataIn(DATA, {
  pick: () => askFiles(), sheet: (name, csv, project) => sheets.take(name, csv, '', project),
  out: async (chat, out) => { const o = await outHeld(chat, out); return o && { name: o.name, size: o.held.size, file: o.held.file, data: o.held.data }; },
}), ofChat = { out: async (chat: string, out: string) => { const o = await outHeld(chat, out); return o && { name: o.name, data: await wholeOf(o.held, 'file') }; } }, boards = boardsIn(DATA, ofChat), decks = slidesIn(DATA, ofChat), builds = modelsIn(DATA, ofChat), sketches = designsIn(DATA, ofChat);
// All of a file that a board, a deck, a model or a picture is made of.
const wholeOf = async (m: Held, what: string): Promise<Buffer> => { try { if (m.size > 2e7) throw new Error(`The ${what} is over 20 MB`); return m.data ?? await m.file!.readFile(); } finally { await shut(m); } };
// A file that a chat names lies in its own space, as bakery_output has it. The engine of that machine says which space that is, and only of its own chats. One of another machine is brought here once.
const farData = new Map<string, Src>();
const dataFile = async (w: { chat: string; baker?: boolean; data: { space: string; cwd: string } }, host: string, path: string): Promise<Src> => {
  if (!w.baker && (await agentAt(w.chat))?.host !== host) throw new Error('This chat is not on that machine'); const { space, cwd } = w.data; if (!host) return looks.files.add(resolve(cwd, path), space);
  const at = posix.resolve(cwd, path); if (farShut(at)) throw new Error('This file is not opened here'); const b = await farBytes(host, at, [space]); if (!b) throw new Error(`No such file in this space: ${posix.basename(at)}`); const key = `${host} ${at} ${createHash('sha256').update(b).digest('hex')}`, had = farData.get(key);
  if (had && !(await looks.files.lost(had.id))) return had; const src = await looks.files.keep(posix.basename(at), b.length, [b]); farData.set(key, src); return src;
};
const boardFile = async (w: { chat: string; baker?: boolean; at: { space: string; cwd: string } }, host: string, path: string): Promise<{ name: string; data: Buffer }> => {
  if (!w.baker && (await agentAt(w.chat))?.host !== host) throw new Error('This chat is not on that machine'); const { space, cwd } = w.at, at = (host ? posix.resolve : resolve)(cwd, path), name = posix.basename(at), none = () => new Error(`No such file in this space: ${name}`);
  if (farShut(at) || (!host && farShut(await realpath(at).catch(() => { throw none(); })))) throw new Error('This file is not opened here');
  if (!host) { const m = await openMedia(at, [space], true); if (!m) throw none(); return { name, data: await wholeOf(m, 'file') }; } const data = await farBytes(host, at, [space]); if (!data) throw none(); if (data.length > 2e7) throw new Error('The file is over 20 MB'); return { name, data };
};
// A chat has the documents, sheets, looks, boards, decks and models of the project it works in, by the project's name, on whichever machine it runs.
let inProject = new Map<string, string>(), bakerChats = new Set<string>();
const ofBaker = (chat: string): boolean => bakerChats.has(chat);
interface Space { space: string; cwd: string }
const papers: Stores = { doc: docs, sheet: sheets, data: looks, board: boards, slide: decks, model: builds, design: sketches };
const docsFor = async (w: { chat: string; by: string; project?: string; sheet?: boolean; data?: Space; board?: Space; slides?: Space; model?: Space; design?: Space; args: Record<string, unknown> }, host = '') => {
  if (!w.project && !inProject.get(w.chat)) await state(); const project = w.project ?? inProject.get(w.chat);   // project: a call of the Baker's, as the engine says it, never as the chat does
  if (w.project && !ofBaker(w.chat)) await state();
  if (!project) throw new Error('This chat is in no project');
  const { data, board, slides, model, design, args } = w, kind: Msg = design ? 'design' : model ? 'model' : slides ? 'slide' : board ? 'board' : data ? 'data' : w.sheet ? 'sheet' : 'doc', file = (at: Space) => (path: string) => boardFile({ chat: w.chat, at, baker: !!w.project }, host, path);
  const who = { chat: w.chat, by: w.by, project, open: async (id: string) => opens.ask(w.chat, id, kind, args.at === undefined ? undefined : await placeIn(papers[kind], id, args.at)) };
  return as({ kind: 'agent', id: w.chat }, `${kind}.${String(args.do ?? '')}`, args.id, () => hear(Object.values(papers), w.chat, args, async () => (args.do === 'screen' ? screenOf(papers, project) : design ? designsDo(sketches, args, { ...who, file: file(design) }) : model ? modelDo(builds, args, { ...who, file: file(model) }, bodiesOf(DATA)) : slides ? slidesDo(decks, args, { ...who, file: file(slides) }) : board ? boardDo(boards, args, { ...who, file: file(board) }) : data ? dataDo(looks, looks.files, args, { ...who, file: (path) => dataFile({ chat: w.chat, data, baker: !!w.project }, host, path) }) : w.sheet ? sheetDo(sheets, args, who) : agentDo(docs, args, who)), w.project ? undefined : project));
};
const ups = uploadsIn(DATA), uploads = ups.files, carried = new Map<string, Promise<object>>();
const carry = (id: string, u: any, host: string): Promise<object> => {
  const k = `${host} ${id}`, has = carried.get(k); if (has) return has;
  const p = sendFile(host, u); carried.set(k, p); p.catch(() => carried.delete(k));
  return p;
};
const said = async (b: any, host = '') => {
  const images = (Array.isArray(b.images) ? b.images : []).slice(0, 20).map((i: any) => { if (!/^image\/(png|jpeg|gif|webp)$/.test(i?.type) || typeof i.data !== 'string') throw new Error('not a picture this can send'); return { data: i.data, mimeType: i.type }; });
  const files = await Promise.all((Array.isArray(b.files) ? b.files : []).map((f: any) => { const u = uploads.get(String(f)); if (!u) throw new Error('attach that file again'); return host && (u as { path?: string }).path ? carry(String(f), u, host) : u; }));
  const attachments = [...files, ...(Array.isArray(b.issues) ? b.issues : []).map(issueOf)], text = word(b.text, 100000);
  if (!text && !images.length && !attachments.length) throw new Error('nothing to send');
  return { text, images, attachments };
};
// Paseo writes down the words of a message and its pictures, not the files, issues and texts that went with it. Its engine keeps their names and places here, before the message goes (engine/server/sent.ts), or the next program would not know of them.
const noted = async (host: string, id: string, msg: string, l: any[]): Promise<void> => {
  const list = l.filter((a) => a?.role !== 'image').map((a) => ({ name: String(a.fileName || a.title || (a.number ? `#${a.number}` : 'Attachment')), type: String(a.mimeType || a.type || ''), ...(a.path ? { path: String(a.path) } : { text: typeof a.text === 'string' ? a.text : JSON.stringify(a) }) }));
  if (list.length) await sure(() => keepSent(host, id, msg, list), [500, 1000, 2000]).catch((e) => { if (!/Plugin is not available/.test(e.message)) throw e; });   // an engine without the Bakery's part: the message goes all the same
};
// The files of a message are kept from here on; when it was refused they are again ones that were never sent. No answer is no refusal: it may have arrived.
const going = async <T>(files: unknown, go: () => Promise<T>): Promise<T> => { const l = await ups.sent(files); try { return await go(); } catch (e) { if (!(e instanceof NoAnswer)) await ups.back(l); throw e; } };
// The terminal profiles of the + menu: a name and the command it types. Until they are edited, the agent programs this Mac has.
const PROFILES = join(DATA, 'profiles.json'), KNOWN: [string, string][] = [['Claude Code', 'claude'], ['Codex', 'codex'], ['Grok', 'grok'], ['Oh My Pi', 'omp'], ['OpenCode', 'opencode'], ['Pi', 'pi'], ['Antigravity', 'agy']];
const profiles = async (): Promise<{ name: string; run: string }[]> => { try { return JSON.parse(await readFile(PROFILES, 'utf8')); } catch { return KNOWN.filter(([, c]) => (process.env.PATH ?? '').split(':').some((d) => d && existsSync(join(d, c)))).map(([name, run]) => ({ name, run })); } };
const setProfiles = async (list: unknown) => {
  if (!Array.isArray(list) || list.length > 30) throw new Error('not a list');
  const clean = list.map((p) => ({ name: need(p?.name, 40, 'a profile needs a name').trim(), run: need(p?.run, 500, 'a profile needs a command').trim() }));
  if (clean.some((p) => /[\u0000-\u001f\u007f]/.test(p.run + p.name))) throw new Error('one line, please');
  await mkdir(DATA, { recursive: true }); await writeFile(PROFILES + '.new', JSON.stringify(clean, null, 1)); await rename(PROFILES + '.new', PROFILES);
  return clean;
};
// Where one chat may compact and where it does: what its program and model hold, the owner's choice (level), the number it runs with, and whether the choice waits for a new start.
const compactChoices = async (id: string) => {
  const a = await agentOf(id), host = homeOf(id), program = String(a.provider ?? '');
  const window: number | undefined = (await rooms(host).catch(() => ({} as Record<string, number>)))[`${program}/${a.model ?? a.runtimeInfo?.model ?? ''}`] ?? a.lastUsage?.contextWindowMaxTokens;
  const list = offers(program, window); if (!list.length) throw new Error('The Bakery does not set where this program compacts');
  const own = await compactOwn(host, id), runs = runsAt(program, own)!;
  return { list, level: own.level, runs: Math.min(runs, window ?? runs), later: runs !== atLevel(program, own.level) };
};
// What the page may do to an agent. Each names an agent Paseo has, and nothing goes through a shell.
const acts: Record<string, (b: any, id: string) => Promise<unknown>> = {
  stop: (_b, id) => { cutShort.add(id); makes?.owner(id, true); return stop(id); },
  rename: async (b, id) => { await ask({ type: 'update_agent_request', agentId: id, name: need(b.name, 200, 'no name').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() }, 20000); },
  archive: async (b, id) => { if (b.blank && ((await chatOf(id)).entries ?? []).length) return; await archive(id); },   // it leaves the list and stays in Paseo's archive. blank: only one nobody wrote to
  attention: async (_b, id) => { await ask({ type: 'clear_agent_attention', agentId: id }, 15000, homeOf(id)); },
  send: async (b, id) => {
    makes?.owner(id);
    const m = await said(b, homeOf(id)), it = await agentAt(id), title = it?.a.title, named = !!title && title !== 'New agent';
    if (it) startTurn(id, String(it.a.cwd ?? ''), it.host);   // what the folder holds before the agent reads it (turns.ts)
    const a = await agentOf(id), mid = randomUUID(), words = m.text, command = COMMAND.test(words.trim());
    if (/^\s*\/compact\b/.test(words)) await keeper.expect(id).catch(() => { /* the loop sees it */ });
    // rules that are due go ahead of the message that starts the next turn (compact-desk.ts); never ahead of a command
    const due = !command && a.status !== 'running' ? await keeper.give(id) : null;
    if (due?.text) m.text = `${due.text}\n\n${words}`;
    try {
      await noted(homeOf(id), id, mid, m.attachments);
      await going(b.files, async () => {
        if (!(await sendOn(a, homeOf(id), m.text, { messageId: mid, attachments: m.attachments, ...(m.images.length ? { images: m.images } : {}) })))
          await ask({ type: 'send_agent_message_request', agentId: id, ...m, messageId: mid, activeTurnBehavior: await waysIn(a, b.when) }, 60000);
      });
    } catch (e) { await due?.back(); throw e; }
    // only what the owner typed into a chat's own box counts as their words; the Baker and every other sender leave typed out
    if (b.typed === true && !HEADLESS && !ofBaker(id)) await keeper.heard(id, mid, words);   // behind a back without a screen nobody gives rules back: the phone tells the owner's desk (typed)
    const name = words.split('\n')[0]!.trim().slice(0, 60);
    if (!named && name) { await ask({ type: 'update_agent_request', agentId: id, name }).catch(() => { /* it keeps the name it had */ }); }   // its first words name it
  },   // while a turn runs, when says: queue waits for its end, steer joins it, interrupt stops it; when nothing is said, waysIn
  now: (b, id) => promote(id, need(b.msg, 200, 'no message'), b.when === 'interrupt' ? 'interrupt' : 'steer'),   // one of the queue goes now
  // One of the queue as the message box can hold it again, asked before it is taken out. What is attached stays where Paseo has it, under a new name the next send knows.
  queued: async (b, id) => {
    const m = await queuedOne(id, need(b.msg, 200, 'no message')), host = homeOf(id), to = m.providerSwitch;
    const chips = m.attachments.map((a: any) => {
      const key = randomUUID(), image = a.role === 'image', issue = /^(forge|github)_/.test(a.type);
      uploads.set(key, a); carried.set(`${host} ${key}`, Promise.resolve(a));   // it is on that chat's machine already
      return { kind: image ? 'image' : issue ? 'issue' : 'file', id: key, held: true, name: issue ? `#${a.number} ${a.title}` : String(a.fileName || a.title || 'Attachment'), ...(image ? { src: queuedPic(id, key, a) } : {}) };
    });
    return { text: m.text, chips, ...(to ? { next: { runtime: String(to.provider), model: to.model ?? '', mode: to.modeId ?? '', effort: to.thinkingOptionId ?? '' } } : {}) };
  },
  unqueue: async (b, id) => { const msg = need(b.msg, 200, 'no message'); await withdraw(id, msg); await keeper.unheard(id, msg); },
  typed: async (b, id) => { if (!HEADLESS && !ofBaker(id)) await keeper.heard(id, randomUUID(), need(b.text, 20000, 'no words')); },   // what the owner typed into this chat on the phone, at another machine's door
  compact: (_b, id) => keeper.press(id),   // one /compact, after the turn when one runs
  rules: (b, id) => keeper.change(id, b),
  rewind: (b, id) => { if (!['conversation', 'files', 'both'].includes(b.mode)) throw new Error('unknown'); return rewind(id, need(b.msg, 200, 'no message'), b.mode); },
  stopwork: async (b, id) => { await stopWork(id, need(b.item, 300, 'no such work')); kept.delete(`subs:${id}`); },
  holdend: async (b, id) => { const host = homeOf(id); if (!await endHold(host, id, need(b.key, 100, 'nothing to end'))) throw new Error('It is over already'); kept.delete(`holds ${host}`); },
  clearsubs: async (_b, id) => { await clearSubs(id); kept.delete(`subs:${id}`); },
  gofresh: (_b, id) => goPress(id),
  fork: async (b, id) => {   // a new agent with the same settings in the same folder; the chat so far goes with its first message
    const a = await agentOf(id), title = String(a.title || 'New agent').slice(0, 150), file = randomUUID(), host = homeOf(id);
    uploads.set(file, await chatSoFar(id, word(b.msg, 200)));
    return { id: await begin(await pick({ runtime: a.provider, model: a.model, mode: a.currentModeId, effort: a.effectiveThinkingOptionId ?? a.thinkingOptionId }, host), a.cwd, '', `${title} (fork)`, {}, host, a.workspaceId), file, name: `Chat so far: ${title}` };
  },
  set: async (b, id) => {
    if (b.compactAt !== undefined) {   // only a number that is offered for it; its program takes it at its next start, and nothing is restarted for it
      const { list } = await compactChoices(id), hit = list.find((x) => x.at === b.compactAt); if (!hit) throw new Error(`Choose ${list.map((x) => x.at.toLocaleString('en-US')).join(' or ')}`);
      await setCompactOwn(homeOf(id), id, hit.level);
    }
    if (b.mode !== undefined) { const m = need(b.mode, 100, 'no mode'); if (!(await agentOf(id)).availableModes?.some((x: any) => x.id === m)) throw new Error('no such mode'); await ask({ type: 'set_agent_mode_request', agentId: id, modeId: m }, 20000); }
    if (b.model !== undefined) await ask({ type: 'set_agent_model_request', agentId: id, modelId: need(b.model, 200, 'no model') }, 20000);
    if (b.effort !== undefined) await ask({ type: 'set_agent_thinking_request', agentId: id, thinkingOptionId: need(b.effort, 100, 'no effort') }, 20000);
    if (b.feature !== undefined) { if (typeof b.value !== 'boolean' && typeof b.value !== 'string') throw new Error('no value'); await ask({ type: 'set_agent_feature_request', agentId: id, featureId: need(b.feature, 100, 'no feature'), value: b.value }, 20000); }
  },
  switch: async (b, id) => {
    await anew(id);
    const { text, attachments, images } = await said(b, homeOf(id)), to = await pick(b, homeOf(id)), busy = (await agentOf(id)).status === 'running';
    const mid = randomUUID(), past = await handed(id, homeOf(id), { program: to.provider, model: to.model }, busy);
    await noted(homeOf(id), id, mid, attachments);
    await going(b.files, () => ask({ type: 'agent.provider.switch.request', agentId: id, ...to, text, messageId: mid, attachments: [...past, ...attachments], ...(images.length ? { images } : {}), ...(busy ? { activeTurnBehavior: 'queue' } : {}) }, 60000));
    if (b.typed === true && !ofBaker(id)) await keeper.heard(id, mid, text);
  },
  answer: async (b, id) => {
    if (isCard(b.ask)) return press(papers, id, String(b.ask), b.decision, await bakerId());
    if (String(b.ask).startsWith('flow-')) return flowPress(id, b);
    const back = answers.ownerSaid(String(b.ask));
    return (String(b.ask).startsWith('gate-') ? answerGate(homeOf(id), id, b.ask, b.decision) : String(b.ask).startsWith('ask-') ? answerAsk(homeOf(id), id, b.ask, b.decision, b.said) : answer(id, need(b.ask, 500, 'no request'), b.decision, b.said)).catch((e) => { back(); throw e; });
  },
};
// A chat asked to start a workflow. The card is made here, and only a press that matches it starts a run. No recipe comes from the chat: the project's own steps are used.
const SELF = randomUUID();
const readyFlows = (host: string, projects: { id: string; path: string; machine: string }[]) => { void Promise.all(see(flowWants(host), (w) => flowFacts(w, host, projects), (id, chat, why) => { keepAnswer({ host, id, chat, said: why, refuse: true }, sendAnswer); return Promise.resolve(); }, host, { cannot: (id, chat, why) => { void flowCannot(host, id, chat, why, SELF); }, shown: (id, chat) => { void flowShown(host, id, chat); } })); };
async function flowFacts(w: { chat: string; cwd: string }, host: string, projects: { id: string; path: string; machine: string }[]): Promise<Facts> {
  if (!engineHere()) return { engine: false, waiting: '', files: 0, programs: [], place: null, inRun: false, recipe: '', skip: true, blocked: 'The engine is not here yet' };
  const found = await flowPlace(w.cwd, host, projects, w.chat);
  if ('skip' in found) return { engine: true, waiting: '', files: 0, programs: [], place: null, inRun: false, recipe: '', skip: true, blocked: 'This space is not there' };
  if ('why' in found) return { engine: true, waiting: '', files: 0, programs: [], place: null, inRun: ofRun(w.chat, Date.now()), recipe: '', blocked: found.why };
  const place = found.place;
  const rec = recipeOfProject(place.project);
  return { engine: true, waiting: place.offline ? '' : waitingAt(place.host, place.root), files: place.offline ? 0 : (await changedAt(place.root, place.host)).files, programs: await kindsNow(place.host), place, inRun: ofRun(w.chat, Date.now()), recipe: rec ? whyNot(rec) : '' };
}
async function flowPlace(cwd: string, host: string, projects: { id: string; path: string; machine: string }[], chat: string): Promise<{ place: FlowPlace } | { skip: true } | { why: string }> {
  const here = host || HERE, list = projects.filter((p) => p.path && (p.machine || HERE) === here);
  let p = list.filter((q) => cwd === q.path || cwd.startsWith(q.path + '/')).sort((a, b) => b.path.length - a.path.length)[0];
  if (!p) {
    const board = last.get(host), agent = board?.agents.find((a) => String(a.id) === chat), raw = board?.projects ?? [];
    const hit = raw.find((q) => q.id === agent?.projectId) ?? raw.find((q) => q.name === agent?.projectName);
    if (hit) p = list.find((q) => q.path === hit.path);
  }
  if (!p) return { skip: true };
  if (host) { const m = (await machinesNow()).list.find((x) => x.id === host); if (!m?.online) return { skip: true }; }
  let listed: WorkTree[] | null = null;
  try { listed = host ? await farTrees(p, projects) : (await trees({ id: p.id, path: p.path }, list.map((x) => ({ id: x.id, path: x.path })))).data ?? []; } catch { listed = null; }
  const at = treeOf(cwd, { id: p.id, path: p.path }, listed);
  if ('skip' in at) return at;
  if ('why' in at) return at;
  return { place: { project: p.id, space: at.space, host, root: at.root, main: p.path } };
}
const sendAnswer = (a: Owed) => a.refuse ? flowRefuse(a.host, a.id, a.chat, a.said.slice(0, 400)) : flowDone(a.host, a.id, a.chat, a.said.slice(0, 400));
async function flowPress(id: string, b: { ask?: unknown; decision?: unknown; said?: unknown }): Promise<void> {
  let text = '', build = '', review = '';
  try { const a = JSON.parse(String(b.said ?? '')); if (a && typeof a === 'object') { text = typeof a.text === 'string' ? a.text : ''; build = typeof a.build === 'string' ? a.build : ''; review = typeof a.review === 'string' ? a.review : ''; } } catch { /* not the card's words */ }
  const ask = String(b.ask ?? '');
  const r = onPress(ask, { do: String(b.decision ?? ''), text, build, review, chat: id });
  if (r.gone || r.other || r.changed) throw new Error(r.said ?? 'That card is gone');
  const host = r.host ?? homeOf(id), chat = r.chat ?? id;
  if (r.said) { keepAnswer({ host, id: ask, chat, said: toChat({ no: true }) }, sendAnswer); return; }
  if (!r.start) return;
  let took = false;
  try { took = await flowTake(host, ask, chat, SELF); } catch (e) { release(ask); throw e; }
  if (!took) throw new Error('Already started');
  let made: { id: string; title: string };
  try { made = await shipAt({ project: r.start.project, space: r.start.space, text: r.start.text, build: r.start.build, review: r.start.review }, await state()); }
  catch (e) {
    const why = e instanceof Error ? e.message : 'It did not start';
    keepAnswer({ host, id: ask, chat, said: toChat({ why }) }, sendAnswer);
    throw new Error(toChat({ why }));
  }
  keepAnswer({ host, id: ask, chat, said: toChat({ title: made.title, id: made.id }) }, sendAnswer);
  pushRuns();
}
const toldRun = new Map<string, { value: string; at: number }>();
const runHosts = new Set<string>();
function pushRuns() {
  const by = new Map<string, object[]>();
  for (const host of runHosts) by.set(host, []);
  for (const r of briefs()) { runHosts.add(r.host); const list = by.get(r.host) ?? []; list.push({ project: r.main, id: r.id, title: r.title, state: r.state, at: r.at, steps: r.steps, waits: r.waits }); by.set(r.host, list); }
  const now = Date.now();
  for (const [host, runs] of by) {
    const value = JSON.stringify(runs), had = toldRun.get(host);
    if (!due(had, value, now)) continue;
    void flowRuns(host, runs, SELF).then(() => toldRun.set(host, { value, at: Date.now() }), () => {});
  }
}
// ---- small files of the desk's own
const save = async (name: string, text: string) => { await mkdir(DATA, { recursive: true, mode: 0o700 }); const f = join(DATA, name); await writeFile(f + '.new', text, { mode: 0o600 }); await rename(f + '.new', f); };
const load = (name: string): Promise<any> => readFile(join(DATA, name), 'utf8').then(JSON.parse, () => ({}));
const bakerId = async (): Promise<string> => String((await load('baker.json')).id ?? '');
// The owner's rules of each chat and the Compact press (compact-desk.ts).
const keeper = await compactOn({ dir: DATA, save, small: neverBook });
carryRules(keeper.fresh);
// A workflow: its space and programs are looked up here, like an agent's. A builder works by itself inside its folder where its program has such a mode.
const shipAt = async (o: { project: string; space: string; build: string; review: string; text: string; recipe?: unknown }, now: Awaited<ReturnType<typeof state>>, more: { from?: { agent: string; words: string }; by?: Trigger['on']; title?: string } = {}): Promise<{ id: string }> => {
  const at = now.projects.some((p) => p.id === o.project) ? await placeOf(o.space, now.projects) : null; if (!at || at.p.id !== o.project) throw new Error('This space is not there');
  const m = now.machines.find((x) => x.id === at.host); if (at.host && !m?.online) throw new Error(`${m?.title ?? 'Its machine'} is offline`);
  const who = async (runtime: unknown, own: boolean, model?: unknown, effort?: unknown) => { const k = (await kindsNow(at.host)).find((x) => x.runtime === runtime), w = await pick({ runtime, model, effort, mode: own && k?.modes.includes('auto') ? 'auto' : k?.modes.includes('default') ? 'default' : '' }, at.host); return { runtime: w.provider, model: w.model ?? '', mode: w.modeId ?? '', effort: w.thinkingOptionId ?? '' }; };
  const build = await who(o.build, true), review = await who(o.review, false);
  let recipe: RecipeStep[] | undefined;
  const given = Array.isArray(o.recipe) ? o.recipe : recipeOfProject(o.project);
  if (given) {
    const kept = clean(given); if (typeof kept === 'string') throw new Error(kept);
    recipe = [];
    for (const s of kept) {
      if (s.kind === 'build' || s.kind === 'plan' || s.kind === 'review') recipe.push({ ...s, who: await who(s.who?.runtime || (s.kind === 'review' ? o.review : o.build), s.kind === 'build', s.who?.model, s.who?.effort) });
      else recipe.push(s);
    }
  }
  return startRun({ text: o.text, project: o.project, space: o.space, host: at.host, root: at.root, main: at.p.path, who: { build, review }, ...(recipe ? { recipe } : {}), ...more });
};
const cutShort = new Set<string>();   // agents the owner stopped from this desk: Paseo calls such a turn finished
// A trigger acts by itself: under a test without its own data and engine it starts nothing (never-stop.ts).
export const auto = triggers({
  load: async () => (barred() ? [] : load('triggers.json')), save: async (l) => { if (!barred()) await save('triggers.json', JSON.stringify(l, null, 1)); },
  async agents(t) {
    if (barred()) throw new Error('A test needs its own data and engine');
    const now = await state(), at = await placeOf(t.space, now.projects); if (!at || !last.has(at.host)) throw new Error('away');
    if (at.host && !now.machines.find((x) => x.id === at.host)?.online) throw new Error('away');
    return (last.get(at.host)?.agents ?? []).filter((a) => (at.host ? String(a.cwd) : full(String(a.cwd ?? ''))) === at.root).map((a) => {
      const working = a.status === 'running' || a.status === 'initializing' || (a.subs ?? []).some((x: Sub) => x.state === 'running' && x.kind !== 'shell'); if (working) cutShort.delete(a.id);
      return { id: a.id, working, waits: !!a.pendingPermissions?.length, asked: Date.parse(a.lastUserMessageAt ?? '') || 0, own: ofRun(a.id, Date.parse(a.lastUserMessageAt ?? '') || 0), cut: cutShort.has(a.id) || a.status === 'error' };
    });
  },
  start: (t, by) => as(system('trigger'), 'run.start', t.project, async () => {
    if (barred()) throw new Error('A test needs its own data and engine');
    const now = await state(); if (!by.agent) return shipAt({ ...t, text: by.text ?? t.text }, now, { by: t.on });
    const a = (await agentOf(by.agent)), l = ((await chatOf(by.agent)).entries ?? []).map((e) => e.item), end_ = l.at(-1);
    if (end_?.type !== 'assistant_message') throw new Error('Its last turn has no answer');   // cut off, from here or elsewhere
    const asked = l.filter((x) => x?.type === 'user_message').map((x) => String(x.text)).join('\n\n').slice(-12000).trim(); if (!asked) throw new Error('Its chat is empty');
    return shipAt({ ...t, build: String(a.provider), text: asked }, now, { by: t.on, title: String(a.title || ''), from: { agent: by.agent, words: String(end_.text).slice(0, 4000) } });
  }),
});
const runOp = async (b: any, now: Awaited<ReturnType<typeof state>>): Promise<unknown> => {
  if (b?.op === 'install') return install();
  if (b?.op === 'drop') return dropRun(word(b.id, 60));
  if (b?.op === 'answer') return answerRun(word(b.id, 60), word(b.need, 200), { do: b.do, words: word(b.words, 8000), sign: word(b.sign, 100) });
  if (b?.op === 'turn') return auto.turn(word(b.id, 60), b.on === true);
  if (b?.op === 'untrigger') return auto.drop(word(b.id, 60));
  if (b?.op === 'recipe') {
    const project = need(b.project, 300, 'unknown project'), at = now.projects.some((p) => p.id === project) ? await placeOf(word(b.space, 300) || `${project}-main`, now.projects) : null; if (!at || at.p.id !== project) throw new Error('unknown project');
    if (b.ship) { dropRecipe(project); if (recipeOfProject(project)) saveRecipe(project, SHIP); return { ship: true }; }   // a preset's workflow for all is not Ship
    const kept = clean(b.recipe); if (typeof kept === 'string') throw new Error(kept);
    const kinds = await kindsNow(at.host), fallback = (review: boolean) => (review ? kinds.find((x) => x.runtime === 'claude') : kinds.find((x) => x.runtime === 'codex' || x.runtime === 'grok') ?? kinds[0])?.runtime ?? '';
    const who = async (runtime: unknown, own: boolean, model?: unknown, effort?: unknown) => { const k = kinds.find((x) => x.runtime === runtime), w = await pick({ runtime, model, effort, mode: own && k?.modes.includes('auto') ? 'auto' : k?.modes.includes('default') ? 'default' : '' }, at.host); return { runtime: w.provider, model: w.model ?? '', mode: w.modeId ?? '', effort: w.thinkingOptionId ?? '' }; };
    const recipe: RecipeStep[] = [];
    for (const s of kept) {
      if (s.kind === 'build' || s.kind === 'plan' || s.kind === 'review') recipe.push({ ...s, who: await who(s.who?.runtime || fallback(s.kind === 'review'), s.kind === 'build', s.who?.model, s.who?.effort) });
      else recipe.push(s);
    }
    return { recipe: saveRecipe(project, recipe) };
  }
  if (b?.op !== 'start' && b?.op !== 'trigger') throw new Error('unknown');
  const project = need(b.project, 300, 'unknown project'), space = word(b.space, 300) || `${project}-main`, at = now.projects.some((p) => p.id === project) ? await placeOf(space, now.projects) : null; if (!at || at.p.id !== project) throw new Error('unknown project');
  const text = b.op === 'start' || b.on === 'clock' ? need(b.text, 20000, 'Say what to do') : '';
  if (b.op === 'start') return shipAt({ project, space, text, build: b.build, review: b.review, recipe: b.recipe }, now);
  const kinds = await kindsNow(at.host), known = (v: unknown) => { const k = kinds.find((x) => x.runtime === v); if (!k) throw new Error('unknown program'); return k.runtime; };
  if (!['clock', 'ticket', 'agent'].includes(b.on)) throw new Error('unknown trigger');
  if (b.on === 'clock' && (!DAYS.includes(b.days) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time))) throw new Error('Pick a time');
  if (b.on === 'ticket' && space !== `${project}-main`) throw new Error('A ticket starts in the project itself');
  return auto.put({ on: b.on, project, space, text, review: known(b.review), build: b.on === 'agent' ? '' : known(b.build), ...(b.on === 'clock' ? { days: b.days, time: b.time } : {}) }, word(b.id, 60));
};
// ---- finished chats retire (retire.ts). A page says which chats stand in its panes, with each read of the board and of a chat.
const opened = new Map<string, number>(), isOpen = (ids: string[]) => { for (const id of ids) if (id) opened.set(id, Date.now()); };
// What chats want brought up (docs-open.ts), but nothing that lies in the bin or whose chat is gone.
let opensSaved: Promise<unknown> = Promise.resolve();
const opens = opensBook({ rows: await readFile(join(DATA, 'opens.json'), 'utf8').then(JSON.parse).catch(() => []), near: (chat) => Date.now() - (opened.get(chat) ?? 0) < 12000,
  save: (rows) => { const text = JSON.stringify(rows); opensSaved = opensSaved.then(() => save('opens.json', text)).catch(() => console.error('opens.json was not saved')); } });
const opensNow = () => { opens.tests(testsHeard()); const l = opens.list().filter((w) => inProject.has(w.chat)); if (!l.length) return l; const has = new Set([...docs.list(), ...sheets.list(), ...looks.list(), ...boards.list(), ...decks.list(), ...builds.list(), ...sketches.list()].map((d) => d.id)); return l.filter((w) => w.pics || w.test || has.has(w.doc)); };
// The first picture of an answer asks for the chat's pictures pane (pics-open.ts). Each read of a chat is looked at once.
const pictures = picsBook({ saved: await readFile(join(DATA, 'pictures.json'), 'utf8').then(JSON.parse).catch(() => null), want: (chat, more) => opens.pictures(chat, more),
  save: (b) => { const text = JSON.stringify(b); opensSaved = opensSaved.then(() => save('pictures.json', text)).catch(() => console.error('pictures.json was not saved')); } });
const picsSeen = new WeakSet<object>(), picsLook = (id: string, p: any, made: unknown, began?: number) => { if (HEADLESS || picsSeen.has(p)) return; picsSeen.add(p); pictures.look(id, Date.parse(String(p.agent?.createdAt ?? made ?? '')) || 0, String(p.epoch ?? ''), picturesIn(id, p.entries ?? [], p.hasOlder === true), began); };
// A chat that nobody looks at gets its mark too: it is read once each time it comes to rest. The first sight of a chat at rest is no reason, so a new start of the desk reads none.
const began = new Map<string, number>(), rested = new Map<string, number>(), readying = new Set<string>();
const picsAfter = (agents: { id: string; working: boolean; made: number; touched: number; machine: string }[], online: (machine: string) => boolean) => {
  const here = new Set(agents.map((a) => a.id)); for (const m of [began, rested]) for (const id of m.keys()) if (!here.has(id)) m.delete(id);
  for (const a of agents) {
    const was = rested.get(a.id);
    if (!began.has(a.id) && (a.working || (was !== undefined && a.touched > was))) began.set(a.id, was ?? Date.now() - 15000);   // an answer may come and be over between two lists. Never seen at rest: it began a little before
    if (a.working) continue;
    rested.set(a.id, a.touched);
    const since = began.get(a.id); if (since === undefined || readying.has(a.id) || !online(a.machine)) continue;
    readying.add(a.id); void chatOf(a.id, 200).then((p) => { picsLook(a.id, p, new Date(a.made).toISOString(), since); began.delete(a.id); }, () => { /* the next list tries again */ }).finally(() => readying.delete(a.id));
  }
};
const TEST_AGE = process.env.DESK_TEST ? Number(process.env.DESK_RETIRE_MS) || 0 : 0;
const retire = retirer({
  age: async () => { const when = whenOf((await load('retire.json')).when); return when === 'off' ? 0 : TEST_AGE || AGE[when]; },
  list: async () => {
    const of = async (h?: Host) => { const b = await read(h?.id ?? ''); return shape(b.projects, b.agents, h).agents.map((a) => (h ? { ...a, project: a.project.slice(0, a.project.lastIndexOf('@')) } : a)); };
    const { list } = await machinesNow();   // before of() starts: when it fails there, nothing would catch what of() throws, and that ends the desk
    const waits = cardsOf(papers, (chat) => inProject.get(chat), await bakerId(), ofBaker);   // a chat with a card stays
    return (await Promise.all([of(), ...list.filter((h) => h.online).map((h) => of(h).catch(() => []))])).flat().map((a) => (waits.has(a.id) ? { ...a, asks: [...a.asks, ...waits.get(a.id)!] } : a));
  },
  open: () => new Set([...opened].filter(([, at]) => Date.now() - at < 180000).map(([id]) => id)),   // a page behind other windows reads once a minute
  runs: runChats,
  chat: async (id) => ((await chatOf(id, 400)).entries ?? []).map((e) => e.item),
  idle: async (id) => !(await queueOf(id)).list.length && !(await workOf(id)).some((x) => x.kind !== 'heartbeat'),
  still: async (a) => { const now = await agentOf(a.id); return !!now && !['running', 'initializing'].includes(now.status) && !now.pendingPermissions?.length && !(await workOf(a.id)).length; },   // one that wakes itself later (a heartbeat) is not finished
  send: (id, text) => ask({ type: 'send_agent_message_request', agentId: id, text, messageId: randomUUID(), activeTurnBehavior: 'queue' }, 60000),
  archive: (id) => as(system('retire'), 'archive', id, async () => { await archive(id); stale(homeOf(id)); }),
  clear: (id) => ask({ type: 'clear_agent_attention', agentId: id }, 15000, homeOf(id)),
  save: (book) => save('retire-book.json', JSON.stringify(book)),
  brain: () => brainAnswers(REF),
}, await load('retire-book.json'));
// What a turn changed is waited for only where its last word leaves nothing else to tell. saves: here the MacBook's desk asks for those turns.
const news = noNews(async (id) => { const p = await chatOf(id), done = p.agent?.status !== 'running' && saidNoted(p.entries?.at(-1)?.item?.text); return chatView(p, undefined, done ? await turnsOver(id) : []).entries.map((e) => e.item); },
  { saves: HEADLESS, clear: (id) => ask({ type: 'clear_agent_attention', agentId: id }, 15000, homeOf(id)) });
const shown = async () => { const s = await state(); await news.look(s.agents); return { ...await bakers.shown(s), ...(HEADLESS ? { there: ownerThere() } : {}), agents: s.agents.map((a) => retire.hush(news.hush(a))) }; };   // the chats as the page and the phone's bell get them; there: for the bell of the mini's front
// ---- tickets: read anew every five minutes while a page shows them; when Jira does not answer, the list from before stays
const ticketTool = async (): Promise<{ tool: string; project: string }> => { const t = (await load('desk.json')).tickets, tool = full(word(t?.tool, 1000)); return { tool: isAbsolute(tool) ? tool : '', project: word(t?.project, 200) }; };
let lastTickets: Ticket[] | null = null;
const ticketsNow = async (tool: string): Promise<Ticket[]> => (lastTickets = await keep(`tickets ${tool}`, 300000, () => tickets(tool)));
const taken = new Set<string>();
const usually = async (project: string, usual: string) => { if (project === usual) return; const all = await load('desk.json'); if (all.tickets) await save('desk.json', JSON.stringify({ ...all, tickets: { ...all.tickets, project } }, null, 1)); };
const startTicket = async (b: any, projects: Place[]): Promise<{ id: string; run?: string }> => {
  const { tool, project: usual } = await ticketTool(), key = need(b?.key, 60, 'no ticket'), project = word(b.project, 200) || usual;
  if (!tool || !KEY.test(key) || !(lastTickets ?? await ticketsNow(tool)).some((t) => t.key === key)) throw new Error('no such ticket');
  const at = projects.some((p) => p.id === project) ? await placeOf(project, projects) : null;
  if (!at) throw new Error('Pick a project');
  if (taken.has(key)) throw new Error('It is starting');
  taken.add(key);
  try {
    if ((await state()).agents.some((a) => onTicket(a.title, key))) throw new Error('An agent has it');
    if (flows().runs.some((r) => !['done', 'stopped'].includes(r.state) && onTicket(r.title, key))) throw new Error('A run has it');   // before its first agent is there
    const kinds = await kindsNow(at.host), k = kinds.find((x) => x.runtime === 'claude') ?? kinds[0], i = await ticket(tool, key);
    const run = await auto.ticket(project, firstWords(i)); if (run) { await usually(project, usual); return { id: '', run }; }   // a workflow takes it
    const id = await begin(await pick({ runtime: k?.runtime }, at.host), at.root, firstWords(i), `${key} ${ticketOf(i).title}`.slice(0, 150), {}, at.host);
    await usually(project, usual);
    return { id };
  } finally { taken.delete(key); }
};
// ---- calendars: the same way
const CALS = ['work', 'personal'], lastCal = new Map<string, Item[]>();
const calendar = async (from: number, to: number) => {
  const links = await load('calendar.json'), on = CALS.filter((w) => word(links[w], 2000)); let error = '';
  const list = await Promise.all(on.map(async (which) => {
    try { lastCal.set(which, await keep(`calendar ${which}`, 300000, () => readCalendar(links[which]))); } catch (e) { error = (e as Error).message; }
    return between(lastCal.get(which) ?? [], from, to).map((e) => ({ ...e, which }));
  }));
  return { on, list: list.flat().sort((a, b) => a.at - b.at), ...(error ? { error } : {}) };
};
const setCalendar = async (b: any) => {
  if (!CALS.includes(b?.which)) throw new Error('unknown calendar');
  const link = word(b.link, 2000).trim(), items = link ? await readCalendar(link) : null, all = await load('calendar.json');   // one that does not open is not kept
  if (link) all[b.which] = link; else delete all[b.which];
  await save('calendar.json', JSON.stringify(all)); kept.delete(`calendar ${b.which}`); lastCal.delete(b.which);
  if (items) { lastCal.set(b.which, items); kept.set(`calendar ${b.which}`, { at: Date.now(), v: Promise.resolve(items) }); }
};
// Which projects there are is Paseo's list. A folder comes onto it by its path, or by the Mac's own folder window when none is given.
const wrong = (why: string): never => { throw new Error(why); };
const askFolder = (what = 'Project', kind: 'file' | 'folder' = 'folder'): Promise<string> => new Promise((done) => {
  if (process.env.DESK_TEST) { done(''); return; }   // a test never opens a window on the owner's screen
  execFile('osascript', ['-l', 'JavaScript', '-e', `function run(l) { const a = Application.currentApplication(); a.includeStandardAdditions = true; a.activate(); return a.choose${kind === 'file' ? 'File' : 'Folder'}({ withPrompt: l[0], invisibles: false }).toString(); }`, what], { timeout: 600000 }, (e, out) => done(e ? '' : out.trim()));   // cancelled: nothing
});
// Data files by the Mac's own window; what is picked stays where it is.
const askFiles = (): Promise<string[]> => new Promise((done) => {
  if (process.env.DESK_TEST) { void readFile(process.env.DATA_PICK ?? '', 'utf8').then((t) => done(t.split('\n').filter(Boolean)), () => done([])); return; }
  execFile('osascript', ['-l', 'JavaScript', '-e', 'const a = Application.currentApplication(); a.includeStandardAdditions = true; a.activate(); a.chooseFile({ withPrompt: "Data", multipleSelectionsAllowed: true }).map((f) => f.toString()).join("\\n")'], { timeout: 600000 }, (e, out) => done(e ? [] : out.split('\n').map((l) => l.trim()).filter(Boolean)));
});
// On this Mac or on another machine: a folder that is there, a clone, or a new folder. host: '' is this Mac. Only this Mac has a folder window.
const onList = async (projectId: string, m: Machine, made = false): Promise<{ id: string }> => {
  await settled(m.host);
  const l = await projectsOf(m.host), i = l.findIndex((x) => x.id === projectId); if (i < 0) throw new Error('Paseo did not add it');
  await fresh(m.host, l[i]!.path); if (made) await repo(m.host, l[i]!.path);
  sidebar.change(m.host || HERE, l[i]!.path, true);
  return { id: shape(l, [], { id: m.host, label: m.title }).projects[i]!.id };
};
const addProject = async (b: any, m: Machine): Promise<{ id: string } | null> => {
  let at = word(b?.path, 2000).trim() || (m.host ? '' : await askFolder()); if (!at) { if (m.host) throw new Error('Which folder?'); return null; }
  if (!m.host) { at = isAbsolute(full(at)) ? await realpath(full(at)).catch(() => '') : ''; if (!at || !(await stat(at)).isDirectory()) throw new Error('No such folder'); }
  return onList(await addFolder(rooted(at), m.host), m);
};
const rooted = (p: string): string => { if (!/^[/~]/.test(p)) throw new Error('Start the folder with / or ~'); return p; };
const cloneProject = async (b: any, m: Machine) => {
  const url = need(b?.url, 2000, 'no URL').trim(); if (!REMOTE.test(url) && !/^[\w-][\w.-]*\/[\w.-]+$/.test(url)) throw new Error('Use owner/repo or an http, https, ssh or git URL');
  return onList(await cloneInto(rooted(need(b?.into, 2000, 'no folder').trim()), url, m.host), m);
};
const newProject = async (b: any, m: Machine) => onList(await makeFolder(rooted(need(b?.into, 2000, 'no folder').trim()), need(b?.name, 100, 'no name').trim(), m.host), m, true);
// The guide of the first run (first-run.ts): everything it does here goes the way a press on the desk goes.
const said1 = (r: { ok: boolean; error?: string; data?: any }) => { if (!r.ok) throw new Error(r.error || 'git did not do it'); return r.data; };
const first = HEADLESS ? null : firstRun({
  data: DATA, state, wake, dialog: process.platform === 'darwin' || !!process.env.DESK_TEST, slots: { claude: 'anthropic', codex: 'openai' },
  installed: () => { if (process.env.PASEO_BIN) return existsSync(process.env.PASEO_BIN); const s = engineStart(); return !s || s[0] === 'launchctl' || existsSync(s[0]) || (own ? own.theirs() || own.mine() : theirs(PLACES, APPS)); }, ...(own ? { own } : {}),
  ready: () => kindsNow(), keys: async () => (await keysState()).slots,
  useKey: async (slot, path) => keyProjects(slot, [...new Set([...(await keysState()).slots.find((x) => x.slot === slot)?.projects ?? [], path])]),
  fence: async (root) => {   // set up once, where no fence is yet; a level the owner chose stays
    try { await mayStart('', root); return; } catch (e) { if ((e as Error).message !== NO_BOOK) throw e; }
    await fenceDo({ op: 'setup' }, { host: '', root: join(DATA, 'Baker'), title: '' }, [], PORT, door.shut()); kept.delete('kinds ');
    if (root) await fenceDo({ op: 'set', level: 'fenced' }, { host: '', root, title: '' }, [], PORT, door.shut());   // it was on the list before the fence, so the setup wrote it down as open
    await mayStart('', root);
  },
  add: (path) => addProject({ path }, { host: '', title: '' }), clone: (url, into) => cloneProject({ url, into }, { host: '', title: '' }),
  ask: async () => (process.env.DESK_TEST ? readFile(process.env.FIRST_PICK ?? '', 'utf8').then((t) => t.trim(), () => '') : askFolder()),
  space: async (project, name) => said1(await git({ op: 'worktreeAdd', id: project, args: [name] }, (await state()).projects.filter((x) => x.machine === HERE))),
  unspace: async (project, space) => { said1(await git({ op: 'worktreeRemove', id: project, args: [space, true] }, (await state()).projects.filter((x) => x.machine === HERE))); },
  start: async ({ project, space, runtime, text, title }) => {
    const now = await state(), at = await placeOf(space, now.projects); if (!at || at.p.id !== project) throw new Error('unknown project');
    const its = (await projectsOf('')).find((x) => x.path === at.p.path); return begin(await pick({ runtime }), at.root, text, title, {}, '', its ? await workspaceAt(at.root, its.id, '') : '', true);
  },
  archive,
  ...(process.env.DESK_TEST && process.env.FIRST_TOY ? { toy: () => { try { return JSON.parse(readFileSync(process.env.FIRST_TOY!, 'utf8')); } catch { return {}; } } } : {}),   // a test says what is broken
});
// The Baker (baker-desk.ts): one, with many chats, on the machine the owner chose. An open page gives its list of actions and runs those of the screen; with several pages open, the newest one does.
const desks = new Set<ServerResponse>(), calls = new Map<string, (r: { ok: boolean; text: string }) => void>();
const tell = (to: ServerResponse, t: string, v?: unknown) => { to.write(`data: ${JSON.stringify({ t, v })}\n\n`); };
const bakers = await bakerDesk({
  data: DATA, port: PORT, headless: HEADLESS, here: HERE, rpc: fenceRpc, state: () => state() as never, agent: (id) => agentAt(id), mode: async (id) => String((await agentOf(id)).currentModeId ?? ''),
  rows: async (id, n) => (await chatOf(id, n)).entries ?? [], gone: async (id) => { await archive(id); }, move: async (id, to) => { const r = await goPress(id, { ...to, take: [] }), v = await goView(id); return { ...r, on: !!v?.on }; }, kinds: async (host) => (await kindsNow(host)).map((k) => k.runtime), far: (host, file, roots) => farBytes(host, file, roots), roots: (cwd, host) => showRoots(cwd, host),
  fenced: async (host, root) => { const l = await levelAt(host, root); if (!l) throw new Error('The fence on that machine does not answer'); return l !== 'open'; },
  begin: async (host, folder, text, title) => {
    const kinds = (await kindsNow(host)).filter((x) => x.ok), k = kinds.find((x) => x.runtime === 'claude') ?? kinds[0]; if (!k) throw new Error('No agent program can work there');
    return begin(await pick({ runtime: k.runtime }, host), folder, text, title, {}, host, '', true);   // its tools and its key come from the plugin alone: Paseo opens no chat that has a server of that name saved, and wants one saved for a rule about it
  },
  flow: {
    runs: () => briefs() as never, stop: async (id) => { await answerRun(id, '', { do: 'stop' }); pushRuns(); },
    start: async ({ project, space, text, build, review }) => {
      const now = await state(), at = await placeOf(space || `${project.id}-main`, now.projects); if (!at || at.p.id !== project.id) throw new Error('No such space in that project');
      const facts = await flowFacts({ chat: '', cwd: at.root }, at.host, now.projects), { card, why } = prepare({ id: 'baker', chat: '', text, build, review, cwd: at.root, at: Date.now() }, facts); if (!card) throw new Error(why || facts.blocked || 'It cannot start there');
      const r = await shipAt({ project: project.id, space: space || `${project.id}-main`, text, build: card.build, review: card.review }, now); pushRuns(); return { id: r.id, title: (r as { title?: string }).title ?? text.split('\n')[0]!.slice(0, 80) };
    },
  },
  lab: (p, b) => lab(b, { project: p.path, root: p.path }, PORT), engine: (m) => ask(m as { type: string }, 30000, ''),
  screen: {
    open: () => desks.size > 0, need: (c) => { for (const d of desks) tell(d, 'need', c); }, done: (card, allow) => { for (const d of desks) tell(d, 'done', { card, allow }); },
    call: (id, args) => as(THE_BAKER, id, '', () => new Promise<{ ok: boolean; text: string }>((done) => {
      const to = [...desks].at(-1), rid = randomUUID(); if (!to) { done({ ok: false, text: 'The Bakery is not open on a screen' }); return; }
      const late = setTimeout(() => calls.get(rid)?.({ ok: false, text: 'The desk did not answer' }), 45000);
      calls.set(rid, (r) => { clearTimeout(late); calls.delete(rid); done(r); }); tell(to, 'call', { rid, id, args });
    })).catch((e: Error) => ({ ok: false, text: e.message })),
  },
});
bakerGoes({ inside: bakers.inside, arrive: bakers.arrive, arrived: bakers.arrived });
// Spaces on another machine: what changed there, its files (a folder, or a search by what was typed), commit and push. Keep, Undo and fetch are not done there.
const farGit = async (b: any, p: Place, all: Place[]): Promise<{ ok: boolean; data?: unknown; error?: string }> => {
  const [one, two] = Array.isArray(b.args) ? b.args : [], known = () => farTrees(p, all), again = () => { kept.delete(`trees ${p.id}`); stale(p.machine); };
  if (b.op === 'status' || b.op === 'diff' || b.op === 'dir' || b.op === 'files') {
    const at = await placeOf(word(b.id, 300), all); if (!at?.host) throw new Error('unknown space');
    const changes = () => keep(`changes ${at.host} ${at.root}`, 2500, () => changesAt(at.root, at.host));   // the list and a file's diff, asked together, are one call
    if (b.op === 'dir') return { ok: true, data: await folderAt(at.root, typeof one === 'string' ? one.slice(0, 2000) : '', at.host) };
    if (b.op === 'files') return { ok: true, data: await findAt(at.root, typeof one === 'string' ? one.slice(0, 200) : '', at.host) };   // a search there, not the whole list
    if (b.op === 'diff') { const f = two === true ? undefined : (await changes()).find((x) => x.path === one); return { ok: true, data: { hunks: f?.hunks ?? [], whole: f?.whole ?? true } }; }
    const [st, ch] = await Promise.all([keep(`status ${at.host} ${at.root}`, 2500, () => statusAt(at.root, at.host)), changes()]);
    if (!st.git) return { ok: false, error: 'Not a git folder' };
    return { ok: true, data: { branch: st.branch, upstream: st.upstream || null, ahead: st.ahead, behind: st.behind, behindMain: st.behindMain, files: ch.map((f) => ({ path: f.path, staged: '', unstaged: f.letter })) } };
  }
  if (b.op === 'commit' || b.op === 'push') {
    const at = await placeOf(word(b.id, 300), all); if (!at?.host) throw new Error('unknown space');
    const said = b.op === 'commit' ? await commitAt(at.root, need(one, 20000, 'no message'), at.host) : await pushAt(at.root, at.host);
    kept.delete(`status ${at.host} ${at.root}`); kept.delete(`changes ${at.host} ${at.root}`);
    return said ? { ok: false, error: said } : { ok: true };
  }
  if (b.op === 'worktrees') return { ok: true, data: await known() };
  if (b.op === 'branches') return { ok: true, data: await branchesAt(p.path, p.machine) };
  if (b.op === 'worktreeAdd') {
    const name = need(one, 63, 'no name').trim(); if (!/^[A-Za-z0-9][\w.-]*$/.test(name)) throw new Error('bad name');
    const path = await addTree(p.path, name, word(two, 200), p.machine); again();
    return { ok: true, data: { id: (await known()).find((x) => x.path === path)?.id ?? '', path } };
  }
  if (b.op === 'worktreeRemove') {
    const w = (await known()).find((x) => x.id === one && !x.main); if (!w) throw new Error('unknown space');
    if (two === true && await dirtyAt(w.path, p.machine)) throw new Error("On another machine its changes can't be kept in the Trash yet, so it stays");   // node/trash.ts runs git on this Mac only
    await dropTree(w.path, p.path, two === true, p.machine); again();
    return { ok: true };
  }
  return { ok: false, error: 'It is on another machine' };
};
const atWork = async () => (await state()).agents.filter((a) => a.machine === HERE && (a.working || a.subs.some((x) => x.state === 'running' && x.kind !== 'shell'))).length;   // work on another machine does not keep this one awake
watchAgents(atWork);
const deskLine = (res: ServerResponse) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  desks.add(res); bakers.again(); tell(res, 'again');
  for (const c of bakers.pending()) tell(res, 'need', c);
  const beat = setInterval(() => res.write(':\n\n'), 25000);
  res.on('close', () => { clearInterval(beat); desks.delete(res); bakers.again(); });
};
const heard = (b: any) => {
  if (b?.t === 'catalog') bakers.page(b.v);
  else if (b?.t === 'result') calls.get(String(b.v?.rid))?.({ ok: b.v.ok === true, text: String(b.v.text ?? '') });
  else if (b?.t === 'answer') bakers.answer(b.v?.card, b.v?.allow);
};
const begin = async ({ provider, model, modeId, thinkingOptionId }: Awaited<ReturnType<typeof pick>>, cwd: string, text: string, title: string, more: object = {}, host = '', workspaceId = '', hand = false): Promise<string> => {
  // its program's plan is used up: the next one in the order starts it, with no more rights. The Baker's tools are its program's own: it is left as it is.
  // hand: the owner named this program just now (/live/start). A default (ticket, fork, Baker) still goes to the next.
  const to = hand || Object.keys(more).length ? null : await insteadOf({ runtime: provider, model }, rightsOf(provider, modeId ?? ''), host, cwd);
  if (to) ({ runtime: provider, model, mode: modeId, effort: thinkingOptionId } = to);
  const made = await ask({ type: 'create_agent_request', labels: {}, ...(workspaceId ? { workspaceId } : {}), ...(text ? { initialPrompt: text } : {}), config: { provider, cwd: cwd, ...(model ? { model } : {}), ...(modeId ? { modeId } : {}), ...(thinkingOptionId ? { thinkingOptionId } : {}), ...(title ? { title } : {}), ...more } }, 60000, host);
  if (!made.agentId) throw new Error('Paseo did not start it');
  live(made.agentId, host); if (text) startTurn(made.agentId, cwd, host); await settled(host);   // a folder's first agent makes it a project
  return made.agentId;
};
// A picture file: what its first bytes say it is, and only from the agent's own folder or a temporary one.
const picture = async (file: string, roots: string[] | null): Promise<{ type: string; data: Buffer } | null> => {
  const at = await realpath(file).catch(() => ''), in_ = roots && (await Promise.all(roots.map((r) => realpath(r).catch(() => '')))).filter(Boolean);
  if (!at || (in_ && !in_.some((r) => at.startsWith(r + sep)))) return null;
  const f = await open(at);
  try { const s = await f.stat(); if (!s.isFile() || s.size > 25e6) return null; const data = await f.readFile(), type = kindOf(data); return type ? { type, data } : null; } finally { await f.close(); }
};
// A file of a machine that is not this one, through its engine, whole: FAR bytes at most, null when it is not there. The engine is asked for it inside the root it lies in, so it refuses one that a link leads out of there.
const FAR = 25_000_000;
const farBytes = async (host: string, file: string, roots: string[]): Promise<Buffer | null> => {
  const at = posix.normalize(file), root = roots.filter((r) => r && at.startsWith(r.endsWith('/') ? r : r + '/')).sort((x, y) => y.length - x.length)[0]; if (!at.startsWith('/') || !root) return null;
  return takeFile(host, root, posix.relative(root, at), FAR).catch((e) => { if (/too large/i.test(String((e as Error)?.message))) throw new Error('Over 25 MB: open it on its own machine'); return null; });
};
// The page shows it, so it is a picture or it is nothing.
const farPicture = async (host: string, file: string, roots: string[]): Promise<{ type: string; data: Buffer } | null> => {
  const data = await farBytes(host, file, roots).catch(() => null), type = data ? kindOf(data) : '';
  return data && type ? { type, data } : null;
};
// What a chat may show: its own folder and the temporary ones.
const showRoots = (cwd: string, host: string): string[] => [cwd, ...(host ? ['/private/tmp', '/var/folders', '/private/var/folders'] : [tmpdir()]), '/tmp'];
// A player asks for a far file many times, a part each time: it is fetched once and kept a minute, two of them at most.
const farHeld = new Map<string, { at: number; data: Promise<Buffer | null> }>();
const madeOf = new Map<string, { v: string; made: Promise<{ pages: Page[]; pics: Pic[] }> }>();   // the html pages of a chat's messages and its pictures, read again when the chat went on
const madeBy = (a: any): Promise<{ pages: Page[]; pics: Pic[] }> => {
  const id = String(a.id), v = `${a.updatedAt} ${a.status}`, had = madeOf.get(id); if (had?.v === v) return had.made;
  const made = chatOf(id, 2000).then((p) => ({ pages: pagesIn(p.entries ?? []), pics: picturesIn(id, p.entries ?? [], p.hasOlder === true) })); made.catch(() => madeOf.delete(id));
  madeOf.delete(id); madeOf.set(id, { v, made }); while (madeOf.size > 4) madeOf.delete(madeOf.keys().next().value!);
  return made;
};
const pagesOf = (a: any): Promise<Page[]> => madeBy(a).then((m) => m.pages);
const farOnce = (key: string, get: () => Promise<Buffer | null>): Promise<Buffer | null> => {
  const now = Date.now(); for (const [k, f] of farHeld) if (now - f.at > 60000) farHeld.delete(k);
  let f = farHeld.get(key); if (!f) { farHeld.set(key, f = { at: now, data: get() }); f.data.catch(() => farHeld.delete(key)); while (farHeld.size > 2) farHeld.delete(farHeld.keys().next().value!); }
  return f.data;
};
// What a chat handed over: it is named by its id alone, so no path comes from the page. Of a kind the desk does not know it is given as bare bytes (media.ts).
const outHeld = async (id: string, out: string): Promise<{ held: Held; name: string } | null> => {
  const it = await agentAt(id); if (!it || !/^(out|page)-[0-9a-f]{16}$/.test(out)) return null;
  if (out.startsWith('page-')) { const p = (await pagesOf(it.a)).find((x) => x.id === out); return p ? { held: { ...bytesMedia(Buffer.from(p.source), true)!, type: '' }, name: p.name } : null; }
  const { dir, list } = await outputs(it.host, id), o = list.find((x) => x.id === out); if (!o || !dir.startsWith('/')) return null;
  if (!it.host) { const held = await openMedia(join(dir, out), [dir], true); return held && { held, name: o.name }; }
  const data = await farOnce(`${it.host} ${id} ${out}`, () => farBytes(it.host, posix.join(dir, out), [dir])), held = data && bytesMedia(data, true); return held ? { held, name: o.name } : null;
};
// Where the file of a picture of a chat lies, on the machine of that chat; null when it has none, or it is gone. What the chat named is held to the folders that /live/pic holds it to; the engine and Paseo looked at the others themselves.
const outAt = async (o: { id: string; from: string }, dir: string): Promise<string> => (await realpath(o.from).catch(() => '') === o.from ? o.from : join(dir, o.id));   // where the chat made it, or the copy when it is gone from there
const picFile = async (id: string, src: string): Promise<{ path: string; here: boolean } | null> => {
  const it = await agentAt(id); if (!it || !src) return null;
  const host = it.host, got = (path: string) => ({ path, here: !host }), cwd = host ? String(it.a.cwd ?? '') : full(String(it.a.cwd ?? '')), p = await chatOf(id, 2000), named = namedIn(id, p.entries ?? [], p.hasOlder === true, src); if (!named) return null;
  if ('out' in named) {
    const { dir, list } = await outputs(host, id), o = list.find((x) => x.id === named.out && /\.(png|jpe?g|gif|webp|svg)$/i.test(x.name)); if (!o) return null;
    return got(!host ? await outAt(o, dir) : await farPicture(host, o.from, [posix.dirname(o.from)]) ? o.from : posix.join(dir, o.id));
  }
  const at = posix.normalize(isAbsolute(named.path) ? named.path : join(cwd, named.path)), copy = host ? isAttachmentThere(at) : isAttachmentHere(at), held = named.by === 'chat' && !copy;
  const there = host ? await farPicture(host, at, held ? showRoots(cwd, host) : [posix.dirname(at)]) : copy ? await picture(await attachmentHere(at), null) : await picture(at, held ? showRoots(cwd, '') : null);
  return there && got(at);
};
const mediaOf = async (q: URLSearchParams): Promise<{ held: Held; name: string } | null> => {
  if (q.has('out')) return outHeld(q.get('id') ?? '', q.get('out')!);
  if (q.has('paper')) { const p = await book.file(q.get('paper')!), held = p && await openMedia(p.path, [join(DATA, 'uploads')]); return held ? { held, name: p!.name } : null; }   // of the job search
  const file = q.get('path') ?? ''; if (!file || file.includes('\0')) return null;
  let host = '', at = '', roots: string[] = [];
  if (q.has('space')) {
    const to = await placeOf(q.get('space')!, (await state()).projects); if (!to || isAbsolute(file)) return null;
    host = to.host; at = join(to.root, file); roots = [to.root];
  } else {
    const it = await agentAt(q.get('id') ?? ''); if (!it) return null;
    const cwd = it.host ? String(it.a.cwd ?? '') : full(String(it.a.cwd ?? '')); host = it.host; at = isAbsolute(file) ? file : join(cwd, file); roots = showRoots(cwd, host);
  }
  if (!host) { const held = await openMedia(at, roots); return held && { held, name: file }; }
  const data = await farOnce(host + ' ' + at, () => farBytes(host, at, roots)), held = data && bytesMedia(data); return held ? { held, name: file } : null;
};
const models = async (b: any) => {
  const k = (await kindsNow()).find((x) => x.runtime === b?.runtime); if (!k) throw new Error('unknown program');
  if (b.first !== undefined) { if (!k.models.includes(b.first)) throw new Error('no such model'); await setFirst(k.runtime, b.first, k.names[b.first] ?? b.first); }
  else {
    if (!Array.isArray(b.list) || b.list.length > 60) throw new Error('not a list');
    const list = b.list.map((m: any) => { const id = need(m?.id, 200, 'a model needs its id').trim(); if (!/^[\w.:/@[\]+-]+$/.test(id)) throw new Error(`${id.slice(0, 40)} is not a model id`); return { id, label: (word(m.label, 80) || id).replace(/[\u0000-\u001f\u007f]/g, ' ').trim() }; });
    await setAdded(k.runtime, list);
  }
  kept.delete('kinds ');
};
const jobs = async () => {
  if (!QUEUE) return [];
  const all = await Promise.all((await readdir(QUEUE)).map((d) => readFile(join(QUEUE, d, 'job.json'), 'utf8').then(JSON.parse, () => null)));
  return all.filter((j) => j && j.score >= MIN && /^https:\/\//.test(j.url));
};
const book = jobBook({ dir: DATA, radar: () => keep('jobs', 60000, jobs), take: async (id) => {   // a paper is a PDF by its first bytes, whatever its name says; from now on its copy is kept
  const u = ups.files.get(id) as { path?: string; fileName: string; size: number } | undefined; if (!u?.path) throw new Error('The file is gone. Add it again');
  const held = await openMedia(u.path, [DATA]); if (held) await shut(held); if (held?.type !== 'application/pdf') throw new Error('Not a PDF');
  await ups.sent([id]); return { path: join('uploads', id, basename(u.path)), name: u.fileName, size: u.size };
} });
// One of a chat: its PDF is a copy the engine made (jobtool.ts), and what is refused leaves no copy here.
const jobOf = async (c: Parameters<typeof chatJobs>[1] & { name: string }): Promise<string> => { let up = ''; try { return await as({ kind: 'agent', id: c.chat }, 'job', '', () => chatJobs(book, c, async () => up = (await ups.whole(c.name, 'application/pdf', await readFile(c.file))).id)); } finally { if (up) await ups.drop(up); } };
// The projects of this machine as the engine names them for a chat (projectAt there), and which of them may use the job search; also one that is on and no longer in the list.
const jobProjects = async () => { const { on } = await book.all(), all = new Map(on.map((p) => [p, basename(p)])); for (const p of (await read('')).projects) if (p.path) try { all.set(projectOf(real(p.path)), p.name); } catch { /* its folder is gone */ } return [...all].map(([path, name]) => ({ path, name, on: on.includes(path) })).sort((a, b) => a.name.localeCompare(b.name)); };

// The tests and builds of the chats and the workflows (results.ts), for the apps that may see them.
const results = resultsBook({
  chats: async () => { const { projects, agents } = await state(); return agents.map((a) => { const p = projects.find((x) => x.id === a.project); return { id: a.id, program: a.runtime, working: a.working, going: a.subs.filter((s) => s.kind === 'shell' && s.state === 'running').map((s) => s.id), touched: a.touched, space: spaceName(a.project, p?.title ?? '', p?.path ?? '', a.cwd) }; }); },
  read: async (id) => (await chatOf(id, 200)).entries ?? [],
  runs: async () => { const { projects } = await state(); return checksIn((r) => { const p = projects.find((x) => x.id === r.project) ?? projects.find((x) => x.path === r.main); return inRun(r, spaceName(basename(r.main), p?.title ?? '', r.main, r.root)); }); },
});
// The open pull requests of the projects (pulls.ts), asked for only while an app that may see them is open.
const farOf = (p: { machine: string }) => (p.machine === HERE ? '' : p.machine), pulls = pullsBook({ projects: async () => (await state()).projects, run: runHost, remote: (p) => remoteOf(p.path, farOf(p)), search: (p) => openPulls(p.path, farOf(p)), forge: (p) => forgeOf(p.path, farOf(p)) });
// The apps (apps.ts). A book of them that cannot be read stops none of the rest.
const apps = HEADLESS ? null : await appsIn({ data: DATA, mine: [homedir(), DATA], wrong: (id, words) => makes?.lacks(id, words), own: join(import.meta.dirname, '../apps'), log: note, notes: notes.old, run: runner((dir, files) => locked(dir, files, DATA, PORT)), net: netDoor({ shut: () => [PORT, DESK_PORT, PHONE_PORT, Number(process.env.DESK_PHONE_PORT) || PHONE_PORT, engineOf(paseoHome()).port, 6767] }), files: filesDoor({ home: homedir(), shut: () => [DATA, paseoHome(), join(import.meta.dirname, '..')] }), open: pulls.address, read: {
  pulls: pulls.pulls, 'pull-titles': pulls.titles,
  agents: async () => (await state()).agents.map((a: any) => ({ id: a.id, title: a.title, project: a.project, state: a.asks?.length ? 'waits' : a.working ? 'works' : 'idle' })), projects: async () => (await state()).projects.map((p) => ({ id: p.id, title: p.title })), checks: results.checks, 'check-lines': results.lines,
  usage: async () => {
    const s = await state().catch(() => null), local = s?.projects.filter((p) => p.machine === HERE).map((p) => p.path) ?? [];
    return usage!.view({ now: s && { working: s.agents.filter((a) => a.working).length, waiting: s.agents.filter((a) => a.asks?.length).length, failed: s.agents.filter((a) => a.failed).length }, trouble: await trouble(DATA), hosts: s && await reachedIn(local, PORT).then((l) => l && hostsIn(l), () => null) });
  },
} }).catch((e) => { console.error('apps:', (e as Error).message); return null; });
const makes: Makes | null = !apps ? null : await makesIn({ data: DATA, guide: join(import.meta.dirname, '../apps/MAKE.md'), apps, changed: () => { appsNews++; },
  start: async (cwd, text, title) => { const kinds = await kindsNow(), k = kinds.find((x) => x.runtime === 'claude') ?? kinds[0] ?? wrong('No agent program can work here'); return begin(await pick({ runtime: k.runtime }), cwd, text, title); },
  chat: async (id) => { const b = await read('').catch(() => null); if (!b) return { busy: true }; const a = b.agents.find((x) => x.id === id); return a ? { busy: ['running', 'initializing'].includes(a.status) || !!a.pendingPermissions?.length } : null; },   // Paseo is away: nothing is said meanwhile
  back: async (id) => { if (!(await archived('')).some((a) => a.id === id)) return false; await unarchive(id); await settled(''); return true; },
  say: async (id, text) => { await ask({ type: 'send_agent_message_request', agentId: id, text, messageId: randomUUID(), activeTurnBehavior: 'queue' }, 60000); stale(''); },
}).catch((e) => { console.error('make:', (e as Error).message); return null; });
const ownSetup = !apps ? null : await setupIn(DATA).catch((e) => { console.error('setup:', (e as Error).message); return null; });
const presets: Presets | null = !apps || !ownSetup ? null : await presetsIn({ data: DATA, setup: ownSetup, agents: async () => (await kindsNow().catch(() => [])).filter((k) => k.ok).map((k) => k.runtime).filter((r) => Object.hasOwn(AGENTS, r)), own: join(import.meta.dirname, '../presets'), apps, recipes: { all: recipes, save: (l) => { saveRecipe('*', l); }, drop: () => dropRecipe('*') },
  names: async () => { const s = await state(); return [...s.projects.map((p) => p.title), ...s.machines.map((m) => m.title), homedir(), userInfo().username]; },
}).catch((e) => { console.error('presets:', (e as Error).message); return null; });
// Make, change and share an app, and everything of presets. What a file holds comes as its text: the page read it, or it was picked in the system's dialog.
const makeOps: Record<string, (b: any) => Promise<unknown>> = {
  make: (b) => (makes ?? wrong('Not here')).make(b.what), change: (b) => (makes ?? wrong('Not here')).change(b.app),
  error: async (b) => { makes?.error(word(b.app, 100), b); return null; }, share: (b) => apps!.share(word(b.app, 100)),
  preset: (b) => (presets ?? wrong('Not here')).press({ ...b, op: b.do }),
};
const door = makeDoor(DATA, BACK_KEY, !!process.env.DESK_TEST && process.env.DESK_DOOR !== 'shut'), push: ReturnType<typeof phonePush> | null = HEADLESS ? null : phonePush({ data: DATA, phones: () => phone!.phones(), state: shown, use: process.env.DESK_TEST ? undefined : macUse });
const phone: ReturnType<typeof phoneDoor> | null = push && phoneDoor({ data: DATA, desk: PORT, pass: door.pass, own: { push: push.own }, gone: push.gone, port: Number(process.env.DESK_PHONE_PORT) || undefined, name: process.env.BAKERY_PHONE_NAME, docs: true, note: seen.note,
  terms: phoneTerms({ root: async (space) => { const at = await placeOf(space, (await state()).projects); if (!at || at.host) throw new Error('unknown space'); return at.root; } }) });   // a space on another machine has no terminal on a phone
const site = siteOf(process.env.BAKERY_SITE), line = phone && site ? lineOut({ data: DATA, site, name: process.env.BAKERY_NAME || hostname().replace(/\.(local|lan)$/, ''), system: ({ darwin: 'macOS', win32: 'Windows', linux: 'Linux' } as Record<string, string>)[process.platform] ?? 'Other', over: phone.over, note: seen.note }) : null;
const entry = process.env.BAKERY_WEB === '1' && !HEADLESS ? webDoor(DATA) : null;   // a server without a screen: a browser comes in by a link made there (enter.ts)
const dev = createDevServer(join(import.meta.dirname, '../client'));
export const server = createServer(async (req, res) => {
  const path = URL.parse(req.url ?? '/', 'http://localhost')?.pathname ?? '', host = req.headers.host ?? ''; let why = '';
  res.on('close', () => { if (why || res.statusCode === 401 || res.statusCode === 403) seen.note({ door: 'desk', event: 'refused', why: why || (res.statusCode === 401 ? 'unauthorized' : path === '/mcp' ? 'forbidden' : 'wrong origin'), method: req.method, path: pathOf(req.url) }); });   // the papers and the Baker's tools say no by themselves, each in one way
  if (!path) { why = 'not an address'; res.writeHead(400).end(); return; }   // such as `//`: to throw here would end the desk
  if (path === '/mcp') { bakers.handle(req, res); return; }   // its own door: loopback, no browser, and only the key of a chat of the Baker's, on the machine where the Baker lives
  const self = path.startsWith('/live/') && bakers.own(req);   // the Baker's hands, in this same process
  if (HEADLESS && !self && !(path.startsWith('/live/') && Object.hasOwn(req.method === 'GET' ? GETS : req.method === 'POST' ? POSTS : {}, path.slice('/live/'.length)))) { why = 'not on the list'; res.writeHead(404).end(); return; }   // the calls on the door's list and no other
  if (!path.startsWith('/live/')) { res.setHeader('X-Frame-Options', 'SAMEORIGIN'); dev.emit('request', req, res); return; }
  let told = (_code: number, _body: any) => { /* only what a page asks to be done is written down */ };
  const end = (code: number, body: unknown) => { if (code === 403) why = String((body as { error?: string }).error); told(code, body); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
  if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}` && !entry?.host(host)) return end(403, { error: 'wrong host' });   // no other site's name may point here
  if (entry && path === '/live/enter' && req.method === 'GET') return entry.enter(req, res);
  if (!self && !door.lets(req) && !entry?.lets(req)) return path === '/live/mac' && req.method === 'GET' ? end(200, { pid: process.pid, ...(process.env.BAKERY_APP ? { app: process.env.BAKERY_APP } : {}) }) : end(403, { ok: false, error: entry ? ENTER : `Open ${process.env.BAKERY_NAME ?? 'Bakery OS'}` });   // the number alone tells control.ts that this server is up
  try {
    if (path === '/live/docs') return await docs.serve(req, res, `http://${host}`);
    if (path === '/live/notes') return await notes.serve(req, res, `http://${host}`);
    if (path === '/live/data') return await looks.serve(req, res, `http://${host}`);
    if (path === '/live/slides') return await decks.serve(req, res, `http://${host}`);
    if (path === '/live/solids') return await builds.serve(req, res, `http://${host}`);
    if (path === '/live/designs') return await sketches.serve(req, res, `http://${host}`);
    if (path === '/live/boards') return await boards.serve(req, res, `http://${host}`);
    if (path === '/live/sheets') return await sheets.serve(req, res, `http://${host}`);
    if (req.method === 'GET' && path === '/live/state') { isOpen(String(req.headers['x-open'] ?? '').split(',')); return end(200, { ...await shown(), phones: phone?.news() ?? [], ...(line ? { line: true } : {}), opens: opensNow(), ...(await first?.hello() ? { hello: true } : {}) }); }
    if (req.method === 'GET' && path === '/live/first') return first ? end(200, await first.get(new URL(req.url!, 'http://localhost').searchParams.has('old'))) : end(404, { error: 'not found' });
    if (HEADLESS && (path === '/live/jobs' || path === '/live/job')) return end(404, { ok: false, error: 'Jobs are not on this machine' });   // one book of them, on the MacBook
    if (req.method === 'GET' && path === '/live/jobs') {
      const q = new URL(req.url!, 'http://localhost').searchParams, id = q.get('id');
      try {
        if (q.has('projects')) return end(200, await jobProjects());
        if (id) { const j = await book.one(id); return j ? end(200, j) : end(404, { error: 'No such job' }); }
        const all = await book.all(); if (q.get('v') === all.v) { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); return; }
        return end(200, all);
      } catch (e) { return end(500, { error: (e as Error).message.slice(0, 200) }); }
    }
    if (req.method === 'GET' && path === '/live/tickets') {
      const { tool, project } = await ticketTool(); if (!tool) return end(404, { error: 'no tickets here' });
      let error = ''; try { await ticketsNow(tool); } catch { error = 'Jira did not answer'; }
      return end(200, { project: (await state()).projects.some((p) => p.id === project) ? project : '', list: lastTickets, ...(error ? { error } : {}) });
    }
    if (req.method === 'GET' && path === '/live/calendar') {
      const q = new URL(req.url!, 'http://localhost').searchParams, from = Number(q.get('from')), to = Number(q.get('to'));
      return from > 0 && to > from && to - from <= 8 * 864e5 ? end(200, await calendar(from, to)) : end(400, { error: 'no such time' });
    }
    if (req.method === 'GET' && path === '/live/apps') return apps ? end(200, { ...apps.list(), made: makes?.list(), presets: presets?.list() }) : end(500, { error: 'The apps cannot be read' });
    if (req.method === 'GET' && path === '/live/models') return end(200, await addedModels(word(new URL(req.url!, 'http://localhost').searchParams.get('runtime'), 60)));
    if (req.method === 'GET' && path === '/live/turn') {
      const q = new URL(req.url!, 'http://localhost').searchParams, id = q.get('id') ?? '';
      if (!await agentAt(id)) return end(404, { error: 'no such agent' });
      return turnDiff(id, q.get('k') ?? '', q.get('path') ?? '', q.get('sha') ?? '').then((diff) => end(200, { diff }), (e) => end(404, { error: e instanceof Error ? e.message : String(e) }));
    }
    if (req.method === 'GET' && path === '/live/pic') {
      const q = new URL(req.url!, 'http://localhost').searchParams, key = q.get('key'), kept_ = key ? picOf(key) : undefined, file = q.get('path') ?? '', at_ = key ? null : await agentAt(q.get('id') ?? ''), a = at_ && { id: at_.a.id, cwd: at_.host ? String(at_.a.cwd ?? '') : full(String(at_.a.cwd ?? '')) };
      const host = kept_ ? kept_.host ?? '' : a ? homeOf(a.id) : '', at = kept_?.path ?? (a && file ? (isAbsolute(file) ? file : join(a.cwd, file)) : ''), roots = kept_?.path ? null : showRoots(a?.cwd ?? '', host);
      const saw = !kept_ && !!at && (host ? isAttachmentThere(at) : isAttachmentHere(at)), there = posix.normalize(at);   // Paseo's copy of what the agent saw, and nothing else of its home
      let p = kept_?.data ? { type: kept_.type, data: kept_.data } : !at ? null : host ? await farPicture(host, saw ? there : at, saw || !roots ? [posix.dirname(there)] : roots) : saw ? await picture(await attachmentHere(at), null) : await picture(at, roots);
      if (!p) return end(404, { error: 'no such picture' });
      if (q.get('width') === '780') p = await phonePicture(p, 780);
      res.writeHead(200, { 'Content-Type': p.type, 'Cache-Control': 'private, max-age=60', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': PICTURE_POLICY });
      res.end(p.data); return;
    }
    if (req.method === 'GET' && path === '/live/media') {
      const q = new URL(req.url!, 'http://localhost').searchParams, page = q.get('page'), got = await mediaOf(q).catch((e) => String((e as Error).message));
      if (typeof got === 'string') return end(413, { error: got }); if (!got) return end(404, { error: 'Not found, or no sound, video, picture or PDF' });
      if (page === null) return await giveMedia(req, res, got.held, { name: got.name, save: q.has('save') });
      if (got.held.type !== 'application/pdf' || !/^[1-9]\d{0,4}$/.test(page)) { await shut(got.held); return end(404, { error: 'no such page' }); }
      return await givePage(res, got.held, Number(page));
    }
    if (req.method === 'GET' && path === '/live/pictures') {
      const q = new URL(req.url!, 'http://localhost').searchParams, it = await agentAt(q.get('id') ?? ''); if (!it) return end(404, { error: 'no such agent' });
      const { pics } = await madeBy(it.a); if (q.has('seen')) opens.looked(String(it.a.id));
      return end(200, { list: pics });
    }
    if (req.method === 'GET' && path === '/live/outputs') {
      const id = new URL(req.url!, 'http://localhost').searchParams.get('id') ?? '', it = await agentAt(id); if (!it) return end(404, { error: 'no such agent' });
      let error = ''; const no = () => { error = 'Not all could be read'; return []; }, [files, pages] = await Promise.all([outputs(it.host, id).then((o) => o.list, no), pagesOf(it.a).catch(no)]);
      return end(200, { here: !it.host, ...(error ? { error } : {}), list: newest(files.map(({ from: _, ...o }): Out => o), pages.map(({ source: _, ...p }): Out => p)) });
    }
    if (req.method === 'GET' && path === '/live/show') {
      const q = new URL(req.url!, 'http://localhost').searchParams, id = q.get('id') ?? '', k = q.get('k') ?? '';
      const it = await agentAt(id); if (!it) return end(404, { error: 'no such agent' });
      const got = await showBytes(it.host, id, k).catch(() => null), data = typeof got?.data === 'string' ? Buffer.from(got.data, 'base64') : null, type = typeof got?.type === 'string' ? got.type : '';
      if (!data || !type) return end(404, { error: 'Picture is gone' });
      const p = q.get('width') === '780' ? await phonePicture({ type, data }, 780) : { type, data };
      res.writeHead(200, { 'Content-Type': p.type, 'Cache-Control': 'private, max-age=60', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': PICTURE_POLICY });
      res.end(p.data); return;
    }
    if (req.method === 'GET' && path === '/live/mac') return end(200, await mac(atWork));
    if (req.method === 'GET' && path === '/live/power') return end(200, await power());
    if (req.method === 'GET' && path === '/live/kinds') { const m = new URL(req.url!, 'http://localhost').searchParams.get('machine') ?? ''; return end(200, await kindsNow((await hostAt(m === HERE ? '' : m))?.id ?? '')); }
    if (req.method === 'GET' && path === '/live/keys') {   // the Keys window: which projects of this Mac are on a key, and whether its engine holds it. Never a key
      const [k, now] = await Promise.all([keysState().catch((e) => ({ error: (e as Error).message.slice(0, 200) })), state()]);
      return end(200, { ...k, projects: now.projects.filter((p) => p.machine === HERE && p.path).map((p) => ({ id: p.id, title: p.title, path: p.path })) });
    }
    if (req.method === 'GET' && path === '/live/never') return end(200, await neverBook());
    if (req.method === 'GET' && path === '/live/toolkit') {
      const q = new URL(req.url!, 'http://localhost').searchParams, m = q.get('machine') ?? HERE, id = q.get('project') ?? '', p = id ? (await state()).projects.find((x) => x.id === id) : undefined, h = m === HERE ? undefined : await hostAt(m);
      if ((id && p?.machine !== m) || (m !== HERE && !h)) return end(404, { error: 'It is not on the desk any more' }); if (h && !h.online) return end(200, { error: `${h.label} is away` });
      return end(200, await toolkit({ host: h?.id ?? '', root: p?.path ?? '', programs: (await kindsNow(h?.id ?? '')).filter((k) => k.ok).map((k) => ({ by: k.runtime, model: k.model })), fresh: q.has('fresh') }).catch((e) => ({ error: String((e as Error)?.message ?? e).slice(0, 200) })));
    }
    if (req.method === 'GET' && path === '/live/chat') {
      const q = new URL(req.url!, 'http://localhost').searchParams, id = q.get('id') ?? '';
      const it = await agentAt(id); if (!it) return end(404, { error: 'no such agent' });
      if (it.host && !(await hostAt(it.host))?.online) { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); return; }   // its machine is away: the chat stays as it was, and nothing knocks there every second
      if (q.get('sub')) { const s = await subChat(id, q.get('sub')!); if (q.get('v') === s.v) { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); return; } return end(200, s); }
      const before = Math.ceil(Number(q.get('before')) || 0);
      if (before > 0) {   // a phone (n) gets shorter pages, for a slow line
        const [p, turns] = await Promise.all([chatOf(id, q.has('n') ? 60 : undefined, { epoch: (q.get('epoch') ?? '').slice(0, 200), seq: before }), turnsOf(id)]);
        keeper.annotate(id, String(p.epoch ?? ''), p.entries ?? [], false);
        const c = chatView(p, undefined, turns, [...answers.entries(id, String(p.epoch ?? ''))], before, await thoughts(it.host, id, p));
        return end(200, { epoch: c.epoch, cwd: c.cwd, entries: c.entries, hasOlder: p.hasOlder === true });
      }
      const n = q.has('n') ? Math.max(30, Math.min(3000, Math.floor(Number(q.get('n')) || 30))) : undefined;
      const [{ v: p, at: start, calm }, { v: queue }, turns] = await Promise.all([held(id, 'chat', () => chatOf(id, n), String(n ?? '')), held(id, 'queue', () => queueOf(id)), turnsOf(id)]);
      picsLook(id, p, it.a.createdAt, began.get(id));
      const known = [...last.values()].flatMap((x) => x.agents.map((a) => ({ id: String(a.id), title: String(a.title || ''), lead: String(a.labels?.['paseo.parent-agent-id'] ?? ''), asks: [] })));
      await soon(answers.watch(known, async (x) => (x === id ? readChat(p, start) : tailOf(x)), id));
      keeper.annotate(id, String(p.epoch ?? ''), p.entries ?? [], p.agent?.status === 'running', p.agent?.lastUsage?.contextWindowUsedTokens);   // the numbers of a Compacted row
      const c = { ...chatView(p, queue, turns, [...answers.entries(id, String(p.epoch ?? ''))], Infinity, await thoughts(it.host, id, p, calm)), hasOlder: p.hasOlder === true, subs: await held(id, 'subs', () => subsOf(id)).then((x) => x.v, (): Sub[] => []), wait: await waitOf(id), wrote: '' };   // read after the chat: a turn that is over never hides a subagent it just started
      const price = await priced(id, String(p.agent?.provider ?? ''), it.host, last.get(it.host)?.agents ?? []).catch(() => null), goon = await goView(id).catch(() => null);
      Object.assign(c, { price, goon }); c.v += `|${price?.line ?? ''}|${price?.tip ?? ''}|${goon?.id ?? ''}|${goon?.said ?? ''}|${goon?.on ? 1 : 0}`;
      if (n) c.v += `|${n}|${p.hasOlder === true}`;
      c.asks = answers.shown(c.asks); c.wrote = answers.wrote(id, c.asks[0]?.id); c.v += `|${c.asks.length}|${c.wrote}`;
      const net = [...cardsFor(id), ...toolAsks(it.host, id), ...gateAsks(it.host, id), ...cardsOf(papers, (chat) => inProject.get(chat), await bakerId(), ofBaker).get(id) ?? []];   // a workflow card first: a pane shows one card at a time, and this one is the owner's to press
      c.asks.push(...net); c.v += net.map((q) => (q.kind === 'paper' ? `${q.id} ${q.title}` : q.id)).join('|');
      c.v += c.subs.map((x) => `|${x.id} ${x.state}`).join('') + `|${c.wait}`;
      const program = String(p.agent?.provider ?? ''), compaction = { compact: await keeper.can(id, program), compactAt: runsAt(program, await compactOwn(it.host, id, 300)), rules: keeper.count(id) };
      Object.assign(c, compaction); c.v += `|${compaction.compact}|${compaction.compactAt}|${compaction.rules}|${c.entries.map((e: any) => (e.item?.type === 'compaction' ? e.item.postTokens ?? '' : '')).join('')}`;
      isOpen([id]); if (news.quiet(id) || retire.quiet(id)) { c.working = false; c.failed = false; c.v += '|quiet'; }   // a save turn the desk asked for shows no work
      if (q.get('v') === c.v) { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); return; }
      return end(200, c);
    }
    if (req.method === 'GET' && path === '/live/holds') { const q = new URL(req.url!, 'http://localhost').searchParams, x = await holdsNow(q.get('chat') ?? ''); if (q.get('v') === x.v) { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); return; } return end(200, x); }
    if (req.method === 'GET' && path === '/live/can') return end(200, await dictation.state());
    if (req.method === 'GET' && path === '/live/profiles') return end(200, await profiles());
    if (req.method === 'GET' && path === '/live/rules') { const id = new URL(req.url!, 'http://localhost').searchParams.get('id') ?? ''; return end(200, keeper.list(id)); }
    if (req.method === 'GET' && path === '/live/compactat') { const id = new URL(req.url!, 'http://localhost').searchParams.get('id') ?? ''; if (!await agentAt(id)) return end(404, { error: 'no such agent' }); return end(200, await compactChoices(id).catch((e) => ({ error: String((e as Error).message).slice(0, 200) }))); }
    if (req.method === 'GET' && path === '/live/commands') { const id = new URL(req.url!, 'http://localhost').searchParams.get('id') ?? ''; if (!await agentAt(id)) return end(404, { error: 'no such agent' }); return end(200, await keep(`commands ${id}`, 60000, () => commandsOf(id))); }
    if (req.method === 'GET' && path === '/live/archived') {
      const now = await state(), p = now.projects.find((x) => x.id === new URL(req.url!, 'http://localhost').searchParams.get('project')); if (!p) return end(200, []);
      const host = p.machine === HERE ? '' : p.machine, m = { id: host, label: now.machines.find((x) => x.id === p.machine)?.title ?? '' }, all = await archived(host), own = shape(now.projects.filter((x) => x.machine === p.machine).map((x) => ({ id: '', name: x.title, path: x.path })), all, m).agents;
      return end(200, all.filter((a) => own.find((o) => o.id === a.id)?.project === p.id));
    }
    if (req.method === 'GET' && path === '/live/term') { if (req.headers.origin && req.headers.origin !== `http://${host}`) return end(403, { error: 'wrong origin' }); listen(res); greet(res); return; }
    if (req.method === 'GET' && path === '/live/desk') { if (req.headers.origin && req.headers.origin !== `http://${host}`) return end(403, { error: 'wrong origin' }); return deskLine(res); }
    const act = req.method === 'POST' ? path.slice('/live/'.length) : '', called = /^app\/([\w.-]{1,64})\/([\w.-]{1,64})$/.exec(act);   // called: one call of an app, [, its id, the call]
    if (['opened', 'start', 'term', 'git', 'services', 'file', 'issues', 'upload', 'dictate', 'unarchive', 'profiles', 'reveal', 'job', 'ticket', 'calendar', 'baker', 'desk', 'mac', 'paseo', 'models', 'addproject', 'cloneproject', 'newproject', 'folders', 'sidebar', 'dropproject', 'lab', 'run', 'fence', 'never', 'retire', 'phone', 'line', 'answered', 'outside', 'check', 'moveto', 'apps', 'first'].includes(act) || called || Object.hasOwn(acts, act)) {
      const raw = act === 'upload' && req.headers['content-type'] === 'application/octet-stream';   // no form can send this type either, and another site's page must ask first
      if (req.headers.origin !== `http://${host}` || (!raw && !/^application\/json/.test(req.headers['content-type'] ?? ''))) return end(403, { error: 'wrong origin' });
      if (raw) {
        const q = new URL(req.url!, 'http://localhost').searchParams;
        told = (code) => note(THE_OWNER, 'upload', '', code < 400);
        try { return end(200, { ok: true, data: await ups.stream(q.get('name'), q.get('type'), req) }); } catch (e) {
          if (req.socket.destroyed) return;   // cut off or taken back: nobody hears an answer
          res.setHeader('Connection', 'close'); return end(413, { ok: false, error: (e as Error).message.slice(0, 200) });
        }
      }
      const most = ['send', 'switch', 'upload', 'dictate'].includes(act) ? 45e6 : act === 'file' || act === 'job' ? 9e6 : act === 'apps' ? MOST_TEXT * 1.3 : called ? 2e6 : 250000, parts: Buffer[] = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > most) return end(413, { ok: false, error: 'too big' }); parts.push(c); }
      const body = Buffer.concat(parts).toString();
      let b: any; try { b = JSON.parse(body); } catch { b = null; }
      if (called) { try { return end(200, { ok: true, data: await (apps ?? wrong('The apps cannot be read')).call(called[1]!, called[2]!, b, b?.by === 'baker' ? THE_BAKER : THE_OWNER) }); } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 300) }); } }   // whose it is, the address says; whether it may, and the line in the log: apps.ts
      const sub = b?.op ?? b?.do, what = typeof sub === 'string' ? `${act}.${sub}` : act, whose = act === 'job' && b?.baker === true ? THE_BAKER : THE_OWNER, on = b?.id ?? b?.project ?? '';
      if (loud(act, sub)) told = (code, r) => note(whose, what, on, code < 400 && r?.ok !== false, r?.error);
      if (!may(whose, what, String(on))) return end(403, { ok: false, error: 'Not allowed' });
      // The test machines of a space, and the tab of one: on the machine where the space is, whichever that is. op 'test': look, open, end
      if (act === 'term' && (b?.op === 'test' || (b?.op === 'open' && b.test !== undefined))) try {
        const now = await state(), at = await placeOf(word(b.space ?? b.place, 300), now.projects), m = at?.host ? now.machines.find((x) => x.id === at.host) : undefined;
        if (!at || (at.host && !m)) throw new Error('unknown space'); if (m && !m.online) throw new Error(`${m.title} is away`);
        if (b.op === 'test') { if (!['look', 'open', 'end'].includes(b.do)) throw new Error('unknown call'); if (b.test !== undefined && !/^t-[0-9a-f]{8}$/.test(word(b.test, 20))) throw new Error('unknown test machine'); return end(200, { ok: true, data: await testDo(at.host, at.root, { do: b.do, ...(b.kind === undefined ? {} : { kind: word(b.kind, 20) }), ...(b.test === undefined ? {} : { id: word(b.test, 20) }) }) }); }
        const test = word(b.test, 20); if (!/^t-[0-9a-f]{8}$/.test(test)) throw new Error('unknown test machine');
        if (at.host) { if (typeof b.id !== 'string' || !/^[\w:/.-]{1,120}$/.test(b.id) || ![b.cols, b.rows].every((v) => Number.isInteger(v) && v > 0 && v <= 1000)) throw new Error('bad terminal'); return end(200, await farOpen(b, { host: at.host, root: at.root, project: at.p.path, label: m!.title, test })); }
        const { file } = await testDo('', at.root, { do: 'tab', id: test }).catch(async (e) => { if (await shellOf(b.id)) return { file: '/usr/bin/false' }; throw e; });   // one that runs is only looked at again; whatever happens, never a shell of this Mac
        if (!file) throw new Error('unknown test machine'); return end(200, term({ ...b, cwd: at.root, shell: file }));
      } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 200) }); }
      if (act === 'term' && b?.space === undefined && b?.op === 'open') {   // a shell of this Mac: behind its space's fence, or the owner's own (own). One that runs already goes on as it was started
        try { const f = await shellOf(b.id) ?? await shellFor(b.cwd, b.own === true), r = term(f.shell ? { ...b, shell: f.shell } : b); return end(200, r.ok && f.fence ? { ok: true, data: { fence: f.fence } } : r); } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 200) }); }
      }
      if (act === 'term' && b?.space === undefined) return end(200, term(b));
      if (act === 'term') {   // a shell of a space on another machine: there, in its folder (far-term.ts). Never one of this Mac in its place
        if (typeof b.id !== 'string' || !/^[\w:/.-]{1,120}$/.test(b.id)) return end(200, { ok: false, error: 'bad terminal id' });
        if (b.op !== 'open') return end(200, farTerm(b));
        if (![b.cols, b.rows].every((v) => Number.isInteger(v) && v > 0 && v <= 1000)) return end(200, { ok: false, error: 'bad size' });
        const now = await state(), at = await placeOf(word(b.space, 300), now.projects), m = at?.host ? now.machines.find((x) => x.id === at.host) : undefined;
        if (!at?.host || !m) return end(200, { ok: false, error: 'unknown space' });
        if (!m.online) return end(200, { ok: false, error: `${m.title} is away` });
        return end(200, await farOpen(b, { host: at.host, root: at.root, project: at.p.path, label: m.title }));
      }
      if (act === 'mac') { try { return end(200, { ok: true, data: await macDo(b) }); } catch (e) { return end(200, { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : 'It did not work' }); } }   // these work while Paseo is down
      if (act === 'apps' && b?.op === 'choose') {   // what an app may see: the path comes from the system's dialog, never from the page (a test desk opens none)
        try {
          const l = apps ?? wrong('The apps cannot be read'), a = l.list().apps.find((x) => x.id === b.id), r = a?.rights.find((x) => x.on && x.pick && x.right.slice(6) === b.name) ?? wrong('It did not ask for that');
          const path = process.env.DESK_TEST ? word(b.path, 2000) : await askFolder(`${a!.title}: ${r.words}`, r.pick); return end(200, { ok: true, data: path ? await l.press({ op: 'choose', id: a!.id, name: b.name, path }) : null });
        } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 300) }); }
      }
      if (act === 'apps' && typeof b?.op === 'string' && Object.hasOwn(makeOps, b.op)) { try { return end(200, { ok: true, data: await makeOps[b.op]!(b) }); } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 300) }); } }
      if (act === 'apps') { try { const own = b?.op === 'look' && !!(b.own || b.made || b.pack), from = b?.op === 'look' && !own ? word(b.path, 2000).trim() || await askFolder('App') : ''; return end(200, { ok: true, data: b?.op === 'look' && !own && !from ? null : await (apps ?? wrong('The apps cannot be read')).press({ ...b, path: from }) }); } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 300) }); } }
      if (act === 'phone') { try { if (b?.op === 'front') { push?.front(b.there === true); return end(200, { ok: true }); } return end(200, { ok: true, data: await phone!.act(b) }); } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 300) }); } }
      if (act === 'line') { try { return end(200, { ok: true, data: await (line ?? wrong('No website is set')).act(b) }); } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 200) }); } }
      if (act === 'upload' && typeof b?.drop === 'string') { await ups.drop(b.drop); return end(200, { ok: true }); }
      if (act === 'opened') return end(200, { ok: true, data: opens.opened(String(b?.id ?? ''), b?.at) });
      if (act === 'answered') { answers[b?.mine === true ? 'mine' : 'shut'](String(b?.id ?? '')); return end(200, { ok: true }); }
      if (act === 'job') { try { return end(200, { ok: true, data: await book.act(b, b?.baker === true ? BAKER : OWNER) }); } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 200), ...(e instanceof Changed ? { now: e.now } : {}) }); } }
      if (act === 'keys') {   // the projects of this Mac on a key, by their ids on the page; one not here is left out
        const here = (await state()).projects.filter((p) => p.machine === HERE && p.path), ids = Array.isArray(b?.projects) ? b.projects.map(String) : [];
        try { return end(200, await keyProjects(word(b?.slot, 64), here.filter((p) => ids.includes(p.id)).map((p) => p.path!))); } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 200) }); }
      }
      if (act === 'calendar') { try { await setCalendar(b); return end(200, { ok: true }); } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 200) }); } }
      if (act === 'desk') { heard(b); return end(200, { ok: true }); }
      if (act === 'first' && first) return end(200, await first.act(b));   // it works while Paseo is down
      if (act === 'paseo' && own?.mine()) { woke = 0; wake(); return end(200, { ok: true }); }   // ours has no app to open
      if (act === 'paseo') return end(200, await new Promise((done) => execFile('open', ['-a', 'Paseo'], { timeout: 10000 }, (e) => done(e ? { ok: false, error: 'Paseo is not installed' } : { ok: true }))));   // it works while Paseo is down
      if (Object.hasOwn(acts, act)) {   // on one agent: the other lists and the other machines are not looked at first
        const it = await agentAt(word(b?.id, 100)); if (!it) return end(404, { ok: false, error: 'no such agent' });
        try {
          const h = await hostAt(it.host); if (it.host && !h?.online) throw new Error(`${h?.label ?? 'Its machine'} is offline`);
          if (act === 'send' || act === 'switch') { await retire.spoke(it.a.id); news.spoke(it.a.id); }
          if (act === 'attention') news.looked(it.a.id);
          const data = act === 'answer' ? await pressed(b, it.a.id, it.host, req.headers[BY]) : await acts[act]!(b, it.a.id);
          stale(it.host);
          return end(200, { ok: true, ...(['fork', 'gofresh', 'compact', 'rules', 'queued'].includes(act) ? { data } : {}) });
        } catch (e) { return end(200, { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : 'Paseo did not do it' }); } finally { changed(it.a.id); }
      }
      const now = await state();
      const away = (machine: string | undefined) => { const m = now.machines.find((x) => x.id === machine); if (m && !m.online) throw new Error(`${m.title} is offline`); };
      const chosen = (): Machine => { const m = now.machines.find((x) => x.id === (b?.machine || HERE)); if (!m) throw new Error('unknown machine'); away(m.id); return { host: m.id === HERE ? '' : m.id, title: m.title }; };
      try {
        if (act === 'retire') { await save('retire.json', JSON.stringify({ when: whenOf(b?.when) })); return end(200, { ok: true }); }
        if (act === 'models') { await models(b); return end(200, { ok: true }); }
        if (act === 'git') {
          const id = word(b?.id, 300), p = now.projects.filter((x) => x.machine !== HERE && (id === x.id || id.startsWith(`${x.id}-`))).sort((x, y) => y.id.length - x.id.length)[0];
          if (!p) return end(200, await git(b, now.projects.filter((x) => x.machine === HERE)));
          away(p.machine); return end(200, await farGit(b, p, now.projects));
        }
        if (act === 'services') {
          const at = await placeOf(word(b?.id, 300), now.projects); if (!at) return end(200, { ok: false, error: 'unknown space' });
          away(at.host);
          const own = now.projects.filter((x) => x.machine === HERE), roots = at.host ? [] : [...own.map((x) => x.path), ...((await keep(`spaces ${at.p.id}`, 5000, () => trees(at.p, own))).data ?? []).map((x) => x.path)];
          return end(200, { ok: true, data: await services(b, { host: at.host, label: now.machines.find((x) => x.id === at.p.machine)?.title ?? '', root: at.root, project: at.p.path, name: basename(at.p.path), roots, space: at.root === at.p.path ? basename(at.p.path) : `${basename(at.p.path)}_${basename(at.root)}` }) });
        }
        if (act === 'addproject') return end(200, { ok: true, data: await addProject(b, chosen()) });
        if (act === 'cloneproject') return end(200, { ok: true, data: await cloneProject(b, chosen()) });
        if (act === 'newproject') return end(200, { ok: true, data: await newProject(b, chosen()) });
        if (act === 'folders') return end(200, { ok: true, data: await folders(word(b?.q, 500), chosen().host) });
        if (act === 'sidebar' || act === 'dropproject') {
          const p = now.projects.find(x => x.id === b?.id && x.path === b?.path && (act === 'dropproject' || x.machine === b?.machine));
          if (!p || (act === 'sidebar' && typeof b.make !== 'boolean')) throw new Error('Reopen the project menu');
          sidebar.change(p.machine, p.path, act === 'sidebar' && b.make);
          return end(200, { ok: true, data: { id: p.id } });
        }
        if (act === 'ticket') return end(200, { ok: true, data: await startTicket(b, now.projects) });
        if (act === 'baker') { if (b?.new === true || b?.home !== undefined || b?.homes === true) return end(200, { ok: true, data: await bakers.act(b, self) }); try { return end(200, { ok: true, data: await keep('baker', 5000, () => bakers.act({})) }); } finally { kept.delete('baker'); } }   // two windows that ask at once get the same one; { new, text } is one more chat of it; { homes } where it can live; { home } moves it (the phone's door passes neither)
        if (act === 'upload') return end(200, { ok: true, data: await ups.whole(b.name, b.type, Buffer.from(typeof b.data === 'string' ? b.data : '', 'base64')) });
        if (act === 'dictate' && b?.get === true) return end(200, { ok: true, data: await dictation.get() });
        if (act === 'dictate') return end(200, { ok: true, data: await dictate(Buffer.from(typeof b?.data === 'string' ? b.data : '', 'base64')) });
        if (act === 'profiles') return end(200, { ok: true, data: await setProfiles(b?.list) });
        if (act === 'never') return end(200, { ok: true, data: await setNever(b) });
        if (act === 'unarchive') { const id = word(b?.id, 100); if (!(await archived(homeOf(id))).some((a) => a.id === id)) return end(200, { ok: false, error: 'it is not in the archive' }); await unarchive(id); await settled(homeOf(id)); return end(200, { ok: true }); }
        if (act === 'lab') { const at = await placeOf(word(b?.id, 300), now.projects); if (!at || at.host) throw new Error(at ? 'Labs are not on another machine yet' : 'unknown space'); return end(200, { ok: true, data: await lab(b, { project: at.p.path, root: at.root }, PORT) }); }
        if (act === 'outside') {   // the switch is the project's, whichever of its spaces the page names
          const at = await placeOf(word(b?.id, 300), now.projects); if (!at) return end(200, { ok: false, error: 'unknown space' });
          away(at.host || HERE);
          return end(200, { ok: true, data: await outside(at.host, at.p.path, b.op === 'set' ? b.on === true : undefined) });
        }
        if (act === 'check') {   // the project's too. Only the owner's page asks for it: not the Baker, not the phone's door, not a tool
          const at = await placeOf(word(b?.id, 300), now.projects); if (!at) return end(200, { ok: false, error: 'unknown space' });
          away(at.host || HERE); if (b.op === 'set' && (typeof b.command !== 'string' || b.command.length > 2000)) return end(200, { ok: false, error: 'no command' });
          return end(200, { ok: true, data: await checkCommand(at.host, at.p.path, b.op === 'set' ? b.command : undefined) });
        }
        if (act === 'moveto') {   // Go on at <machine>. Here and not in acts, so nothing but the owner's page can ask for it: not the Baker, not the phone's door, not a tool
          const id = word(b?.id, 100), it = await agentAt(id); if (!it) return end(404, { ok: false, error: 'no such agent' });
          if (it.host) throw new Error('Only a chat of this machine can go');
          if (b.op === 'allow') await letGo(String(it.a.cwd ?? ''), b.on === true);
          if (b.op !== 'go') return end(200, { ok: true, data: await goLook(id) });
          const m = now.machines.find((x) => x.id === b.to && x.id !== HERE); if (!m) throw new Error('unknown machine');
          away(m.id);
          const take = Array.isArray(b.take) ? b.take.filter((n: unknown): n is string => typeof n === 'string').slice(0, 2000) : [];
          try { return end(200, { ok: true, data: await goPress(id, { host: m.id, label: m.title, take }) }); } finally { stale(''); changed(id); }
        }
        if (act === 'fence') {
          const at = await placeOf(word(b?.id, 300), now.projects); if (!at) return end(200, { ok: false, error: 'unknown space' });
          away(at.host || HERE); if (b.op === 'restart') stale(at.host);
          const its = b.op === 'restart' ? await read(at.host) : last.get(at.host) ?? await read(at.host);   // who is at work is asked anew before anything is started again
          return end(200, { ok: true, data: await fenceDo(b, { host: at.host, root: at.root, title: now.machines.find((m) => m.id === (at.host || HERE))?.title ?? '' }, ones(its, at.host), PORT, door.shut()) });
        }
        if (act === 'reveal' && b?.say === true) { const at = await picFile(word(b.id, 100), word(b.pic, 4000)); return end(200, at ? { ok: true, data: at } : { ok: false, error: 'No file' }); }
        if (act === 'reveal' && (b?.out !== undefined || b?.pic !== undefined)) {
          const it = await agentAt(word(b.id, 100)); if (!it || it.host) return end(200, { ok: false, error: it ? 'It is on another machine' : 'no such agent' });
          const { dir, list } = b.pic === undefined ? await outputs('', word(b.id, 100)) : { dir: '', list: [] }, o = list.find((x) => x.id === b.out), at = o ? await outAt(o, dir) : b.pic === undefined ? '' : (await picFile(word(b.id, 100), word(b.pic, 4000)))?.path;
          if (!at) return end(200, { ok: false, error: 'It is gone' });
          if (!process.env.DESK_TEST) await new Promise<void>((done, fail) => execFile('open', ['-R', at], { timeout: 10000 }, (e) => (e ? fail(new Error('Finder did not open it')) : done())));
          return end(200, { ok: true });
        }
        if (act === 'file' || act === 'issues' || act === 'reveal') {
          const at = await placeOf(word(b?.id, 300), now.projects);
          if (!at || (act === 'reveal' && at.host)) return end(200, { ok: false, error: at ? 'It is on another machine' : 'unknown space' });
          if (act === 'reveal') { await new Promise<void>((done, fail) => execFile('open', [at.root], { timeout: 10000 }, (e) => (e ? fail(new Error('Finder did not open it')) : done()))); return end(200, { ok: true }); }
          if (act === 'issues') return end(200, { ok: true, data: await issues(at.root, typeof b.q === 'string' ? b.q.slice(0, 200) : '', at.host) });
          const file = need(b.path, 2000, 'no file');
          if (b.op === 'write') { if (typeof b.text !== 'string') throw new Error('nothing to save'); return end(200, { ok: true, data: await writeOne(at.root, file, b.text, String(b.at ?? ''), word(b.rev, 200), at.host) }); }
          return end(200, { ok: true, data: await readOne(at.root, file, word(b.rev, 200) || undefined, at.host) });
        }
        if (act === 'run') return end(200, { ok: true, data: await runOp(b, now) });
        if (act === 'start') {
          const at = now.projects.some((x) => x.id === b?.project) ? await placeOf(word(b.space, 300) || b.project, now.projects) : null;
          if (!at || at.p.id !== b.project) return end(400, { ok: false, error: 'unknown project' });
          away(at.host);
          const its = at.root === at.p.path ? undefined : (await projectsOf(at.host)).find((x) => x.path === at.p.path);   // a worktree: the agent goes into the project it is of
          return end(200, { ok: true, data: { id: await begin(await pick(b, at.host), at.root, word(b.text, 100000), word(b.title, 200), {}, at.host, its ? await workspaceAt(at.root, its.id, at.host) : '', true) } });
        }
      } catch (e) { return end(200, { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : 'Paseo did not do it' }); }
    }
    end(404, { error: 'not found' });
  } catch (e) { if (path === '/live/state') wake(); console.error(path, e instanceof Error ? e.message : e); end(502, { error: 'Paseo did not answer' }); }
});
server.requestTimeout = 0;   // Node ends a request that takes five minutes to come in, and a large file from a phone may; the headers still have their minute
// The page of each project in the brain (now.ts). Only of the owner's projects, those of the sidebar. A test writes to its own toy or nowhere.
const REF = process.env.DESK_TEST ? process.env.DESK_REF ?? '' : 'ref', OFTEN = (process.env.DESK_TEST && Number(process.env.DESK_NOW)) || 0;
const pages = nowPages({
  machines: async () => {
    const [{ self, list }] = await Promise.all([machinesNow(), read('')]); for (const h of list) boardOf(h);
    return Promise.all([{ id: '', label: self.label, online: true }, ...list].map(async (h) => ({ host: h.id, label: h.label, parts: h.online ? await bookOf(h.id).catch(() => null) : null })));
  },
  homeOf: (host, path) => {
    const all = [...last].map(([id, b]) => shape(b.projects, b.agents, { id, label: id })), projects = all.flatMap((x) => x.projects), home = sidebar.view(projects, all.flatMap((x) => x.agents)).home;
    const at = projects.find((p) => p.machine === (host || HERE) && p.path === path), its = at && projects.find((p) => p.id === home[at.id]); if (!its) return null;
    const name = brainName(its.path); return { name, local: projects.find((p) => p.machine === HERE && home[p.id] === p.id && brainName(p.path) === name)?.path ?? '' };
  },
  write: toBrain(REF), load: () => load('now.json'), save: (s) => save('now.json', JSON.stringify(s)), ...(OFTEN ? { every: OFTEN, again: OFTEN } : {}),
});
// Only the desk itself goes on with chats, starts a workflow or puts a chat away, never something that imports this file.
if (import.meta.main && ownSetup) handSetup(ownSetup, async () => (await machinesNow()).list.filter((h) => h.online).map((h) => h.id), (host, h) => fenceRpc(host, 'setup-put', h));
if (import.meta.main && !HEADLESS) watchNever(async () => Promise.all(['', ...(await machinesNow()).list.filter((h) => h.online).map((h) => h.id)].map(async (h): Promise<[string, any[]]> => { const l = await agentsOf(h).catch(() => []); void usage?.saw(h, l); return [h, l]; })), () => push!.there());   // one question a machine: no board, no subagents, no git
setInterval(() => { void bakers.look(); }, 10000).unref();
if (import.meta.main && !HEADLESS) void bakers.serving();   // when the Baker lives on another machine: what only this desk has
if (import.meta.main && !HEADLESS && !barred()) {
  wakeFlows();
  setInterval(() => { void auto.tick(); void tidy(); void flushAnswers(sendAnswer); pushRuns(); }, Number(process.env.FLOWS_TICK) || 10000);
  void jobCalls(jobOf);
  if (makes) setInterval(() => { void makes.tick(); }, 1000);
  setInterval(() => { void push!.tick(); }, 5000);   // it asks nothing while no phone wants to hear
  setInterval(() => { void retire.once().catch((e) => console.error('retire:', e.message)); }, Math.min(60000, (process.env.DESK_TEST && Number(process.env.DESK_RETIRE_EVERY)) || TEST_AGE || 60000));
  if (REF) setInterval(() => { void pages(); }, OFTEN || 60000);
  setInterval(() => { void goOnce().catch((e) => console.error('go on:', e instanceof Error ? e.message : e)); }, 4000);
  setInterval(() => { void keeper.once().catch((e) => console.error('rules:', e instanceof Error ? e.message : e)); }, 4000);
}
// phone-back.ts imports this file and opens it itself.
export const openDesk = (): void => { atEnd(seen.flush); server.listen(PORT, '127.0.0.1', () => { door.hold(); apps?.keys.listen(join(DATA, KEYS_SOCK)); phone?.wake(); line?.wake(); const sweep = () => { void ups.sweep().catch((e) => console.error('uploads:', e.message)); void docs.sweep(notes.showed).catch((e) => console.error('docs:', e.message)); void notes.sweep().catch((e) => console.error('notes:', e.message)); void sheets.sweep().catch((e) => console.error('sheets:', e.message)); void looks.sweep().catch((e) => console.error('data:', e.message)); void boards.sweep().catch((e) => console.error('boards:', e.message)); void decks.sweep().catch((e) => console.error('slides:', e.message)); void builds.sweep().catch((e) => console.error('3d:', e.message)); void sketches.sweep().catch((e) => console.error('designs:', e.message)); }; sweep(); setInterval(sweep, 36e5); console.log(`http://127.0.0.1:${PORT}/`); }); state().catch(() => { /* Paseo is down: the page's first read starts it */ }); setTimeout(tendEngine, 5000).unref(); };   // the other machines are asked now, so they are there when the page comes
if (import.meta.main) openDesk();
