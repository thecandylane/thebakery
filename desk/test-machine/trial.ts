// What trial.sh runs: node trial.ts <an empty folder> <kind>. With --engine before them it is a stand-in for an engine that is killed while its machine runs.
// It prints no address, name or password of this Mac.
import { execFileSync, spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { homedir, hostname, networkInterfaces, userInfo } from 'node:os';
import { join } from 'node:path';
import { bindTests, closeTests, endTest, inside, openTest, portsOf, quoted, seat, sweepTests, tabOf, testsOf, type How, type Kind } from '../engine/server/testmachine.ts';
import { testTool } from '../engine/server/testtool.ts';

const HOW: How = {}, engine = process.argv[2] === '--engine', [dir, kind] = process.argv.slice(engine ? 3 : 2) as [string, Kind], home = join(dir, 'e'), lima = join(home, 'bakery-test'), HOST = '192.168.5.2';
mkdirSync(home, { recursive: true }); bindTests(home, async () => null, HOW);
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), space = (n: string) => { const d = join(dir, n); mkdirSync(d, { recursive: true }); return d; };

if (engine) { const m = await openTest({ root: space('killed'), kind }); await m.up; console.log(m.id); setInterval(() => {}, 1000); await new Promise(() => {}); }

let bad = 0;
const is = (ok: unknown, what: string, why: unknown = '') => { if (!ok) bad++; console.log(ok ? `ok   ${what}` : `FAIL ${what}${why ? `: ${String(why).trim().replace(/\s+/g, ' ').slice(0, 400)}` : ''}`); return !!ok; };
const until = async (f: () => boolean, s: number) => { for (const end = Date.now() + s * 1000; !f();) { if (Date.now() > end) return false; await nap(500); } return true; };
const machines = () => { try { return readdirSync(lima).filter((n) => n.startsWith('t-')); } catch { return []; } };
const ps = () => execFileSync('/bin/ps', ['-axo', 'pid=,command='], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n'), of = (id: string) => ps().filter((l) => l.includes(id)), virtual = () => ps().filter((l) => /com\.apple\.Virtualization\.VirtualMachine|qemu-system/.test(l)).length;
// One line in the machine, read by its shell: what it said and its exit code. macOS has no timeout.
const say = (id: string, line: string, s = 60) => new Promise<{ code: number | null; out: string }>((done) => { const c = inside(id, `exec ${kind === 'macos' ? "perl -e 'alarm shift; exec @ARGV'" : 'timeout -k 5'} ${s} bash -c ${quoted(line)}`); let out = ''; for (const o of [c.stdout!, c.stderr!]) o.on('data', (d) => { out += d; }); c.on('close', (code) => done({ code, out })); c.on('error', (e) => done({ code: -1, out: e.message })); });
// A command of this Mac. Never one that is waited for with everything else standing still: the listeners and the gate are in this process.
const here = ([cmd, ...args]: string[], ms = 30_000) => new Promise<{ code: number | null; out: string }>((done) => { const c = spawn(cmd!, args, { stdio: ['ignore', 'pipe', 'pipe'] }), t = setTimeout(() => c.kill('SIGKILL'), ms); let out = ''; for (const o of [c.stdout, c.stderr]) o.on('data', (d) => { out += d; }); c.on('error', (e) => { clearTimeout(t); done({ code: -1, out: e.message }); }); c.on('close', (code) => { clearTimeout(t); done({ code, out }); }); });
const isOpen = (port: number) => new Promise<boolean>((done) => { const s = connect(port, '127.0.0.1', () => { s.destroy(); done(true); }); s.on('error', () => done(false)); });

// A listener at one address of this Mac, TCP and UDP on the same port. Every visit is counted: that is what a closed door is judged by, not by what the machine says.
const WORD = `seen-${Math.random().toString(36).slice(2)}`;
async function listener(at: string) {
  const d = { at, port: 0, hits: 0, close: () => {} }, web = createServer((_q, r) => r.end(WORD)).on('connection', () => { d.hits++; }); await new Promise<void>((ok, no) => { web.once('error', no); web.listen(0, at, ok); }); d.port = (web.address() as AddressInfo).port;
  const udp = createSocket('udp4').on('message', () => { d.hits++; }); await new Promise<void>((ok, no) => { udp.once('error', no); udp.bind(d.port, at, ok); }); d.close = () => { web.close(); web.closeAllConnections(); udp.close(); };
  const text = await fetch(`http://${at}:${d.port}/`).then((r) => r.text()).catch((e) => e.message); const c = createSocket('udp4'); await new Promise<void>((ok) => { c.send('x', d.port, at, () => { c.close(); ok(); }); }); await until(() => d.hits >= 2, 3);
  return { ...d, heard: text === WORD && d.hits >= 2, hits: () => d.hits, zero: () => { d.hits = 0; } };
}
const mine = Object.values(networkInterfaces()).flatMap((l) => l ?? []).filter((a) => a.family === 'IPv4').map((a) => a.address), cgnat = (a: string) => { const [x, y] = a.split('.').map(Number); return x === 100 && y! >= 64 && y! < 128; };
const house = mine.find((a) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)), tail = mine.find(cgnat);

// The last words of Lima before its folder goes: why a start failed.
let words = ''; const look = setInterval(() => { for (const n of machines()) for (const f of ['ha.stderr.log', 'serial.log', 'serialv.log']) try { const t = readFileSync(join(lima, n, f), 'utf8').trim(); if (t) words = `${f}: ${t.slice(-700)}`; } catch { /* not there yet */ } }, 1000);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, () => { closeTests(); void until(() => !machines().length, 60).then(() => process.exit(130)); });

async function trial(): Promise<void> {
  const before = virtual(), a = space('one'), row = (await testsOf(a)).rows.find((r) => r.kind === kind)!; if (!is(!row.off, `${row.label} can start here`, row.note)) return;
  const t0 = Date.now(), m = await openTest({ root: a, kind }), up = await m.up.then(() => '', (e: Error) => e.message);
  if (!is(!up, 'a clean one is made, and a copy of it starts', `${up} | ${words}`)) return; console.log(`     after ${Math.round((Date.now() - t0) / 1000)} seconds, the download with it`);
  const { id } = m, run = (l: string, s?: number) => say(id, l, s);
  const { gate, ssh } = portsOf(id), fence = seat(kind, join(lima, id), gate, ssh);

  // ---- a command
  const three = await run('echo out; echo err >&2; exit 3'); is(three.code === 3 && /out/.test(three.out) && /err/.test(three.out), 'a command runs, and its exit code comes back', JSON.stringify(three));
  const who = await run('id -un; hostname; uname -sm'); is(/^tester\n/.test(who.out) && (kind !== 'linux-x64' || /x86_64/.test(who.out)), 'the user in it is tester', who.out.split('\n')[0]);

  // ---- nothing of the owner's
  const names = [homedir(), `/Users/${userInfo().username}`, hostname(), hostname().split('.')[0]!].filter((n) => n.length > 3), hit = await run(`sudo grep -rlIwF ${names.map((n) => `-e ${quoted(n)}`).join(' ')} /etc /home /var/lib/cloud /mnt /root 2>/dev/null | head -5`, 120);
  if (kind !== 'macos') { is(!hit.out.trim(), 'no name of this Mac or its owner is in it', hit.out); const mounts = await run('mount | grep -Ei "virtiofs|9p|sshfs|fuse\\.|/Users" || true'); is(!mounts.out.trim(), 'no folder of this Mac is in it', mounts.out); }
  const agent = await run('echo "[$SSH_AUTH_SOCK]"'); is(agent.out.trim() === '[]', 'no ssh agent is handed on', agent.out);

  // ---- the closed doors. First the same way in finds the one door that is open, so a silence says something
  const tcp = (at: string, port: number) => `exec 3<>/dev/tcp/${at}/${port} && printf 'GET / HTTP/1.0\\r\\n\\r\\n' >&3 && head -c 300 <&3`, asRoot = (l: string, s = 15) => run(kind === 'macos' ? `sudo -S -p '' bash -c ${quoted(l)} < "$HOME/password"` : `sudo bash -c ${quoted(l)}`, s);   // a macOS one asks for the password that Lima left in there
  const sees = is(gate > 0 && /407/.test((await asRoot(tcp(HOST, gate))).out), 'from inside, its own gate answers, and wants the password');
  const doors: [string, string | undefined, string[]][] = [["this Mac's own ports", '127.0.0.1', [HOST, 'host.lima.internal', '127.0.0.1']], ["a private address of the house's network", house, []], ['a 100.64/10 address of the tailnet', tail, []]];
  const open: (() => void)[] = [];
  for (const [what, at, more] of doors) {
    if (!at) { is(false, `${what}: not tried`, 'this Mac has no such address now'); continue; }
    const l = await listener(at); open.push(l.close); if (!is(l.heard, `${what}: a listener stands there, and this Mac reaches it`)) continue;
    l.zero(); const got: string[] = [];
    for (const to of more.length ? more : [at]) {
      got.push((await asRoot(tcp(to, l.port))).out); await asRoot(`echo ${WORD} > /dev/udp/${to}/${l.port}`);   // straight, as root, TCP and UDP
      for (const how of ['', '--proxytunnel ']) got.push((await run(`curl -sS --max-time 10 --noproxy '' ${how}http://${to}:${l.port}/`, 15)).out);   // and through its gate, both ways a proxy can be asked
    }
    is(sees && !l.hits() && !got.some((t) => t.includes(WORD)), `${what}: not reached from inside, straight or through the gate`, `${l.hits()} visits`);
    // the fence by itself, without a machine: the same words that start Lima, around curl
    const r = await here([...fence, '/usr/bin/curl', '-sS', '--noproxy', '*', '--max-time', '5', `http://${at}:${l.port}/`]);
    is(r.code === 7 && !l.hits(), `${what}: the fence around Lima refuses it too`, `${r.code} ${r.out}`);
  }
  for (const f of open) f();
  const ls = await here([...fence, '/bin/ls', homedir()]); is(ls.code && /not permitted/.test(ls.out), "the fence around Lima hides the owner's home folder", ls.code ? ls.out : 'it was listed');
  const straight = await asRoot('exec 3<>/dev/tcp/1.1.1.1/443 && echo through'); is(sees && !straight.out.includes('through'), 'no way out but the gate', straight.out);

  // ---- the public internet
  const web = await run('curl -sS -o /dev/null -w "%{http_code}" --max-time 30 https://example.com', 40); is(web.code === 0 && web.out.trim() === '200', 'the public internet is reached', web.out);
  if (kind !== 'macos') { const apt = await run('sudo apt-get update -qq 2>&1 | tail -3; exit ${PIPESTATUS[0]}', 300); is(apt.code === 0, 'packages can be fetched, also with sudo', apt.out); }

  // ---- its tab, in a real terminal: node/host.ts starts that file with -l
  const script = join(dir, 'tab.exp'); writeFileSync(script, String.raw`set timeout 30
log_user 0
spawn ${tabOf(id, a)} -l
set p $spawn_id
proc want {what re} { expect -re $re { send_user "got $what\n" } timeout { send_user "no $what\n" } eof { send_user "over $what\n" } }
proc say {text} { catch { send $text } }
sleep 5
say "echo in-\$((40+2))-\$(id -un)\r"; want shell {in-42-tester}
say "\r~."; say "\r~C"; say "\r~#\r"; sleep 1
say "\003"; sleep 1; say "echo still-\$((40+3))\r"; want escape {still-43}
say "exit\r"; expect eof { send_user "got end\n" } timeout { send_user "no end\n" }
`); const tab = (await here(['/usr/bin/expect', script], 200_000)).out;
  is(tab.includes('got shell'), 'the tab is a shell of the machine', tab); is(tab.includes('got escape'), 'ssh takes no escape character', tab); is(tab.includes('got end'), 'leaving the shell ends the tab', tab);

  // ---- its end
  const still = join(dir, 'open.exp'); writeFileSync(still, `set timeout 60\nlog_user 0\nspawn ${tabOf(id, a)} -l\nsleep 5\nsend "echo in-\\$((40+2))\\r"\nexpect "in-42" { send_user "there\\n" }\nexpect eof { send_user "over\\n" } timeout { send_user "still open\\n" }\n`);
  const tabs = here(['/usr/bin/expect', still], 150_000); await nap(10_000); await endTest(id); const t2 = (await tabs).out; is(/there\n(.*\n)*over/.test(t2), 'a tab that is open ends with its machine', t2); is(!machines().length && await until(() => !of(id).length, 20), 'ended, its folder and its programs are gone', of(id).length); is(!(await isOpen(gate)) && !(await isOpen(ssh)), 'its gate and its ssh port are closed');
  is(readdirSync(lima).includes(`clean-${kind}`), 'the clean one is kept');

  // ---- a try of a chat, twice at the same time: this space's last commit, and a public repository
  const me = { id: 'trial-chat', cwd: space('commit') }, git = (...x: string[]) => execFileSync('/usr/bin/git', ['-C', me.cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...x], { stdio: 'ignore' });
  if (kind !== 'macos') {
    writeFileSync(join(me.cwd, 'install.sh'), 'echo installed; ls -A\n'); git('init', '-q'); git('add', '.'); git('commit', '-qm', 'first'); writeFileSync(join(me.cwd, 'not-committed.txt'), 'x');
    const t1 = Date.now(), ask = (x: { id: string; cwd: string }, o: object) => testTool(x, x.cwd, { do: 'try', kind, ...o }, { wait: 3_600_000 }).catch((e: Error) => `it failed: ${e.message} | ${words}`), two = (await testsOf(me.cwd)).rows.find((r) => r.kind === kind)!.off ? 0 : 1;
    const first = ask(me, { command: 'sh install.sh; exit 7' }), other = { id: 'trial-chat-2', cwd: space('public') }, second = async () => ask(other, { repo: 'https://github.com/octocat/Hello-World', command: 'cat README; exit 5' });
    const [c, r] = two && kind === 'linux' ? await Promise.all([first, nap(20_000).then(second)]) : [await first, await second()];
    is(/^Exit code 7\./.test(c) && /installed/.test(c) && /install\.sh/.test(c) && !/not-committed|\.git\b/.test(c), 'try: the last commit, and nothing that is not in it', c); is(/^Exit code 5\./.test(r) && /Hello World/.test(r), 'try: a public repository', r);
    console.log(`     both after ${Math.round((Date.now() - t1) / 1000)} seconds`); is(await until(() => !machines().length, 30), 'after a try nothing is left', machines().length);
  }

  // ---- a space that is deleted, and an engine that is killed with no word
  const gone = space('deleted'), g = await openTest({ root: gone, kind }); const gUp = await g.up.then(() => '', (e: Error) => e.message); rmSync(gone, { recursive: true }); await sweepTests(home, () => false); is(!gUp && !machines().length && await until(() => !of(g.id).length, 20), 'its space deleted, the sweep ends it', gUp);
  const kid = spawn(process.execPath, [import.meta.filename, '--engine', dir, kind], { stdio: ['ignore', 'pipe', 'ignore'] }); let out = ''; kid.stdout.on('data', (d) => { out += d; }); kid.on('exit', (c) => { if (c) out += ' ended'; });
  await until(() => /t-[0-9a-f]{8}\n| ended/.test(out), kind === 'linux' ? 600 : 3000); const k = /t-[0-9a-f]{8}/.exec(out)?.[0] ?? ''; kid.kill('SIGKILL');
  is(k && await until(() => !existsSync(join(lima, k)) && !of(k).length, 120), 'its engine killed, it ends by itself', k ? 'it is still there' : `it did not start | ${words}`); is(await until(() => virtual() <= before, 30), 'no virtual machine more than before runs');
}
try { await trial(); } catch (e) { is(false, 'the trial went through', (e as Error).stack); }
clearInterval(look); closeTests(); await until(() => !machines().length, 60); if (machines().length) is(false, 'nothing is left', machines().length);
console.log(bad ? `${bad} FAIL` : 'ALL OK'); process.exit(bad ? 1 : 0);
