// The login keychain of a fenced space (macOS). The wall (fence.ts) shuts Apple's tool, the keychain's own services and its files, so nothing in there reaches an item. An agent program that keeps its sign-in there
// gets that one item only: `security` in the fence's own bin, first on PATH, hands the call to the gate with this launch's pass, and the gate asks here. What is not in OWN is refused, and nothing else is tried.
// No secret is logged, put in an error or in a file. In an argument list only where Claude Code itself does so: more than `security -i` takes in one line.
import { spawn } from 'node:child_process';
import { userInfo } from 'node:os';

type Op = 'find' | 'add' | 'delete';
// What each agent program (AGENTS, PLANS) keeps there under its own name, and what it does with it in a chat. Only a program that calls `security` by its name can be served. No row: it gets nothing.
//   claude: read in 2.1.112, the last with its code to read, and in the texts of 2.1.354. "Claude Code" is an API key made by /login. A renewed sign-in is written back; what does not fit in one item goes to
//     "-overflow-" ones; the other two are how it tries whether it can write. To delete the sign-in is /logout, which is for outside a fence. With CLAUDE_CONFIG_DIR its names get an ending: not served.
//   codex: a file unless its config says keyring (login/src/auth/storage.rs); then through Apple's framework, by no tool: it has no sign-in in here. grok, omp: a file.
//   copilot, antigravity (plans.ts): no row can serve them, so a sign-in they keep in the keychain does not reach a fenced space. Copilot asks Apple's framework by a library of its own, agy starts /usr/bin/security by
//     its full path, and both are shut. What stays is a sign-in in a file: config.json and antigravity-oauth-token, linked by plans.ts where they are there.
export const OWN: Record<string, [RegExp, Op[]][]> = {
  claude: [[/^Claude Code-credentials$/, ['find', 'add']], [/^Claude Code$/, ['find']], [/^Claude Code-credentials-overflow-[\w-]{1,80}$/, ['find', 'add', 'delete']], [/^Claude Code-(write-check|doctor-probe)$/, ['find', 'add', 'delete']]],
};
export interface Said { code: number; out: Buffer; err: string }
const LINE = 4032, no = (why: string): Said => ({ code: 1, out: Buffer.alloc(0), err: `The Bakery's fence: ${why}\n` });
interface Call { op: Op; account: string; service: string; hex: string }
// Only the forms Claude Code uses. Anything more (a keychain's path, -g, a password as text) is no call of its own.
export function parse(args: string[], input: string): Call | 'info' | null {
  if (args.length === 1 && args[0] === 'show-keychain-info') return 'info';
  if (args[0] === '-i') {
    const line = input.replace(/\n$/, ''); if (args.length !== 1 || !/^add-generic-password( (-[A-Za-z]|"[^"\\\r\n]*"))+$/.test(line)) return null;
    args = line.match(/"[^"]*"|[^ "]+/g)!.map((x) => x.replace(/^"|"$/g, ''));
  }
  const op = ({ 'find-generic-password': 'find', 'add-generic-password': 'add', 'delete-generic-password': 'delete' } as Record<string, Op>)[args[0] ?? ''], got = new Map<string, string>(); if (!op) return null;
  for (let i = 1; i < args.length; i++) {
    const f = args[i]!, alone = (f === '-w' && op === 'find') || (f === '-U' && op === 'add'); if (got.has(f) || !(alone || f === '-a' || f === '-s' || (f === '-X' && op === 'add'))) return null;
    if (!alone && args[i + 1] === undefined) return null; got.set(f, alone ? '' : args[++i]!);
  }
  const account = got.get('-a'), service = got.get('-s'), hex = got.get('-X') ?? ''; if (!account || !service || (op === 'find' && !got.has('-w')) || (op === 'add' && !(got.has('-U') && /^([0-9a-f]{2})+$/i.test(hex)))) return null;
  return { op, account, service, hex };
}
// agents: whose items this launch may ask for. tool: Apple's, or a toy in the checks, which never touch a keychain.
export async function ask(agents: string[], args: string[], input: string, tool: string): Promise<Said> {
  const mine = agents.flatMap((a) => (Object.hasOwn(OWN, a) ? OWN[a]! : [])); if (!mine.length) return no('the keychain is shut in here, and this chat\'s program keeps nothing in it');
  const c = parse(args, input); if (!c) return no('the keychain is shut in here, but for the program\'s own sign-in');
  if (c === 'info') return run(tool, ['show-keychain-info']);
  if (c.account !== userInfo().username || /["\\\r\n]/.test(c.account) || !mine.some(([name, ops]) => name.test(c.service) && ops.includes(c.op))) return no('the keychain is shut in here, but for the program\'s own sign-in');
  if (c.op === 'find') return run(tool, ['find-generic-password', '-a', c.account, '-w', '-s', c.service]);
  if (c.op === 'delete') return run(tool, ['delete-generic-password', '-a', c.account, '-s', c.service]);
  const line = `add-generic-password -U -a "${c.account}" -s "${c.service}" -X "${c.hex}"\n`;
  return line.length <= LINE ? run(tool, ['-i'], line) : run(tool, ['add-generic-password', '-U', '-a', c.account, '-s', c.service, '-X', c.hex]);
}
// What the tool says of a failed call may repeat the call, so only its code goes back.
const run = (tool: string, args: string[], input = ''): Promise<Said> => new Promise((done) => {
  const c = spawn(tool, args, { stdio: ['pipe', 'pipe', 'ignore'], timeout: 20000, killSignal: 'SIGKILL' }), out: Buffer[] = [];
  c.stdout.on('data', (d: Buffer) => out.push(d)); c.stdin.on('error', () => { /* it ended before it read */ }); c.stdin.end(input);
  c.on('error', () => done(no('the keychain tool did not start')));
  c.on('close', (code) => done(code === 0 ? { code, out: Buffer.concat(out), err: '' } : { code: code || 1, out: Buffer.alloc(0), err: `security: ${args[0] === '-i' ? 'add-generic-password' : args[0]} failed (${code ?? 'no answer'})\n` }));
});

// The way between the two: the arguments in one line of base64, then what came on stdin. Back: the exit code and the length of stdout in one line, stdout, stderr.
export const unpack = (body: Buffer): { args: string[]; input: string } => { const i = body.indexOf(10), head = body.subarray(0, i < 0 ? body.length : i).toString(); return { args: head ? Buffer.from(head, 'base64').toString('utf8').split('\0') : [], input: i < 0 ? '' : body.subarray(i + 1).toString('utf8') }; };
export const pack = (s: Said): Buffer => Buffer.concat([Buffer.from(`${s.code} ${s.out.length}\n`), s.out, Buffer.from(s.err)]);
// Perl, as it is on every Mac (heavy.ts). Exit 1, never 44: 44 says that there is no such item, and a program would then start a new sign-in over the one that is there.
export const SECURITY = `#!/usr/bin/perl
# security, in a space of the Bakery with a fence: the keychain is shut, and an agent program gets its own sign-in from the gate outside (server/keychain.ts).
use strict; use IO::Socket::INET; use MIME::Base64 ();
sub no { print STDERR "The Bakery's fence: $_[0]\\n"; exit 1 }
my $gone = 'the keychain is shut in here, and the gate that hands over a sign-in does not answer';
my ($pass, $port) = ($ENV{HTTP_PROXY} || '') =~ m{^http://([0-9a-f]+:[0-9a-f]+)\\@127\\.0\\.0\\.1:(\\d+)/?$} or main::no($gone);
$SIG{ALRM} = sub { main::no($gone) }; $SIG{PIPE} = 'IGNORE'; alarm 30;
binmode STDIN; binmode STDOUT; local $/;
my $body = MIME::Base64::encode_base64(join("\\0", @ARGV), '') . "\\n" . (@ARGV && $ARGV[0] eq '-i' ? <STDIN> // '' : '');
my $s = IO::Socket::INET->new(PeerAddr => '127.0.0.1', PeerPort => $port, Timeout => 5) or main::no($gone);
print $s "POST /keychain HTTP/1.0\\r\\nHost: 127.0.0.1\\r\\nAuthorization: Bearer $pass\\r\\nContent-Length: " . length($body) . "\\r\\n\\r\\n$body"; $s->flush;
my $got = <$s> // '';
my ($code, $n, $rest) = $got =~ m{^HTTP/1\\.[01] 200 .*?\\r\\n\\r\\n(\\d+) (\\d+)\\n(.*)\\z}s or main::no($gone);
print substr($rest, 0, $n); print STDERR substr($rest, $n); exit $code;
`;
