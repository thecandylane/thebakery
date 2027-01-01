// What is behind the rights read:pulls, read:pull-titles and do:open (apps.ts): the owner's open pull requests in the repos of the projects on this desk, and whose turn each is.
// A host with a row in HOSTS is asked by the desk itself, by the sign-in its own program (gh, glab) has on this machine; the Bakery holds none. It only reads: to GitHub goes QUERY and nothing else, to GitLab a GET of one of READS. Any other host is asked through Paseo, which knows no turn.
// What a program said when it failed stays here; a word for the kind of failure goes out. An answer that is not whole is no answer, never "none open".
import { execFile } from 'node:child_process';

export interface Pull { id: string; project: string; number: number; turn: 'yours' | 'waiting' | 'unsure'; why: '' | 'review' | 'changes' | 'failed' | 'conflicts' | 'ready'; draft: boolean; checks: 'running' | 'passed' | 'failed' | 'unsure' | 'none'; conflicts: 'yes' | 'no' | 'unsure' }
export type Why = 'signin' | 'answer' | 'limit';
export interface Pulls { at: number; pulls: Pull[]; off: { project: string; why: Why }[] }   // off: the projects nothing is known of now
export interface Project { title: string; path: string; machine: string }
interface Found { pull: Pull; title: string; branch: string; url: string; site: string }
interface Repo { host: string; site: string; slug: string; p: Project }
interface Part { found: Found[]; off: Pulls['off'] }
export type Program = 'gh' | 'glab';
export type Said = { answer: any } | { why: Why; unseen?: boolean };   // unseen: this sign-in may not see it, or it is not there
type Say = (args: string[]) => Promise<Said>;
// What the rule for the turn looks at, the same for every host. clean: the host itself says it may go in now
export interface Facts { asked: boolean; draft: boolean; checks: Pull['checks']; conflicts: Pull['conflicts']; verdict: 'changes' | 'approved' | ''; clean: boolean }
// most: repos in one question. whole: that the program gave an answer, and not a failure. moved: a repo that has another name by now
interface Host { program: Program; is(host: string, forge: string): boolean; most: number; env(): NodeJS.ProcessEnv; whole(failed: boolean, answer: any): boolean; ask(repos: Repo[], say: Say, moved: Map<string, string>): Promise<Part> }
export interface Deps {
  projects(): Promise<Project[]>; remote(p: Project): Promise<string>;   // remote: the address of origin, '' for none
  run(program: Program, args: string[]): Promise<Said>;
  search(p: Project): Promise<{ items?: any[]; authState?: string }>; forge(p: Project): Promise<string>;   // Paseo's
}
export const EVERY = 10 * 60_000, PRESSED = 30_000, SLOTS = 20;   // a press asks again too, but not twice in PRESSED. SLOTS: repos in one question

// first: 100 is the most GitHub gives; more than 100 of the owner's own open ones in SLOTS repos are not looked for.
const slots = (f: (i: number) => string) => Array.from({ length: SLOTS }, (_, i) => f(i)).join(' ');
export const QUERY = `query($mine: String!, $asked: String!, ${slots((i) => `$o${i}: String = "", $n${i}: String = "", $u${i}: Boolean = false`)}) {
  mine: search(query: $mine, type: ISSUE, first: 100) { nodes { ...P } } asked: search(query: $asked, type: ISSUE, first: 100) { nodes { ...P } }
  ${slots((i) => `r${i}: repository(owner: $o${i}, name: $n${i}) @include(if: $u${i}) { nameWithOwner }`)}
}
fragment P on PullRequest { number title url isDraft mergeable mergeStateStatus reviewDecision headRefName repository { nameWithOwner } latestOpinionatedReviews(first: 20) { nodes { state } } commits(last: 1) { nodes { commit { statusCheckRollup { state } } } } }`;
const argsFor = (slugs: string[]): string[] => {
  const q = `is:pr is:open archived:false ${slugs.map((s) => `repo:${s}`).join(' ')}`;
  return ['api', 'graphql', '--hostname', 'github.com', '-f', `query=${QUERY}`, '-f', `mine=${q} author:@me`, '-f', `asked=${q} review-requested:@me`, ...slugs.flatMap((s, i) => { const [o, n] = s.split('/'); return ['-f', `o${i}=${o}`, '-f', `n${i}=${n}`, '-F', `u${i}=true`]; })];
};

const kind = (said: string): Why => (/auth login|HTTP 401|Unauthorized|invalid_grant|invalid_token/i.test(said) ? 'signin' : /rate.?limit|too many requests|HTTP 429/i.test(said) ? 'limit' : 'answer');
// The one way out to a host.
export const runHost = (program: Program, args: string[], ms = 20_000): Promise<Said> => new Promise((done) => {
  const host = HOSTS.find((h) => h.program === program)!;
  execFile(program, args, { timeout: ms, killSignal: 'SIGKILL', maxBuffer: 32e6, cwd: '/', env: host.env() }, (e, out, err) => {   // cwd: glab reads settings of the repo it stands in
    let answer: any = null; try { answer = JSON.parse(out); } catch { /* no answer in it */ }
    if (host.whole(!!e, answer)) return done({ answer });
    const code: unknown = e?.code, said = `${err}${JSON.stringify(answer?.errors ?? answer?.message ?? answer?.error ?? '')}`, why = code === 'ENOENT' || (program === 'gh' && code === 4) ? 'signin' : kind(said);   // 4: gh has no sign-in
    done({ why, ...(why === 'answer' && /HTTP 40[34]\b|\b40[34] (\w+ )?(Not Found|Forbidden)/i.test(said) ? { unseen: true } : {}) });
  });
});

// The repo behind an address of git, or null: a folder, or nothing we know how to ask.
export function repoOf(remote: string): Omit<Repo, 'p'> | null {
  const scp = /^(?:[^/@:]+@)?([^/:]+):([^/].*)$/.exec(remote.trim()); let u: URL; try { u = new URL(scp ? `ssh://${scp[1]}/${scp[2]}` : remote.trim()); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(ssh|www)\.github\.com$/, 'github.com').replace(/^altssh\.gitlab\.com$/, 'gitlab.com'), slug = u.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '');
  if (!/^(https?|ssh|git):$/.test(u.protocol) || !host || !(host === 'github.com' ? /^[\w.-]+\/[\w.-]+$/ : /^[^/]+\/./).test(slug)) return null;
  return { host, site: /^http/.test(u.protocol) && host !== 'github.com' ? u.host.toLowerCase() : host, slug };
}
// Whose turn: a review is asked of you, or yours was sent back, failed, conflicts, or may go in.
export function turnOf({ asked, draft, checks, conflicts, verdict, clean }: Facts): Pick<Pull, 'turn' | 'why' | 'draft' | 'checks' | 'conflicts'> {
  const why = asked ? 'review' : verdict === 'changes' ? 'changes' : checks === 'failed' ? 'failed' : conflicts === 'yes' ? 'conflicts' : verdict === 'approved' && !draft && conflicts === 'no' && clean ? 'ready' : '';
  return { turn: why ? 'yours' : 'waiting', why, draft, checks, conflicts };
}
const none = (repos: Repo[], why: Why): Part => ({ found: [], off: repos.map((r) => ({ project: r.p.title, why })) });
const one = (r: Repo, number: number, title: unknown, branch: unknown, url: unknown, more: Omit<Pull, 'id' | 'project' | 'number'>): Found => ({ pull: { id: `${r.p.title}#${number}`, project: r.p.title, number, ...more }, title: String(title ?? '').slice(0, 300), branch: String(branch ?? '').slice(0, 300), url: String(url ?? ''), site: r.site });

// ---- GitHub. blind: the sign-in may not see the checks
export function hubFacts(pr: any, asked: boolean, blind = false): Facts {
  const roll = pr.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state, said = (pr.latestOpinionatedReviews?.nodes ?? []).map((r: any) => r?.state), verdict = pr.reviewDecision ?? (said.includes('CHANGES_REQUESTED') ? 'CHANGES_REQUESTED' : said.includes('APPROVED') ? 'APPROVED' : '');   // null where the repo asks for no review
  return { asked, draft: pr.isDraft === true, checks: roll === 'SUCCESS' ? 'passed' : roll === 'FAILURE' || roll === 'ERROR' ? 'failed' : roll === 'PENDING' || roll === 'EXPECTED' ? 'running' : roll || blind ? 'unsure' : 'none', conflicts: pr.mergeable === 'CONFLICTING' ? 'yes' : pr.mergeable === 'MERGEABLE' ? 'no' : 'unsure',
    verdict: verdict === 'CHANGES_REQUESTED' ? 'changes' : verdict === 'APPROVED' ? 'approved' : '', clean: ['CLEAN', 'HAS_HOOKS'].includes(pr.mergeStateStatus) };
}
async function gitHub(repos: Repo[], say: Say, moved: Map<string, string>, again = true): Promise<Part> {
  const slugs = repos.map((r) => moved.get(r.slug) ?? r.slug), a = await say(argsFor(slugs)); if ('why' in a) return none(repos, a.why);
  const { data, errors = [] } = a.answer, unseen = (e: any) => e.path?.length === 1 && /^r\d+$/.test(e.path[0]) && ['NOT_FOUND', 'FORBIDDEN'].includes(e.type), noChecks = (e: any) => !!e.path?.includes('statusCheckRollup');
  const bad = errors.find((e: any) => !unseen(e) && !noChecks(e)); if (bad || !Array.isArray(data.mine?.nodes) || !Array.isArray(data.asked?.nodes)) return none(repos, bad?.type === 'RATE_LIMITED' ? 'limit' : kind(String(bad?.message ?? '')));
  const at = new Map<string, Repo>(), off: Part['off'] = []; let other = false;
  repos.forEach((r, i) => {
    const name = data[`r${i}`]?.nameWithOwner; if (typeof name !== 'string') { off.push({ project: r.p.title, why: 'signin' }); return; }   // this sign-in does not see it
    at.set(name.toLowerCase(), r); if (name.toLowerCase() !== slugs[i]!.toLowerCase()) { moved.set(r.slug, name); other = true; }
  });
  if (other && again) return gitHub(repos, say, moved, false);
  const seen = new Map<string, Found>(), blind = errors.some(noChecks);
  for (const [nodes, asked] of [[data.asked.nodes, true], [data.mine.nodes, false]] as const) for (const x of nodes) {
    const r = at.get(String(x?.repository?.nameWithOwner).toLowerCase()); if (!r || !Number.isSafeInteger(x.number)) continue;
    const f = one(r, x.number, x.title, x.headRefName, x.url, turnOf(hubFacts(x, asked, blind))); if (!seen.has(f.pull.id)) seen.set(f.pull.id, f);
  }
  return { found: [...seen.values()], off };
}

// ---- GitLab (docs.gitlab.com/api/merge_requests, read 2026-12-27). Its lists have no pipeline and no word of what a reviewer said, so each merge request in a repo of this desk is asked for by itself.
const listOf = (scope: string): string => `merge_requests?scope=${scope}&state=opened&non_archived=true&per_page=100&with_merge_status_recheck=true`, MINE = listOf('created_by_me'), ASKED = listOf('reviews_for_me');
const READS = [/^user$/, /^merge_requests\?scope=(created_by_me|reviews_for_me)&state=opened&non_archived=true&per_page=100&with_merge_status_recheck=true$/, /^projects\/[^/?#&:]+$/, /^projects\/\d+\/merge_requests\/\d+(\/reviewers|\/approvals)?$/];
export const labArgs = (host: string, path: string): string[] => {
  if (!READS.some((r) => r.test(path))) throw new Error('Not a call that reads');
  return ['api', path, '--method', 'GET', '--hostname', host, ...(path === MINE || path === ASKED ? ['--paginate'] : [])];   // every page, or it fails
};
const RUNS = ['created', 'waiting_for_resource', 'preparing', 'waiting_for_callback', 'pending', 'running', 'canceling', 'scheduled'], SAID = ['reviewed', 'requested_changes', 'approved', 'review_failed'];   // SAID: a reviewer who is done; "unapproved" took it back
export function labFacts(mr: any, asked: boolean, reviewers: any[], approvals: any): Facts {
  const run = mr.head_pipeline?.status, state = mr.detailed_merge_status;   // no head_pipeline at all: this sign-in may not see them; null: there is none
  return { asked, draft: mr.draft === true, checks: run === 'success' ? 'passed' : run === 'failed' ? 'failed' : RUNS.includes(run) ? 'running' : mr.head_pipeline === null ? 'none' : 'unsure',
    conflicts: state === 'conflict' || mr.has_conflicts === true ? 'yes' : state === 'mergeable' || mr.merge_status === 'can_be_merged' ? 'no' : 'unsure',   // has_conflicts is false also while nobody looked
    verdict: state === 'requested_changes' || reviewers.some((r) => r?.state === 'requested_changes') ? 'changes' : approvals?.approved_by?.length ? 'approved' : '', clean: state === 'mergeable' };   // its own "approved" is true also where nobody has to approve
}
async function gitLab(repos: Repo[], say: Say): Promise<Part> {
  let limit = false;
  const get = async (path: string): Promise<Said> => { if (limit) return { why: 'limit' }; const a = await say(labArgs(repos[0]!.host, path)); if ('why' in a && a.why === 'limit') limit = true; return a; };
  const each = async <T>(l: T[], f: (x: T) => Promise<void>): Promise<void> => { const left = [...l]; await Promise.all(Array.from({ length: 4 }, async () => { while (left.length) await f(left.shift()!); })); };   // four at a time
  const int = Number.isSafeInteger, list = (a: Said): any[] | Why => ('why' in a ? a.why : Array.isArray(a.answer) && a.answer.every((x: any) => int(x?.iid) && int(x.project_id)) ? a.answer : 'answer');
  const me = await get('user'); if ('why' in me || !int(me.answer.id)) return none(repos, 'why' in me ? me.why : 'answer');
  const asked = list(await get(ASKED)), mine = list(await get(MINE)); if (typeof asked === 'string') return none(repos, asked); if (typeof mine === 'string') return none(repos, mine);
  // By its number: a repo that moved is found by its old name too, GitLab sends a GET on.
  const at = new Map<number, Repo>(), off = new Map<Repo, Why>(), seen = new Map<string, Found>();
  await each(repos, async (r) => { const a = await get(`projects/${encodeURIComponent(r.slug)}`); if ('why' in a) off.set(r, a.unseen ? 'signin' : a.why); else if (int(a.answer.id)) at.set(a.answer.id, r); else off.set(r, 'answer'); });
  const all = new Map<string, { x: any; r: Repo; mine: boolean; asked: boolean }>();
  for (const [l, k] of [[asked, 'asked'], [mine, 'mine']] as const) for (const x of l) { const r = at.get(x.project_id), id = `${x.project_id}/${x.iid}`; if (r) all.set(id, { ...(all.get(id) ?? { x, r, mine: false, asked: false }), [k]: true }); }
  await each([...all], async ([id, m]) => {
    if (off.has(m.r)) return; const path = `projects/${m.x.project_id}/merge_requests/${m.x.iid}`, no = (why: Why) => { off.set(m.r, why); };
    const who = await get(`${path}/reviewers`); if ('why' in who || !Array.isArray(who.answer)) return no('why' in who ? who.why : 'answer');
    const own = who.answer.find((w: any) => w?.user?.id === me.answer.id), toMe = m.asked && !!own && !SAID.includes(own.state); if (!toMe && !m.mine) return;   // you gave your review: GitHub leaves it out then too
    const a = await get(path); if ('why' in a || a.answer.iid !== m.x.iid) return no('why' in a ? a.why : 'answer'); if (a.answer.state !== 'opened') return;   // it went in meanwhile
    const yes: Said = !toMe && a.answer.detailed_merge_status === 'mergeable' && a.answer.draft !== true ? await get(`${path}/approvals`) : { answer: { approved_by: [] } }; if ('why' in yes || !Array.isArray(yes.answer.approved_by)) return no('why' in yes ? yes.why : 'answer');
    seen.set(id, one(m.r, m.x.iid, a.answer.title, a.answer.source_branch, a.answer.web_url, turnOf(labFacts(a.answer, toMe, who.answer, yes.answer))));
  });
  return { found: [...all].flatMap(([id, m]) => (seen.has(id) && !off.has(m.r) ? [seen.get(id)!] : [])), off: [...off].map(([r, why]) => ({ project: r.p.title, why })) };
}
// glab without what the desk's own shell says of tokens and hosts: a token there would win over the sign-in, and a host there is meant for every host.
const labEnv = (): NodeJS.ProcessEnv => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => ['GLAB_CONFIG_DIR', 'GITLAB_CLIENT_ID'].includes(k) || !/^(GITLAB_|GLAB_|GL_|OAUTH_TOKEN$)/.test(k))), GLAB_NO_PROMPT: '1', GLAB_CHECK_UPDATE: 'false', GLAB_SEND_TELEMETRY: 'false', GLAB_SHOW_WHATS_NEW: 'false', GLAB_NO_MINDER_PROMPT: 'true', GLAB_COLOR: 'never' });

// ---- the hosts the desk asks itself, one row each
const HOSTS: Host[] = [
  { program: 'gh', is: (host) => host === 'github.com', most: SLOTS, ask: gitHub, env: () => ({ ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' }), whole: (_, answer) => !!answer?.data },   // one repo it may not see is an exit of 1 too, beside a good answer for the rest
  { program: 'glab', is: (host, forge) => /(^|[.-])gitlab[.-]/.test(host) || forge === 'gitlab', most: Infinity, ask: gitLab, env: labEnv, whole: (failed, answer) => !failed && typeof answer === 'object' && answer !== null },
];

export function pullsBook(o: Deps, now: () => number = Date.now) {
  let held: { at: number } & Part = { at: 0, found: [], off: [] }, going: Promise<unknown> | null = null;
  const moved = new Map<string, string>();   // GitHub's search for an old name finds nothing and does not say why
  // Paseo's list has no author, no checks and no review, so whose turn it is is not known. An empty one is believed only of a host that is no GitHub.
  async function viaPaseo(r: Repo, forge: string): Promise<Part> {
    try {
      const a = await o.search(r.p); if (a.authState !== 'authenticated') return none([r], 'signin');
      const items = (a.items ?? []).filter((x) => x.kind !== 'issue' && Number.isSafeInteger(x.number)); if (!items.length && forge === 'github') return none([r], 'answer');
      return { found: items.map((x) => one(r, x.number, x.title, x.headRefName, x.url, { turn: 'unsure', why: '', draft: /^\s*(\[draft\]|\(draft\)|draft:)/i.test(x.title), checks: 'unsure', conflicts: 'unsure' })), off: [] };
    } catch (e) { return none([r], kind((e as Error).message)); }
  }
  async function round(): Promise<void> {
    const ps = await o.projects(), remotes = await Promise.all(ps.map((p) => o.remote(p).catch(() => null))), repos = new Map<string, Repo>(), off: Part['off'] = [];
    ps.forEach((p, i) => {
      const s = remotes[i]; if (typeof s !== 'string') { off.push({ project: p.title, why: 'answer' }); return; }
      const r = repoOf(s), k = r ? `${r.host}/${r.slug}`.toLowerCase() : ''; if (r && !repos.has(k)) repos.set(k, { ...r, p });   // one repo in two projects shows once
    });
    // What a host of another name is, Paseo knows; it says github too where it does not, and then an empty list is not believed.
    const l = [...repos.values()], forges = await Promise.all(l.map((r) => (HOSTS.some((h) => h.is(r.host, '')) ? '' : o.forge(r.p).catch(() => 'github')))), asks: Promise<Part>[] = [], groups = new Map<string, { host: Host; of: Repo[] }>();
    l.forEach((r, i) => { const host = HOSTS.find((h) => h.is(r.host, forges[i]!)); if (!host) { asks.push(viaPaseo(r, forges[i]!)); return; } const g = groups.get(r.host) ?? { host, of: [] }; groups.set(r.host, g); g.of.push(r); });
    for (const { host, of } of groups.values()) for (let i = 0; i < of.length; i += host.most) asks.push(host.ask(of.slice(i, i + host.most), (args) => o.run(host.program, args), moved));
    const parts = await Promise.all(asks); held = { at: now(), found: parts.flatMap((p) => p.found), off: [...off, ...parts.flatMap((p) => p.off)] };
  }
  return {
    // Nothing runs by itself: an app that is open asks, and one answer serves them all.
    async pulls(press = false): Promise<Pulls> {
      if (going || !held.at || now() - held.at >= (press ? PRESSED : EVERY)) await (going ??= round().finally(() => { going = null; }));
      return { at: held.at, off: held.off, pulls: held.found.map((f) => f.pull) };
    },
    titles: async (): Promise<Record<string, { title: string; branch: string }>> => Object.fromEntries(held.found.map((f) => [f.pull.id, { title: f.title, branch: f.branch }])),
    // The address of one of them, for the shell and never for the app: https, and of the host its project has.
    address(id: unknown): string {
      const f = held.found.find((x) => x.pull.id === id); let u: URL | null = null; try { u = new URL(f?.url ?? ''); } catch { /* none */ }
      if (!f || u?.protocol !== 'https:' || u.host.toLowerCase() !== f.site || u.username || u.password) throw new Error('No address to open');
      return u.href;
    },
  };
}
