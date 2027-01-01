// node --test desk/jobs.check.ts: the job search on the disk: old marks, many at once, two hands at once, what a chat may not do, and a file that cannot be read. All people and companies are made up.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { clock, dayTime, dueGroups, dueOf, finds, linkKey, safeUrl } from '../client/jobs-core.ts';
import { askJobs, doneJob, nextJobs } from './engine/server/jobtool.ts';
import { Changed, chatJobs, dayOf, jobBook } from './jobs.ts';

const dirs: string[] = []; after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const RADAR = [
  { id: 'r1', source: 'board', sources: ['board', 'feed'], company: 'Northwind', title: 'Map engineer', location: 'Austin', remote: true, url: 'https://jobs.example/1?utm_source=feed', posted: '2026-12-20T10:00:00Z', score: 91, reasons: ['Maps', 'Small team'], flags: ['On call'], snippet: 'Draw maps.' },
  { id: 'r2', source: 'board', company: 'Contoso', title: 'Web engineer', location: 'Remote', remote: true, url: 'https://jobs.example/2', posted: '2026-12-21T10:00:00Z', score: 80, reasons: [], flags: [], snippet: '' },
  { id: 'r3', source: 'board', company: 'Fabrikam', title: 'Data engineer', location: 'Tulsa', url: 'https://jobs.example/3', posted: '2026-12-22T10:00:00Z', score: 75, reasons: [], flags: [], snippet: '' },
];
const MARKS = { r2: { mark: 'applied', at: '2026-12-23T12:00:00.000Z' }, r3: { mark: 'skip', at: '2026-12-23T13:00:00.000Z' }, gone: { mark: 'applied', at: '2026-12-01T00:00:00.000Z' } };
const desk = (radar: any[] = RADAR, marks: object = MARKS) => {
  const dir = mkdtempSync(join(tmpdir(), 'jobs-')); dirs.push(dir); if (marks) writeFileSync(join(dir, 'jobs.json'), JSON.stringify(marks));
  let queue = radar, t = Date.parse('2026-12-26T18:00:00Z');
  return { dir, book: jobBook({ dir, radar: async () => { if (!queue) throw new Error('away'); return queue; }, now: () => t }), file: join(dir, 'job-book.json'), radar: (l: any) => { queue = l; }, on: (ms: number) => { t += ms; } };
};
const CHAT = { by: 'Resume helper', chat: 'c1' };

test('the queue stands as Found, and old marks as states, also when the queue is gone', async () => {
  const d = desk(), all = await d.book.all(), of = (id: string, l = all.jobs) => l.find((j) => j.id === id)!;
  assert.deepEqual(all.jobs.map((j) => [j.id, j.state, j.reason]), [['r1', 'found', ''], ['r2', 'applied', ''], ['r3', 'closed', 'Skipped']]);
  assert.equal(of('r1').place, 'Austin · Remote'); assert.equal(of('r1').via, 'board, feed'); assert.equal(of('r1').why, 'Maps\nSmall team');
  assert.ok(!existsSync(d.file), 'looking writes nothing');
  await d.book.act({ op: 'set', id: 'r1', set: { pay: '120k' } });
  d.radar([]); const later = await d.book.all();
  assert.deepEqual(later.jobs.map((j) => [j.id, j.state]).sort(), [['r1', 'found'], ['r2', 'applied'], ['r3', 'closed']]);
  assert.equal(of('r1', later.jobs).pay, '120k'); assert.equal(of('r1', later.jobs).title, 'Map engineer');
  assert.deepEqual((await d.book.one('r2'))!.history!.map((h) => [h.at, h.what, h.to]), [[Date.parse('2026-12-23T12:00:00Z'), 'state', 'Applied']]);
  assert.deepEqual(JSON.parse(readFileSync(join(d.dir, 'jobs.json'), 'utf8')), MARKS, 'the old file is as it was');
  assert.equal(statSync(d.file).mode & 0o777, 0o600);
  d.radar(null); const away = await d.book.all(); assert.equal(away.jobs.length, 3); assert.match(away.error!, /queue/);
});

test('a hundred at once, and the same link is the same job', async () => {
  const d = desk(), list = Array.from({ length: 100 }, (_, i) => ({ company: `Shop ${i}`, title: 'Baker', url: `https://careers.example/${i}`, ...(i % 2 ? { state: 'preparing' } : {}) }));
  const got = await d.book.act({ op: 'add', list }) as any[]; assert.equal(new Set(got.map((g) => g.id)).size, 100);
  const again = await d.book.act({ op: 'add', list: [{ url: 'https://www.careers.example/7/?utm_campaign=x#top', company: 'Other', title: 'Other', pay: '90k' }, { url: 'https://jobs.example/1', title: 'Map engineer', notes: 'mine' }, { url: 'https://x.example/a', title: 'A' }, { url: 'https://x.example/a/', title: 'A' }, { url: 'javascript:alert(1)', title: 'bad' }, { notes: 'no name' }] }) as any[];
  assert.deepEqual(again.map((g) => [!!g.there, g.error ?? '']), [[true, ''], [true, ''], [false, ''], [true, ''], [false, '5: A link starts with https://'], [false, '6: A job needs a role or a company']]);
  assert.equal(again[1].id, 'r1', 'one of the queue is that one'); const seven = (await d.book.one(got[7].id))!; assert.equal(seven.company, 'Shop 7', 'what stands is not written over'); assert.equal(seven.pay, '90k');
  assert.equal((await d.book.all()).jobs.length, 104);
  // one of the queue that comes later with a link the owner has already is not shown twice
  d.radar([...RADAR, { ...RADAR[0], id: 'r9', url: 'https://careers.example/3' }]); assert.ok(!(await d.book.all()).jobs.some((j) => j.id === 'r9'));
});

test('two hands at once lose nothing', async () => {
  const d = desk(), [{ id }] = await d.book.act({ op: 'add', list: [{ company: 'Northwind', title: 'Cook', notes: 'one' }] }) as any[];
  // different fields, fifty at the same moment: all stand
  await Promise.all([...Array.from({ length: 48 }, (_, i) => d.book.act({ op: 'add', list: [{ company: `C${i}`, title: 'x' }] })), d.book.act({ op: 'set', id, set: { pay: '1' }, was: { pay: '' } }), d.book.act({ op: 'set', id, set: { place: 'Here' }, was: { place: '' } })]);
  const j = (await d.book.one(id))!; assert.deepEqual([j.pay, j.place, (await d.book.all()).jobs.length], ['1', 'Here', 52]);
  // the same field: the second is told, with what stands there
  await d.book.act({ op: 'set', id, set: { notes: 'two' }, was: { notes: 'one' } });
  await assert.rejects(d.book.act({ op: 'set', id, set: { notes: 'three', pay: '9' }, was: { notes: 'one' } }), (e) => e instanceof Changed && e.now === 'two' && e.message === 'Changed by You');
  assert.equal((await d.book.one(id))!.pay, '1', 'nothing of a refused change is written');
  await d.book.act({ op: 'set', id, set: { notes: 'two' }, was: { notes: 'one' } });   // the same words twice are no quarrel
  // a chat names the rev it read
  const rev = (await d.book.one(id))!.rev; await assert.rejects(d.book.act({ op: 'set', id, set: { why: 'x' } }, CHAT), /Name what you read/);
  await d.book.act({ op: 'set', id, rev, set: { why: 'Bread' } }, CHAT); await assert.rejects(d.book.act({ op: 'set', id, rev, set: { why: 'Cake' } }, CHAT), /Changed by Resume helper/);
});

test('a chat proposes; only the owner sets Applied, Offer and Closed, and only they take away', async () => {
  const d = desk(), [{ id }, { id: two }] = await d.book.act({ op: 'add', list: [{ company: 'Northwind', title: 'Cook' }, { company: 'Contoso', title: 'Cook', state: 'applied' }] }, CHAT) as any[];
  const now = async (x = id) => (await d.book.one(x))!, say = async (set: object) => d.book.act({ op: 'set', id, rev: (await now()).rev, set }, CHAT);
  assert.deepEqual([(await now(two)).state, (await now(two)).ask!.state], ['found', 'applied']);
  await say({ state: 'ready' }); assert.equal((await now()).state, 'ready');
  for (const state of ['applied', 'offer', 'closed']) { await say({ state, reason: 'Expired' }); const j = await now(); assert.equal(j.state, 'ready'); assert.deepEqual([j.ask!.state, j.ask!.by], [state, 'Resume helper']); }
  await assert.rejects(d.book.act({ op: 'answer', id, yes: true, asked: 1 }), /not proposed/); await assert.rejects(d.book.act({ op: 'answer', id, yes: true }, CHAT), /Only the owner/);
  await d.book.act({ op: 'answer', id, yes: true, asked: (await now()).ask!.at }); assert.deepEqual([(await now()).state, (await now()).reason, (await now()).ask], ['closed', 'Expired', null]);
  await say({ state: 'found' }); assert.equal((await now()).state, 'closed', 'nor does it open one the owner closed'); assert.equal((await now()).ask!.state, 'found');
  await d.book.act({ op: 'answer', list: [{ id }, { id: two }], yes: false }); assert.deepEqual([(await now()).ask, (await now(two)).state], [null, 'found']);
  await d.book.act({ op: 'set', id: two, set: { state: 'applied' } }); await d.book.act({ op: 'set', id: two, rev: (await now(two)).rev, set: { state: 'interview' } }, CHAT); assert.equal((await now(two)).state, 'interview');
  for (const op of ['drop', 'back', 'unpaper', 'allow']) await assert.rejects(d.book.act({ op, id, project: 'x' }, CHAT), /Only the owner/);
  await d.book.act({ op: 'drop', id }); assert.equal(await d.book.one(id), null); await d.book.act({ op: 'back', id }); assert.equal((await now()).title, 'Cook');
  const h = (await now()).history!; assert.ok(h.some((x) => x.by === 'Resume helper' && x.chat === 'c1' && x.what === 'state') && h.some((x) => x.by === 'You' && x.to === 'Closed'));
});

test('typing is one line of history, and an old text stays in it', async () => {
  const d = desk(), [{ id }] = await d.book.act({ op: 'add', list: [{ title: 'Cook', notes: 'before' }] }) as any[], put = (notes: string) => d.book.act({ op: 'set', id, set: { notes } });
  await put('a'); d.on(5000); await put('ab'); d.on(700000); await put('abc');
  assert.deepEqual((await d.book.one(id))!.history!.slice(1).map((h) => [h.from, h.to]), [['before', 'ab'], ['ab', 'abc']]);
});

test('papers: a new version is a new paper, and each says where it was used', async () => {
  const d = desk(), [{ id }] = await d.book.act({ op: 'add', list: [{ title: 'Cook' }] }) as any[];
  const a = await d.book.act({ op: 'paper', job: id, set: { kind: 'resume', name: 'Short', for: 'Startups', link: 'https://docs.example/d/1' } }) as any;
  assert.deepEqual((await d.book.one(id))!.papers, [a.id]); await assert.rejects(d.book.act({ op: 'paper', id: a.id, set: { name: 'Mine' } }, CHAT), /new paper/); await assert.rejects(d.book.act({ op: 'paper', set: { name: 'x', link: 'http://docs.example' } }), /https/);
  await d.book.act({ op: 'use', id, paper: a.id, on: false }); await d.book.act({ op: 'use', id, paper: a.id }); await d.book.act({ op: 'unpaper', id: a.id }); assert.deepEqual([(await d.book.one(id))!.papers, (await d.book.all()).papers], [[], []]);
  await assert.rejects(d.book.act({ op: 'use', id, paper: a.id }), /No such paper/); await d.book.act({ op: 'repaper', id: a.id }); assert.deepEqual([(await d.book.one(id))!.papers, (await d.book.all()).papers], [[a.id], [a]], 'all of it is back, and on its job'); await assert.rejects(d.book.act({ op: 'repaper', id: a.id }), /No such paper/);
});

test('a removed PDF stays on the disk and comes back', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jobs-')); dirs.push(dir); writeFileSync(join(dir, 'one.pdf'), '%PDF-');
  const book = jobBook({ dir, radar: async () => [], take: async () => ({ path: 'one.pdf', name: 'One.pdf', size: 5 }) }), p = await book.act({ op: 'paper', upload: 'u' }) as any;
  assert.equal((await book.file(p.id))!.name, 'One.pdf'); await book.act({ op: 'unpaper', id: p.id }); assert.equal(await book.file(p.id), null); assert.ok(existsSync(join(dir, 'one.pdf'))); await book.act({ op: 'repaper', id: p.id }); assert.equal((await book.file(p.id))!.path, join(dir, 'one.pdf'));
});

test('bakery_jobs: from the chat to the book and back, only where the owner turned it on', async () => {
  const d = desk(), space = join(d.dir, 'space'), home = join(d.dir, 'engine'), me = { id: 'c9', cwd: space, title: 'You' }; mkdirSync(space); writeFileSync(join(d.dir, 'else.pdf'), '%PDF-'); symlinkSync(join(d.dir, 'else.pdf'), join(space, 'link.pdf')); writeFileSync(join(space, 'Mine.pdf'), '%PDF-1');
  const seen: string[] = [], ask = async (args: Record<string, unknown>) => {   // the desk holds its question open first, as it does
    const next = nextJobs(200), said = askJobs(home, me, '/work/shop', space, args); said.catch(() => {});
    for (const c of await next) await chatJobs(d.book, c, async () => { seen.push(readFileSync(c.file, 'utf8')); throw new Error('taken'); }).then((t) => doneJob(c.id, t, false), (e) => doneJob(c.id, e.message, true));
    return said;
  };
  await assert.rejects(ask({ do: 'list' }), /off for this project/); await d.book.act({ op: 'allow', project: '/work/shop', on: true });
  const jobs = Array.from({ length: 100 }, (_, i) => ({ title: `Cook ${i}`, company: 'Northwind', url: `https://jobs.example/c${i}`, deadline: '2027-01-02 17:00 America/New_York', ...(i === 3 ? { state: 'applied' } : {}) }));
  assert.match(await ask({ do: 'add', jobs }), /^100 added\. .*yes: Applied 1\n1: new, /); assert.match(await ask({ do: 'add', jobs: [...jobs.slice(0, 2), { title: '' }] }), /^0 added, 2 there already, 1 refused\..*\n3: refused\. A job needs/s);
  const [first, ...l] = (await ask({ do: 'list', find: 'cook 3' })).split('\n'), row = l.find((x) => x.includes('| Cook 3,'))!, id = row.split(' | ')[0]!; assert.equal(first, '19 jobs'); assert.match(row, /\| found \| Cook 3, Northwind \| deadline 2027-01-02 17:00 America\/New_York \| Applied proposed, the owner has to say yes$/);
  const read = async () => JSON.parse(await ask({ do: 'read', id })); assert.deepEqual([(await read()).title, (await read()).deadline], ['Cook 3', '2027-01-02 17:00 America/New_York']);
  // what stands there is named before it is written over; what is empty needs no word, and what was read an hour ago is not written over
  await assert.rejects(ask({ do: 'change', id, set: { why: 'Bread', state: 'ready' } }), /state holds "found"\. Nothing was changed\..*was: \{"state"/); assert.equal((await read()).why, undefined);
  assert.equal(await ask({ do: 'change', id, set: { why: 'Bread', state: 'ready' }, was: { state: 'found' } }), 'Applied is not proposed any more. Changed why, state to Ready. Cook 3, Northwind'); await assert.rejects(ask({ do: 'change', id, set: { why: 'Cake' }, was: { why: 'Rice' } }), /Changed by A chat since you read it\. Nothing was changed\. Do read/);
  assert.equal(await ask({ do: 'change', id, set: { deadline: '2027-01-03' }, was: { deadline: '2027-01-02 17:00 America/New_York' } }), 'Changed deadline. Cook 3, Northwind'); assert.match(await ask({ do: 'change', id, set: { deadline: '2027-01-03' } }), /^Nothing new/);
  assert.equal(await ask({ do: 'change', id, set: { state: 'closed', reason: 'Expired' }, was: { state: 'ready' } }), 'Closed, Expired proposed, the owner has to say yes. Cook 3, Northwind'); assert.equal((await read()).state, 'ready');
  assert.equal(await ask({ do: 'change', id, set: { state: 'ready' } }), 'Closed is not proposed any more. Cook 3, Northwind', 'a chat takes its own proposal back'); assert.equal((await read()).waits, undefined); assert.match(await ask({ do: 'change', id, set: { state: 'ready' } }), /^Nothing new/);
  await ask({ do: 'change', id, set: { state: 'closed', reason: 'Expired' }, was: { state: 'ready' } });
  assert.ok((await d.book.one(id))!.history!.every((h) => h.by === 'A chat' && h.chat === 'c9'), 'a chat named You is not the owner');
  // each refusal says what to do instead, and a field it does not know is never passed over
  for (const [args, why] of [[{ do: 'add', jobs, dryRun: true }, /add has no dryRun\. Nothing was done\. It takes jobs, file, dry/], [{ do: 'add', jobs, dry: 'true' }, /dry is true or false/], [{ do: 'add', jobs, file: 'Mine.pdf' }, /not both/], [{ do: 'add', file: 'Mine.pdf' }, /not JSON\. Write a list/], [{ do: 'read' }, /do: list gives the ids/], [{ do: 'read', id: 'x' }, /No job with that id\. do: list/], [{ do: 'change', id }, /Send set/], [{ do: 'change', id, set: { salary: '1' } }, /No field salary\. A job has company, title/], [{ do: 'list', state: 'open' }, /It is one of found/], [{ do: 'list', due: 'soon' }, /today or week/], [{ do: 'paper', id }, /Send file/], [{ do: 'paper', id, file: 'Mine.pdf' }, /Send kind/], [{ do: 'paper', id, name: 'Short' }, /none yet/]] as const) await assert.rejects(ask(args as any), why);
  await assert.rejects(chatJobs(d.book, { chat: 'c9', by: 'x', project: '/work/shop', file: '', args: { do: 'add', jobs: [{ title: 'Trial' }] } }, async () => ''), /engine is older than the desk\. Nothing was written/); assert.ok(!(await d.book.all()).jobs.some((j) => j.title === 'Trial'));
  await d.book.act({ op: 'paper', set: { name: 'Short', kind: 'resume' } }); assert.equal(await ask({ do: 'paper', id, name: 'short.pdf' }), 'Short (resume) stands on Cook 3, Northwind'); assert.deepEqual((await read()).papers, ['Short (resume)']); await assert.rejects(ask({ do: 'paper', id, name: 'Long' }), /There are: Short$/);
  await assert.rejects(ask({ do: 'paper', id, kind: 'resume', file: 'Mine.pdf' }), /taken/); assert.deepEqual(seen, ['%PDF-1']); assert.deepEqual(readdirSync(join(home, 'bakery-fence/jobs')), [], 'the copy is gone after the answer');
  for (const file of ['link.pdf', '../else.pdf']) await assert.rejects(ask({ do: 'paper', id, kind: 'resume', file }), /outside this space/);
  for (const bad of ['drop', 'unpaper', 'allow', 'answer']) await assert.rejects(ask({ do: bad, id }), /do is list/);
  // nobody fetches it: it is said, and nothing of it is done later. Fetched and not answered: it may have been done.
  await assert.rejects(askJobs(home, me, '/work/shop', space, { do: 'list' }, { fetch: 20 }), /Nothing was changed/); assert.deepEqual(await nextJobs(10), []);
  const late = nextJobs(200), lost = askJobs(home, me, '/work/shop', space, { do: 'list' }, { fetch: 20, answer: 60 }); await late; await assert.rejects(lost, /may have been done/);
  const old = nextJobs(5000), newer = nextJobs(10); assert.deepEqual([await old, await newer], [[], []], 'a newer question takes the place of an older one');
});

test('a list is tried first and nothing is written; Applied and Closed come in as proposals, and one Yes takes them all', async () => {
  const d = desk(), me = { chat: 'c1', by: 'Lead', project: '/work/shop', file: '' }, never = async () => { throw new Error('no file'); }, ask = (args: Record<string, unknown>) => chatJobs(d.book, { ...me, args: args.do === 'add' ? { dry: false, ...args } : args }, never);
  await d.book.act({ op: 'allow', project: '/work/shop', on: true });
  const [mine] = await d.book.act({ op: 'add', list: [{ title: 'Cook', company: 'Birch', url: 'https://x.example/cook', state: 'ready' }] }) as any[];
  const jobs = [{ title: 'Map engineer', company: 'Northwind', url: 'https://jobs.example/1', state: 'applied', notes: 'sent' }, { title: 'Web engineer', url: 'https://jobs.example/2', state: 'applied' }, { title: 'Cook', url: 'https://x.example/cook', state: 'preparing' }, { title: 'Baker', company: 'Acorn', state: 'closed', reason: 'Rejected' }, { title: ' baker', company: 'ACORN', url: 'https://x.example/b' }, { title: 'Baker', company: 'Acorn', url: 'https://x.example/b2' }, { company: 'Acorn' }, { title: 'Miller', url: 'https://x.example/m', state: 'preparing' }, { title: 'Miller', url: 'https://x.example/m#top' }, { title: 'Bad', url: 'http://x.example' }];
  const before = readFileSync(d.file, 'utf8'), said = (await ask({ do: 'add', dry: true, jobs })).split('\n'); assert.equal(readFileSync(d.file, 'utf8'), before, 'nothing is written');
  assert.deepEqual([said[0], said[10]], ['Nothing was written. 4 new, 5 there already, 1 refused. In their state: Found 2, Preparing 1, Ready 1, Applied 1. Proposed, the owner has to say yes: Applied 1, Closed 1', '10: refused. A link starts with https://']);
  assert.match(said[1]!, /^1: there already, r1\. Map engineer, Northwind\. Found, Applied proposed\. Fills notes$/); assert.match(said[2]!, /Applied$/); assert.match(said[3]!, /Ready\. It stands on Ready/); assert.match(said[4]!, /^4: new\. Baker, Acorn\. Found, Closed proposed$/); assert.match(said[5]!, /^5: the same as 4, by company and role\..*Fills url$/); assert.match(said[6]!, /^6: new\..*Same role and company as 4, with another link$/); assert.match(said[7]!, /^7: new/, 'a company alone is not one of its roles'); assert.match(said[9]!, /^9: the same as 8\./);
  assert.match(await ask({ do: 'add', jobs }), /^4 added, 5 there already, 1 refused/); const once = (await d.book.all()).jobs.filter((j) => j.ask); assert.deepEqual(once.map((j) => [j.title, j.state, j.ask!.state, j.ask!.reason]).sort(), [['Baker', 'found', 'closed', 'Rejected'], ['Map engineer', 'found', 'applied', '']]);
  assert.match(await ask({ do: 'add', jobs: jobs.slice(0, -1) }), /^0 added, 9 there already\./, 'also those without a link'); assert.deepEqual((await d.book.one('r1'))!.ask, once.find((j) => j.id === 'r1')!.ask, 'the same list again proposes nothing anew'); assert.equal((await d.book.one(mine.id))!.state, 'ready');
  await d.book.act({ op: 'answer', yes: true, list: once.map((j) => ({ id: j.id, asked: j.ask!.at })) }); const after = (await d.book.all()).jobs; assert.ok(!after.some((j) => j.ask)); assert.deepEqual([after.find((j) => j.id === 'r1')!.state, after.find((j) => j.ask === null && j.reason === 'Rejected')!.state], ['applied', 'closed']);
  await ask({ do: 'add', jobs: [{ title: 'x', url: 'https://jobs.example/3', state: 'applied' }] }); assert.equal((await d.book.one('r3'))!.ask ?? null, null, 'what is closed is not opened by a list');
});

test('a book that cannot be read is never written over', async () => {
  const d = desk(); writeFileSync(d.file, '{"jobs": {'); await assert.rejects(d.book.act({ op: 'add', list: [{ title: 'Cook' }] }), /cannot be read/); await assert.rejects(d.book.all(), /cannot be read/); assert.equal(readFileSync(d.file, 'utf8'), '{"jobs": {');
});

test('one Greenhouse posting is one job, however its link is written', async () => {
  const G = 'https://boards.greenhouse.io', N = 'https://job-boards.greenhouse.io', key = (u: string) => linkKey(u);
  for (const [a, b] of [[`${G}/andurilindustries/jobs/5270839007?gh_jid=5270839007`, `${G}/andurilindustries/jobs/5270839007`], [`${G}/cloudflare/jobs/8097321?gh_jid=8097321`, `${N}/cloudflare/jobs/8097321`], [`${G}/cloudflare/jobs/8317733?gh_jid=8317733`, `${N}/cloudflare/jobs/8317733/?gh_src=x`]] as const) assert.equal(key(a), key(b));
  assert.equal(new Set([`${G}/cloudflare/jobs/1`, `${N}/cloudflare/jobs/2`, `${G}/other/jobs/1`, `${G}/cloudflare/jobs/1?gh_jid=2`, 'https://x.example/cloudflare/jobs/1', 'https://x.example/cloudflare/jobs/1?gh_jid=1'].map(key)).size, 6, 'another number, company or site is another job');
  // both are there already: the one of the queue came first, the list's was written beside it. Only the book's is shown, with what the owner wrote.
  const d = desk([]), [{ id }] = await d.book.act({ op: 'add', list: [{ title: 'Cook', company: 'Birch', url: `${N}/birch/jobs/77`, notes: 'Mine' }] }) as any[];
  d.radar([{ id: 'q1', company: 'Birch', title: 'Cook', url: `${G}/birch/jobs/77?gh_jid=77`, score: 90 }, { id: 'q2', company: 'Birch', title: 'Cook', url: `${G}/birch/jobs/78?gh_jid=78`, score: 80 }]);
  assert.deepEqual((await d.book.all()).jobs.map((j) => [j.id, j.notes]).sort(), [[id, 'Mine'], ['q2', '']].sort());
  assert.deepEqual((await d.book.act({ op: 'add', list: [{ title: 'Cook', url: `${G}/birch/jobs/77` }] }) as any[]).map((x) => [x.id, x.there]), [[id, true]]);
});

test('days, links and what is due', async () => {
  const d = desk(), [{ id }] = await d.book.act({ op: 'add', list: [{ title: 'Cook', deadline: { date: '2027-01-15', time: '1700', zone: 'America/New_York' }, nextDay: '2027-01-10', next: 'Call' }] }) as any[], j = (await d.book.one(id))!;
  assert.equal(j.deadlineAt, Date.parse('2027-01-15T22:00:00Z')); assert.deepEqual(j.nextDay, { date: '2027-01-10', time: '', zone: '' }); assert.equal(dueOf(j)!.what, 'next');
  for (const bad of [{ date: '2027-02-30' }, { date: '2027-01-01', time: '25:00' }, { date: '2027-01-01', zone: 'Mars/Base' }, { time: '10:00' }]) assert.throws(() => dayOf(bad));
  assert.deepEqual(['2027-01-02 17:00 Europe/Paris', '2027-01-02 Europe/Paris', '2027-01-02T9:00'].map((x) => Object.values(dayOf(x)!)), [['2027-01-02', '17:00', 'Europe/Paris'], ['2027-01-02', '', 'Europe/Paris'], ['2027-01-02', '09:00', '']]);
  assert.deepEqual(['9:5', '0905', '17.30', '7', '24:00', 'noon', ''].map(clock), ['09:05', '09:05', '17:30', '07:00', null, null, '']);
  assert.equal(safeUrl('https://a:b@x.example/'), ''); assert.equal(safeUrl('http://x.example/'), ''); assert.notEqual(linkKey('https://x.example/j?ref=12'), linkKey('https://x.example/j?ref=13')); assert.notEqual(linkKey('https://x.example/#/job/1'), linkKey('https://x.example/#/job/2'));
  const now = new Date(2026, 11, 26, 12).getTime(), H = 36e5, mk = (state: any, deadlineAt?: number, nextAt?: number) => ({ state, deadlineAt, nextAt });
  const g = dueGroups([mk('ready', now + 2 * H), mk('ready', now - H), mk('applied', now - H), mk('found'), mk('closed', now - H), mk('found', now + 30 * H), mk('interview', now - H, now + 24 * H * 20)], now);
  assert.deepEqual(g.map((x) => [x.name, x.list.length]), [['Overdue', 1], ['Today', 1], ['Next 7 days', 1], ['Later', 1], ['No date', 1]]);
  { const t = new Date(2027, 0, 2, 7, 5).getTime(); assert.equal(dayTime(t, t - 864e5), 'Sat 2 Jan 07:05'); assert.equal(dayTime(t, t - 200 * 864e5), 'Sat 2 Jan 2027 07:05'); } assert.ok(finds(j, 'cook call') && !finds(j, 'cook nurse'));
});
