// `heavy`, the command an agent puts in front of a full test run or a build:  heavy [seconds] <command...>
// One heavy job at a time on this machine; the others wait their turn. It has a time limit from outside (30 minutes when none is named): then the whole process group is killed, whatever the job does.
// The lock is the one `lockf -k /tmp/bk-heavy.lock` takes, so both kinds wait for each other. The kernel lets it go when its holder is gone, so no lock is ever left behind.
// Perl, as it is on every Mac and has flock, alarm and process groups.
import { chmodSync, closeSync, mkdirSync, openSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const HEAVY_LOCK = '/tmp/bk-heavy.lock';
export const HEAVY = `#!/usr/bin/perl
# heavy [seconds] <command...>: one heavy job at a time on this machine, and its whole process group is killed after that long (1800 s).
use strict; use Fcntl ':flock'; use POSIX ();
my $s = @ARGV && $ARGV[0] =~ /^[1-9][0-9]*$/ ? shift : 1800;
die "heavy [seconds] <command...>\\n" unless @ARGV;
my $file = $ENV{BK_HEAVY_LOCK} || '${HEAVY_LOCK}';
# A job inside a heavy job has the turn already: to wait for it would be to wait for itself.
if (!$ENV{BK_HEAVY}) {
  # a fence lets nobody write there, but a file that is there can be locked
  open(F, '<', $file) or open(F, '>>', $file) or die "heavy: no lock at $file: $!\\n";
  if (!flock(F, LOCK_EX | LOCK_NB)) { print STDERR "heavy: another heavy job runs, this one waits\\n"; flock(F, LOCK_EX) or die "heavy: $!\\n"; }
}
$ENV{BK_HEAVY} = 1;
my ($me, $late, $p) = ($$, 0);
$p = fork; die "heavy: $!\\n" unless defined $p;
if (!$p) { setpgrp; POSIX::nice(10); exec { $ARGV[0] } @ARGV; print STDERR "heavy: $ARGV[0]: $!\\n"; POSIX::_exit(127); }
# Should this process be killed itself, nobody would keep the time: this one sees it, and ends the job. It holds the lock until then.
# It also lets the job stand still for a moment twice a second. macOS runs its firewall at the lowest rank, below a job with nice 10: a job on every core
# starves it, and then each new connection on this machine waits for seconds, the phone's and the desk's too. A tenth of the job's time keeps them quick.
# It stops and wakes the programs one by one, by their numbers: one that takes a group of its own in between would miss a wake-up sent to the group, and stand still for good.
my $w = fork;
if (defined $w && !$w) {
  my @still; setpgrp; $SIG{$_} = 'DEFAULT' for qw(INT HUP); $SIG{TERM} = sub { kill 'CONT', @still; POSIX::_exit(0) };
  while (getppid == $me) { select undef, undef, undef, 0.45; @still = split ' ', \`/usr/bin/pgrep -g $p\`; kill 'STOP', @still; select undef, undef, undef, 0.05; kill 'CONT', @still; }
  kill 'KILL', -$p; POSIX::_exit(0);
}
$SIG{ALRM} = sub { $late = 1; kill 'KILL', -$p; kill 'KILL', $p };
for my $n (qw(INT TERM HUP)) { $SIG{$n} = sub { kill 'TERM', -$p; select undef, undef, undef, 1; kill 'KILL', -$p; kill 'TERM', $w if $w; exit 130 }; }
alarm $s;
1 while waitpid($p, 0) != $p;
my $r = $?; alarm 0;
kill 'KILL', -$p;   # what the job left in its group ends with it
if ($w) { kill 'TERM', $w; waitpid $w, 0; }
if ($late) { print STDERR "heavy: stopped after $s s\\n"; exit 124 }
exit($r & 127 ? 128 + ($r & 127) : $r >> 8);
`;

// For a space with no fence: beside the engine's own git, a folder its login job may put on PATH. A fence has it in its own bin (fence.ts).
export function putHeavy(home: string): void {
  const dir = join(home, 'bakery-fence', 'outside'), file = join(dir, 'heavy');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(file + '.new', HEAVY, { mode: 0o755 }); chmodSync(file + '.new', 0o755); renameSync(file + '.new', file);
  heavyLock();
}
// A fenced job can lock this file and not make it, and macOS empties /tmp: so the plugin makes it, before each start.
export function heavyLock(): void { try { closeSync(openSync(HEAVY_LOCK, 'a', 0o644)); } catch { /* another user's: it is there */ } }
