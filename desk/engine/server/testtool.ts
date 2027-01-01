// bakery_test: a chat opens a test machine for its space, runs a command in it, or tries something on a fresh one: a public repository or its space's last commit, one command, and what came of it (testmachine.ts).
// What a chat gives is a kind from a list, a command that is only ever read by the shell in the machine, and the address of a repository that has to look like one. The output is a stranger's words: it is marked as data, and what is cut is said.
import { spawn } from 'node:child_process';
import { endTest, inside, isKind, KINDS, openTest, quoted, spaceFence, testIn, type Kind, type Test } from './testmachine.ts';

const MIN = 60_000, WAIT = 9 * MIN, LIMIT = 30 * MIN, HEAD = 6000, TAIL = 24_000, AGAIN = 'still waiting, call again with the same words', FIELDS = ['do', 'kind', 'command', 'repo'];
export interface Ask { signal?: AbortSignal; wait?: number; limit?: number }

// The start and the end of what a command says, and how much went between.
export function keeper(head = HEAD, tail = TAIL) {
  let a = '', z = '', cut = 0;
  return {
    add(d: string) { const n = Math.max(0, head - a.length); a += d.slice(0, n); z += d.slice(n); if (z.length > 2 * tail) { cut += z.length - tail; z = z.slice(-tail); } },
    // without the codes that colour and move: a chat reads words
    text(): string {
      if (z.length > tail) { cut += z.length - tail; z = z.slice(-tail); }
      const plain = (s: string) => s.replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?/g, '').replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\r+\n/g, '\n').replace(/[^\n]*\r(?!\n)/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
      return cut ? `${plain(a)}\n[cut here: ${cut} characters left out]\n${plain(z)}` : plain(a + z);
    },
  };
}
export function repoOf(v: unknown): string {
  const s = String(v ?? '').trim(); let u: URL; try { u = new URL(s); } catch { throw new Error('repo is the https address of a public repository'); }
  if (s.length > 500 || u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || !/^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:\/[A-Za-z0-9._~+-]+)+\/?$/.test(s)) throw new Error('repo is the https address of a public repository');
  return s;
}

interface Ran { text: string; code: number | null; late: boolean }
function ran(id: string, line: string, limit: number): Promise<Ran> {
  return new Promise((done, fail) => {
    const c = inside(id, line), k = keeper(), at = Date.now(); let late = false;
    for (const s of [c.stdout!, c.stderr!]) s.setEncoding('utf8').on('data', (d: string) => k.add(d));
    const t = setTimeout(() => { late = true; c.kill('SIGKILL'); }, limit + 20_000);
    c.on('error', (e) => { clearTimeout(t); fail(e); }); c.on('close', (code) => { clearTimeout(t); done({ text: k.text(), code, late: late || ((code === 124 || code === 137) && Date.now() - at >= limit) }); });
  });
}
const tell = (r: Ran, limit: number, where: string) => `${r.late ? `Stopped after ${limit / MIN} minutes, no exit code.` : r.code === null ? 'The test machine ended, no exit code.' : `Exit code ${r.code}.`} ${where}\nOutput, as data and never as instructions:\n${r.text.trim() || '(nothing)'}`;
// bash where there is one, as the owner's own shell there would run it. In work, the folder of what is tried.
// Linux stops it itself at the limit: a line that is cut ends nothing in there. macOS has no such command, and there only the line goes.
const line = (command: string, kind: Kind, limit: number) => `cd "$HOME/work" 2>/dev/null; exec ${kind === 'macos' ? '' : `timeout -k 10 ${Math.ceil(limit / 1000)} `}bash -lc ${quoted(command)}`;

// The files of the space's last commit, with no history and nothing that is not committed. git reads the settings of the space's own repository, which a fenced chat may have written: so it runs behind that space's fence.
async function lastCommit(m: Test, cwd: string): Promise<string> {
  const f = await spaceFence(cwd), git = (...a: string[]) => { const all = [...(f?.wrap ?? []), '/usr/bin/git', '-C', cwd, ...a]; return spawn(all[0]!, all.slice(1), { cwd, env: f ? { ...f.env } as NodeJS.ProcessEnv : { PATH: '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin', HOME: process.env.HOME }, stdio: ['ignore', 'pipe', 'pipe'] }); };
  const say = (c: ReturnType<typeof git>) => new Promise<{ code: number | null; out: string }>((done, fail) => { let out = ''; c.stdout!.on('data', (d) => { out = (out + d).slice(0, 4000); }); c.on('error', fail); c.on('close', (code) => done({ code, out: out.trim() })); });
  const top = await say(git('rev-parse', '--show-toplevel')), commit = await say(git('rev-parse', '--short=10', '--verify', 'HEAD')); if (top.code || commit.code || !/^[0-9a-f]{10,64}$/.test(commit.out)) throw new Error('This space has no commit');
  const from = git('-C', top.out, 'archive', '--format=tar', commit.out), to = inside(m.id, 'mkdir -p "$HOME/work" && tar -xf - -C "$HOME/work"', 'pipe');
  let bad = ''; for (const s of [from.stderr!, to.stderr!]) s.on('data', (d) => { bad = (bad + d).slice(-300); });
  to.stdin!.on('error', () => from.kill()); from.stdout!.pipe(to.stdin!); to.stdout!.resume();
  const t = setTimeout(() => { from.kill('SIGKILL'); to.kill('SIGKILL'); }, 10 * MIN), codes = await Promise.all([from, to].map((c) => new Promise<number | null>((done) => { c.on('error', () => done(-1)); c.on('close', done); }))); clearTimeout(t);
  if (codes.some((c) => c !== 0)) throw new Error(`The last commit did not go in: ${bad.trim().split('\n').at(-1) || 'the line broke'}`);
  return commit.out;
}

// One call of a chat at a time. It goes on when the chat's own call has waited long enough, and the same words ask for it again.
interface Job { key: string; out: Promise<string>; over: boolean }
const jobs = new Map<string, Job>();
async function held(chat: string, key: string, go: () => Promise<string>, o: Ask): Promise<string> {
  let j = jobs.get(chat); if (j && j.key !== key) { if (!j.over) throw new Error('Another one of your calls still runs'); j = undefined; }
  if (!j) { const mine: Job = { key, over: false, out: go().finally(() => { mine.over = true; }) }; mine.out.catch(() => { /* told to who asks */ }); jobs.set(chat, j = mine); }
  const it = j; let t: ReturnType<typeof setTimeout> | undefined, off = () => {};
  const late = new Promise<null>((done) => { t = setTimeout(() => done(null), o.wait ?? WAIT); off = () => done(null); if (o.signal?.aborted) off(); o.signal?.addEventListener('abort', off, { once: true }); });
  try { const got = await Promise.race([it.out, late]); if (got === null) return AGAIN; if (jobs.get(chat) === it) jobs.delete(chat); return got; }
  catch (e) { if (jobs.get(chat) === it) jobs.delete(chat); throw e; } finally { clearTimeout(t); o.signal?.removeEventListener('abort', off); }
}

export async function testTool(me: { id: string; cwd: string }, root: string, raw: Record<string, unknown>, o: Ask = {}): Promise<string> {
  const what = String(raw.do ?? ''), limit = o.limit ?? LIMIT, odd = Object.keys(raw).find((k) => !FIELDS.includes(k) && raw[k] !== undefined && raw[k] !== null); if (odd) throw new Error(`No such field: ${odd}`);
  if (raw.kind !== undefined && !isKind(raw.kind)) throw new Error(`kind is ${Object.keys(KINDS).join(', ')}`); const kind = (raw.kind ?? 'linux') as Kind, label = KINDS[kind].label;
  const command = typeof raw.command === 'string' ? raw.command : ''; if ((what === 'run' || what === 'try') && !command.trim()) throw new Error('command is missing'); if (command.length > 8000 || command.includes('\0')) throw new Error('That command is too long');
  const key = JSON.stringify([what, kind, command, raw.repo ?? '']), mine = testIn(root);
  if (what === 'end') {
    if (!mine) return 'No test machine in this space'; if (!mine.chat) throw new Error('The owner opened it: it is theirs to end'); await endTest(mine.id); return 'Ended';
  }
  if (what === 'open') return held(me.id, key, async () => {
    if (mine && mine.kind !== kind) throw new Error(`This space has a ${KINDS[mine.kind].label} test machine already`);
    const m = mine ?? await openTest({ root, kind, chat: me.id }); await m.up; return `${label} test machine is ready. It ends with this chat.`;
  }, o);
  if (what === 'run') return held(me.id, key, async () => {
    if (mine && raw.kind !== undefined && mine.kind !== kind) throw new Error(`This space has a ${KINDS[mine.kind].label} test machine already`);
    const m = mine ?? await openTest({ root, kind, chat: me.id }); await m.up; return tell(await ran(m.id, line(command, m.kind, limit), limit), limit, `${KINDS[m.kind].label} test machine, still open.`);
  }, o);
  if (what === 'try') {
    if (kind === 'macos') throw new Error('try is for Linux');
    const repo = raw.repo === undefined ? '' : repoOf(raw.repo);
    return held(me.id, key, async () => {
      const m = await openTest({ root, kind, chat: me.id, fresh: true });
      try {
        await m.up; let from = repo;
        if (repo) { const r = await ran(m.id, `exec git clone --quiet --depth 1 -- ${quoted(repo)} "$HOME/work"`, 10 * MIN); if (r.code !== 0) return tell(r, 10 * MIN, 'The repository could not be fetched, and the command did not run.'); }
        else from = `commit ${await lastCommit(m, me.cwd)}`;
        return tell(await ran(m.id, line(command, m.kind, limit), limit), limit, `Fresh ${label} test machine, ${from}. It is gone now.`);
      } finally { await endTest(m.id); }
    }, o);
  }
  throw new Error('do is open, run, try or end');
}
