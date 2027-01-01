// Where a new helper starts: on the connected machine with the most room, measured then. And a helper on another machine, as if it were here: the lead tells it, looks at it, closes it and hears its report as before.
//   It goes by Paseo's own connected hosts (paseo.hosts), and the Bakery's fence has to work on the other machine: it is asked before a work tree is made there, as Paseo runs the setup commands of that tree's own paseo.json at once.
//   Only a helper with a work tree of its own, or a small job that only looks, may go: one that works in the lead's folder has to be where that folder is.
//   What is there is one commit, by its full id: for a work tree the newest of the lead's and main (newest), else the lead's last one: a work tree there opens at that commit or not at all, so nothing is missing silently. Changed files keep the helper here; files git does not know yet do not, and are named to the lead and to the helper.
//   A commit that is not there is brought over only for a lead with no fence, and only where bring.json has an address for that machine. A fenced chat can write in .git/objects, and a push runs outside its fence.
import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { gitEnv } from './repo.ts';
import { projectOf } from './fence.ts';
import { NOT_OWN, ownSlot } from './model-door.ts';
import { listOf, projectAt, type ToolAgent, type ToolsPaseo } from './tools.ts';

// ---- what a machine has
export interface Load { load: number; cores: number; free: number; fence: string }   // free: percent of its memory, as the system itself counts. fence: 'fenced' (that space), 'works' (an open space, and the plugin there just tried the fence) or 'none'
export const PROBE_NAME = 'Load', WORKS = 'BAKERY_FENCE_WORKS';   // the plugin knows this terminal by its name (index.server.ts)
export const PROBE = `export LC_ALL=C; if [ -r /proc/loadavg ]; then read l x </proc/loadavg; n=$(nproc); m=$(awk '/^MemTotal/{t=$2}/^MemAvailable/{a=$2}END{print int(100*a/t)}' /proc/meminfo)
else l=$(/usr/sbin/sysctl -n vm.loadavg); l=\${l#"{ "}; l=\${l%% *}; n=$(/usr/sbin/sysctl -n hw.ncpu); m=$(/usr/sbin/sysctl -n kern.memorystatus_level); fi; echo "bk-room $l $n $m \${BAKERY_FENCE:-\${${WORKS}:-none}}."`;
export function loadOf(text: string): Load | null {
  const m = /bk-room ([\d.]+) (\d+) (\d+) (\w+)\./.exec(text); return m && Number(m[2]) ? { load: Number(m[1]), cores: Number(m[2]), free: Number(m[3]), fence: m[4]! } : null;
}
export const loadHere = () => new Promise<Load | null>((done) => { execFile('/bin/sh', ['-c', PROBE], { timeout: 5000 }, (_e, out) => done(loadOf(String(out ?? '')))); });
// Load for each core, less is more room. started: helpers that began there a moment ago, which the average does not show yet. A machine that is short of memory has none.
const LOW = 10, FRESH = 90_000;
export const FULL = 1e6;
export const busyness = (l: Load, started = 0): number => (l.free < LOW ? FULL : (l.load + started) / l.cores);
// Another machine has to have clearly more room: a move costs a new work tree without what git ignores (packages, builds).
export const MARGIN = 0.25;

// ---- the other machine
type Far = ToolsPaseo & { terminals?: any; projects?: any; workspaces: any };
interface Host { id: string; label: string }
const clients = new Map<string, Promise<Far>>();
const SILENT = 'That machine does not answer';
const within = <T>(ms: number, what: Promise<T>): Promise<T> => { let t: ReturnType<typeof setTimeout>; return Promise.race([what, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(SILENT)), ms); })]).finally(() => clearTimeout(t)); };
const at = (paseo: ToolsPaseo, host: string): Promise<Far> => {
  const had = clients.get(host); if (had) return had;
  const made: Promise<Far> = within(15_000, (paseo as any).hosts.client(host) as Promise<Far>); clients.set(host, made);
  made.catch(() => { if (clients.get(host) === made) clients.delete(host); });
  return made;
};
export async function hostClient(paseo: ToolsPaseo, id: string): Promise<{ self: string; host: Host; api: Far }> {
  const { self, list } = await hostsOf(paseo), host = list.find((h) => h.id === id); if (!host) throw new Error('That machine is away');
  return { self: self.id, host, api: await at(paseo, id) };
}
async function hostsOf(paseo: ToolsPaseo): Promise<{ self: Host; list: Host[] }> {
  const d = await (paseo as any).hosts?.list?.().catch(() => null), self = { id: String(d?.self?.serverId ?? ''), label: String(d?.self?.label ?? '') };
  return { self, list: listOf<any>(d, 'hosts').filter((h) => h.serverId && h.enabled && h.status === 'online' && h.serverId !== self.id).map((h) => ({ id: String(h.serverId), label: String(h.label || h.serverId).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 60) })) };
}
// Asked by a terminal, as Paseo's own client has no other way to ask a machine this. The plugin there puts it behind the fence, or in an open space tries the fence and says so: so it tells too whether a new space there would be fenced.
async function probe(far: Far, workspaceId: string): Promise<Load | null> {
  const t = await far.terminals.create({ workspaceId, name: PROBE_NAME, command: '/bin/sh', args: ['-c', PROBE + '; sleep 20'] });
  try {
    for (const end = Date.now() + 8000; Date.now() < end;) {
      await new Promise((r) => setTimeout(r, 200));
      const l = loadOf(((await t.capture({ start: 0 })).lines ?? []).join('\n')); if (l) return l;
    }
    return null;
  } finally { void t.kill().catch(() => { /* it ends by itself */ }); }
}
const spacesOf = async (far: Far) => listOf<any>(await far.workspaces.list({}), 'entries', 'workspaces').map((e) => e.workspace ?? e);

// ---- the lead's folder
const git = (cwd: string, ...a: string[]) => new Promise<string | null>((done) => { execFile('git', ['--no-replace-objects', '-C', cwd, '-c', 'core.fsmonitor=false', ...a], { timeout: 20_000, env: gitEnv(), maxBuffer: 1 << 26 }, (e, out) => done(e ? null : String(out))); });
// git does not look into a submodule here (its config may be planted, and this runs outside the fence), so a repository with one stays. So does one with files git was told not to compare.
export async function carries(cwd: string): Promise<{ commit: string; loose: string[] } | { why: string }> {
  const [head, dirty, files] = await Promise.all([git(cwd, 'rev-parse', '--verify', 'HEAD^{commit}'), git(cwd, '-c', 'core.quotePath=false', 'status', '--porcelain', '--ignore-submodules=all', '--untracked-files=normal'), git(cwd, 'ls-files', '-s', '-v', '--full-name', ':/')]);
  if (head === null || dirty === null || files === null) return { why: 'this folder has no commit git can tell of' };
  if (/^\S 160000 /m.test(files)) return { why: 'the repository has submodules, whose work git does not count here' };
  if (/^[a-zS] /m.test(files)) return { why: 'git is told not to compare some files here' };
  // git puts a name with a line break or a control character in quotes, escaped; a new folder is one line
  const all = dirty.split('\n').filter(Boolean), loose = all.filter((l) => l.startsWith('?? ')).map((l) => l.slice(3)), n = all.length - loose.length;
  return n ? { why: `${n} file${n === 1 ? ' is' : 's are'} changed and not committed here` } : { commit: head.trim(), loose };
}

// ---- a commit that is not there
// bring.json, beside the plugin's other books: { "<a machine's name or id>": "ssh://user@address" }. The folder is the one Paseo there gives for the project. A machine that is not in it gets nothing.
export function addressOf(home: string, h: Host, root: string): string {
  try {
    const b = JSON.parse(readFileSync(join(home, 'bakery-fence', 'bring.json'), 'utf8')), to = [h.id, h.label].filter((k) => Object.hasOwn(b, k)).map((k) => b[k])[0];
    return typeof to === 'string' && /^(ssh:\/\/\w[\w.@:[\]-]*|file:\/\/)$/.test(to) && root.startsWith('/') ? to + encodeURI(root) : '';
  } catch { return ''; }
}
// git with an end from outside: a slow line or a slow hook ends with everything it started. Nothing asks for a password.
const BRINGS = { GIT_ALLOW_PROTOCOL: 'ssh:file', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o ConnectTimeout=10' };
function timed(cwd: string, ms: number, a: string[], env: object = BRINGS): Promise<{ ok: boolean; out: string; err: string }> {
  return new Promise((done) => {
    const c = spawn('git', ['--no-replace-objects', '-C', cwd, '-c', 'core.fsmonitor=false', ...a], { detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...gitEnv(), ...env } as NodeJS.ProcessEnv });
    let out = '', err = '', late = false;
    const end = (ok: boolean) => { clearTimeout(t); done({ ok: ok && !late, out, err: late ? 'it took longer than ' + ms / 1000 + ' seconds' : err.trim() }); };
    const t = setTimeout(() => { late = true; try { process.kill(-c.pid!, 'SIGKILL'); } catch { /* it ended */ } end(false); }, ms);
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err = (err + d).slice(0, 4000); }); c.on('error', (e) => { err = e.message; end(false); }); c.on('exit', (code) => setImmediate(end, code === 0));
  });
}
// One commit, to a ref of its own under refs/bakery/: no branch there changes. The owner's own hooks run, and one that refuses is a no. '' when it is there.
// Two projects can have one name: only a repository that has a branch this one knows gets anything.
export const BRING = { look: 20_000, push: 60_000, fetch: 10_000 };
export async function bring(cwd: string, to: string, commit: string): Promise<string> {
  const said = (r: { err: string }) => short(r.err.split('\n').find(Boolean) ?? 'git did not say why');
  const seen = await timed(cwd, BRING.look, ['ls-remote', '--heads', '--', to]); if (!seen.ok) return 'its repository does not answer: ' + said(seen);
  const heads = [...new Set(seen.out.match(/^[0-9a-f]{40,64}(?=\t)/gm) ?? [])].slice(0, 200), known = heads.length ? await git(cwd, 'rev-list', '--no-walk', '--ignore-missing', ...heads) : '';
  if (!known?.trim()) return 'its repository of that name shares no branch with this one';
  const r = await timed(cwd, BRING.push, ['push', '--quiet', '--no-follow-tags', '--recurse-submodules=no', '--', to, commit + ':refs/bakery/' + commit]);
  return r.ok ? '' : 'the push did not go through: ' + said(r);
}

// ---- where a new work tree starts
// The newest of the lead's commit, main and origin's main; when they have parted, the lead's. said: which it is, for the lead. null: no commit to start from.
// main is asked of origin first. No hook runs then: core.hooksPath can lead to a folder a fenced chat writes in, and this runs outside its fence. git's own words are not passed on, as they can hold an address with a key in it.
export async function newest(cwd: string): Promise<{ commit: string; said: string } | null> {
  const head = (await git(cwd, 'rev-parse', '--verify', 'HEAD^{commit}'))?.trim(); if (!head) return null;
  const HERE = 'refs/heads/main', THERE = 'refs/remotes/origin/main', id = (c: string) => c.slice(0, 9);
  const asked = await git(cwd, 'config', '--get', 'remote.origin.url') && await timed(cwd, BRING.fetch, ['-c', 'core.hooksPath=/dev/null', 'fetch', '--quiet', '--no-tags', '--no-recurse-submodules', '--no-auto-maintenance', '--no-write-fetch-head', 'origin', `+${HERE}:${THERE}`], { GIT_ALLOW_PROTOCOL: 'ssh:file:https:http' });
  const old = asked && !asked.ok && !asked.err.includes("couldn't find remote ref") ? ' origin could not be asked, so its main may be newer.' : '';
  const refs = new Map((await git(cwd, 'for-each-ref', '--format=%(refname) %(objectname)', HERE, THERE) ?? '').split('\n').filter(Boolean).map((l) => l.split(' ') as [string, string])), mains = [...new Set(refs.values())];
  const tips = (await git(cwd, 'merge-base', '--independent', head, ...mains))?.trim().split('\n') ?? [], commit = tips.length === 1 ? tips[0]! : head;
  const name = commit === refs.get(HERE) ? 'main' : commit === refs.get(THERE) ? "origin's main" : 'your last commit', date = (await git(cwd, 'show', '-s', '--no-show-signature', '--date=format:%Y-%m-%d %H:%M', '--format=%cd', commit))?.trim();
  const lacks = tips.length === 1 ? '' : ` It has parted from main and lacks ${(await git(cwd, 'rev-list', '--count', ...mains, '--not', head))?.trim() ?? 'some'} of its commits.`;
  return { commit, said: `The work tree starts at ${id(commit)} of ${date}, ${name}.${lacks}${old}` };
}

// ---- the choice
export interface Place { host: Host; self: string; api: Far; cwd: string; workspaceId: string; commit: string; loose: string[] }
export interface Wish { machine?: string; tree?: boolean; small?: boolean; commit?: string }   // commit: where its work tree starts; else at the lead's last commit
const starts = new Map<string, number[]>();   // '' is this machine
const fresh = (host: string) => { const l = (starts.get(host) ?? []).filter((t) => Date.now() - t < FRESH); starts.set(host, l); return l.length; };
export const began = (host: string) => { fresh(host); starts.get(host)!.push(Date.now()); };
const short = (e: unknown, n = 160) => String((e as Error)?.message ?? e).split('\n')[0]!.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n);

// The place on another machine, or none and why. open: whether the lead has no fence, asked of the plugin's own record at the moment of a push. Nothing here stops a start: what goes wrong keeps the helper here, and says so.
export async function placeFor(home: string, paseo: ToolsPaseo, me: ToolAgent, o: Wish, open: () => boolean, here = loadHere): Promise<{ place?: Place; note: string }> {
  const want = (o.machine ?? '').trim().toLowerCase(), { self, list } = await hostsOf(paseo), is = (h: Host) => h.label.toLowerCase() === want || h.id.toLowerCase() === want;
  if (want === 'here' || (want && is(self))) return { note: '' };
  if (want && !list.some(is)) throw new Error('No such machine connected. There are: here' + list.map((h) => ', ' + h.label).join(''));
  const stay = (why: string) => ({ note: `It runs on this machine: ${why}.` });
  // a project on its own key: its key is on this machine alone (model-door.ts). Named elsewhere: refused; by load: it stays. A list that cannot be read refuses.
  if (list.length && ownSlot(home, projectOf(me.cwd))) { if (want) throw new Error(NOT_OWN.machine); return { note: 'Runs on this machine: the project uses your own key.' }; }
  if (!list.length) return { note: '' };
  if (!want && !o.tree && !o.small) return stay('it works in your folder. With tree: true or small: true it goes where there is most room');
  const has = await carries(me.cwd); if ('why' in has) return stay(has.why + ', and would be missing on another');
  const commit = o.commit ?? has.commit;

  const project = projectAt(me.cwd, home), own = listOf<any>(await (paseo as any).projects?.list?.().catch(() => null), 'projects').find((p) => p.projectRootPath === project)?.projectKey;
  const near = want ? null : await here(), mine = near ? busyness(near, fresh('')) : 0;   // with no word of this machine nothing moves
  // which of them have this project, and how busy they are
  const asked = await Promise.all(list.filter((h) => !want || is(h)).map(async (host) => {
    try {
      return await within(20_000, (async () => {
        const api = await at(paseo, host.id), all = listOf<any>(await api.projects.list(), 'projects').filter((p) => p.projectKind === 'git');
        const there = all.find((p) => own?.startsWith('remote:') && p.projectKey === own) ?? all.find((p) => basename(p.projectRootPath) === basename(project)); if (!there) return { host, why: `the project is not on ${host.label}` };
        const spaces = await spacesOf(api), space = spaces.find((w) => w.projectId === there.projectId) ?? spaces[0]; if (!space) return { host, why: `no space is open on ${host.label} to ask it in` };
        const load = await probe(api, space.id);
        if (!load) return { host, why: `${host.label} did not say how busy it is and whether its fence works` };
        if (load.fence !== 'fenced' && load.fence !== 'works') return { host, why: `the fence on ${host.label} does not answer` };
        return { host, api, there, busy: want ? 0 : busyness(load, fresh(host.id)) };
      })());
    } catch (e) { return { host, why: `${host.label}: ${short(e)}` }; }
  }));
  const roomy = asked.flatMap((x) => ('api' in x && x.api ? [x] : [])).filter((x) => want || (x.busy! < FULL && x.busy! + MARGIN < mine)).sort((a, b) => a.busy! - b.busy!);
  let why = asked.map((x) => ('why' in x ? x.why : '')).filter(Boolean).join('; ');
  for (const x of roomy) {
    const api = x.api!, label = x.host.label; let made: any;
    try {
      // a folder name that never was: one from before could stand in the fence's book there as open
      const tree = () => within(60_000, api.workspaces.create({ source: { kind: 'worktree', cwd: x.there.projectRootPath, projectId: x.there.projectId, action: 'branch-off', refName: commit, worktreeSlug: 'helper-' + randomBytes(5).toString('hex') }, background: false }) as Promise<any>);
      made = await tree().catch(async (e: Error) => {
        if (e.message === SILENT) throw e;
        const to = addressOf(home, x.host, x.there.projectRootPath);
        const no = !open() ? 'a fenced chat does not send it' : !to ? 'no address to send it to is set' : await bring(me.cwd, to, commit);
        if (no) throw new Error(`it could not open commit ${commit.slice(0, 9)} (${short(e)}), and ${no}`);
        return tree();
      });
      const cwd = String(made.directory ?? ''), load = await within(20_000, probe(api, made.id));
      if (!cwd || !load) throw new Error('the work tree there did not answer');
      if (load.fence !== 'fenced') throw new Error('the new space there has no fence');
      return { place: { host: x.host, self: self.id, api, cwd, workspaceId: made.id, commit, loose: has.loose }, note: '' };
    } catch (e) {
      if (made) await dropPlace(api, made.id);
      why = `${label}: ${short(e, 400)}`;
    }
  }
  return why ? stay(why) : { note: '' };   // no other had more room: nothing to tell
}
// Only a work tree that was made a moment ago for a helper that never came.
export const dropPlace = async (api: { workspaces: any }, id: string) => { await api.workspaces.archive(id).catch((e: Error) => console.error('spread: a work tree stays:', e.message)); };
const looseNote = (p: Place) => (p.loose.length ? ` Not there, as git does not know them yet (${p.loose.length}): ${p.loose.slice(0, 5).map((n) => n.slice(0, 100)).join(', ')}${p.loose.length > 5 ? ' and more' : ''}.` : '');
export const placeNote = (p: Place) => `It runs on ${p.host.label}, in a work tree of its own at commit ${p.commit.slice(0, 9)}: ${p.cwd}. Files git ignores are not there.${looseNote(p)} What it commits stays there until its branch is pushed.`;
export const farWords = (p: Place) => '\n\nYou run on another machine than the chat that started you, in a work tree of your own. bakery_tell does not reach that chat: what you give bakery_done does. If you changed files, name your branch and commit in it.' + looseNote(p);

// ---- helpers on other machines, kept beside the plugin's other books
interface Away { host: string; label: string; path: string; lead: string; cwd: string; workspaceId: string | null; title: string | null; provider: string }
let file = '', book: Record<string, Away> = {}, leads: Record<string, Lead> = {};
const leadsFile = () => join(dirname(file), 'leads.json');
export function bindAway(home: string) {
  file = join(home, 'bakery-fence', 'away.json'); clients.clear();
  const read = (f: string) => { try { const b = JSON.parse(readFileSync(f, 'utf8')); return b && typeof b === 'object' && !Array.isArray(b) ? b : {}; } catch { return {}; } };
  book = read(file); leads = read(leadsFile());
}
const put = (f: string, v: object) => { mkdirSync(dirname(f), { recursive: true, mode: 0o700 }); writeFileSync(f + '.new', JSON.stringify(v), { mode: 0o600 }); renameSync(f + '.new', f); };
const keep = () => put(file, book);
export const awayOf = (id: string): Away | undefined => (Object.hasOwn(book, id) ? book[id] : undefined);
export const awayIds = () => Object.keys(book);
export function addAway(id: string, p: Place, me: ToolAgent, title: string | undefined, provider: string) {
  book[id] = { host: p.host.id, label: p.host.label, path: p.cwd, lead: me.id, cwd: me.cwd, workspaceId: me.workspaceId ?? null, title: title ?? null, provider }; keep();
}
export const dropAway = (id: string) => { if (awayOf(id)) { delete book[id]; keep(); } };

// The other way round: the lead is on another machine and its helper runs here. That is the Baker at its home, which this machine's desk serves (desk/baker-desk.ts). Its engine has no way to this one, so the report goes from here.
// It is in no list, as it is no chat of this machine: one that does not answer must hold nobody up. cwd: the folder it counts as standing in here.
interface Lead { host: string; cwd: string }
export const leadHost = (id: string): string => (Object.hasOwn(leads, id) ? leads[id]!.host : '');
export function addLead(id: string, host: string, cwd: string) { if (leadHost(id) === host && leads[id]!.cwd === cwd) return; leads[id] = { host, cwd }; put(leadsFile(), leads); }
// A new helper's lead, as the engine wants it.
export const leadRef = (id: string): string | { agentId: string; serverId: string } => { const host = leadHost(id); return host ? { agentId: id, serverId: host } : id; };
export const ELSEWHERE = '\n\nYou run on another machine than the chat that started you. bakery_tell does not reach that chat: what you give bakery_done does. If you changed files, name your branch and commit in it.';

// The engine's client with those helpers in it. Their folder reads as the lead's: they belong to its project, and a small job that is done over runs there.
export function withAway(paseo: ToolsPaseo): ToolsPaseo {
  const far = (id: string, a: Away): any => {
    let h: any; const get = async () => (h ??= (await at(paseo, a.host)).agents.ref(id)), on = (name: string) => async (...x: unknown[]) => (await get())[name](...x);
    return {
      refresh: async () => within(15_000, (await get()).refresh()), current: () => { const c = h?.current(); return c ? { ...c, cwd: a.cwd, workspaceId: a.workspaceId } : null; },
      timeline: { refetch: async (o: object) => (await get()).timeline.refetch(o) }, queue: { list: async () => (await get()).queue.list() }, send: on('send'), setMetadata: on('setMetadata'), archive: on('archive'),
    };
  };
  // A lead whose machine does not answer counts as starting, so its report waits. Only "not found" says that it is gone.
  const lead = (id: string, l: Lead): any => {
    const r = far(id, { ...l, workspaceId: null } as Away); let silent = false;
    return { ...r, refresh: async () => { silent = false; try { return await r.refresh(); } catch (e) { if (/not found|no such|unknown agent/i.test((e as Error).message)) throw e; silent = true; return null; } },
      current: () => (silent ? { id, cwd: l.cwd, title: null, provider: '', parentAgentId: null, status: 'initializing' } : r.current()) };
  };
  const ref = (id: string) => { const a = awayOf(id); return a ? far(id, a) : leadHost(id) ? lead(id, leads[id]!) : paseo.agents.ref(id); };
  return { ...paseo, agents: { ...paseo.agents, ref, create: (o: object) => paseo.agents.create(o),
    list: async (o?: object) => {
      const raw: any = await paseo.agents.list(o), here = listOf<any>(raw, 'entries', 'agents'), there = await Promise.all(awayIds().map(async (id) => {
        const a = book[id]!, h = ref(id);
        // A machine that does not answer keeps its helper: shown as starting, so what is told to it waits.
        try { await h.refresh(); return h.current(); } catch { return { id, cwd: a.cwd, title: a.title, provider: a.provider, parentAgentId: a.lead, status: 'initializing', workspaceId: a.workspaceId }; }
      }));
      return Object.assign([...here, ...there.filter((x) => x && !x.archivedAt)], { pageInfo: raw?.pageInfo });
    } } };
}
