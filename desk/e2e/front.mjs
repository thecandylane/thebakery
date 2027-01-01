// The mini's front for a check, as a process of its own. A small holder stands in for launchd: it has the port, hands the listening socket over as file 0, and starts the front again when it ends.
// Both halves run as the user of the check here, so code and data may be that user's; that a second account holds is not shown by this.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOLD = `use Socket; $| = 1; my ($port, @run) = @ARGV; socket(S, PF_INET, SOCK_STREAM, 0); setsockopt(S, SOL_SOCKET, SO_REUSEADDR, 1); bind(S, sockaddr_in($port, INADDR_LOOPBACK)) or die "held: $!\\n"; listen(S, 128);
my $kid; $SIG{TERM} = sub { kill 'TERM', $kid if $kid; exit 0 }; while (1) { $kid = fork; if (!$kid) { $SIG{TERM} = 'DEFAULT'; open(STDIN, '<&', \\*S); exec @run; } print "front $kid\\n"; waitpid $kid, 0; print "front ended $?\\n"; select(undef, undef, undef, 1.5) }`;

// code: the folder phone-pack.ts makes, or one with a page/ in it; from: whose phone-front.ts runs. held: another port than it is told; never: who it may not run as. log() is what it said, pid() the front there is now.
export function frontAt({ code, data, port, back, name, from = join(import.meta.dirname, '../..'), every = 300, held = port, never = [] }) {
  let said = ''; const kid = spawn('/usr/bin/perl', ['-e', HOLD, String(held), process.execPath, fileURLToPath(import.meta.url)], { stdio: ['ignore', 'pipe', 'pipe'], env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: '/usr/bin:/bin', NODE_NO_WARNINGS: '1', FRONT: JSON.stringify({ code, data, port, back, name, from, every, never }) } });
  for (const s of [kid.stdout, kid.stderr]) s.on('data', (d) => { said += d; });
  return { log: () => said, pid: () => Number([...said.matchAll(/^front (\d+)$/gm)].at(-1)?.[1]), stop: () => new Promise((r) => { if (kid.exitCode !== null) { r(); return; } kid.once('exit', () => r()); kid.kill(); }) };
}

if (import.meta.main) {
  const { from, ...o } = JSON.parse(process.env.FRONT);
  try {
    const { phoneFront } = await import(join(from, 'desk/phone-front.ts'));
    await phoneFront({ ...o, node: join(o.code, 'node'), fd: 0, owner: process.getuid(), fetch: async (to) => { console.log(`push to ${new URL(to).hostname}`); return new Response(null, { status: 201 }); } });
    console.log('up');
  } catch (e) { console.log(`refused: ${e.message}`); process.exit(1); }
}
