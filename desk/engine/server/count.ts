// How many tokens Claude thinks, by its own estimate. Claude says it in its output (system, thinking_tokens: the running total of one block of thinking), and Paseo passes it to nobody. So it is read as the output
// goes by, and kept as numbers alone: a line for each block, its time and its count, in a file for each chat.
// In a fence the reader that stands there already (cut.ts) does it. In an open space a small one of its own stands behind Claude's output, and behind that alone: Claude takes the place of the process the engine
// started, so its process id, its signals, its exit code and its input are its own. Each piece goes on to the engine before it is looked at, and what the reader does not know it leaves.
// The switch: a file `count-off` beside the book (bakery-fence/count-off). What starts while it is there starts as before.
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const OFF = 'count-off', LINE = 24;   // a line: 13 digits of time in ms, a space, 9 digits of count, a line end. One size, so the line of a block that goes on is written over.
const PERL = '/usr/bin/perl';   // comes with macOS; a tenth of the memory Node takes

// Its arguments: the file, then the program. The first process becomes the program; the second reads. TERM, INT and HUP are the program's to answer: the reader ends when the last of its words are through.
const TAP = `my $f = shift @ARGV; delete $ENV{PERL_BADLANG};
my $k = pipe(R, W) ? fork : undef;
if (!defined $k || $k) {
  if ($k) { close R; open(STDOUT, '>&', \\*W); close W; }
  { no warnings; exec { $ARGV[0] } @ARGV; } print STDERR "$ARGV[0]: $!\\n"; exit 127;
}
$SIG{$_} = 'IGNORE' for qw(TERM INT HUP); close W; umask 077; chdir '/'; $0 = 'bakery-count';
open(STDIN, '<', '/dev/null'); open(STDERR, '>', '/dev/null');
my $now = eval { require Time::HiRes; \\&Time::HiRes::time } || sub { time };
my ($b, $skip, $at, $had) = ('', 0, -1, 0);
sub see {
  my $l = shift; return if index($l, '"subtype":"thinking_tokens"') < 0 || $l !~ /^\\{[^{}\\[\\]]*\\}\\s*$/ || index($l, '"type":"system"') < 0;
  my ($n) = $l =~ /"estimated_tokens":(\\d{1,9})[,}]/ or return; my ($d) = $l =~ /"estimated_tokens_delta":(\\d{1,9})[,}]/;
  open(F, '+<', $f) || open(F, '+>', $f) || return; my $size = -s F;
  $at = $size - $size % ${LINE} if $at < 0 || $at > $size || $n < $had || (defined $d && $n == $d);
  $had = $n; sysseek(F, $at, 0); syswrite(F, sprintf("%013d %09d\\n", $now->() * 1000, $n)); close F;
}
while (1) {
  my $n = sysread(R, my $d, 65536); if (!defined $n) { next if $! == 4; last; } last if !$n;
  for (my $o = 0; $o < $n;) { my $w = syswrite(STDOUT, $d, $n - $o, $o); if (defined $w) { $o += $w; next; } next if $! == 4; exit 0 if $! != 35 && $! != 11; my $v = ''; vec($v, fileno(STDOUT), 1) = 1; select(undef, $v, undef, 1); }
  eval {
    my ($s, $i) = (0);
    while (($i = index($d, "\\n", $s)) >= 0) { if (!$skip && length($b) + $i - $s <= 4096) { see($b . substr($d, $s, $i - $s)); } ($b, $skip, $s) = ('', 0, $i + 1); }
    if (!$skip) { if (length($b) + $n - $s > 4096) { ($b, $skip) = ('', 1); } else { $b .= substr($d, $s); } }
  };
}`;

const dirOf = (home: string) => join(home, 'bakery-fence', 'thinking');
// '' for a chat with no name a file can have, and with starts: also while the switch is off.
export const countFile = (home: string, chat: string, starts = false): string => {
  if (!/^[\w-]{1,100}$/.test(chat) || (starts && existsSync(join(home, 'bakery-fence', OFF)))) return '';
  if (starts) try { mkdirSync(dirOf(home), { recursive: true, mode: 0o700 }); } catch { return ''; }
  return join(dirOf(home), chat);
};
// What stands before Claude in a space with no fence. undefined: it starts as before.
export function countStart(home: string, chat: string, env: Record<string, string> = {}): [string, ...string[]] | undefined {
  const file = countFile(home, chat, true); if (!file || (env.PERL5OPT ?? process.env.PERL5OPT) || !existsSync(PERL)) return undefined;   // PERL5OPT: orders for every Perl, which this one must not take
  return ['/usr/bin/env', 'PERL_BADLANG=0', PERL, '-e', TAP, file];   // PERL_BADLANG: no word about a language that is not there
}
// [time in ms, count] of each block, the oldest first: the last 2000.
export function countsOf(home: string, chat: string): [number, number][] {
  const file = countFile(home, chat); if (!file) return [];
  try {
    const fd = openSync(file, 'r');
    try { const size = fstatSync(fd).size, b = Buffer.alloc(Math.min(size - (size % LINE), 2000 * LINE)); readSync(fd, b, 0, b.length, size - (size % LINE) - b.length); return [...b.toString('latin1').matchAll(/^(\d{13}) (\d{9})$/gm)].map((m) => [Number(m[1]), Number(m[2])]); } finally { closeSync(fd); }
  } catch { return []; }
}
export const dropCounts = (home: string, chat: string): void => { const f = countFile(home, chat); if (f) try { rmSync(f, { force: true }); } catch { /* it stays: numbers only */ } };
