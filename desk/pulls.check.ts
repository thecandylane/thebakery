// node --test desk/pulls.check.ts: the open pull requests. What is asked of GitHub and GitLab, that they can only be read, whose turn, and that "none open" is never said for "no answer". A stand-in gh and glab, no host and no sign-in.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { EVERY, hubFacts, labArgs, labFacts, pullsBook, QUERY, repoOf, runHost, SLOTS, turnOf } from './pulls.ts';
import type { Deps, Said } from './pulls.ts';

const pr = (repo: string, number: number, more: object = {}) => ({ number, title: `Loaf ${number}`, url: `https://github.com/${repo}/pull/${number}`, isDraft: false, mergeable: 'MERGEABLE', mergeStateStatus: 'BLOCKED', reviewDecision: 'REVIEW_REQUIRED', headRefName: `b${number}`, repository: { nameWithOwner: repo }, latestOpinionatedReviews: { nodes: [] }, commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] }, ...more });
const roll = (state: string) => ({ commits: { nodes: [{ commit: { statusCheckRollup: { state } } }] } });
// GitLab as its docs shape it: merge requests by project, what the reviewers said, who approved. The person is number 1. say: another answer for a path, or undefined.
interface Mr { project: string; iid: number; mine?: boolean; reviewers?: Record<number, string>; approved?: number[]; [k: string]: any }
const mr = (project: string, iid: number, more: Partial<Mr> = {}): Mr => ({ project, iid, title: `Crust ${iid}`, source_branch: `s${iid}`, state: 'opened', draft: false, merge_status: 'can_be_merged', detailed_merge_status: 'not_approved', has_conflicts: false, head_pipeline: { id: 5, status: 'success' }, web_url: `https://gitlab.com/${project}/-/merge_requests/${iid}`, mine: true, ...more });
const lab = (o: { mrs?: Mr[]; names?: Record<string, string>; say?: (path: string) => Said | undefined } = {}) => {
  const names: string[] = [], number = (p: string) => (names.includes(p) ? names.indexOf(p) : names.push(p) - 1) + 100, bare = ({ project, mine, reviewers, approved, head_pipeline, ...x }: Mr) => ({ ...x, project_id: number(project), reviewers: Object.keys(reviewers ?? {}).map((id) => ({ id: +id, state: 'active' })) });
  return (args: string[]): Said => {
    const path = args[1]!, other = o.say?.(path); if (other) return other; const mrs = o.mrs ?? [];
    if (path === 'user') return { answer: { id: 1, username: 'baker' } };
    if (path.startsWith('merge_requests?')) return { answer: mrs.filter((m) => (path.includes('scope=created_by_me') ? m.mine : m.reviewers?.[1])).map(bare) };
    const [, one, iid, more] = /^projects\/([^/]+)(?:\/merge_requests\/(\d+)(?:\/(\w+))?)?$/.exec(path)!; if (!iid) { const slug = decodeURIComponent(one!), name = o.names?.[slug] ?? slug; return name ? { answer: { id: number(name), path_with_namespace: name } } : { why: 'answer', unseen: true }; }
    const m = mrs.find((x) => number(x.project) === +one! && x.iid === +iid)!; if (more === 'reviewers') return { answer: Object.entries(m.reviewers ?? {}).map(([id, state]) => ({ user: { id: +id, state: 'active' }, state })) };
    return { answer: more === 'approvals' ? { approved: true, approved_by: (m.approved ?? []).map((id) => ({ user: { id } })) } : { ...bare(m), ...('head_pipeline' in m ? { head_pipeline: m.head_pipeline } : {}) } };
  };
};
// A desk of made-up projects. gh answers what a host would for the repos it was asked of.
const desk = (remotes: Record<string, string | Error>, o: { mine?: any[]; asked?: any[]; hub?: (args: string[]) => Promise<Said>; lab?: (args: string[]) => Said; search?: Deps['search']; forge?: string; names?: Record<string, string>; errors?: any[] } = {}) => {
  const asked: string[][] = [], labbed: string[][] = [], searched: string[] = []; let t = 1_000_000;
  const vars = (args: string[]) => Object.fromEntries(args.flatMap((a, i) => (args[i - 1] === '-f' || args[i - 1] === '-F' ? [[a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]] : [])));
  const run: Deps['run'] = async (program, args) => {
    if (program === 'glab') { labbed.push(args); return (o.lab ?? lab())(args); }
    asked.push(args); if (o.hub) return o.hub(args); const v = vars(args), data: any = { mine: { nodes: [] }, asked: { nodes: [] } }, errors = [...(o.errors ?? [])];
    for (let i = 0; i < SLOTS; i++) if (v[`u${i}`]) { const s = `${v[`o${i}`]}/${v[`n${i}`]}`, name = o.names?.[s] ?? s; data[`r${i}`] = name ? { nameWithOwner: name } : null; if (!name) errors.push({ type: 'NOT_FOUND', path: [`r${i}`] }); }
    for (const k of ['mine', 'asked'] as const) data[k].nodes = (o[k] ?? []).filter((p) => v[k]!.includes(`repo:${p.repository.nameWithOwner} `)); return { answer: { data, ...(errors.length ? { errors } : {}) } };
  };
  const book = pullsBook({ projects: async () => Object.keys(remotes).map((title) => ({ title, path: `/w/${title}`, machine: 'laptop' })), remote: async (p) => { const r = remotes[p.title]!; if (r instanceof Error) throw r; return r; }, run, search: async (p) => { searched.push(p.title); return o.search!(p); }, forge: async () => o.forge ?? 'gitlab' }, () => t);
  return { book, asked, labbed, searched, vars, pass: (ms: number) => { t += ms; } };
};
const hub = (n: string) => `git@github.com:toy/${n}.git`;

test('GitHub can only be read: one fixed question, sent by one line of code, with nothing of a project in its text', async () => {
  assert.match(QUERY, /^query\(/); assert.equal(QUERY.match(/\b(query|mutation|subscription)\b\s*[\w({@]/g)?.length, 1, 'one operation, and it reads'); assert.ok(!/mutation|subscription/i.test(QUERY));
  const code = readFileSync(new URL('./pulls.ts', import.meta.url), 'utf8');
  assert.equal(code.match(/execFile\(/g)?.length, 1); assert.match(code, /execFile\(program, args,/); assert.equal(code.match(/'api'/g)?.length, 2, 'one line for each host'); assert.match(code, /return \['api', 'graphql', '--hostname', 'github\.com', '-f', `query=\$\{QUERY\}`,/); assert.equal(code.match(/o\.run\(/g)?.length, 1); assert.deepEqual(code.match(/\bsay\((?!args\b).*?\)\)/g), ['say(argsFor(slugs))', 'say(labArgs(repos[0]!.host, path))'], 'each host is asked in one place');
  assert.ok(!/mutation|subscription|'-X'|--input|--form|POST|PUT|PATCH|DELETE|spawn\(|(?<!\.)\bexec\(|fetch\(/i.test(code), 'no other way out'); assert.equal(readFileSync(new URL('./server.ts', import.meta.url), 'utf8').match(/\brunHost\b/g)?.length, 2, 'the desk hands gh and glab to the book and uses it for nothing else');
  const evil = ['mutation{x}', '-X', '--method=POST', 'a b', 'a"b', '$(x)', '@file'].flatMap((n) => [`https://github.com/toy/${n}`, `git@github.com:${n}/toy.git`]), d = desk(Object.fromEntries([...evil, hub('plain')].map((r, i) => [`p${i}`, r]))); await d.book.pulls();
  assert.ok(d.asked.length >= 1); for (const a of d.asked) {
    assert.deepEqual(a.slice(0, 6), ['api', 'graphql', '--hostname', 'github.com', '-f', `query=${QUERY}`]); const rest = a.slice(6); assert.equal(rest.length % 2, 0);
    rest.forEach((x, i) => assert.match(x, i % 2 ? (rest[i - 1] === '-F' ? /^u\d+=true$/ : /^(mine|asked|o\d+|n\d+)=[^"{}$]*$/) : /^-[fF]$/)); assert.equal(a.filter((x) => x.startsWith('query=')).length, 1);
  }
});
test('whose turn it is', () => {
  const say = (more: object, asked = false, blind = false) => { const r = turnOf(hubFacts(pr('toy/a', 1, more), asked, blind)); return `${r.turn} ${r.why} ${r.checks} ${r.conflicts}`; };
  assert.equal(say({}), 'waiting  passed no'); assert.equal(say({}, true), 'yours review passed no'); assert.equal(say({ reviewDecision: 'CHANGES_REQUESTED' }), 'yours changes passed no'); assert.equal(say(roll('FAILURE')), 'yours failed failed no'); assert.equal(say(roll('ERROR')), 'yours failed failed no');
  assert.equal(say(roll('PENDING')), 'waiting  running no'); assert.equal(say(roll('EXPECTED')), 'waiting  running no'); assert.equal(say(roll('NEW_WORD')), 'waiting  unsure no'); assert.equal(say({ mergeable: 'CONFLICTING' }), 'yours conflicts passed yes'); assert.equal(say({ mergeable: 'UNKNOWN' }), 'waiting  passed unsure');
  const none = { commits: { nodes: [{ commit: { statusCheckRollup: null } }] } }; assert.equal(say(none), 'waiting  none no'); assert.equal(say(none, false, true), 'waiting  unsure no', 'checks it may not see are not "none"');
  const yes = { reviewDecision: 'APPROVED', mergeStateStatus: 'CLEAN' }; assert.equal(say(yes), 'yours ready passed no'); for (const no of [{ isDraft: true }, { mergeStateStatus: 'BLOCKED' }, { mergeStateStatus: 'UNKNOWN' }, { mergeable: 'UNKNOWN' }]) assert.match(say({ ...yes, ...no }), /^waiting /, JSON.stringify(no));
  const by = (...l: string[]) => ({ reviewDecision: null, mergeStateStatus: 'CLEAN', latestOpinionatedReviews: { nodes: l.map((state) => ({ state })) } }); assert.match(say(by()), /^waiting/); assert.match(say(by('APPROVED')), /^yours ready/, 'a repo that asks for no review'); assert.match(say(by('APPROVED', 'CHANGES_REQUESTED')), /^yours changes/);
});
test('the repo behind an address', () => {
  const at = (s: string) => { const r = repoOf(s); return r && `${r.host} ${r.site} ${r.slug}`; };
  for (const s of ['git@github.com:toy/a.git', 'https://github.com/toy/a', 'https://me:secret@github.com/toy/a.git/', 'ssh://git@ssh.github.com:443/toy/a.git', 'https://www.github.com/toy/a']) assert.equal(at(s), 'github.com github.com toy/a', s);
  assert.equal(at('git@gitlab.com:toy/sub/a.git'), 'gitlab.com gitlab.com toy/sub/a'); assert.equal(at('ssh://git@altssh.gitlab.com:443/toy/a.git'), 'gitlab.com gitlab.com toy/a'); assert.equal(at('https://git.toy.example:8443/toy/a.git'), 'git.toy.example git.toy.example:8443 toy/a'); assert.equal(at('ssh://git@git.toy.example:2222/toy/a.git'), 'git.toy.example git.toy.example toy/a');
  for (const s of ['', '/srv/git/a.git', '../a', 'file:///srv/a.git', 'https://github.com/toy', 'https://github.com/']) assert.equal(at(s), null, s);
});
test('a review asked of you wins, a repo in two projects shows once, and the titles go out by their own call alone', async () => {
  const d = desk({ mill: hub('mill'), 'mill copy': 'https://github.com/Toy/Mill', oven: hub('oven'), notes: '' }, { mine: [pr('toy/mill', 7), pr('toy/oven', 9, { isDraft: true })], asked: [pr('toy/oven', 8)] }), g = await d.book.pulls();
  assert.deepEqual(g.pulls.map((p) => [p.id, p.turn, p.why, p.draft]), [['oven#8', 'yours', 'review', false], ['mill#7', 'waiting', '', false], ['oven#9', 'waiting', '', true]]); assert.deepEqual(g.off, []); assert.ok(!/Loaf|b7|toy|github/i.test(JSON.stringify(g)), 'no title, branch, repo or address');
  assert.deepEqual((await d.book.titles())['mill#7'], { title: 'Loaf 7', branch: 'b7' }); assert.equal(d.asked.length, 1); const v = d.vars(d.asked[0]!); assert.equal(v.mine, 'is:pr is:open archived:false repo:toy/mill repo:toy/oven author:@me'); assert.match(v.asked!, /review-requested:@me$/); assert.equal(v.u2, undefined);
});
test('none open and no answer are told apart, for each repo', async () => {
  const none = await desk({ mill: hub('mill') }).book.pulls(); assert.deepEqual([none.pulls, none.off], [[], []], 'the control: none open');
  for (const why of ['signin', 'limit', 'answer'] as const) { const g = await desk({ mill: hub('mill') }, { hub: async () => ({ why }) }).book.pulls(); assert.deepEqual(g.off, [{ project: 'mill', why }]); }
  const part = await desk({ mill: hub('mill'), gone: hub('gone') }, { names: { 'toy/gone': '' }, mine: [pr('toy/mill', 7)] }).book.pulls(); assert.deepEqual([part.pulls.length, part.off], [1, [{ project: 'gone', why: 'signin' }]]);
  for (const [answer, why] of [[{ data: { mine: { nodes: [] }, asked: null, r0: { nameWithOwner: 'toy/mill' } } }, 'answer'], [{ data: { mine: { nodes: [] }, asked: { nodes: [] }, r0: { nameWithOwner: 'toy/mill' } }, errors: [{ message: 'Something went wrong', path: ['mine'] }] }, 'answer'], [{ data: { mine: null, asked: null }, errors: [{ type: 'RATE_LIMITED', message: 'x' }] }, 'limit'], [{ data: {} }, 'answer']] as const) assert.deepEqual((await desk({ mill: hub('mill') }, { hub: async () => ({ answer }) }).book.pulls()).off, [{ project: 'mill', why }], JSON.stringify(answer));
  const blind = await desk({ mill: hub('mill') }, { mine: [pr('toy/mill', 7, { commits: { nodes: [{ commit: { statusCheckRollup: null } }] } })], errors: [{ type: 'FORBIDDEN', path: ['mine', 'nodes', 0, 'commits', 'nodes', 0, 'commit', 'statusCheckRollup'] }] }).book.pulls(); assert.equal(blind.pulls[0]!.checks, 'unsure');
  assert.deepEqual((await desk({ mill: new Error('away') }).book.pulls()).off, [{ project: 'mill', why: 'answer' }], 'a machine that does not say where its origin is');
  const l = { mill: hub('mill') }; let bad = false; const d = desk(l, { hub: async () => (bad ? { why: 'limit' } : { answer: { data: { mine: { nodes: [pr('toy/mill', 7)] }, asked: { nodes: [] }, r0: { nameWithOwner: 'toy/mill' } } } }) }); assert.equal((await d.book.pulls()).pulls.length, 1); bad = true; d.pass(EVERY); const g = await d.book.pulls(); assert.deepEqual([g.pulls, g.off.length], [[], 1], 'an old good answer is not said again');
});
test('a repo that was renamed is asked for by its new name', async () => {
  const d = desk({ mill: hub('old') }, { names: { 'toy/old': 'toy/new' }, mine: [pr('toy/new', 7)] }); assert.deepEqual((await d.book.pulls()).pulls.map((p) => p.id), ['mill#7']); assert.equal(d.asked.length, 2); d.pass(EVERY); await d.book.pulls(); assert.equal(d.asked.length, 3, 'once found, it is kept');
});
test('GitLab can only be read: a GET of one of six paths, whatever a project is called', async () => {
  const PATHS = [/^user$/, /^merge_requests\?scope=(created_by_me|reviews_for_me)&state=opened&non_archived=true&per_page=100&with_merge_status_recheck=true$/, /^projects\/[\w.~!'()*%-]+$/, /^projects\/\d+\/merge_requests\/\d+$/, /^projects\/\d+\/merge_requests\/\d+\/reviewers$/, /^projects\/\d+\/merge_requests\/\d+\/approvals$/];
  const evil = ['a?x=1', 'a#b', ':id', ':fullpath/x', '../user', '--method=POST', '-X', '@file', 'a&b', 'a/merge_requests/1/merge', 'a%2Fmerge'].flatMap((n) => [`git@gitlab.com:toy/${n}`, `https://git.toy.example/toy/${n}`]), l = Object.fromEntries([...evil, 'git@gitlab.com:toy/mill.git'].map((r, i) => [`p${i}`, r]));
  const d = desk(l, { lab: lab({ mrs: [mr('toy/mill', 1, { detailed_merge_status: 'mergeable' })] }) }); await d.book.pulls(); const used = new Set<number>();
  for (const a of d.labbed) { const i = PATHS.findIndex((p) => p.test(a[1]!)); assert.ok(i >= 0, a[1]); used.add(i); assert.deepEqual(a, ['api', a[1], '--method', 'GET', '--hostname', a[5], ...(i === 1 ? ['--paginate'] : [])]); assert.match(a[5]!, /^(gitlab\.com|git\.toy\.example)$/); }
  assert.equal(used.size, PATHS.length, 'the control: every kind of call was made');
  for (const no of ['', 'users', 'user/keys', 'personal_access_tokens', 'graphql', 'projects', 'projects/1/merge_requests/2/merge', 'projects/1/merge_requests/2/approve', 'projects/1/merge_requests/2/notes', 'projects/1/variables', 'projects/a?x=1', 'projects/:id', 'merge_requests?scope=all', 'https://evil.example/', 'user\nx']) assert.throws(() => labArgs('gitlab.com', no), /Not a call that reads/, no);
});
test('whose turn it is on GitLab: the same words as on GitHub', () => {
  const say = (more: object, asked = false, reviewers: any[] = [], by: number[] = []) => { const r = turnOf(labFacts(mr('toy/a', 1, more), asked, reviewers, { approved_by: by.map((id) => ({ user: { id } })) })); return `${r.turn} ${r.why} ${r.checks} ${r.conflicts}`; }, pipe = (status: string) => ({ head_pipeline: { status } });
  assert.equal(say({}), 'waiting  passed no'); assert.equal(say({}, true), 'yours review passed no'); assert.equal(say({ detailed_merge_status: 'requested_changes' }), 'yours changes passed no'); assert.equal(say({}, false, [{ state: 'approved' }, { state: 'requested_changes' }]), 'yours changes passed no', 'where asking for changes does not block');
  assert.equal(say(pipe('failed')), 'yours failed failed no'); for (const s of ['created', 'waiting_for_resource', 'preparing', 'waiting_for_callback', 'pending', 'running', 'canceling', 'scheduled']) assert.equal(say(pipe(s)), 'waiting  running no', s); for (const s of ['canceled', 'skipped', 'manual', 'new_word']) assert.equal(say(pipe(s)), 'waiting  unsure no', s);
  assert.equal(say({ head_pipeline: null }), 'waiting  none no'); assert.equal(say({ head_pipeline: undefined }), 'waiting  unsure no', 'pipelines it may not see are not "none"');
  assert.equal(say({ detailed_merge_status: 'conflict' }), 'yours conflicts passed yes'); assert.equal(say({ has_conflicts: true, merge_status: 'cannot_be_merged' }), 'yours conflicts passed yes'); for (const s of ['unchecked', 'checking', 'cannot_be_merged_recheck']) assert.equal(say({ detailed_merge_status: 'checking', merge_status: s }), 'waiting  passed unsure', `${s}: has_conflicts is false, and means nothing yet`);
  const ok = { detailed_merge_status: 'mergeable' }; assert.equal(say(ok, false, [], [2]), 'yours ready passed no'); assert.equal(say(ok), 'waiting  passed no', 'nobody looked at it yet'); assert.match(say({ ...ok, draft: true }, false, [], [2]), /^waiting/); for (const s of ['not_approved', 'ci_still_running', 'ci_must_pass', 'discussions_not_resolved', 'need_rebase', 'merge_request_blocked', 'new_word']) assert.match(say({ detailed_merge_status: s }, false, [], [2]), /^waiting/, s);
});
test('GitLab, whole: yours and those you are asked to review, in the repos of this desk alone', async () => {
  const mrs = [mr('toy/mill', 1, { reviewers: { 2: 'requested_changes' } }), mr('toy/mill', 2, { detailed_merge_status: 'mergeable', approved: [2] }), mr('toy/sub/oven', 3, { mine: false, reviewers: { 1: 'unreviewed' } }), mr('toy/sub/oven', 4, { mine: false, reviewers: { 1: 'approved' } }), mr('toy/sub/oven', 5, { mine: false, reviewers: { 1: 'unapproved', 2: 'approved' } }), mr('toy/sub/oven', 6, { reviewers: { 1: 'unreviewed' } }), mr('toy/elsewhere', 7), mr('toy/mill', 8, { draft: true, detailed_merge_status: 'draft_status' })];
  const d = desk({ mill: 'git@gitlab.com:toy/mill.git', 'mill copy': 'https://gitlab.com/Toy/Mill.git', oven: 'https://gitlab.com/toy/sub/oven.git', hub: hub('hub') }, { lab: lab({ mrs }), mine: [pr('toy/hub', 9)] }), g = await d.book.pulls();
  assert.deepEqual(g.pulls.map((p) => [p.id, p.turn, p.why, p.draft]).sort(), [['hub#9', 'waiting', '', false], ['mill#1', 'yours', 'changes', false], ['mill#2', 'yours', 'ready', false], ['mill#8', 'waiting', '', true], ['oven#3', 'yours', 'review', false], ['oven#5', 'yours', 'review', false], ['oven#6', 'yours', 'review', false]]); assert.deepEqual(g.off, []);
  assert.ok(!/Crust|"s\d|toy|gitlab/i.test(JSON.stringify(g)), 'no title, branch, repo or address'); assert.deepEqual((await d.book.titles())['oven#3'], { title: 'Crust 3', branch: 's3' }); assert.equal(d.book.address('mill#1'), 'https://gitlab.com/toy/mill/-/merge_requests/1'); assert.deepEqual([d.asked.length, d.searched.length], [1, 0]); assert.ok(!d.labbed.some((a) => a[1]!.endsWith('merge_requests/7')));
});
test("a company's own GitLab: known by its name or by Paseo's word, each host asked by itself", async () => {
  const at = (h: string) => mr('toy/mill', 1, { web_url: `https://${h}/toy/mill/-/merge_requests/1` }), d = desk({ a: 'https://git.toy.example:8443/toy/mill.git', b: 'git@gitlab.toy.example:toy/mill.git' }, { lab: (args) => lab({ mrs: [at(args[5] === 'git.toy.example' ? 'git.toy.example:8443' : args[5]!)] })(args) }); assert.deepEqual((await d.book.pulls()).pulls.map((p) => p.id).sort(), ['a#1', 'b#1']);
  assert.deepEqual([...new Set(d.labbed.map((a) => a[5]))].sort(), ['git.toy.example', 'gitlab.toy.example']); assert.equal(d.book.address('a#1'), 'https://git.toy.example:8443/toy/mill/-/merge_requests/1'); assert.equal(d.searched.length, 0);
  const half = desk({ a: 'git@gitlab.toy.example:toy/mill.git', b: 'git@gitlab.com:toy/mill.git' }, { lab: (args) => (args[5] === 'gitlab.com' ? lab({ mrs: [mr('toy/mill', 1)] })(args) : { why: 'signin' }) }), g = await half.book.pulls(); assert.deepEqual([g.pulls.map((p) => p.id), g.off], [['b#1'], [{ project: 'a', why: 'signin' }]], 'one host without a sign-in does not hide the other');
});
test('GitLab: none open and no answer are told apart, whichever call fails', async () => {
  const l = { mill: 'git@gitlab.com:toy/mill.git', oven: 'git@gitlab.com:toy/oven.git' }, mrs = [mr('toy/mill', 1, { detailed_merge_status: 'mergeable', approved: [2] }), mr('toy/oven', 2)], ask = async (say?: (p: string) => Said | undefined, names?: Record<string, string>) => { const g = await desk(l, { lab: lab({ mrs, say, names }) }).book.pulls(); return [g.pulls.map((p) => p.id).sort().join(), g.off.map((x) => `${x.project} ${x.why}`).sort().join()]; };
  assert.deepEqual(await ask(), ['mill#1,oven#2', '']); const none = await desk(l).book.pulls(); assert.deepEqual([none.pulls, none.off], [[], []], 'the control: none open');
  for (const p of [/^user$/, /created_by_me/, /reviews_for_me/]) { for (const why of ['signin', 'answer', 'limit'] as const) assert.deepEqual(await ask((x) => (p.test(x) ? { why } : undefined)), ['', `mill ${why},oven ${why}`], String(p)); for (const answer of [{}, { message: 'x' }, [{}], [{ iid: 1 }]]) assert.deepEqual(await ask((x) => (p.test(x) ? { answer } : undefined)), ['', 'mill answer,oven answer'], JSON.stringify(answer)); }
  for (const p of [/merge_requests\/1$/, /1\/reviewers$/, /1\/approvals$/]) { assert.deepEqual(await ask((x) => (p.test(x) ? { why: 'answer' } : undefined)), ['oven#2', 'mill answer'], String(p)); assert.deepEqual(await ask((x) => (p.test(x) ? { answer: {} } : undefined)), ['oven#2', 'mill answer'], String(p)); }
  assert.deepEqual(await ask(undefined, { 'toy/oven': '' }), ['mill#1', 'oven signin'], 'a repo this sign-in may not see'); assert.deepEqual(await ask((x) => (x.includes('oven') ? { why: 'answer' } : undefined)), ['mill#1', 'oven answer']); assert.deepEqual(await ask((x) => (x.endsWith('merge_requests/2') ? { answer: { ...mrs[1], state: 'merged' } } : undefined)), ['mill#1', ''], 'it went in meanwhile');
  const many = desk(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`p${i}`, `git@gitlab.com:toy/r${i}.git`])), { lab: lab({ say: (x) => (/^projects/.test(x) ? { why: 'limit' } : undefined) }) }); assert.equal((await many.book.pulls()).off.length, 30); assert.ok(many.labbed.length <= 7, `after a limit nothing more is asked: ${many.labbed.length}`);
});
test('a GitLab repo that moved is known by its number', async () => {
  const d = desk({ mill: 'git@gitlab.com:toy/old.git' }, { lab: lab({ mrs: [mr('toy/new', 7)], names: { 'toy/old': 'toy/new' } }) }); assert.deepEqual((await d.book.pulls()).pulls.map((p) => p.id), ['mill#7']);
});
test('any other host goes through Paseo, and an empty list of a GitHub is not believed', async () => {
  const at = 'git@code.toy.example:toy/mill.git', items = [{ kind: 'change_request', number: 3, title: 'Draft: crust', url: 'https://code.toy.example/toy/mill/pulls/3', headRefName: 'crust' }, { kind: 'issue', number: 4 }];
  const d = desk({ mill: at }, { forge: 'gitea', search: async () => ({ items, authState: 'authenticated' }) }), g = await d.book.pulls(); assert.deepEqual(g.pulls, [{ id: 'mill#3', project: 'mill', number: 3, turn: 'unsure', why: '', draft: true, checks: 'unsure', conflicts: 'unsure' }]); assert.deepEqual([d.asked.length, d.labbed.length], [0, 0]); assert.equal(d.book.address('mill#3'), items[0]!.url);
  const off = async (search: Deps['search'], forge = 'gitea') => (await desk({ mill: at }, { search, forge }).book.pulls()).off.map((x) => x.why).join(), empty = async () => ({ items: [], authState: 'authenticated' });
  assert.equal(await off(empty), ''); assert.equal(await off(empty, 'github'), 'answer'); assert.equal(await off(async () => ({ items: [], authState: 'unauthenticated' })), 'signin'); assert.equal(await off(async () => { throw new Error('429 Too Many Requests'); }), 'limit'); assert.equal(await off(async () => { throw new Error('403 Forbidden'); }), 'answer');
});
test('only an https address of the host the project has is opened', async () => {
  const urls = ['https://github.com/toy/mill/pull/1', 'http://github.com/toy/mill/pull/2', 'https://github.com.evil.example/x', 'https://me@github.com/x', 'javascript:alert(1)', '', 'https://github.com:8443/x'], d = desk({ mill: hub('mill') }, { mine: urls.map((url, i) => pr('toy/mill', i + 1, { url })) }); await d.book.pulls();
  assert.equal(d.book.address('mill#1'), urls[0]); for (const id of [2, 3, 4, 5, 6, 7, 99].map((n) => `mill#${n}`).concat('', urls[0]!)) assert.throws(() => d.book.address(id), /No address/, id);
});
test('calls: nothing by itself, a round every 10 minutes at most, a press now and then; counted for 1 and 20 projects', async () => {
  const hour = async (n: number, kind = 'github') => { const d = desk(Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, `git@${kind}.com:toy/r${i}.git`])), { search: async () => ({ items: [], authState: 'authenticated' }) }); for (let s = 0; s < 3600; s += 15) { await Promise.all([d.book.pulls(), d.book.pulls()]); d.pass(15_000); } return d.asked.length + d.labbed.length; };
  const got = { 'GitHub, 1 project': await hour(1), 'GitHub, 20 projects': await hour(20), 'GitHub, 21 projects': await hour(21), 'GitLab, 1 project': await hour(1, 'gitlab'), 'GitLab, 20 projects': await hour(20, 'gitlab') }; console.log('asked in an hour with the window open, in two windows at once:', JSON.stringify(got)); assert.deepEqual(Object.values(got), [6, 6, 12, 24, 138]);
  const d = desk({ mill: hub('mill') }); assert.equal(d.asked.length, 0); await d.book.titles(); assert.equal(d.asked.length, 0, 'titles ask nothing'); await d.book.pulls(); for (let i = 0; i < 9; i++) await d.book.pulls(true); assert.equal(d.asked.length, 1, 'pressed at once'); d.pass(30_000); await d.book.pulls(true); assert.equal(d.asked.length, 2);
});
test('gh and glab as programs: a time limit, and of a failure its kind alone', async () => {
  const runGh = (args: string[], ms?: number) => runHost('gh', args, ms), was = { ...process.env };
  const dir = mkdtempSync(join(tmpdir(), 'pulls-')), path = process.env.PATH, put = (sh: string) => { for (const p of ['gh', 'glab']) writeFileSync(join(dir, p), `#!/bin/sh\n${sh}\n`, { mode: 0o755 }); };
  try {
    process.env.PATH = dir; assert.deepEqual(await runGh([]), { why: 'signin' }, 'not there'); assert.deepEqual(await runHost('glab', []), { why: 'signin' }, 'not there'); process.env.PATH = `${dir}${delimiter}/usr/bin${delimiter}/bin`;
    for (const [sh, why] of [["echo 'To get started with GitHub CLI, please run:  gh auth login' >&2; exit 4", 'signin'], ["echo 'gh: Bad credentials (HTTP 401)' >&2; exit 1", 'signin'], ["echo 'gh: API rate limit exceeded for user ID 1.' >&2; exit 1", 'limit'], [`echo '{"errors":[{"type":"RATE_LIMITED","message":"pistachio"}]}'; exit 1`, 'limit'], ["echo 'error connecting to api.github.com pistachio' >&2; exit 1", 'answer'], ['echo pistachio', 'answer'], ["echo 'HTTP 502' >&2; exit 1", 'answer']] as const) { put(sh); assert.deepEqual(await runGh(['api']), { why }, sh); }
    put(`echo '{"data":{"r0":null},"errors":[{"type":"NOT_FOUND","path":["r0"]}]}'; echo 'gh: Could not resolve' >&2; exit 1`); assert.ok('answer' in await runGh(['api']), 'a good answer beside a repo it may not see'); put('exec sleep 20'); const t = Date.now(); assert.deepEqual(await runGh(['api'], 300), { why: 'answer' }); assert.ok(Date.now() - t < 5000);
    // glab: its own words for a failure are not in its docs, so more than one shape of them; a page that failed after good ones is no answer
    for (const [sh, said] of [[`echo '{"message":"401 Unauthorized"}'; echo 'glab: 401 Unauthorized (HTTP 401)' >&2; exit 1`, { why: 'signin' }], ["echo 'To get started, run: glab auth login' >&2; exit 1", { why: 'signin' }], [`echo '{"message":"404 Project Not Found"}'; exit 1`, { why: 'answer', unseen: true }], ["echo 'glab: 403 Forbidden (HTTP 403)' >&2; exit 1", { why: 'answer', unseen: true }], ["echo 'HTTP 429 Too Many Requests pistachio' >&2; exit 1", { why: 'limit' }], [`echo '[{"iid":1}]'; echo 'HTTP 502 pistachio' >&2; exit 1`, { why: 'answer' }], ["echo '[1][2]'", { why: 'answer' }], ['echo null', { why: 'answer' }], ['echo pistachio', { why: 'answer' }]] as const) { put(sh); assert.deepEqual(await runHost('glab', ['api']), said, sh); }
    Object.assign(process.env, { GITLAB_TOKEN: 'x', GITLAB_API_HOST: 'x', GITLAB_HOST: 'x', GL_HOST: 'x', OAUTH_TOKEN: 'x', GLAB_DEBUG_HTTP: 'x', GLAB_CONFIG_DIR: '/kept' }); put(`printf '{"env":"%s","dir":"%s","at":"%s"}' "$GITLAB_TOKEN$GITLAB_API_HOST$GITLAB_HOST$GL_HOST$OAUTH_TOKEN$GLAB_DEBUG_HTTP" "$GLAB_CONFIG_DIR" "$PWD"`); assert.deepEqual(await runHost('glab', ['api']), { answer: { env: '', dir: '/kept', at: '/' } }, 'no token or host of the shell');
  } finally { for (const k of ['GITLAB_TOKEN', 'GITLAB_API_HOST', 'GITLAB_HOST', 'GL_HOST', 'OAUTH_TOKEN', 'GLAB_DEBUG_HTTP', 'GLAB_CONFIG_DIR']) if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k]; process.env.PATH = path; rmSync(dir, { recursive: true, force: true }); }
});
